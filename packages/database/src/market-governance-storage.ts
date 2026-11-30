import { Schema, type Connection, type Model, type Types } from 'mongoose';
import {
  storedMarketEvidenceSchema,
  marketApprovalEventSchema,
  marketTrustControlSchema,
} from '@darvas/contracts';
import { metadataSchema } from './models/market-contract-schema.js';
import {
  marketModelOptions,
  validateMarketRecord,
  guardMarketUpdates,
  recordInput,
} from './models/market-options.js';
import { marketMetadataValidator } from './market-validators.js';
import { marketFingerprint } from './market-content.js';
import { assertReferenceTarget } from './reference-storage.js';
import { assertTransactionSupport } from './auth-indexes.js';

const definitions = {
  Evidence: ['marketEvidencePackages', storedMarketEvidenceSchema],
  Event: ['marketApprovalEvents', marketApprovalEventSchema],
  Control: ['marketTrustControl', marketTrustControlSchema],
} as const;
/** Registration only; writes are restricted to the audited native transaction adapter. */
type GovernanceRecord = { _id: Types.ObjectId; [key: string]: unknown };
export type GovernanceModel = Model<GovernanceRecord>;
export function createMarketGovernanceModels(connection: Connection): {
  Evidence: GovernanceModel;
  Event: GovernanceModel;
  Control: GovernanceModel;
} {
  const create = (key: keyof typeof definitions): GovernanceModel => {
    const [collection, contract] = definitions[key];
    const name = `MarketGovernance${key}`;
    if (connection.models[name]) return connection.models[name] as GovernanceModel;
    const schema = new Schema<GovernanceRecord>(
      { ...metadataSchema(contract).obj },
      { ...marketModelOptions, collection },
    );
    validateMarketRecord(schema, contract);
    guardMarketUpdates(schema, true);
    schema.pre('save', function () {
      throw new Error('Governance writes require the audited repository.');
    });
    if (key === 'Evidence')
      schema.index({ packageHash: 1 }, { unique: true, name: 'evidence_package_hash' });
    if (key === 'Event') {
      schema.index({ eventId: 1 }, { unique: true, name: 'approval_event_id' });
      schema.index(
        { actorKey: 1, idempotencyKey: 1 },
        { unique: true, name: 'approval_idempotency' },
      );
      schema.index({ stockId: 1, occurredAt: 1 }, { name: 'approval_stock_history' });
    }
    if (key === 'Control')
      schema.index({ controlId: 1 }, { unique: true, name: 'trust_control_id' });
    return connection.model<GovernanceRecord>(name, schema);
  };
  return { Evidence: create('Evidence'), Event: create('Event'), Control: create('Control') };
}
export async function inspectMarketGovernanceStorage(connection: Connection) {
  assertReferenceTarget(connection);
  const missing: string[] = [],
    conflicts: string[] = [];
  for (const [key, model] of Object.entries(createMarketGovernanceModels(connection))) {
    const [name, contract] = definitions[key as keyof typeof definitions];
    const info = await connection.db!.listCollections({ name }, { nameOnly: false }).next();
    if (!info) {
      missing.push(name);
      continue;
    }
    const options = 'options' in info ? info.options : undefined;
    if (
      options?.validationLevel !== 'strict' ||
      options.validationAction !== 'error' ||
      options.collation !== undefined ||
      marketFingerprint(options.validator) !== marketFingerprint(marketMetadataValidator(contract))
    )
      conflicts.push(`${name}:validator`);
    const indexes = await model.listIndexes();
    for (const [indexKey, expected] of model.schema.indexes()) {
      const found = indexes.find((i) => i.name === expected.name);
      if (!found) missing.push(`${name}:${String(expected.name)}`);
      else if (
        marketFingerprint(found.key) !== marketFingerprint(indexKey) ||
        !!found.unique !== !!expected.unique ||
        found.expireAfterSeconds !== undefined ||
        found.partialFilterExpression !== undefined ||
        found.sparse !== undefined ||
        found.collation !== undefined
      )
        conflicts.push(`${name}:index`);
    }
    if (
      indexes.some(
        (i) =>
          i.name !== '_id_' &&
          !model.schema.indexes().some(([, e]) => e.name === i.name) &&
          (i.unique || i.expireAfterSeconds !== undefined),
      )
    )
      conflicts.push(`${name}:unexpected-constraint`);
  }
  if (!missing.includes('marketTrustControl')) {
    const global = await createMarketGovernanceModels(connection).Control.findOne({
      controlId: 'authority-v1',
    });
    if (!global) missing.push('marketTrustControl:authority-v1');
    else {
      if (!marketTrustControlSchema.safeParse(recordInput(global)).success)
        conflicts.push('marketTrustControl:authority-v1');
    }
  }
  return { ready: !missing.length && !conflicts.length, missing, conflicts };
}
export async function verifyMarketGovernanceStorage(connection: Connection) {
  if (!(await inspectMarketGovernanceStorage(connection)).ready)
    throw new Error('GOVERNANCE_PREPARATION_REQUIRED');
}
/** Explicit operator preparation, dry-run by default. No grants or evidence are created. */
export async function prepareMarketGovernanceStorage(connection: Connection, apply = false) {
  const report = await inspectMarketGovernanceStorage(connection);
  if (!apply) return { apply, ...report };
  if (report.conflicts.length) throw new Error('GOVERNANCE_STORAGE_CONFLICT');
  await assertTransactionSupport(connection);
  const models = createMarketGovernanceModels(connection);
  for (const [key, model] of Object.entries(models)) {
    const [name, contract] = definitions[key as keyof typeof definitions];
    if (report.missing.includes(name))
      await model.createCollection({
        validator: marketMetadataValidator(contract),
        validationLevel: 'strict',
        validationAction: 'error',
        writeConcern: { w: 'majority' },
      });
    await model.createIndexes();
  }
  const now = new Date();
  await models.Control.collection.updateOne(
    { controlId: 'authority-v1' },
    {
      $setOnInsert: {
        stockId: null,
        fence: 0,
        headEventId: null,
        activePackageHash: null,
        policy: null,
        policyHash: null,
        createdAt: now,
        updatedAt: now,
      },
    },
    { upsert: true, writeConcern: { w: 'majority' } },
  );
  return { apply, ...(await inspectMarketGovernanceStorage(connection)) };
}
