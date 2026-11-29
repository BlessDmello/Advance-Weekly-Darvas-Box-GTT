import type { Connection } from 'mongoose';
import { z } from 'zod';
import {
  marketHashSchema,
  marketObjectIdSchema,
  marketReferencePolicySchema,
  nseSecurityIdentitySchema,
} from '@darvas/contracts';
import { marketFingerprint } from './market-content.js';
import { assertTransactionSupport } from './auth-indexes.js';

export const referenceCollection = 'marketReferenceControl';
export const referenceControlId = 'initial-pilot-v1';
export class ReferenceOperationError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}
export function assertReferenceTarget(connection: Connection) {
  if (
    !connection.db ||
    !(
      connection.name === 'advanced_darvas_dev' ||
      (/^advanced_darvas_test_[a-f\d]{32}$/.test(connection.name) &&
        connection.host === '127.0.0.1')
    )
  )
    throw new ReferenceOperationError('UNINTENDED_DATABASE');
}
export const referenceControlSchema = z
  .object({
    _id: z.literal(referenceControlId),
    fence: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    activation: z
      .object({
        bundleHash: marketHashSchema,
        bindings: z
          .array(
            z
              .object({
                id: marketObjectIdSchema,
                security: nseSecurityIdentitySchema,
                fingerprint: marketHashSchema,
              })
              .strict(),
          )
          .min(1)
          .max(3),
        policy: marketReferencePolicySchema,
        appliedAt: z.iso.datetime(),
      })
      .strict()
      .nullable(),
  })
  .strict();

// Plain JSON operator metadata only; no ObjectId/date/financial BSON coercion.
function bson(node: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (node.type)
    result.bsonType =
      node.type === 'integer'
        ? ['int', 'long', 'double']
        : node.type === 'boolean'
          ? 'bool'
          : node.type;
  if (node.type === 'integer') result.multipleOf = 1;
  for (const key of [
    'enum',
    'minimum',
    'maximum',
    'minLength',
    'maxLength',
    'pattern',
    'minItems',
    'maxItems',
    'additionalProperties',
    'required',
  ])
    if (node[key] !== undefined) result[key] = node[key];
  if (node.const !== undefined) result.enum = [node.const];
  if (node.anyOf) result.anyOf = (node.anyOf as Record<string, unknown>[]).map(bson);
  if (node.items) result.items = bson(node.items as Record<string, unknown>);
  if (node.properties)
    result.properties = Object.fromEntries(
      Object.entries(node.properties as Record<string, Record<string, unknown>>).map(
        ([key, value]) => [key, bson(value)],
      ),
    );
  return result;
}
export const referenceValidator = {
  $jsonSchema: bson(z.toJSONSchema(referenceControlSchema, { unrepresentable: 'any' })),
};

/** No collection creation or initialization. Independent of normal market/auth readiness. */
export async function inspectReferenceStorage(connection: Connection) {
  assertReferenceTarget(connection);
  const info = await connection
    .db!.listCollections({ name: referenceCollection }, { nameOnly: false })
    .next();
  if (!info) return { ready: false, reason: 'MISSING_COLLECTION' };
  const options = 'options' in info ? info.options : undefined;
  if (
    options?.validationLevel !== 'strict' ||
    options.validationAction !== 'error' ||
    marketFingerprint(options.validator) !== marketFingerprint(referenceValidator)
  )
    return { ready: false, reason: 'VALIDATOR_CONFLICT' };
  const collection = connection.db!.collection(referenceCollection);
  const indexes = await collection.listIndexes().toArray();
  if (
    indexes.some(
      (index) => index.name !== '_id_' && (index.unique || index.expireAfterSeconds !== undefined),
    )
  )
    return { ready: false, reason: 'INDEX_CONFLICT' };
  const records = await collection.find({}).limit(2).toArray();
  if (!records.length) return { ready: false, reason: 'MISSING_CONTROL' };
  if (records.length !== 1 || !referenceControlSchema.safeParse(records[0]).success)
    return { ready: false, reason: 'CONTROL_CONFLICT' };
  return { ready: true, reason: null };
}

/** Explicit preparation only. Normal inspection/import never calls this function. */
export async function prepareReferenceStorage(connection: Connection, apply = false) {
  const report = await inspectReferenceStorage(connection);
  if (!apply || report.ready) return { apply, ...report };
  if (!['MISSING_COLLECTION', 'MISSING_CONTROL'].includes(report.reason ?? ''))
    throw new ReferenceOperationError('REFERENCE_STORAGE_CONFLICT');
  await assertTransactionSupport(connection);
  if (report.reason === 'MISSING_COLLECTION')
    await connection.db!.createCollection(referenceCollection, {
      validator: referenceValidator,
      validationLevel: 'strict',
      validationAction: 'error',
      writeConcern: { w: 'majority' },
    });
  await connection
    .db!.collection(referenceCollection)
    .updateOne(
      { _id: referenceControlId } as never,
      { $setOnInsert: { fence: 0, activation: null } },
      { upsert: true, writeConcern: { w: 'majority' } },
    );
  return { apply, ...(await inspectReferenceStorage(connection)) };
}
