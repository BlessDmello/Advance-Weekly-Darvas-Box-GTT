import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  marketFingerprint,
  createMarketModels,
  stockReferenceFingerprint,
  inspectPortfolioStorage,
  preparePortfolioStorage,
} from '@darvas/database';
import {
  declaredThirdSequenceClosureResultSchema,
  declaredThirdSequenceResultSchema,
  stockRecordSchema,
} from '@darvas/contracts';
import { validationValue } from '../../packages/database/src/models/market-options.js';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import {
  thirdFixture,
  thirdAdditionalInput,
  thirdSaleInput,
} from '../support/declared-third-sequence-fixtures.js';
import { purchasePolicy } from '../support/declared-purchase-fixtures.js';
import { portfolioValidator } from '../../packages/database/src/portfolio-models.js';
it('retains CLOSED_AWAITING_CHARGES without calculating net even after complete closed reads', async () => {
  const x = await thirdFixture(f);
  x.input.execution.charges = { completeness: 'INCOMPLETE', amount: null, evidenceReference: null };
  const first = await f.repository.recordPurchase(x.token, randomUUID(), x.input, purchasePolicy());
  const input = thirdSaleInput(first);
  input.execution.charges = { completeness: 'INCOMPLETE', amount: '0', evidenceReference: null };
  const closed = await f.repository.recordSale(x.token, randomUUID(), input, purchasePolicy());
  expect(closed.position.accounting).toMatchObject({
    phase: 'CLOSED_AWAITING_CHARGES',
    executionCount: 2,
    incompleteChargeCount: 2,
    finalChargeCount: 0,
    capitalApplied: false,
    netGainAvailability: 'NOT_CALCULATED',
  });
  expect(
    (await f.repository.positions(x.token, x.portfolioId)).find((v) => v.record.sequenceNo === 3)!
      .record.status,
  ).toBe('CLOSED');
  expect((await f.repository.trade(x.token, closed.trade.tradeId)).side).toBe('SELL');
});
it.each([
  'origin',
  'target',
  'event-revision',
  'event-intent',
  'receipt-result',
  'receipt-intent',
  'audit-time',
] as const)('rejects contradictory closure %s without repair', async (mode) => {
  const x = await setup(),
    key = randomUUID(),
    r = await sell(x, key),
    scope = { positionId: new f.connection.base.Types.ObjectId(r.position.positionId) };
  if (mode === 'origin')
    await f.privateModels.Position.collection.updateOne(
      scope,
      { $set: { originHash: 'f'.repeat(64) } },
      { bypassDocumentValidation: true },
    );
  if (mode === 'target')
    await f.privateModels.Position.collection.updateOne(
      scope,
      { $set: { 'targetPrice.value.numerator': '999' } },
      { bypassDocumentValidation: true },
    );
  if (mode === 'event-revision')
    await f.privateModels.Event.collection.updateOne(
      { eventId: r.eventId },
      { $set: { streamRevision: 9999 } },
      { bypassDocumentValidation: true },
    );
  if (mode === 'event-intent')
    await f.privateModels.Event.collection.updateOne(
      { eventId: r.eventId },
      { $set: { intentHash: 'f'.repeat(64) } },
      { bypassDocumentValidation: true },
    );
  if (mode === 'receipt-result')
    await f.privateModels.Receipt.collection.updateOne(
      { auditEventId: r.eventId },
      { $set: { 'result.stream.currentTargetPaise': '99999' } },
      { bypassDocumentValidation: true },
    );
  if (mode === 'receipt-intent')
    await f.privateModels.Receipt.collection.updateOne(
      { auditEventId: r.eventId },
      { $set: { intentHash: 'f'.repeat(64) } },
      { bypassDocumentValidation: true },
    );
  if (mode === 'audit-time')
    await f.privateModels.TradeAudit.collection.updateOne(
      { ...scope, tradeId: new f.connection.base.Types.ObjectId(r.trade.tradeId) },
      { $set: { recordedAt: new Date(0) } },
      { bypassDocumentValidation: true },
    );
  const before = await snapshot();
  await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toBeDefined();
  await expect(sell(x, key)).rejects.toBeDefined();
  expect(await snapshot()).toBe(before);
});
it('rejects orphan closure evidence against an OPEN third projection', async () => {
  const x = await setup(),
    scope = { positionId: new f.connection.base.Types.ObjectId(x.last.position.positionId) };
  const original = await f.privateModels.Position.collection.findOne(scope);
  await sell(x);
  await f.privateModels.Position.collection.replaceOne(scope, original!);
  await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toBeDefined();
});
it('native constraints reject duplicate sale, closure event and receipt', async () => {
  const x = await setup(),
    r = await sell(x);
  for (const [m, query] of [
    [f.privateModels.Trade, { tradeId: new f.connection.base.Types.ObjectId(r.trade.tradeId) }],
    [f.privateModels.Event, { eventId: r.eventId }],
    [f.privateModels.Receipt, { auditEventId: r.eventId }],
  ] as const) {
    const raw = await m.collection.findOne(query);
    expect(raw).not.toBeNull();
    await expect(
      m.collection.insertOne({ ...raw!, _id: new f.connection.base.Types.ObjectId() }),
    ).rejects.toMatchObject({ code: 11000 });
  }
});
it('supports closed accounting while retaining capital and fourth-advancement boundaries', async () => {
  const x = await setup(),
    r = await sell(x),
    before = await snapshot();
  expect(
    (await f.repository.accounting(x.token, x.portfolioId, r.position.positionId)).accounting
      .capitalApplied,
  ).toBe(false);
  expect(
    (await f.repository.accountingAudit(x.token, x.portfolioId, r.position.positionId)).rows,
  ).toHaveLength(0);
  await expect(
    f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      r.position.positionId,
      randomUUID(),
      {
        ...x.successorCapitalInput,
        expectedRevisions: {
          portfolioVersion: r.portfolio.version,
          streamRevision: r.stream.streamRevision,
          allocationRevision: r.stream.allocationRevision,
          financialCommandRevision: r.stream.financialCommandRevision,
          positionRevision: r.position.positionRevision,
          targetRevision: r.position.targetRevision,
        },
      },
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'SEQUENCE_NOT_SUPPORTED' });
  await expect(
    f.repository.amendCharges(x.token, r.trade.tradeId, randomUUID(), {
      reason: 'Artificial excluded charge change',
      charges: { completeness: 'FINAL', amount: '1', evidenceReference: 'Artificial' },
      expectedTradeRevision: 1,
      expectedChargeRevision: 1,
      expectedAccountingRevision: 0,
      expectedRevisions: x.saleInput.expectedRevisions,
    }),
  ).rejects.toBeDefined();
  await expect(
    f.repository.advanceSequence(
      x.token,
      x.portfolioId,
      x.stockId,
      randomUUID(),
      { ...x.thirdAdvanceInput, expectedSequenceNo: 3 },
      purchasePolicy(),
    ),
  ).rejects.toBeDefined();
  expect(await snapshot()).toBe(before);
});
let f: Awaited<ReturnType<typeof startPortfolioFixture>>;
beforeAll(async () => {
  f = await startPortfolioFixture();
});
beforeEach(async () => {
  await f.reset();
  await createMarketModels(f.connection).Stock.collection.updateMany(
    {},
    { $set: { status: 'ACTIVE' } },
  );
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await f?.close();
});
async function setup(actor = 0, additional = false) {
  const x = await thirdFixture(f, actor),
    buyKey = randomUUID();
  const first = declaredThirdSequenceResultSchema.parse(
    await f.repository.recordPurchase(x.token, buyKey, x.input, purchasePolicy()),
  );
  const additionalKey = randomUUID(),
    additionalInput = thirdAdditionalInput(first);
  const last = additional
    ? declaredThirdSequenceResultSchema.parse(
        await f.repository.recordPurchase(
          x.token,
          additionalKey,
          additionalInput,
          purchasePolicy(),
        ),
      )
    : first;
  return {
    ...x,
    buyKey,
    first,
    last,
    additionalKey,
    additionalInput,
    saleInput: thirdSaleInput(last),
  };
}
type X = Awaited<ReturnType<typeof setup>>;
const sell = (x: X, key = randomUUID(), input = x.saleInput, token = x.token) =>
  f.repository.recordSale(token, key, input, purchasePolicy());
