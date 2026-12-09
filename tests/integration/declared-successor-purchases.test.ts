import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  createMarketModels,
  stockReferenceFingerprint,
  marketFingerprint,
  preparePortfolioStorage,
  verifyPortfolioStorage,
} from '@darvas/database';
import { declaredSuccessorResultSchema, stockRecordSchema } from '@darvas/contracts';
import { createDeclaredSuccessorModels } from '../../packages/database/src/portfolio-record-schemas.js';
import { portfolioValidator } from '../../packages/database/src/portfolio-models.js';
import { recordInput } from '../../packages/database/src/models/market-options.js';
import { startPortfolioFixture, scopedPrivateRecords } from '../support/portfolio-fixtures.js';
import {
  successorFixture,
  successorAdditionalInput,
} from '../support/declared-successor-fixtures.js';
import { purchasePolicy } from '../support/declared-purchase-fixtures.js';
import { chargeRequest } from '../support/declared-accounting-fixtures.js';
let f: Awaited<ReturnType<typeof startPortfolioFixture>>;
beforeAll(async () => {
  f = await startPortfolioFixture();
});
beforeEach(async () => {
  await f.reset();
});
afterAll(async () => {
  await f?.close();
});
type Fixture = Awaited<ReturnType<typeof successorFixture>>;
const buy = (
  x: Fixture,
  key = randomUUID(),
  input = x.input,
  token = x.token,
  policy = purchasePolicy(),
) => f.repository.recordPurchase(token, key, input, policy);
const snapshot = async () =>
  marketFingerprint(
    await Promise.all(
      Object.values(f.privateModels).map((m) => m.collection.find({}).sort({ _id: 1 }).toArray()),
    ),
  );
