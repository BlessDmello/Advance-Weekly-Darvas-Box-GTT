import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  marketFingerprint,
  preparePortfolioStorage,
  verifyPortfolioStorage,
  createMarketModels,
} from '@darvas/database';
import {
  declaredSuccessorClosureResultSchema,
  declaredSuccessorClosureEventSchema,
  declaredSuccessorEventSchema,
} from '@darvas/contracts';
import { validationValue } from '../../packages/database/src/models/market-options.js';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import { successorClosureFixture } from '../support/declared-successor-closure-fixtures.js';
import { purchasePolicy } from '../support/declared-purchase-fixtures.js';
import { chargeRequest } from '../support/declared-accounting-fixtures.js';
import { portfolioValidator } from '../../packages/database/src/portfolio-models.js';
import { createDeclaredSuccessorClosureModels } from '../../packages/database/src/portfolio-record-schemas.js';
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
type X = Awaited<ReturnType<typeof successorClosureFixture>>;
const sell = (x: X, key = randomUUID(), input = x.saleInput, token = x.token) =>
  f.repository.recordSale(token, key, input, purchasePolicy());
const snapshot = async () =>
  marketFingerprint(
    await Promise.all(
      Object.values(f.privateModels).map((m) => m.collection.find({}).sort({ _id: 1 }).toArray()),
    ),
  );
