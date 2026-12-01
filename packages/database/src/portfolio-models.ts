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
export function portfolioValidator(key: PortfolioModelKey) {
  const validator = marketMetadataValidator(portfolioDefinitions[key][1], portfolioMapping);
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
    if (key === 'TradeAudit')
      schema.index(
        { tradeId: 1, toRevision: 1 },
        { unique: true, name: 'private_trade_audit_revision' },
      );
    if (key === 'CapitalLedger')
      schema.index({ closedPositionId: 1 }, { unique: true, name: 'private_closed_outcome' });
    if (key === 'Event') {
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