it.each([
  ['0', '10400'],
  ['12', '10000'],
  ['13', '10000'],
])('opens sequence 2 from a complete outcome with fee %s', async (fee, target) => {
  const x = await successorFixture(f, 0, fee),
    beforeTrigger = await f.privateModels.Trigger.collection.findOne({});
  const r = declaredSuccessorResultSchema.parse(await buy(x));
  expect(r.position).toMatchObject({
    sequenceNo: 2,
    status: 'OPEN',
    positionRevision: 1,
    targetRevision: 1,
    financialCommandRevision: 6,
    origin: {
      priorPositionId: x.positionId,
      priorOutcomeId: x.applied.outcome.outcomeId,
      currentTargetPaise: target,
      initialTargetPaise: '10000',
    },
    purchaseNotional: { exactDecimal: '180.2' },
    averagePurchasePrice: { exactDecimal: '90.1' },
    targetPrice: { exactDecimal: '95.506' },
    assurance: {
      evidenceKind: 'USER_DECLARED',
      brokerVerification: 'UNVERIFIED',
      screeningReady: false,
      actionable: false,
    },
  });
  expect(r.position.positionId).not.toBe(x.positionId);
  expect(r.position.basis.unitScopeId).toBe(x.closed.position.basis.unitScopeId);
  expect(r.stream).toMatchObject({
    sequenceNo: 2,
    currentPositionId: r.position.positionId,
    initialTargetPaise: '10000',
    currentTargetPaise: target,
    streamRevision: 7,
    financialCommandRevision: 6,
    allocationRevision: 7,
  });
  expect(await f.privateModels.Trigger.collection.findOne({})).toEqual(beforeTrigger);
  expect(await f.privateModels.Position.countDocuments()).toBe(2);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(1);
  expect(Date.parse(x.input.execution.executedAt)).toBeLessThan(
    Date.parse(x.advanced.transition.recordedAt),
  );
});
it('adds purchases using only new costs and exact recurring target arithmetic', async () => {
  const x = await successorFixture(f),
    first = await buy(x),
    additional = successorAdditionalInput(first),
    r = declaredSuccessorResultSchema.parse(await buy(x, randomUUID(), additional));
  expect(r.position).toMatchObject({
    sequenceNo: 2,
    purchasedQuantity: '3',
    positionRevision: 2,
    targetRevision: 2,
    purchaseNotional: { value: { numerator: '581', denominator: '2' }, exactDecimal: '290.5' },
    averagePurchasePrice: { value: { numerator: '581', denominator: '6' }, exactDecimal: null },
    targetPrice: { value: { numerator: '30793', denominator: '300' }, exactDecimal: null },
  });
  expect(r.stream.currentTargetPaise).toBe('10400');
  const read = await f.repository.positions(x.token, x.portfolioId);
  expect(read).toHaveLength(2);
  expect(read.map((v) => v.record.sequenceNo).sort()).toEqual([1, 2]);
});
it('preserves all predecessor reads and original receipt responses after opening and adding purchases', async () => {
  const x = await successorFixture(f),
    key = randomUUID(),
    first = await buy(x, key),
    second = await buy(x, randomUUID(), successorAdditionalInput(first));
  const before = await snapshot();
  expect(
    await f.repository.recordPurchase(x.token, x.buyKey, x.purchaseInput, purchasePolicy()),
  ).toEqual(x.buy);
  expect(await f.repository.recordSale(x.token, x.saleKey, x.sale, purchasePolicy())).toEqual(
    x.closed,
  );
  expect(
    await f.repository.amendCharges(
      x.token,
      x.closed.trade.tradeId,
      x.amendmentKey,
      x.amendmentRequest,
    ),
  ).toEqual(x.amendment);
  expect(
    await f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      x.positionId,
      x.capitalKey,
      x.capitalInput,
      purchasePolicy(),
    ),
  ).toEqual(x.applied);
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
  expect(await buy(x, key)).toEqual(first);
  expect((await f.repository.capitalOutcome(x.token, x.portfolioId, x.positionId)).outcome).toEqual(
    x.applied.outcome,
  );
  expect(
    (await f.repository.accounting(x.token, x.portfolioId, x.positionId)).accounting.capitalApplied,
  ).toBe(true);
  expect(
    (await f.repository.accountingAudit(x.token, x.portfolioId, x.positionId)).initialAssessment
      .capitalApplied,
  ).toBe(false);
  expect(await f.repository.trades(x.token, x.portfolioId)).toHaveLength(4);
  expect(await f.repository.tradeAudit(x.token, second.trade.tradeId)).toHaveLength(1);
  expect(await snapshot()).toBe(before);
});
it.each([
  'portfolioVersion',
  'streamRevision',
  'financialCommandRevision',
  'allocationRevision',
  'positionRevision',
  'targetRevision',
] as const)('rejects stale %s', async (field) => {
  const x = await successorFixture(f),
    input = structuredClone(x.input),
    before = await snapshot();
  input.expectedRevisions[field]++;
  // Zero local revisions are a request-shape invariant, all other stale counters are conflicts.
  await expect(buy(x, randomUUID(), input)).rejects.toThrow();
  expect(await snapshot()).toBe(before);
});
it.each(['2026-01-07T10:00:00+05:30', '2026-01-07T04:30:00Z', '2026-01-06T10:00:00+05:30'])(
  'denies equal or earlier sale chronology %s',
  async (at) => {
    const x = await successorFixture(f),
      input = structuredClone(x.input),
      before = await snapshot();
    input.execution.executedAt = at;
    await expect(buy(x, randomUUID(), input)).rejects.toMatchObject({
      code: 'EXECUTION_ORDER_UNKNOWN',
    });
    expect(await snapshot()).toBe(before);
  },
);
it('denies future execution and UNKNOWN units without writes', async () => {
  const x = await successorFixture(f),
    input = structuredClone(x.input),
    before = await snapshot();
  input.execution.executedAt = '2099-01-08T10:00:00+05:30';
  await expect(buy(x, randomUUID(), input)).rejects.toMatchObject({ code: 'FUTURE_EXECUTION' });
  input.execution.executedAt = x.input.execution.executedAt;
  input.execution.unitDeclaration.compatibility = 'UNKNOWN';
  await expect(buy(x, randomUUID(), input)).rejects.toMatchObject({
    code: 'UNIT_COMPATIBILITY_UNKNOWN',
  });
  expect(await snapshot()).toBe(before);
});
it.each(['buy', 'sale'])(
  'rejects reused predecessor %s execution UUID, including case aliases',
  async (side) => {
    const x = await successorFixture(f),
      input = structuredClone(x.input),
      before = await snapshot();
    input.execution.executionRecordId = (
      side === 'buy' ? x.buy.trade.executionRecordId : x.closed.trade.executionRecordId
    ).toUpperCase();
    await expect(buy(x, randomUUID(), input)).rejects.toMatchObject({
      code: 'DUPLICATE_EXECUTION',
    });
    expect(await snapshot()).toBe(before);
  },
);
it('replays before stale state and denies changed intent or reuse of the closed position ID', async () => {
  const x = await successorFixture(f),
    key = randomUUID(),
    first = await buy(x, key);
  await buy(x, randomUUID(), successorAdditionalInput(first));
  await f.repository.renamePortfolio(x.token, randomUUID(), {
    portfolioId: x.portfolioId,
    expectedPortfolioVersion: 1,
    name: 'Later metadata',
  });
  expect(await buy(x, key)).toEqual(first);
  await expect(
    buy(x, key, { ...x.input, execution: { ...x.input.execution, executionPrice: '91' } }),
  ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  await expect(
    buy(x, randomUUID(), {
      ...x.input,
      positionId: x.positionId,
      expectedRevisions: { ...x.input.expectedRevisions, positionRevision: 1, targetRevision: 1 },
    }),
  ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
});
it('serializes same-key and competing first purchases', async () => {
  const x = await successorFixture(f),
    key = randomUUID(),
    r = await Promise.all([buy(x, key), buy(x, key)]);
  expect(r[0]).toEqual(r[1]);
  expect(await f.privateModels.Position.countDocuments({ sequenceNo: 2 })).toBe(1);
});
it('allows exactly one competing new-key first purchase', async () => {
  const x = await successorFixture(f),
    other = structuredClone(x.input);
  other.execution.executionRecordId = randomUUID();
  const r = await Promise.allSettled([buy(x), buy(x, randomUUID(), other)]);
  expect(r.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
  expect(await f.privateModels.Position.countDocuments({ sequenceNo: 2 })).toBe(1);
});
it('fences concurrent additional purchases', async () => {
  const x = await successorFixture(f),
    first = await buy(x),
    a = successorAdditionalInput(first),
    b = structuredClone(a);
  b.execution.executionRecordId = randomUUID();
  const r = await Promise.allSettled([buy(x, randomUUID(), a), buy(x, randomUUID(), b)]);
  expect(r.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
  expect(await f.privateModels.Trade.countDocuments()).toBe(4);
});
it.each([0, 2])('denies foreign Admin %s before private reads or mutation', async (actor) => {
  const x = await successorFixture(f, 1),
    before = await snapshot();
  await expect(buy(x, randomUUID(), x.input, f.actors[actor]!.tokenHash)).rejects.toMatchObject({
    code: 'NOT_FOUND',
  });
  expect(await snapshot()).toBe(before);
});
it.each([true, false])(
  'recovers unknown commit committed=%s without replaying a mutation',
  async (committed) => {
    const x = await successorFixture(f),
      key = randomUUID(),
      before = await snapshot(),
      start = f.connection.startSession.bind(f.connection);
    const spy = vi.spyOn(f.connection, 'startSession').mockImplementationOnce(async (...args) => {
      const s = await start(...args),
        commit = s.commitTransaction.bind(s);
      let done = false;
      s.commitTransaction = async () => {
        if (committed && !done) {
          await commit();
          done = true;
        }
        throw Object.assign(new Error('Synthetic lost acknowledgement'), {
          hasErrorLabel: (l: string) => l === 'UnknownTransactionCommitResult',
        });
      };
      return s;
    });
    try {
      if (committed) {
        const r = await buy(x, key);
        expect(await buy(x, key)).toEqual(r);
      } else {
        await expect(buy(x, key)).rejects.toMatchObject({ code: 'COMMAND_OUTCOME_UNCERTAIN' });
        expect(await snapshot()).toBe(before);
      }
    } finally {
      spy.mockRestore();
    }
  },
);
it('rolls back trade/position/control changes when receipt insertion fails', async () => {
  const x = await successorFixture(f),
    before = await snapshot(),
    models = createDeclaredSuccessorModels(f.connection),
    spy = vi
      .spyOn(models.Receipt.collection, 'insertOne')
      .mockRejectedValueOnce(new Error('Artificial failed receipt'));
  try {
    await expect(buy(x)).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
  } finally {
    spy.mockRestore();
  }
  expect(await snapshot()).toBe(before);
});
it.each(['outcome', 'advancement', 'receipt', 'predecessor-trade', 'predecessor-audit'])(
  'refuses corrupt or missing predecessor %s',
  async (mode) => {
    const x = await successorFixture(f);
    f.assertOwned();
    if (mode === 'outcome')
      await f.privateModels.CapitalLedger.collection.updateOne(
        {},
        { $set: { 'outcome.reason': 'Unaudited replacement' } },
      );
    if (mode === 'advancement')
      await f.privateModels.Event.collection.deleteOne({ operation: 'ADVANCE_DECLARED_SEQUENCE' });
    if (mode === 'receipt')
      await f.privateModels.Receipt.collection.deleteOne({
        operation: 'ADVANCE_DECLARED_SEQUENCE',
      });
    if (mode === 'predecessor-trade')
      await f.privateModels.Trade.collection.deleteOne({
        tradeId: new f.connection.base.Types.ObjectId(x.buy.trade.tradeId),
      });
    if (mode === 'predecessor-audit')
      await f.privateModels.TradeAudit.collection.deleteOne({
        tradeId: new f.connection.base.Types.ObjectId(x.buy.trade.tradeId),
        action: 'CREATED',
      });
    const before = await snapshot();
    await expect(buy(x)).rejects.toThrow();
    expect(await snapshot()).toBe(before);
  },
);
it.each(['origin', 'event', 'trade', 'audit', 'control', 'receipt-position'])(
  'fails successor reads or replay closed for corrupt %s',
  async (mode) => {
    const x = await successorFixture(f),
      key = randomUUID(),
      r = declaredSuccessorResultSchema.parse(await buy(x, key));
    f.assertOwned();
    const pos = new f.connection.base.Types.ObjectId(r.position.positionId);
    if (mode === 'origin')
      await f.privateModels.Position.collection.updateOne(
        { positionId: pos },
        { $set: { 'origin.currentTargetPaise': '99999' } },
      );
    if (mode === 'event')
      await f.privateModels.Event.collection.updateOne(
        { positionId: pos, operation: 'RECORD_DECLARED_PURCHASE' },
        { $set: { intentHash: 'e'.repeat(64) } },
      );
    if (mode === 'trade') await f.privateModels.Trade.collection.deleteOne({ positionId: pos });
    if (mode === 'audit')
      await f.privateModels.TradeAudit.collection.deleteOne({ positionId: pos });
    if (mode === 'control')
      await f.privateModels.Allocation.collection.updateOne(
        {},
        { $set: { currentTargetPaise: '99999' } },
      );
    if (mode === 'receipt-position')
      await f.privateModels.Receipt.collection.updateOne(
        { keyHash: marketFingerprint({ key }) },
        { $set: { 'result.position.lastRecordedAt': new Date('2099-01-01T00:00:00.000Z') } },
      );
    if (mode !== 'receipt-position')
      await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toThrow();
    await expect(buy(x, key)).rejects.toThrow();
  },
);
it('requires current approved stock identity and retains historical reads after a reference change', async () => {
  const x = await successorFixture(f),
    stocks = createMarketModels(f.connection).Stock,
    doc = (await stocks.findById(x.stockId))!,
    original = stockRecordSchema.parse(recordInput(doc));
  f.assertOwned();
  try {
    await stocks.collection.updateOne({ _id: doc._id }, { $set: { status: 'INACTIVE' } });
    await expect(buy(x)).rejects.toMatchObject({ code: 'STOCK_REFERENCE_UNAVAILABLE' });
    await stocks.collection.updateOne(
      { _id: doc._id },
      { $set: { status: 'ACTIVE', symbol: 'ARTIFICIAL2' } },
    );
    const changed = stockRecordSchema.parse(recordInput((await stocks.findById(x.stockId))!)),
      policy = purchasePolicy();
    policy.stocks[0]!.fingerprint = stockReferenceFingerprint(changed);
    await expect(buy(x, randomUUID(), x.input, x.token, policy)).rejects.toMatchObject({
      code: 'REFERENCE_REVIEW_REQUIRED',
    });
    await stocks.collection.updateOne({ _id: doc._id }, { $set: { symbol: original.symbol } });
    const key = randomUUID(),
      r = await buy(x, key);
    await stocks.collection.updateOne({ _id: doc._id }, { $set: { status: 'INACTIVE' } });
    expect(await buy(x, key)).toEqual(r);
    expect(await f.repository.positions(x.token, x.portfolioId)).toHaveLength(2);
  } finally {
    await stocks.collection.updateOne(
      { _id: doc._id },
      { $set: { status: 'ACTIVE', symbol: original.symbol } },
    );
  }
});
it('rejects a stale successor sale and retains later-operation denials', async () => {
  const x = await successorFixture(f),
    r = declaredSuccessorResultSchema.parse(await buy(x)),
    before = await snapshot();
  await expect(
    f.repository.recordSale(
      x.token,
      randomUUID(),
      {
        ...x.sale,
        positionId: r.position.positionId,
        expectedRevisions: { ...x.input.expectedRevisions, positionRevision: 1, targetRevision: 1 },
      },
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  await expect(
    f.repository.amendCharges(
      x.token,
      r.trade.tradeId,
      randomUUID(),
      chargeRequest(x.closed, r.trade.tradeId, '1'),
    ),
  ).rejects.toMatchObject({ code: 'POSITION_NOT_CLOSED' });
  await expect(
    f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      r.position.positionId,
      randomUUID(),
      x.capitalInput,
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'POSITION_NOT_CLOSED' });
  await expect(
    f.repository.advanceSequence(
      x.token,
      x.portfolioId,
      x.stockId,
      randomUUID(),
      x.advancementInput,
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'SEQUENCE_ALREADY_ADVANCED' });
  expect(await snapshot()).toBe(before);
});
it('blocks active reconciliation and does not run it', async () => {
  const x = await successorFixture(f),
    a = f.actors[0]!,
    v = scopedPrivateRecords({
      ownerId: a.ownerId,
      familyId: a.familyId,
      portfolioId: x.portfolioId,
    }).Reconciliation;
  const doc = new f.privateModels.Reconciliation(v);
  await doc.validate();
  f.assertOwned();
  await f.privateModels.Reconciliation.collection.insertOne({
    ...doc.toObject({ transform: false }),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const before = await snapshot();
  await expect(buy(x)).rejects.toMatchObject({ code: 'RECONCILIATION_REQUIRED' });
  expect(await snapshot()).toBe(before);
});
it('requires explicit known v7 preparation without rewriting records', async () => {
  const x = await successorFixture(f),
    before = await snapshot();
  f.assertOwned();
  for (const k of ['Position', 'Trade', 'TradeAudit', 'Event', 'Receipt'] as const)
    await f.connection.db!.command({
      collMod: f.privateModels[k].collection.collectionName,
      validator: portfolioValidator(k, 'declared-v7'),
    });
  await f.privateModels.Event.collection.dropIndex('private_successor_origin');
  try {
    const r = await preparePortfolioStorage(f.connection);
    expect(r.apply).toBe(false);
    expect(r.upgrades).toHaveLength(5);
    expect(r.missing).toContain(
      `${f.privateModels.Event.collection.collectionName}:private_successor_origin`,
    );
    await expect(verifyPortfolioStorage(f.connection)).rejects.toThrow(
      'PORTFOLIO_STORAGE_UNAVAILABLE',
    );
    await expect(buy(x)).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
    expect(await snapshot()).toBe(before);
  } finally {
    await preparePortfolioStorage(f.connection, true);
  }
  expect(await snapshot()).toBe(before);
  await buy(x);
});
