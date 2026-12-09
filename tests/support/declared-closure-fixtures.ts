// Artificial maximum-capacity ledger only. Never import into application composition.
import { randomUUID } from 'node:crypto';
import { marketFingerprint } from '@darvas/database';
import {
  canonicalPurchase,
  declaredPurchaseEventSchema,
  declaredPositionRecordSchema,
  declaredTradeRecordSchema,
  declaredTradeAuditSchema,
  declaredPurchaseReceiptSchema,
  declaredPurchaseResultSchema,
  allocationTargetRecordSchema,
} from '@darvas/contracts';
import { createDeclaredPortfolioModels } from '../../packages/database/src/portfolio-record-schemas.js';
import type { PortfolioModel } from '../../packages/database/src/portfolio-models.js';
import { validationValue } from '../../packages/database/src/models/market-options.js';
import { marketTransaction } from '../../packages/database/src/market-transaction.js';
import type { startPortfolioFixture } from './portfolio-fixtures.js';

/** Native setup uses validated models, an owned transaction and a loopback-only fixture. */
export async function seedMaximumPurchasePosition(
  f: Awaited<ReturnType<typeof startPortfolioFixture>>,
  input: unknown,
) {
  const first = declaredPurchaseResultSchema.parse(input);
  f.assertOwned();
  const models = createDeclaredPortfolioModels(f.connection),
    oid = (v: string) => new f.connection.base.Types.ObjectId(v),
    at = new Date();
  const raw = await models.Event.collection.findOne({ eventId: first.eventId });
  if (!raw) throw new Error('Missing artificial initial event');
  const original = declaredPurchaseEventSchema.parse(validationValue(raw)),
    events = [original];
  const trades: Record<string, unknown>[] = [],
    audits: Record<string, unknown>[] = [],
    receipts: Record<string, unknown>[] = [],
    newEvents: Record<string, unknown>[] = [];
  async function bson(
    model: PortfolioModel,
    value: unknown,
    id?: string,
  ): Promise<Record<string, unknown>> {
    const doc = new model({ ...(value as object), ...(id ? { _id: oid(id) } : {}) });
    await doc.validate();
    return { ...doc.toObject({ transform: false }), createdAt: at, updatedAt: at };
  }
  let current = first;
  for (let i = 1; i < 256; i++) {
    const key = randomUUID(),
      eventId = randomUUID(),
      auditId = randomUUID(),
      tradeId = new f.connection.base.Types.ObjectId().toHexString();
    const execution = {
      ...first.trade.source,
      quantity: '1',
      executionPrice: '100.00',
      executionRecordId: randomUUID(),
      executedAt: new Date(Date.parse(first.trade.executedAt) + i * 60000).toISOString(),
    };
    const request = canonicalPurchase({
      portfolioId: first.portfolio.portfolioId,
      stockId: first.trade.stockId,
      positionId: first.position.positionId,
      triggerEventId: null,
      expectedRevisions: {
        portfolioVersion: 1,
        streamRevision: i + 1,
        financialCommandRevision: i,
        allocationRevision: i + 1,
        positionRevision: i,
        targetRevision: i,
      },
      execution,
    });
    const command = {
      eventId,
      tradeId,
      request,
      recordedAt: at.toISOString(),
      financialCommandRevision: i + 1,
    };
    const keyHash = marketFingerprint({ key }),
      intentHash = marketFingerprint({ operation: 'RECORD_DECLARED_PURCHASE', intent: request });
    const parent = { ...first.portfolio, mutationFence: first.portfolio.mutationFence + i };
    const stream = allocationTargetRecordSchema.parse({
      ...first.stream,
      streamRevision: i + 2,
      allocationRevision: i + 2,
      financialCommandRevision: i + 1,
    });
    const event = declaredPurchaseEventSchema.parse({
      ...original,
      eventId,
      keyHash,
      intentHash,
      command,
      positionRevision: i + 1,
      targetRevision: i + 1,
      financialCommandRevision: i + 1,
      streamRevision: i + 2,
      mutationFence: parent.mutationFence,
    });
    events.push(event);
    const qty = String(i + 2),
      notional = String(BigInt(qty) * 100n);
    const position = declaredPositionRecordSchema.parse({
      ...first.position,
      positionRevision: i + 1,
      targetRevision: i + 1,
      financialCommandRevision: i + 1,
      purchasedQuantity: qty,
      openQuantity: qty,
      purchaseNotional: {
        value: { numerator: notional, denominator: '1' },
        exactDecimal: notional,
      },
      lastExecutionAt: execution.executedAt,
      lastRecordedAt: at.toISOString(),
      lastFinancialEventId: eventId,
      originalEvidenceHash: marketFingerprint(events),
    });
    const trade = declaredTradeRecordSchema.parse({
      ...first.trade,
      tradeId,
      executionRecordId: execution.executionRecordId,
      clientRequestId: key,
      quantity: '1',
      executedAt: execution.executedAt,
      originalTimestampText: execution.executedAt,
      source: request.execution,
      originalEvidenceHash: marketFingerprint(request.execution),
      latestAuditEventId: auditId,
    });
    const audit = declaredTradeAuditSchema.parse({
      ownerId: trade.ownerId,
      familyId: trade.familyId,
      portfolioId: trade.portfolioId,
      stockId: trade.stockId,
      positionId: trade.positionId,
      policyVersion: trade.policyVersion,
      tradeId,
      auditEventId: auditId,
      actorId: trade.ownerId,
      action: 'CREATED',
      reason: 'User-declared purchase',
      fromRevision: 0,
      toRevision: 1,
      before: null,
      after: trade,
      recordedAt: at.toISOString(),
    });
    current = declaredPurchaseResultSchema.parse({
      operation: 'RECORD_DECLARED_PURCHASE',
      eventId,
      portfolio: parent,
      stream,
      trade,
      position,
    });
    const receipt = declaredPurchaseReceiptSchema.parse({
      ownerId: trade.ownerId,
      familyId: trade.familyId,
      portfolioId: trade.portfolioId,
      stockId: trade.stockId,
      policyVersion: trade.policyVersion,
      keyHash,
      intentHash,
      operation: 'RECORD_DECLARED_PURCHASE',
      resourceType: 'DECLARED_PURCHASE',
      expectedRevisions: request.expectedRevisions,
      status: 'COMMITTED',
      result: current,
      auditEventId: eventId,
      committedAt: at.toISOString(),
    });
    trades.push(await bson(models.Trade, trade, tradeId));
    audits.push(await bson(models.TradeAudit, audit));
    newEvents.push(await bson(models.Event, event));
    receipts.push(await bson(models.Receipt, receipt));
  }
  const asUpdate = async (model: PortfolioModel, value: unknown) => {
    const v = await bson(model, value);
    delete v._id;
    delete v.createdAt;
    return v;
  };
  const position = await asUpdate(models.Position, current.position),
    stream = await asUpdate(f.privateModels.Allocation, current.stream),
    parent = await asUpdate(f.privateModels.Portfolio, current.portfolio);
  f.assertOwned();
  await marketTransaction(f.connection, async (session) => {
    await models.Event.collection.insertMany(newEvents, { session });
    await models.Trade.collection.insertMany(trades, { session });
    await models.TradeAudit.collection.insertMany(audits, { session });
    await models.Receipt.collection.insertMany(receipts, { session });
    await models.Position.collection.updateOne(
      { positionId: oid(first.position.positionId) },
      { $set: position },
      { session },
    );
    await f.privateModels.Allocation.collection.updateOne(
      { portfolioId: oid(first.portfolio.portfolioId), stockId: oid(first.trade.stockId) },
      { $set: stream },
      { session },
    );
    await f.privateModels.Portfolio.collection.updateOne(
      { _id: oid(first.portfolio.portfolioId) },
      { $set: parent },
      { session },
    );
  });
  return current;
}