const snapshot = async () =>
  marketFingerprint(
    await Promise.all(
      Object.values(f.privateModels).map((m) => m.collection.find({}).sort({ _id: 1 }).toArray()),
    ),
  );
it.each([0, 1])(
  'closes third position for owner role %s without capital or trigger mutation',
  async (actor) => {
    const x = await setup(actor),
      beforeTrigger = await f.privateModels.Trigger.collection.findOne({});
    x.saleInput.execution.executionPrice = '95.506';
    const r = declaredThirdSequenceClosureResultSchema.parse(await sell(x));
    expect(r.position).toMatchObject({
      sequenceNo: 3,
      status: 'CLOSED',
      openQuantity: '0',
      purchasedQuantity: '2',
      positionRevision: 2,
      targetRevision: 1,
      targetPrice: { exactDecimal: '95.506' },
      origin: x.first.position.origin,
      accounting: {
        capitalApplied: false,
        netGainAvailability: 'NOT_CALCULATED',
        executionCount: 2,
      },
      assurance: {
        evidenceKind: 'USER_DECLARED',
        brokerVerification: 'UNVERIFIED',
        strategyCompliance: 'UNASSESSED',
        actionable: false,
        screeningReady: false,
      },
    });
    expect(r.stream.currentTargetPaise).toBe(x.first.stream.currentTargetPaise);
    expect(r.stream.initialTargetPaise).toBe(x.first.stream.initialTargetPaise);
    expect(r.stream.currentPositionId).toBe(r.position.positionId);
    expect(r.stream.sequenceNo).toBe(3);
    expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
    expect(await f.privateModels.Trigger.collection.findOne({})).toEqual(beforeTrigger);
    expect((await f.repository.trade(x.token, r.trade.tradeId)).side).toBe('SELL');
    expect(await f.repository.tradeAudit(x.token, r.trade.tradeId)).toHaveLength(1);
    expect(
      (await f.repository.positions(x.token, x.portfolioId)).map((v) => v.record.status),
    ).toEqual(['CLOSED', 'CLOSED', 'CLOSED']);
  },
);
it('replays historical purchases and both advancements after closure and rename with no writes', async () => {
  const x = await setup(0, true),
    key = randomUUID(),
    closed = await sell(x, key);
  await f.repository.renamePortfolio(x.token, randomUUID(), {
    portfolioId: x.portfolioId,
    expectedPortfolioVersion: 1,
    name: 'Artificial later metadata',
  });
  const before = await snapshot();
  expect(await sell(x, key)).toEqual(closed);
  expect(await f.repository.recordPurchase(x.token, x.buyKey, x.input, purchasePolicy())).toEqual(
    x.first,
  );
  expect(
    await f.repository.recordPurchase(
      x.token,
      x.additionalKey,
      x.additionalInput,
      purchasePolicy(),
    ),
  ).toEqual(x.last);
  expect(
    await f.repository.advanceSequence(
      x.token,
      x.portfolioId,
      x.stockId,
      x.thirdAdvanceKey,
      x.thirdAdvanceInput,
      purchasePolicy(),
    ),
  ).toEqual(x.thirdAdvance);
  expect(
    await f.repository.advanceSequence(
      x.token,
      x.portfolioId,
      x.stockId,
      x.advanceKey,
      x.advancementInput,
      purchasePolicy(),
    ),
  ).toEqual(x.advanced);
  expect(
    await f.repository.amendCharges(
      x.token,
      x.predecessorClosed.trade.tradeId,
      x.amendmentKey,
      x.amendmentRequest,
    ),
  ).toEqual(x.amendment);
  // Reconstruct both older accounting chains after third closure.
  const rows = await f.repository.positions(x.token, x.portfolioId);
  for (const row of rows.filter((v) => v.record.sequenceNo !== 3))
    expect(
      (await f.repository.accounting(x.token, x.portfolioId, row.record.positionId)).accounting
        .capitalApplied,
    ).toBe(true);
  expect(await snapshot()).toBe(before);
});
it.each([
  ['below', 'SALE_BELOW_TARGET'],
  ['partial', 'PARTIAL_SALE_NOT_SUPPORTED'],
  ['excess', 'SALE_QUANTITY_MISMATCH'],
  ['units', 'UNIT_COMPATIBILITY_UNKNOWN'],
  ['same-time', 'EXECUTION_ORDER_UNKNOWN'],
  ['future', 'FUTURE_EXECUTION'],
] as const)('rejects %s without writes', async (kind, code) => {
  const x = await setup(),
    input = structuredClone(x.saleInput);
  if (kind === 'below') input.execution.executionPrice = '95.505999999';
  if (kind === 'partial') input.execution.quantity = '1';
  if (kind === 'excess') input.execution.quantity = '3';
  if (kind === 'units')
    (input.execution.unitDeclaration as { compatibility: string }).compatibility = 'UNKNOWN';
  if (kind === 'same-time') input.execution.executedAt = x.last.position.lastExecutionAt;
  if (kind === 'future') input.execution.executedAt = '2099-01-01T10:00:00Z';
  const before = await snapshot();
  await expect(sell(x, randomUUID(), input)).rejects.toMatchObject({ code });
  expect(await snapshot()).toBe(before);
});
it.each([
  'portfolioVersion',
  'streamRevision',
  'financialCommandRevision',
  'allocationRevision',
  'positionRevision',
  'targetRevision',
] as const)('fences stale %s without writes', async (field) => {
  const x = await setup();
  x.saleInput.expectedRevisions[field]++;
  const before = await snapshot();
  await expect(sell(x)).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  expect(await snapshot()).toBe(before);
});
it('serializes concurrent identical sales and rejects competing new keys', async () => {
  const x = await setup(),
    key = randomUUID();
  const [a, b] = await Promise.all([sell(x, key), sell(x, key)]);
  expect(b).toEqual(a);
  const before = await snapshot();
  await expect(sell(x)).rejects.toMatchObject({ code: 'POSITION_CLOSED' });
  expect(await snapshot()).toBe(before);
  expect(
    await f.privateModels.Trade.collection.countDocuments({
      positionId: new f.connection.base.Types.ObjectId(a.position.positionId),
      side: 'SELL',
    }),
  ).toBe(1);
  expect(
    await f.privateModels.Event.collection.countDocuments({
      positionId: new f.connection.base.Types.ObjectId(a.position.positionId),
      operation: 'RECORD_DECLARED_FULL_SALE',
    }),
  ).toBe(1);
  expect(
    await f.privateModels.TradeAudit.collection.countDocuments({
      tradeId: new f.connection.base.Types.ObjectId(a.trade.tradeId),
      action: 'CREATED',
    }),
  ).toBe(1);
  expect(
    await f.privateModels.Receipt.collection.countDocuments({
      'result.position.positionId': new f.connection.base.Types.ObjectId(a.position.positionId),
      operation: 'RECORD_DECLARED_FULL_SALE',
    }),
  ).toBe(1);
});
it('commits only one of competing full-sale commands', async () => {
  const x = await setup();
  const results = await Promise.allSettled([sell(x), sell(x)]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
});
it.each([true, false])(
  'resolves uncertain commit committed=%s without blind mutation replay',
  async (committed) => {
    const x = await setup(),
      key = randomUUID(),
      original = f.connection.startSession.bind(f.connection),
      before = await snapshot();
    vi.spyOn(f.connection, 'startSession').mockImplementationOnce(async (...args) => {
      const session = await original(...args),
        commit = session.commitTransaction.bind(session);
      let done = false;
      session.commitTransaction = async () => {
        if (committed && !done) {
          await commit();
          done = true;
        }
        throw Object.assign(new Error('Artificial lost acknowledgement'), {
          hasErrorLabel: (label: string) => label === 'UnknownTransactionCommitResult',
        });
      };
      return session;
    });
    if (committed) {
      const r = await sell(x, key);
      vi.restoreAllMocks();
      expect(await sell(x, key)).toEqual(r);
    } else {
      await expect(sell(x, key)).rejects.toMatchObject({ code: 'COMMAND_OUTCOME_UNCERTAIN' });
      vi.restoreAllMocks();
      expect(await snapshot()).toBe(before);
    }
  },
);
it('rolls back every sale write if receipt insertion fails', async () => {
  const x = await setup(),
    before = await snapshot();
  vi.spyOn(f.privateModels.Receipt.collection, 'insertOne').mockRejectedValue(
    new Error('Artificial insertion failure'),
  );
  await expect(sell(x)).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
  vi.restoreAllMocks();
  expect(await snapshot()).toBe(before);
});
it.each([1, 2])('denies foreign actor %s including Admin', async (actor) => {
  const x = await setup(0);
  await expect(
    sell(x, randomUUID(), x.saleInput, f.actors[actor]!.tokenHash),
  ).rejects.toMatchObject({ code: 'NOT_FOUND' });
});
it('requires active approved stock for new sale but preserves old receipts after inactivation', async () => {
  const x = await setup(),
    key = randomUUID(),
    r = await sell(x, key);
  await createMarketModels(f.connection).Stock.collection.updateOne(
    { _id: new f.connection.base.Types.ObjectId(x.stockId) },
    { $set: { status: 'INACTIVE' } },
  );
  expect(await sell(x, key)).toEqual(r);
});
it.each(['event', 'sale', 'audit', 'receipt', 'position'] as const)(
  'fails closed for missing %s after closure',
  async (kind) => {
    const x = await setup(),
      key = randomUUID(),
      r = await sell(x, key),
      oid = new f.connection.base.Types.ObjectId(r.position.positionId);
    if (kind === 'event') await f.privateModels.Event.collection.deleteOne({ eventId: r.eventId });
    if (kind === 'sale')
      await f.privateModels.Trade.collection.deleteOne({
        tradeId: new f.connection.base.Types.ObjectId(r.trade.tradeId),
      });
    if (kind === 'audit')
      await f.privateModels.TradeAudit.collection.deleteOne({
        tradeId: new f.connection.base.Types.ObjectId(r.trade.tradeId),
      });
    if (kind === 'receipt')
      await f.privateModels.Receipt.collection.deleteOne({ auditEventId: r.eventId });
    if (kind === 'position')
      await f.privateModels.Position.collection.deleteOne({ positionId: oid });
    const before = await snapshot();
    await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toBeDefined();
    await expect(sell(x, key)).rejects.toBeDefined();
    expect(await snapshot()).toBe(before);
  },
);
it('rejects drift and requires explicit idempotent v13-to-v14 preparation without record rewriting', async () => {
  const x = await setup(),
    before = await snapshot();
  for (const k of ['Position', 'Trade', 'TradeAudit', 'Event', 'Receipt'] as const)
    await f.connection.db!.command({
      collMod: f.privateModels[k].collection.collectionName,
      validator: portfolioValidator(k, 'declared-v13'),
    });
  await f.privateModels.Trade.collection.dropIndex('private_third_sequence_full_sale');
  const report = await preparePortfolioStorage(f.connection);
  expect(report.ready).toBe(false);
  expect(report.upgrades.length).toBe(5);
  expect(report.missing).toContain('trades:private_third_sequence_full_sale');
  expect(await snapshot()).toBe(before);
  await expect(sell(x)).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
  expect((await preparePortfolioStorage(f.connection, true)).ready).toBe(true);
  expect((await preparePortfolioStorage(f.connection, true)).ready).toBe(true);
  expect(await snapshot()).toBe(before);
  await f.connection.db!.command({
    collMod: f.privateModels.Position.collection.collectionName,
    validator: { $expr: { $eq: [1, 1] } },
  });
  expect((await inspectPortfolioStorage(f.connection)).conflicts.length).toBeGreaterThan(0);
  await expect(preparePortfolioStorage(f.connection, true)).rejects.toMatchObject({
    code: 'PORTFOLIO_STORAGE_CONFLICT',
  });
  await f.connection.db!.command({
    collMod: f.privateModels.Position.collection.collectionName,
    validator: portfolioValidator('Position'),
  });
});
it.each(['inactive', 'unapproved', 'changed-approved-identity', 'duplicate-execution'] as const)(
  'rejects new sale with %s while preserving private data',
  async (mode) => {
    const x = await setup(),
      models = createMarketModels(f.connection),
      original = await models.Stock.collection.findOne({});
    if (!original) throw new Error('Missing artificial stock');
    const policy = purchasePolicy();
    try {
      if (mode === 'inactive')
        await models.Stock.collection.updateOne(
          { _id: original._id },
          { $set: { status: 'INACTIVE' } },
        );
      if (mode === 'unapproved') policy.stocks = [];
      if (mode === 'changed-approved-identity') {
        await models.Stock.collection.updateOne(
          { _id: original._id },
          { $set: { symbol: 'ARTIFICIALNEW' } },
        );
        const updated = await models.Stock.collection.findOne({ _id: original._id });
        policy.stocks[0]!.fingerprint = stockReferenceFingerprint(
          stockRecordSchema.parse(validationValue(updated)),
        );
      }
      if (mode === 'duplicate-execution')
        x.saleInput.execution.executionRecordId = x.first.trade.executionRecordId.toUpperCase();
      const before = await snapshot();
      await expect(
        f.repository.recordSale(x.token, randomUUID(), x.saleInput, policy),
      ).rejects.toMatchObject({
        code:
          mode === 'changed-approved-identity'
            ? 'REFERENCE_REVIEW_REQUIRED'
            : mode === 'duplicate-execution'
              ? 'DUPLICATE_EXECUTION'
              : 'STOCK_REFERENCE_UNAVAILABLE',
      });
      expect(await snapshot()).toBe(before);
    } finally {
      await models.Stock.collection.replaceOne({ _id: original._id }, original);
    }
  },
);
it('rejects reuse of the original sale UUID for a changed intent', async () => {
  const x = await setup(),
    key = randomUUID();
  await sell(x, key);
  const before = await snapshot(),
    changed = structuredClone(x.saleInput);
  changed.execution.executionPrice = '200.00';
  await expect(sell(x, key, changed)).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  expect(await snapshot()).toBe(before);
});
it('serializes an additional purchase against third closure without partial history', async () => {
  const x = await setup();
  const results = await Promise.allSettled([
    sell(x),
    f.repository.recordPurchase(
      x.token,
      randomUUID(),
      thirdAdditionalInput(x.first),
      purchasePolicy(),
    ),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(results.filter((r) => r.status === 'rejected')).toHaveLength(1);
  const rows = await f.repository.positions(x.token, x.portfolioId);
  expect(rows).toHaveLength(3);
  const third = rows.find((v) => v.record.sequenceNo === 3)!;
  expect(['OPEN', 'CLOSED']).toContain(third.record.status);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
});
