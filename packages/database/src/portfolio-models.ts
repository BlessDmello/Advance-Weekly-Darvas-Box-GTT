import {
  declaredValidator,
  declaredContracts,
  closureContracts,
  accountingContracts,
  thirdSequenceAccountingContracts,
  successorAccountingContracts,
  capitalContracts,
  successorCapitalContracts,
  sequenceContracts,
  successorSequenceContracts,
  successorContracts,
  thirdSequenceContracts,
  thirdSequenceClosureContracts,
  successorClosureContracts,
} from './portfolio-record-schemas.js';
import { Schema, Types, type Connection, type Model } from 'mongoose';
import {
  portfolioRecordSchema,
  allocationTargetRecordSchema,
  triggerStateRecordSchema,
  portfolioPositionRecordSchema,
  portfolioTradeRecordSchema,
  portfolioTradeAuditRecordSchema,
  portfolioCapitalLedgerRecordSchema,
  portfolioEventRecordSchema,
  portfolioCommandReceiptRecordSchema,
  portfolioReconciliationRecordSchema,
} from '@darvas/contracts';
import { metadataSchema, objectIdFields } from './models/market-contract-schema.js';
import { marketMetadataValidator } from './market-validators.js';
import {
  marketModelOptions,
  validateMarketRecord,
  guardMarketUpdates,
} from './models/market-options.js';

