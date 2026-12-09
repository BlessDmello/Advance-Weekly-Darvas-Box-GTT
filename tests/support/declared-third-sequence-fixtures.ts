// Artificial declarations only. Never loads app .env; all writes require owned loopback fixtures.
import { randomUUID } from 'node:crypto';
import {
  canonicalPurchase,
  declaredThirdSequenceResultSchema,
  declaredThirdSequenceEventSchema,
  declaredThirdSequencePositionRecordSchema,
  declaredThirdSequenceTradeRecordSchema,
  declaredThirdSequenceAuditSchema,
  declaredThirdSequenceReceiptSchema,
  allocationTargetRecordSchema,
} from '@darvas/contracts';
import type { canonicalSale } from '@darvas/contracts';
import { marketFingerprint } from '@darvas/database';
import { createDeclaredThirdSequenceModels } from '../../packages/database/src/portfolio-record-schemas.js';
import { validationValue } from '../../packages/database/src/models/market-options.js';
import { marketTransaction } from '../../packages/database/src/market-transaction.js';
import type { PortfolioModel } from '../../packages/database/src/portfolio-models.js';
import type { startPortfolioFixture } from './portfolio-fixtures.js';
import { successorSequenceFixture } from './declared-successor-sequence-fixtures.js';
import { purchasePolicy } from './declared-purchase-fixtures.js';
export async function thirdFixture(
  f: Awaited<ReturnType<typeof startPortfolioFixture>>,
  actor = 0,
  fee = '0',
) {
  const x = await successorSequenceFixture(f, actor, fee),
    thirdAdvanceKey = randomUUID();
  const thirdAdvance = await f.repository.advanceSequence(
    x.token,
    x.portfolioId,
    x.stockId,
    thirdAdvanceKey,
    x.input,
    purchasePolicy(),
  );
  const input = canonicalPurchase({
    ...x.purchaseInput,
    positionId: null,
    expectedRevisions: {
      ...thirdAdvance.transition.appliedRevisions,
      positionRevision: 0,
      targetRevision: 0,
    },
    execution: {
      ...x.purchaseInput.execution,
      executionRecordId: randomUUID(),
      executedAt: '2026-01-12T10:00:00+05:30',
      executionPrice: '90.10',
      quantity: '2',
      unitDeclaration: {
        compatibility: 'DECLARED_COMPATIBLE',
        explanation: 'Fresh compatible artificial third units',
      },
    },
  });
  return { ...x, thirdAdvanceKey, thirdAdvance, thirdAdvanceInput: x.input, input };
}
export function thirdAdditionalInput(result: unknown) {
  const r = declaredThirdSequenceResultSchema.parse(result);
  return canonicalPurchase({
    portfolioId: r.position.portfolioId,
    stockId: r.position.stockId,
    positionId: r.position.positionId,
    triggerEventId: null,
    expectedRevisions: {
      portfolioVersion: r.portfolio.version,
      streamRevision: r.stream.streamRevision,
      financialCommandRevision: r.stream.financialCommandRevision,
      allocationRevision: r.stream.allocationRevision,
      positionRevision: r.position.positionRevision,
      targetRevision: r.position.targetRevision,
    },
    execution: {
      ...r.trade.source,
      executionRecordId: randomUUID(),
      executedAt: '2026-01-13T10:00:00+05:30',
      executionPrice: '110.30',
      quantity: '1',
    },
  });
}
/** Artificial constant-100 ledger setup only; validates every stored record, never bypasses production reducers. */
export async function seedThirdPurchases(
  f: Awaited<ReturnType<typeof startPortfolioFixture>>,
  input: unknown,
  count = 255,
) {
  f.assertOwned();
  const first = declaredThirdSequenceResultSchema.parse(input);
  if (
    count < 2 ||
    count > 256 ||
    first.trade.executionPrice !== '100.00' ||
    first.position.purchasedQuantity !== '2'
  )
    throw new Error('Invalid artificial capacity setup');
  const models = createDeclaredThirdSequenceModels(f.connection),
    oid = (v: string) => new f.connection.base.Types.ObjectId(v),
    at = new Date();
  const original = declaredThirdSequenceEventSchema.parse(
      validationValue(await models.Event.collection.findOne({ eventId: first.eventId })),
    ),
    events = [original];
  const rows: {
    events: Record<string, unknown>[];
    trades: Record<string, unknown>[];
    audits: Record<string, unknown>[];
    receipts: Record<string, unknown>[];
  } = { events: [], trades: [], audits: [], receipts: [] };
  async function bson(m: PortfolioModel, value: unknown, id?: string) {
    const doc = new m({ ...(value as object), ...(id ? { _id: oid(id) } : {}) });
    await doc.validate();
    return { ...doc.toObject({ transform: false }), createdAt: at, updatedAt: at } as Record<
      string,
      unknown
    >;
  }
  let current = first;
  for (let i = 1; i < count; i++) {
    const key = randomUUID(),
      eventId = randomUUID(),
      auditId = randomUUID(),
      tradeId = new f.connection.base.Types.ObjectId().toHexString();
    const source = {
      ...first.trade.source,
      quantity: '1',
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
        streamRevision: current.stream.streamRevision,
        financialCommandRevision: current.stream.financialCommandRevision,
        allocationRevision: current.stream.allocationRevision,
        positionRevision: i,
        targetRevision: i,
      },
      execution: source,
    });
    const command = {
      eventId,
      tradeId,
      request,
      recordedAt: at.toISOString(),
      financialCommandRevision: current.stream.financialCommandRevision + 1,
    };
    const keyHash = marketFingerprint({ key }),
      intentHash = marketFingerprint({ operation: 'RECORD_DECLARED_PURCHASE', intent: request });
    const parent = { ...first.portfolio, mutationFence: first.portfolio.mutationFence + i };
    const stream = allocationTargetRecordSchema.parse({
      ...current.stream,
      streamRevision: current.stream.streamRevision + 1,
      allocationRevision: current.stream.allocationRevision + 1,
      financialCommandRevision: current.stream.financialCommandRevision + 1,
    });
    const event = declaredThirdSequenceEventSchema.parse({
      ...original,
      eventId,
      keyHash,
      intentHash,
      command,
      origin: null,
      positionRevision: i + 1,
      targetRevision: i + 1,
      financialCommandRevision: stream.financialCommandRevision,
      streamRevision: stream.streamRevision,
      mutationFence: parent.mutationFence,
    });
    events.push(event);
    const quantity = String(i + 2),
      notional = String(BigInt(quantity) * 100n);
    const position = declaredThirdSequencePositionRecordSchema.parse({
      ...first.position,
      positionRevision: i + 1,
      targetRevision: i + 1,
      financialCommandRevision: stream.financialCommandRevision,
      purchasedQuantity: quantity,
      openQuantity: quantity,
      purchaseNotional: {
        value: { numerator: notional, denominator: '1' },
        exactDecimal: notional,
      },
      lastExecutionAt: source.executedAt,
      lastRecordedAt: at.toISOString(),
      lastFinancialEventId: eventId,
      originalEvidenceHash: marketFingerprint(events),
    });
    const trade = declaredThirdSequenceTradeRecordSchema.parse({
      ...first.trade,
      tradeId,
      executionRecordId: source.executionRecordId,
      clientRequestId: key,
      quantity: '1',
      executedAt: source.executedAt,
      originalTimestampText: source.executedAt,
      source: request.execution,
      originalEvidenceHash: marketFingerprint(request.execution),
      latestAuditEventId: auditId,
    });
    const audit = declaredThirdSequenceAuditSchema.parse({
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
    current = declaredThirdSequenceResultSchema.parse({
      operation: 'RECORD_DECLARED_PURCHASE',
      eventId,
      portfolio: parent,
      stream,
      trade,
      position,
    });
    const receipt = declaredThirdSequenceReceiptSchema.parse({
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
    rows.events.push(await bson(models.Event, event));
    rows.trades.push(await bson(models.Trade, trade, tradeId));
    rows.audits.push(await bson(models.TradeAudit, audit));
    rows.receipts.push(await bson(models.Receipt, receipt));
  }
  async function update(m: PortfolioModel, value: unknown) {
    const v = await bson(m, value);
    delete v._id;
    delete v.createdAt;
    return v;
  }
  const position = await update(models.Position, current.position),
    stream = await update(f.privateModels.Allocation, current.stream),
    parent = await update(f.privateModels.Portfolio, current.portfolio);
  f.assertOwned();
  await marketTransaction(f.connection, async (session) => {
    await models.Event.collection.insertMany(rows.events, { session });
    await models.Trade.collection.insertMany(rows.trades, { session });
    await models.TradeAudit.collection.insertMany(rows.audits, { session });
    await models.Receipt.collection.insertMany(rows.receipts, { session });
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

export function thirdSaleInput(result: unknown): ReturnType<typeof canonicalSale> {
  const r = declaredThirdSequenceResultSchema.parse(result);
  return {
    portfolioId: r.portfolio.portfolioId,
    stockId: r.trade.stockId,
    positionId: r.position.positionId,
    closureDeclaration: 'ALREADY_EXECUTED_FULL_SALE' as const,
    expectedRevisions: {
      portfolioVersion: r.portfolio.version,
      streamRevision: r.stream.streamRevision,
      financialCommandRevision: r.stream.financialCommandRevision,
      allocationRevision: r.stream.allocationRevision,
      positionRevision: r.position.positionRevision,
      targetRevision: r.position.targetRevision,
    },
    execution: {
      ...r.trade.source,
      executionRecordId: randomUUID(),
      executedAt: new Date(Date.parse(r.position.lastExecutionAt) + 60_000).toISOString(),
      executionPrice: '106.318',
      quantity: r.position.openQuantity,
      unitDeclaration: {
        compatibility: 'DECLARED_COMPATIBLE' as const,
        explanation: 'Fresh artificial compatible closure units',
      },
      charges: {
        completeness: 'FINAL' as const,
        amount: '0',
        evidenceReference: 'Artificial actual zero',
      },
    },
  };
}