it.each([0, 1])(
  'closes owner %s successor only, retaining allocation, origin and trigger',
  async (actor) => {
    const x = await successorClosureFixture(f, actor),
      trigger = await f.privateModels.Trigger.collection.findOne({}),
      r = declaredSuccessorClosureResultSchema.parse(await sell(x));
    expect(r.position).toMatchObject({
      sequenceNo: 2,
      status: 'CLOSED',
      openQuantity: '0',
      purchasedQuantity: '2',
      positionRevision: 2,
      targetRevision: 1,
      averagePurchasePrice: { exactDecimal: '90.1' },
      targetPrice: { exactDecimal: '95.506' },
      origin: x.first.position.origin,
      accounting: { capitalApplied: false, netGainAvailability: 'NOT_CALCULATED' },
      assurance: {
        evidenceKind: 'USER_DECLARED',
        brokerVerification: 'UNVERIFIED',
        actionable: false,
      },
    });
    expect(r.stream).toMatchObject({
      sequenceNo: 2,
      currentPositionId: r.position.positionId,
      initialTargetPaise: '10000',
      currentTargetPaise: '10400',
      streamRevision: 8,
      financialCommandRevision: 7,
      allocationRevision: 8,
    });
    expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(1);
    expect(await f.privateModels.Trigger.collection.findOne({})).toEqual(trigger);
    expect((await f.repository.trade(x.token, r.trade.tradeId)).side).toBe('SELL');
    expect(await f.repository.tradeAudit(x.token, r.trade.tradeId)).toHaveLength(1);
    expect(
      (await f.repository.positions(x.token, x.portfolioId)).map((v) => v.record.status),
    ).toEqual(['CLOSED', 'CLOSED']);
  },
);
it('retains all original receipts and historical reads after closure and metadata rename', async () => {
  const x = await successorClosureFixture(f, 0, true),
    key = randomUUID(),
    r = await sell(x, key);
  await f.repository.renamePortfolio(x.token, randomUUID(), {
    portfolioId: x.portfolioId,
    expectedPortfolioVersion: 1,
    name: 'Artificial later metadata',
  });
  const before = await snapshot();
  expect(await sell(x, key)).toEqual(r);
  for (const [k, input, want] of [
    [x.buyKey, x.purchaseInput, x.buy],
    [x.firstKey, x.input, x.first],
    [x.additionalKey, x.additionalInput, x.last],
  ] as const)
    expect(await f.repository.recordPurchase(x.token, k, input, purchasePolicy())).toEqual(want);
  expect(await f.repository.recordSale(x.token, x.saleKey, x.sale, purchasePolicy())).toEqual(
    x.closed,
  );
  await expect(
    f.repository.recordSale(x.token, randomUUID(), x.sale, purchasePolicy()),
  ).rejects.toMatchObject({ code: 'POSITION_CLOSED' });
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
  expect(
    (await f.repository.accounting(x.token, x.portfolioId, x.positionId)).accounting.capitalApplied,
  ).toBe(true);
  expect(await f.repository.trades(x.token, x.portfolioId)).toHaveLength(5);
  expect(await snapshot()).toBe(before);
  await expect(
    sell(x, key, {
      ...x.saleInput,
      execution: { ...x.saleInput.execution, executionPrice: '107' },
    }),
  ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  await expect(sell(x)).rejects.toMatchObject({ code: 'POSITION_CLOSED' });
});
it.each([
  'partial',
  'excess',
  'below',
  'units',
  'equal-time',
  'earlier',
  'future',
  'duplicate',
  'stock',
] as const)('rejects %s without writes', async (mode) => {
  const x = await successorClosureFixture(f),
    input = structuredClone(x.saleInput),
    before = await snapshot();
  if (mode === 'partial') input.execution.quantity = '1';
  if (mode === 'excess') input.execution.quantity = '3';
  if (mode === 'below') input.execution.executionPrice = '95.505999';
  if (mode === 'units') input.execution.unitDeclaration.compatibility = 'UNKNOWN';
  if (mode === 'equal-time') input.execution.executedAt = x.input.execution.executedAt;
  if (mode === 'earlier') input.execution.executedAt = '2026-01-07T10:00:00+05:30';
  if (mode === 'future') input.execution.executedAt = '2099-01-10T10:00:00+05:30';
  if (mode === 'duplicate')
    input.execution.executionRecordId = x.buy.trade.executionRecordId.toUpperCase();
  if (mode === 'stock') input.stockId = '000000000000000000000099';
  await expect(sell(x, randomUUID(), input)).rejects.toThrow();
  expect(await snapshot()).toBe(before);
});
it.each([
  'portfolioVersion',
  'streamRevision',
  'financialCommandRevision',
  'allocationRevision',
  'positionRevision',
  'targetRevision',
] as const)('fences stale %s', async (field) => {
  const x = await successorClosureFixture(f),
    input = structuredClone(x.saleInput),
    before = await snapshot();
  input.expectedRevisions[field]++;
  await expect(sell(x, randomUUID(), input)).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  expect(await snapshot()).toBe(before);
});
it('serializes competing new-key sales and replays concurrent same-key sales exactly', async () => {
  const x = await successorClosureFixture(f),
    key = randomUUID(),
    r = await Promise.all([sell(x, key), sell(x, key)]);
  expect(r[0]).toEqual(r[1]);
  await expect(sell(x)).rejects.toMatchObject({ code: 'POSITION_CLOSED' });
  expect(await f.privateModels.Trade.countDocuments({ side: 'SELL' })).toBe(2);
});
it('allows one of two different full-sale commands', async () => {
  const x = await successorClosureFixture(f),
    other = structuredClone(x.saleInput);
  other.execution.executionRecordId = randomUUID();
  const r = await Promise.allSettled([sell(x), sell(x, randomUUID(), other)]);
  expect(r.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
});
it('serializes an additional purchase against full closure with shared fences', async () => {
  const x = await successorClosureFixture(f),
    r = await Promise.allSettled([
      sell(x),
      f.repository.recordPurchase(x.token, randomUUID(), x.additionalInput, purchasePolicy()),
    ]);
  expect(r.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
  expect(await f.privateModels.Trade.countDocuments()).toBe(4);
});
it.each([true, false])(
  'retains truthful at-closure charge completeness final=%s',
  async (final) => {
    const x = await successorClosureFixture(f);
    x.saleInput.execution.charges = final
      ? { completeness: 'FINAL', amount: '0', evidenceReference: 'Artificial actual zero' }
      : { completeness: 'INCOMPLETE', amount: null, evidenceReference: null };
    const r = declaredSuccessorClosureResultSchema.parse(await sell(x));
    expect(r.position.accounting).toMatchObject({
      phase: final ? 'READY_TO_FINALIZE' : 'CLOSED_AWAITING_CHARGES',
      incompleteChargeCount: final ? 0 : 1,
      capitalApplied: false,
      netGainAvailability: 'NOT_CALCULATED',
    });
  },
);
it.each([0, 2])('denies foreign Admin %s', async (actor) => {
  const x = await successorClosureFixture(f, 1),
    before = await snapshot();
  await expect(
    sell(x, randomUUID(), x.saleInput, f.actors[actor]!.tokenHash),
  ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  expect(await snapshot()).toBe(before);
});
it.each([true, false])('recovers uncertain commit committed=%s', async (committed) => {
  const x = await successorClosureFixture(f),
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
      throw Object.assign(new Error('Artificial lost acknowledgement'), {
        hasErrorLabel: (l: string) => l === 'UnknownTransactionCommitResult',
      });
    };
    return s;
  });
  try {
    if (committed) {
      const r = await sell(x, key);
      expect(await sell(x, key)).toEqual(r);
    } else {
      await expect(sell(x, key)).rejects.toMatchObject({ code: 'COMMAND_OUTCOME_UNCERTAIN' });
      expect(await snapshot()).toBe(before);
    }
  } finally {
    spy.mockRestore();
  }
});
it('rolls back every write after failed sale receipt insertion', async () => {
  const x = await successorClosureFixture(f),
    before = await snapshot(),
    spy = vi
      .spyOn(createDeclaredSuccessorClosureModels(f.connection).Receipt.collection, 'insertOne')
      .mockRejectedValueOnce(new Error('Artificial late failure'));
  try {
    await expect(sell(x)).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
  } finally {
    spy.mockRestore();
  }
  expect(await snapshot()).toBe(before);
});
it.each([
  'predecessor-audit',
  'origin',
  'sale',
  'sale-audit',
  'closure',
  'closure-revisions',
  'unexpected-financial-event',
  'unexpected-capital-record',
  'purchase',
  'control',
  'receipt',
])('fails reads or replay closed for corrupt %s', async (mode) => {
  const x = await successorClosureFixture(f),
    key = randomUUID(),
    r = declaredSuccessorClosureResultSchema.parse(await sell(x, key)),
    pos = new f.connection.base.Types.ObjectId(r.position.positionId);
  f.assertOwned();
  if (mode === 'predecessor-audit')
    await f.privateModels.TradeAudit.collection.deleteOne({
      tradeId: new f.connection.base.Types.ObjectId(x.buy.trade.tradeId),
      action: 'CREATED',
    });
  if (mode === 'origin')
    await f.privateModels.Position.collection.updateOne(
      { positionId: pos },
      { $set: { 'origin.currentTargetPaise': '99999' } },
    );
  if (mode === 'sale')
    await f.privateModels.Trade.collection.deleteOne({
      tradeId: new f.connection.base.Types.ObjectId(r.trade.tradeId),
    });
  if (mode === 'sale-audit')
    await f.privateModels.TradeAudit.collection.deleteOne({
      tradeId: new f.connection.base.Types.ObjectId(r.trade.tradeId),
      action: 'CREATED',
    });
  if (mode === 'closure')
    await f.privateModels.Event.collection.deleteOne({
      positionId: pos,
      operation: 'RECORD_DECLARED_FULL_SALE',
    });
  if (mode === 'purchase')
    await f.privateModels.Event.collection.deleteOne({
      positionId: pos,
      operation: 'RECORD_DECLARED_PURCHASE',
    });
  if (mode === 'closure-revisions') {
    const where = { positionId: pos, operation: 'RECORD_DECLARED_FULL_SALE' };
    // Simulate damaged storage only inside this asserted disposable fixture.
    await f.privateModels.Event.collection.updateOne(
      where,
      { $inc: { positionRevision: 10, targetRevision: 10 } },
      { bypassDocumentValidation: true },
    );
    const closure = declaredSuccessorClosureEventSchema.parse(
      validationValue(await f.privateModels.Event.collection.findOne(where)),
    );
    const raw = await f.privateModels.Event.collection
      .find({ positionId: pos, operation: 'RECORD_DECLARED_PURCHASE' })
      .sort({ positionRevision: 1 })
      .toArray();
    const purchases = raw.map((e) => declaredSuccessorEventSchema.parse(validationValue(e)));
    await f.privateModels.Position.collection.updateOne(
      { positionId: pos },
      { $set: { originalEvidenceHash: marketFingerprint({ purchases, closure }) } },
    );
  }
  if (mode === 'control')
    await f.privateModels.Allocation.collection.updateOne(
      {},
      { $set: { currentTargetPaise: '99999' } },
    );
  if (mode === 'unexpected-financial-event' || mode === 'unexpected-capital-record') {
    const actor = f.actors[0]!,
      oid = (v: string) => new f.connection.base.Types.ObjectId(v),
      scope = {
        ownerId: oid(actor.ownerId),
        familyId: oid(actor.familyId),
        portfolioId: oid(x.portfolioId),
      };
    // Deliberately damaged synthetic storage; no normal model or API can produce this stub.
    if (mode === 'unexpected-financial-event')
      await f.privateModels.Event.collection.insertOne(
        {
          ...scope,
          positionId: pos,
          operation: 'AMEND_DECLARED_CHARGES',
          eventId: randomUUID(),
          keyHash: marketFingerprint({ key: randomUUID() }),
        },
        { bypassDocumentValidation: true },
      );
    else
      await f.privateModels.CapitalLedger.collection.insertOne(
        { ...scope, closedPositionId: pos },
        { bypassDocumentValidation: true },
      );
  }
  if (mode === 'receipt')
    await f.privateModels.Receipt.collection.updateOne(
      { keyHash: marketFingerprint({ key }) },
      { $set: { 'result.stream.currentTargetPaise': '99999' } },
    );
  if (mode !== 'receipt')
    await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toThrow();
  await expect(sell(x, key)).rejects.toThrow();
});
it('requires ACTIVE identity for new sales but preserves receipts after identity becomes inactive', async () => {
  const x = await successorClosureFixture(f),
    stocks = createMarketModels(f.connection).Stock,
    id = new f.connection.base.Types.ObjectId(x.stockId);
  f.assertOwned();
  try {
    await stocks.collection.updateOne({ _id: id }, { $set: { status: 'INACTIVE' } });
    await expect(sell(x)).rejects.toMatchObject({ code: 'STOCK_REFERENCE_UNAVAILABLE' });
    await stocks.collection.updateOne({ _id: id }, { $set: { status: 'ACTIVE' } });
    const key = randomUUID(),
      r = await sell(x, key);
    await stocks.collection.updateOne({ _id: id }, { $set: { status: 'INACTIVE' } });
    expect(await sell(x, key)).toEqual(r);
    expect(await f.repository.positions(x.token, x.portfolioId)).toHaveLength(2);
  } finally {
    await stocks.collection.updateOne({ _id: id }, { $set: { status: 'ACTIVE' } });
  }
});
it('retains all later-operation denials after closure', async () => {
  const x = await successorClosureFixture(f),
    r = declaredSuccessorClosureResultSchema.parse(await sell(x)),
    before = await snapshot();
  await expect(
    f.repository.amendCharges(
      x.token,
      r.trade.tradeId,
      randomUUID(),
      chargeRequest(x.closed, r.trade.tradeId, '0'),
    ),
  ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  expect(
    (await f.repository.accounting(x.token, x.portfolioId, r.position.positionId)).accounting
      .capitalApplied,
  ).toBe(false);
  expect(
    (await f.repository.accountingAudit(x.token, x.portfolioId, r.position.positionId))
      .initialAssessment.accountingRevision,
  ).toBe(0);
  await expect(
    f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      r.position.positionId,
      randomUUID(),
      x.capitalInput,
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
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
  await expect(
    f.repository.recordPurchase(
      x.token,
      randomUUID(),
      { ...x.input, execution: { ...x.input.execution, executionRecordId: randomUUID() } },
      purchasePolicy(),
    ),
  ).rejects.toThrow();
  expect(await snapshot()).toBe(before);
});
it('never reuses immutable proof across separate owned read snapshots', async () => {
  const x = await successorClosureFixture(f);
  await sell(x);
  expect(await f.repository.positions(x.token, x.portfolioId)).toHaveLength(2);
  f.assertOwned();
  await f.privateModels.TradeAudit.collection.deleteOne({
    tradeId: new f.connection.base.Types.ObjectId(x.buy.trade.tradeId),
    action: 'CREATED',
  });
  await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toThrow();
});
it('requires explicit v8-to-v9 preparation, with dry-run zero writes', async () => {
  const x = await successorClosureFixture(f),
    before = await snapshot();
  f.assertOwned();
  for (const k of ['Position', 'Trade', 'TradeAudit', 'Event', 'Receipt'] as const)
    await f.connection.db!.command({
      collMod: f.privateModels[k].collection.collectionName,
      validator: portfolioValidator(k, 'declared-v8'),
    });
  await f.privateModels.Trade.collection.dropIndex('private_successor_full_sale');
  try {
    const r = await preparePortfolioStorage(f.connection);
    expect(r.apply).toBe(false);
    expect(r.upgrades).toHaveLength(5);
    expect(r.missing).toContain(
      `${f.privateModels.Trade.collection.collectionName}:private_successor_full_sale`,
    );
    await expect(verifyPortfolioStorage(f.connection)).rejects.toThrow();
    await expect(sell(x)).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
    expect(await snapshot()).toBe(before);
  } finally {
    await preparePortfolioStorage(f.connection, true);
  }
  expect(await snapshot()).toBe(before);
  await sell(x);
});