export const portfolioDefinitions = {
  Portfolio: ['portfolios', portfolioRecordSchema],
  Allocation: ['allocationTargets', allocationTargetRecordSchema],
  Trigger: ['triggerStates', triggerStateRecordSchema],
  Position: ['positions', portfolioPositionRecordSchema],
  Trade: ['trades', portfolioTradeRecordSchema],
  TradeAudit: ['tradeAudit', portfolioTradeAuditRecordSchema],
  CapitalLedger: ['capitalLedgers', portfolioCapitalLedgerRecordSchema],
  Event: ['portfolioEvents', portfolioEventRecordSchema],
  Receipt: ['portfolioCommandReceipts', portfolioCommandReceiptRecordSchema],
  Reconciliation: ['portfolioReconciliations', portfolioReconciliationRecordSchema],
} as const;
export type PortfolioModelKey = keyof typeof portfolioDefinitions;
type StoredRecord = { _id: Types.ObjectId; [key: string]: unknown };
export type PortfolioModel = Model<StoredRecord>;
export const portfolioMapping = {
  objectIds: new Set([
    ...objectIdFields,
    'ownerId',
    'portfolioId',
    'positionId',
    'tradeId',
    'closedPositionId',
    'currentPositionId',
    'actorId',
    'requestedBy',
    'reconciliationId',
  ]),
  decimals: new Set(['executionPrice']),
};
function legacyPortfolioValidator(key: PortfolioModelKey, legacy = false) {
  const validator = marketMetadataValidator(portfolioDefinitions[key][1], portfolioMapping);
  if (legacy && (key === 'Event' || key === 'Receipt')) {
    const restore = (value: unknown): void => {
      if (!value || typeof value !== 'object') return;
      const object = value as Record<string, unknown>;
      if (Array.isArray(object.enum) && object.enum.includes('INITIALIZE_ALLOCATION'))
        object.enum = object.enum.filter((v) => v !== 'INITIALIZE_ALLOCATION');
      if (object.properties && typeof object.properties === 'object')
        delete (object.properties as Record<string, unknown>).reason;
      for (const child of Object.values(object)) {
        if (Array.isArray(child)) child.forEach(restore);
        else restore(child);
      }
    };
    restore(validator);
  }
  // Native cross-field guards supplement (not replace) contract validation and repository ownership.
  const expressions: unknown[] = [];
  const finitePrice = (path: string) => ({
    $and: [
      { $gt: [path, new Types.Decimal128('0')] },
      { $lt: [path, new Types.Decimal128('Infinity')] },
    ],
  });
  if (key === 'Trade') expressions.push(finitePrice('$executionPrice'));
  if (key === 'TradeAudit') {
    expressions.push(finitePrice('$after.executionPrice'));
    expressions.push({ $or: [{ $eq: ['$before', null] }, finitePrice('$before.executionPrice')] });
  }
  if (key === 'Portfolio') expressions.push({ $eq: ['$_id', '$portfolioId'] });
  if (key === 'Position')
    expressions.push({ $eq: [{ $eq: ['$status', 'CLOSED'] }, { $eq: ['$openQuantity', '0'] }] });
  if (['Event', 'TradeAudit'].includes(key)) expressions.push({ $eq: ['$actorId', '$ownerId'] });
  if (key === 'Reconciliation') expressions.push({ $eq: ['$requestedBy', '$ownerId'] });
  return expressions.length ? { $and: [validator, { $expr: { $and: expressions } }] } : validator;
}
export function portfolioValidator(
  key: PortfolioModelKey,
  legacy:
    | boolean
    | 'planning-v2'
    | 'declared-v3'
    | 'declared-v4'
    | 'declared-v5'
    | 'declared-v6'
    | 'declared-v7'
    | 'declared-v8'
    | 'declared-v9'
    | 'declared-v10'
    | 'declared-v11'
    | 'declared-v12'
    | 'declared-v13'
    | 'declared-v14' = false,
) {
  if (
    legacy &&
    legacy !== 'declared-v3' &&
    legacy !== 'declared-v4' &&
    legacy !== 'declared-v5' &&
    legacy !== 'declared-v6' &&
    legacy !== 'declared-v7' &&
    legacy !== 'declared-v8' &&
    legacy !== 'declared-v9' &&
    legacy !== 'declared-v10' &&
    legacy !== 'declared-v11' &&
    legacy !== 'declared-v13' &&
    legacy !== 'declared-v14' &&
    legacy !== 'declared-v12'
  )
    return legacyPortfolioValidator(key, legacy === true);
  const strict = legacyPortfolioValidator(key);
  const thirdSequence =
    (legacy === false || legacy === 'declared-v13' || legacy === 'declared-v14') &&
    Object.hasOwn(thirdSequenceContracts, key)
      ? [
          declaredValidator(
            key as keyof typeof thirdSequenceContracts,
            thirdSequenceContracts[key as keyof typeof thirdSequenceContracts],
          ),
        ]
      : [];
  const successorCapital =
    (legacy === false ||
      legacy === 'declared-v11' ||
      legacy === 'declared-v12' ||
      legacy === 'declared-v13' ||
      legacy === 'declared-v14') &&
    Object.hasOwn(successorCapitalContracts, key)
      ? [
          declaredValidator(
            key as keyof typeof successorCapitalContracts,
            successorCapitalContracts[key as keyof typeof successorCapitalContracts],
            false,
          ),
        ]
      : [];
  const successorSequence =
    (legacy === false ||
      legacy === 'declared-v12' ||
      legacy === 'declared-v13' ||
      legacy === 'declared-v14') &&
    Object.hasOwn(successorSequenceContracts, key)
      ? [
          declaredValidator(
            key as keyof typeof successorSequenceContracts,
            successorSequenceContracts[key as keyof typeof successorSequenceContracts],
            false,
          ),
        ]
      : [];
  const capital =
    (legacy === false ||
      legacy === 'declared-v6' ||
      legacy === 'declared-v7' ||
      legacy === 'declared-v8' ||
      legacy === 'declared-v9' ||
      legacy === 'declared-v10' ||
      legacy === 'declared-v11' ||
      legacy === 'declared-v12' ||
      legacy === 'declared-v13' ||
      legacy === 'declared-v14') &&
    Object.hasOwn(capitalContracts, key)
      ? [
          declaredValidator(
            key as keyof typeof capitalContracts,
            capitalContracts[key as keyof typeof capitalContracts],
            false,
          ),
        ]
      : [];
  return Object.hasOwn(declaredContracts, key)
    ? {
        $or: [
          ...(legacy === false && Object.hasOwn(thirdSequenceAccountingContracts, key)
            ? [
                declaredValidator(
                  key as keyof typeof thirdSequenceAccountingContracts,
                  thirdSequenceAccountingContracts[
                    key as keyof typeof thirdSequenceAccountingContracts
                  ],
                  false,
                ),
              ]
            : []),
          ...((legacy === false || legacy === 'declared-v14') &&
          Object.hasOwn(thirdSequenceClosureContracts, key)
            ? [
                declaredValidator(
                  key as keyof typeof thirdSequenceClosureContracts,
                  thirdSequenceClosureContracts[key as keyof typeof thirdSequenceClosureContracts],
                ),
              ]
            : []),
          ...thirdSequence,
          ...((legacy === false ||
            legacy === 'declared-v10' ||
            legacy === 'declared-v11' ||
            legacy === 'declared-v12' ||
            legacy === 'declared-v13' ||
            legacy === 'declared-v14') &&
          Object.hasOwn(successorAccountingContracts, key)
            ? [
                declaredValidator(
                  key as keyof typeof successorAccountingContracts,
                  successorAccountingContracts[key as keyof typeof successorAccountingContracts],
                  false,
                ),
              ]
            : []),
          ...((legacy === false ||
            legacy === 'declared-v9' ||
            legacy === 'declared-v10' ||
            legacy === 'declared-v11' ||
            legacy === 'declared-v12' ||
            legacy === 'declared-v13' ||
            legacy === 'declared-v14') &&
          Object.hasOwn(successorClosureContracts, key)
            ? [
                declaredValidator(
                  key as keyof typeof successorClosureContracts,
                  successorClosureContracts[key as keyof typeof successorClosureContracts],
                ),
              ]
            : []),
          ...((legacy === false ||
            legacy === 'declared-v8' ||
            legacy === 'declared-v9' ||
            legacy === 'declared-v10' ||
            legacy === 'declared-v11' ||
            legacy === 'declared-v12' ||
            legacy === 'declared-v13' ||
            legacy === 'declared-v14') &&
          Object.hasOwn(successorContracts, key)
            ? [
                declaredValidator(
                  key as keyof typeof successorContracts,
                  successorContracts[key as keyof typeof successorContracts],
                ),
              ]
            : []),
          ...((legacy === false ||
            legacy === 'declared-v7' ||
            legacy === 'declared-v8' ||
            legacy === 'declared-v9' ||
            legacy === 'declared-v10' ||
            legacy === 'declared-v11' ||
            legacy === 'declared-v12' ||
            legacy === 'declared-v13' ||
            legacy === 'declared-v14') &&
          Object.hasOwn(sequenceContracts, key)
            ? [
                declaredValidator(
                  key as keyof typeof sequenceContracts,
                  sequenceContracts[key as keyof typeof sequenceContracts],
                  false,
                ),
              ]
            : []),
          ...successorSequence,
          ...successorCapital,
          ...capital,
          ...((legacy === false ||
            legacy === 'declared-v5' ||
            legacy === 'declared-v6' ||
            legacy === 'declared-v7' ||
            legacy === 'declared-v8' ||
            legacy === 'declared-v9' ||
            legacy === 'declared-v10' ||
            legacy === 'declared-v11' ||
            legacy === 'declared-v12' ||
            legacy === 'declared-v13' ||
            legacy === 'declared-v14') &&
          Object.hasOwn(accountingContracts, key)
            ? [
                declaredValidator(
                  key as keyof typeof declaredContracts,
                  accountingContracts[key as keyof typeof accountingContracts],
                  false,
                ),
              ]
            : []),
          strict,
          declaredValidator(key as keyof typeof declaredContracts),
          ...(legacy === 'declared-v3'
            ? []
            : [
                declaredValidator(
                  key as keyof typeof declaredContracts,
                  closureContracts[key as keyof typeof closureContracts],
                ),
              ]),
        ],
      }
    : capital.length || successorCapital.length
      ? { $or: [...successorCapital, ...capital, strict] }
      : strict;
}
/** Registration only. Ordinary writes, including new document saves, are prohibited. */
export function createPortfolioModels(
  connection: Connection,
): Record<PortfolioModelKey, PortfolioModel> {
  const models = {} as Record<PortfolioModelKey, PortfolioModel>;
  for (const key of Object.keys(portfolioDefinitions) as PortfolioModelKey[]) {
    const [collection, contract] = portfolioDefinitions[key];
    const name = `PrivatePortfolio${key}`;
    if (connection.models[name]) {
      models[key] = connection.models[name] as PortfolioModel;
      continue;
    }
    const schema = new Schema<StoredRecord>(
      { ...metadataSchema(contract, portfolioMapping).obj },
      { ...marketModelOptions, collection },
    );
    validateMarketRecord(schema, contract);
    guardMarketUpdates(schema, true);
    schema.pre('save', function () {
      throw new Error('Private writes require the audited portfolio repository.');
    });
    schema.index(
      { ownerId: 1, familyId: 1, portfolioId: 1, _id: 1 },
      { name: 'private_owner_parent' },
    );
    if (key === 'Portfolio')
      schema.index({ ownerId: 1, name: 1 }, { unique: true, name: 'private_portfolio_name' });
    if (key === 'Allocation')
      schema.index(
        { portfolioId: 1, stockId: 1 },
        { unique: true, name: 'private_allocation_stream' },
      );
    if (key === 'Trigger')
      schema.index(
        { portfolioId: 1, stockId: 1, ruleVersion: 1 },
        { unique: true, name: 'private_trigger_stream' },
      );
    if (key === 'Position') {
      schema.index(
        { portfolioId: 1, stockId: 1, sequenceNo: 1 },
        { unique: true, name: 'private_sequence' },
      );
      schema.index({ positionId: 1 }, { unique: true, name: 'private_position_id' });
      schema.index(
        { portfolioId: 1, stockId: 1 },
        {
          unique: true,
          name: 'private_open_position',
          partialFilterExpression: { status: { $in: ['OPEN', 'TARGET_TOUCHED'] } },
        },
      );
    }
    if (key === 'Trade') {
      schema.index(
        { ownerId: 1, clientRequestId: 1 },
        { unique: true, name: 'private_trade_request' },
      );
      schema.index(
        { ownerId: 1, executionRecordId: 1 },
        { unique: true, name: 'private_execution_identity' },
      );
      schema.index({ tradeId: 1 }, { unique: true, name: 'private_trade_id' });
    }
    if (key === 'Trade')
      schema.index(
        { ownerId: 1, familyId: 1, portfolioId: 1, stockId: 1, _id: 1 },
        { name: 'private_trade_stock_page' },
      );
    if (key === 'Trade')
      schema.index(
        { positionId: 1 },
        {
          name: 'private_declared_full_sale',
          unique: true,
          partialFilterExpression: { side: 'SELL', policyVersion: 'user-declared-bookkeeping-v1' },
        },
      );
    if (key === 'Trade')
      schema.index(
        { positionId: 1 },
        {
          unique: true,
          name: 'private_successor_full_sale',
          partialFilterExpression: { side: 'SELL', policyVersion: 'declared-successor-closure-v1' },
        },
      );
    if (key === 'Trade')
      schema.index(
        { positionId: 1 },
        {
          unique: true,
          name: 'private_third_sequence_full_sale',
          partialFilterExpression: {
            side: 'SELL',
            policyVersion: 'declared-third-sequence-closure-v1',
          },
        },
      );
    if (key === 'Event')
      schema.index(
        { positionId: 1 },
        {
          name: 'private_declared_closure',
          unique: true,
          partialFilterExpression: { operation: 'RECORD_DECLARED_FULL_SALE' },
        },
      );
    if (key === 'TradeAudit')
      schema.index(
        { ownerId: 1, familyId: 1, portfolioId: 1, tradeId: 1, _id: 1 },
        { name: 'private_audit_page' },
      );
    if (key === 'Event')
      schema.index(
        { portfolioId: 1, positionId: 1, positionRevision: 1 },
        {
          name: 'private_purchase_revision',
          unique: true,
          partialFilterExpression: { operation: 'RECORD_DECLARED_PURCHASE' },
        },
      );
    if (key === 'TradeAudit')
      schema.index(
        { tradeId: 1, toRevision: 1 },
        { unique: true, name: 'private_trade_audit_revision' },
      );
    if (key === 'CapitalLedger')
      schema.index({ closedPositionId: 1 }, { unique: true, name: 'private_closed_outcome' });
    if (key === 'Event')
      schema.index(
        { positionId: 1 },
        {
          unique: true,
          name: 'private_declared_capital_outcome',
          partialFilterExpression: { operation: 'APPLY_DECLARED_CAPITAL_OUTCOME' },
        },
      );
    if (key === 'Event')
      schema.index(
        { advancementEventId: 1 },
        {
          name: 'private_third_sequence_origin',
          unique: true,
          partialFilterExpression: {
            policyVersion: 'declared-third-sequence-purchases-v1',
            operation: 'RECORD_DECLARED_PURCHASE',
            positionRevision: 1,
          },
        },
      );
    if (key === 'Event')
      schema.index(
        { advancementEventId: 1 },
        {
          name: 'private_successor_origin',
          unique: true,
          partialFilterExpression: {
            policyVersion: 'declared-successor-purchases-v1',
            operation: 'RECORD_DECLARED_PURCHASE',
            positionRevision: 1,
          },
        },
      );
    if (key === 'Event') {
      schema.index(
        { positionId: 1 },
        {
          unique: true,
          name: 'private_declared_sequence_advance',
          partialFilterExpression: { operation: 'ADVANCE_DECLARED_SEQUENCE' },
        },
      );
      schema.index({ eventId: 1 }, { unique: true, name: 'private_event_id' });
      schema.index({ ownerId: 1, keyHash: 1 }, { unique: true, name: 'private_command_event' });
      schema.index(
        { portfolioId: 1, stockId: 1, streamRevision: 1 },
        {
          unique: true,
          name: 'private_stream_event_revision',
          partialFilterExpression: { stockId: { $type: 'objectId' } },
        },
      );
    }
    if (key === 'Event') {
      schema.index(
        { positionId: 1, accountingRevision: 1 },
        {
          name: 'private_accounting_revision',
          unique: true,
          partialFilterExpression: { operation: 'AMEND_DECLARED_CHARGES' },
        },
      );
      schema.index(
        { tradeId: 1, chargeRevision: 1 },
        {
          name: 'private_charge_revision',
          unique: true,
          partialFilterExpression: { operation: 'AMEND_DECLARED_CHARGES' },
        },
      );
      schema.index(
        { ownerId: 1, familyId: 1, portfolioId: 1, positionId: 1, accountingRevision: 1 },
        { name: 'private_accounting_history' },
      );
    }
    if (key === 'TradeAudit')
      schema.index(
        { ownerId: 1, familyId: 1, portfolioId: 1, positionId: 1, action: 1 },
        { name: 'private_position_audit' },
      );
    if (key === 'Receipt')
      schema.index({ ownerId: 1, keyHash: 1 }, { unique: true, name: 'private_command_receipt' });
    if (key === 'Reconciliation') {
      schema.index({ reconciliationId: 1 }, { unique: true, name: 'private_reconciliation_id' });
      schema.index(
        { portfolioId: 1, stockId: 1 },
        {
          unique: true,
          name: 'private_active_reconciliation',
          partialFilterExpression: { active: true },
        },
      );
    }
    models[key] = connection.model<StoredRecord>(name, schema);
  }
  return models;
}
export type PortfolioModels = ReturnType<typeof createPortfolioModels>;
