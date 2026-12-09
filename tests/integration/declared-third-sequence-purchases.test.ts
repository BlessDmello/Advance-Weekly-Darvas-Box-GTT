import { createDeclaredThirdSequenceModels } from '../../packages/database/src/portfolio-record-schemas.js';
import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  marketFingerprint,
  createMarketModels,
  inspectPortfolioStorage,
  preparePortfolioStorage,
  stockReferenceFingerprint,
} from '@darvas/database';
import { declaredThirdSequenceResultSchema, stockRecordSchema } from '@darvas/contracts';
import { recordInput } from '../../packages/database/src/models/market-options.js';
import { portfolioValidator } from '../../packages/database/src/portfolio-models.js';
import { startPortfolioFixture, scopedPrivateRecords } from '../support/portfolio-fixtures.js';
import { thirdFixture, thirdAdditionalInput } from '../support/declared-third-sequence-fixtures.js';
import { purchasePolicy } from '../support/declared-purchase-fixtures.js';
let f: Awaited<ReturnType<typeof startPortfolioFixture>>;
async function readOriginalStock() {
  const value = await createMarketModels(f.connection).Stock.collection.findOne({});
  if (!value) throw new Error('Missing synthetic stock fixture');
  return value;
}
let originalStock: Awaited<ReturnType<typeof readOriginalStock>>;
beforeAll(async () => {
  f = await startPortfolioFixture();
  originalStock = await readOriginalStock();
});
beforeEach(async () => {
  await f.reset();
  f.assertOwned();
  await createMarketModels(f.connection).Stock.collection.replaceOne(
    { _id: originalStock!._id },
    originalStock!,
  );
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  await f?.close();
});
const post = (
  x: Awaited<ReturnType<typeof thirdFixture>>,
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
it.each([0, 1])(
  'posts initial/additional third purchases for owner %s without changing allocations or triggers',
  async (actor) => {
    const x = await thirdFixture(f, actor),
      trigger = await f.privateModels.Trigger.collection.findOne({}),
      key = randomUUID();
    const first = declaredThirdSequenceResultSchema.parse(await post(x, key));
    expect(first.position).toMatchObject({
      sequenceNo: 3,
      status: 'OPEN',
      purchasedQuantity: '2',
      averagePurchasePrice: { exactDecimal: '90.1' },
      targetPrice: { exactDecimal: '95.506' },
      assurance: {
        evidenceKind: 'USER_DECLARED',
        brokerVerification: 'UNVERIFIED',
        strategyCompliance: 'UNASSESSED',
        screeningReady: false,
        actionable: false,
      },
    });
    expect(first.position.origin.priorPositionId).toBe(x.positionId);
    expect(first.position.origin.priorOutcomeId).toBe(x.successorOutcome.outcome.outcomeId);
    expect(first.position.origin.advancementEventId).toBe(x.thirdAdvance.eventId);
    expect(first.position.basis).toEqual(x.closed.position.basis);
    const second = declaredThirdSequenceResultSchema.parse(
      await post(x, randomUUID(), thirdAdditionalInput(first)),
    );
    expect(second.position).toMatchObject({
      purchasedQuantity: '3',
      purchaseNotional: { exactDecimal: '290.5' },
      averagePurchasePrice: { value: { numerator: '581', denominator: '6' }, exactDecimal: null },
      targetPrice: { value: { numerator: '30793', denominator: '300' }, exactDecimal: null },
      positionRevision: 2,
      targetRevision: 2,
    });
    expect(second.stream.currentTargetPaise).toBe(x.thirdAdvance.transition.currentTargetPaise);
    expect(second.stream.initialTargetPaise).toBe('10000');
    expect(await f.privateModels.Trigger.collection.findOne({})).toEqual(trigger);
    expect(await post(x, key)).toEqual(first);
    expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
    expect(
      (await f.repository.positions(x.token, x.portfolioId)).map((p) => p.record.status).sort(),
    ).toEqual(['CLOSED', 'CLOSED', 'OPEN']);
    await f.repository.trade(x.token, second.trade.tradeId);
    await f.repository.tradeAudit(x.token, second.trade.tradeId);
  },
);
it.each([
  ['31.8', '10400'],
  ['32.8', '10400'],
  ['31.79999', '10400'],
])(
  'retains a separately applied zero-growth predecessor outcome with fee %s',
  async (fee, target) => {
    const x = await thirdFixture(f, 0, fee),
      r = await post(x);
    expect(r.stream.currentTargetPaise).toBe(target);
    expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
  },
);
it('permits an execution after sale and before advancement, recorded only after advancement', async () => {
  const x = await thirdFixture(f);
  x.input.execution.executedAt = new Date(Date.parse(x.closed.position.closedAt) + 1).toISOString();
  expect(Date.parse(x.input.execution.executedAt)).toBeLessThan(
    Date.parse(x.thirdAdvance.transition.recordedAt),
  );
  expect((await post(x)).position.sequenceNo).toBe(3);
});
it.each([0, -1])('rejects execution at/before the second sale (%s ms)', async (delta) => {
  const x = await thirdFixture(f),
    before = await snapshot();
  x.input.execution.executedAt = new Date(
    Date.parse(x.closed.position.closedAt) + delta,
  ).toISOString();
  await expect(post(x)).rejects.toMatchObject({ code: 'EXECUTION_ORDER_UNKNOWN' });
  expect(await snapshot()).toBe(before);
});
it.each([
  'portfolioVersion',
  'streamRevision',
  'financialCommandRevision',
  'allocationRevision',
  'positionRevision',
  'targetRevision',
] as const)('fences stale third %s', async (field) => {
  const x = await thirdFixture(f),
    before = await snapshot();
  x.input.expectedRevisions[field]++;
  await expect(post(x)).rejects.toThrow();
  expect(await snapshot()).toBe(before);
});
it.each([0, 2])('denies foreign Admin %s without writes', async (actor) => {
  const x = await thirdFixture(f, 1),
    before = await snapshot();
  await expect(post(x, randomUUID(), x.input, f.actors[actor]!.tokenHash)).rejects.toMatchObject({
    code: 'NOT_FOUND',
  });
  expect(await snapshot()).toBe(before);
});
it('requires fresh compatible units and forbids client trigger authority', async () => {
  const x = await thirdFixture(f),
    before = await snapshot();
  x.input.execution.unitDeclaration.compatibility = 'UNKNOWN';
  await expect(post(x)).rejects.toMatchObject({ code: 'UNIT_COMPATIBILITY_UNKNOWN' });
  x.input.execution.unitDeclaration.compatibility = 'DECLARED_COMPATIBLE';
  x.input.triggerEventId = 'fake';
  await expect(post(x)).rejects.toMatchObject({ code: 'TRIGGER_LINK_UNAVAILABLE' });
  expect(await snapshot()).toBe(before);
});
it('preserves original receipts after additional purchases, metadata rename and changed intent', async () => {
  const x = await thirdFixture(f),
    key = randomUUID(),
    first = await post(x, key);
  await post(x, randomUUID(), thirdAdditionalInput(first));
  await f.repository.renamePortfolio(x.token, randomUUID(), {
    portfolioId: x.portfolioId,
    expectedPortfolioVersion: 1,
    name: 'Artificial renamed third',
  });
  const before = await snapshot();
  expect(await post(x, key)).toEqual(first);
  await expect(
    post(x, key, {
      ...x.input,
      execution: { ...x.input.execution, evidenceReference: 'Changed intent' },
    }),
  ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  expect(await snapshot()).toBe(before);
});
it.each(['inactive', 'changed'])(
  'checks current %s identity for new purchases but keeps original receipts historical',
  async (mode) => {
    const x = await thirdFixture(f),
      key = randomUUID(),
      first = await post(x, key),
      input = thirdAdditionalInput(first),
      stock = createMarketModels(f.connection).Stock,
      policy = purchasePolicy();
    f.assertOwned();
    await stock.collection.updateOne(
      { _id: originalStock!._id },
      {
        $set:
          mode === 'inactive'
            ? { status: 'INACTIVE' }
            : { companyName: 'Artificial changed identity' },
      },
    );
    if (mode === 'changed') {
      const doc = stockRecordSchema.parse(recordInput((await stock.findById(originalStock!._id))!));
      policy.stocks[0]!.fingerprint = stockReferenceFingerprint(doc);
    }
    await expect(post(x, randomUUID(), input, x.token, policy)).rejects.toMatchObject({
      code: mode === 'inactive' ? 'STOCK_REFERENCE_UNAVAILABLE' : 'REFERENCE_REVIEW_REQUIRED',
    });
    expect(await post(x, key)).toEqual(first);
    await f.repository.positions(x.token, x.portfolioId);
  },
);
it('rejects an execution identity already retained in a predecessor', async () => {
  const x = await thirdFixture(f),
    t = await f.privateModels.Trade.collection.findOne({}),
    before = await snapshot();
  x.input.execution.executionRecordId = String(t!.executionRecordId);
  await expect(post(x)).rejects.toMatchObject({ code: 'DUPLICATE_EXECUTION' });
  expect(await snapshot()).toBe(before);
});
it('serializes identical and competing first-third commands', async () => {
  const x = await thirdFixture(f),
    key = randomUUID();
  const same = await Promise.all([post(x, key), post(x, key)]);
  expect(same[0]).toEqual(same[1]);
  const next = thirdAdditionalInput(same[0]),
    race = await Promise.allSettled([post(x, randomUUID(), next), post(x, randomUUID(), next)]);
  expect(race.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
  expect(await f.privateModels.Position.countDocuments({ sequenceNo: 3 })).toBe(1);
});
it('rejects chronologically invalid third sales and retains later-operation denials', async () => {
  const x = await thirdFixture(f),
    r = await post(x),
    before = await snapshot();
  await expect(
    f.repository.recordSale(
      x.token,
      randomUUID(),
      {
        ...x.sale,
        positionId: r.position.positionId,
        expectedRevisions: {
          portfolioVersion: 1,
          streamRevision: r.stream.streamRevision,
          financialCommandRevision: r.stream.financialCommandRevision,
          allocationRevision: r.stream.allocationRevision,
          positionRevision: 1,
          targetRevision: 1,
        },
      },
      purchasePolicy(),
    ),
  ).rejects.toThrow();
  await expect(
    f.repository.accounting(x.token, x.portfolioId, r.position.positionId),
  ).rejects.toMatchObject({ code: 'POSITION_NOT_CLOSED' });
  await expect(
    f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      r.position.positionId,
      randomUUID(),
      {
        ...x.successorCapitalInput,
        expectedRevisions: {
          ...x.successorCapitalInput.expectedRevisions,
          streamRevision: r.stream.streamRevision,
        },
      },
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'POSITION_NOT_CLOSED' });
  await expect(
    f.repository.advanceSequence(
      x.token,
      x.portfolioId,
      x.stockId,
      randomUUID(),
      { ...x.thirdAdvanceInput, expectedSequenceNo: 3 },
      purchasePolicy(),
    ),
  ).rejects.toThrow();
  expect(await snapshot()).toBe(before);
});
it.each([
  'predecessor-outcome',
  'second-origin',
  'advancement-event',
  'advancement-receipt',
  'third-event',
  'third-projection',
  'third-trade',
])('fails closed for corrupt %s after third posting', async (mode) => {
  const x = await thirdFixture(f),
    r = await post(x);
  f.assertOwned();
  if (mode === 'predecessor-outcome')
    await f.privateModels.CapitalLedger.collection.updateOne(
      { closedPositionId: new f.connection.base.Types.ObjectId(x.predecessorPositionId) },
      { $set: { 'outcome.reason': 'Artificial damaged proof' } },
    );
  if (mode === 'second-origin')
    await f.privateModels.Position.collection.updateOne(
      { positionId: new f.connection.base.Types.ObjectId(x.positionId) },
      { $set: { originHash: 'f'.repeat(64) } },
    );
  if (mode === 'advancement-event')
    await f.privateModels.Event.collection.deleteOne({ eventId: x.thirdAdvance.eventId });
  if (mode === 'advancement-receipt')
    await f.privateModels.Receipt.collection.deleteOne({ auditEventId: x.thirdAdvance.eventId });
  if (mode === 'third-event')
    await f.privateModels.Event.collection.deleteOne({ eventId: r.eventId });
  if (mode === 'third-projection')
    await f.privateModels.Position.collection.updateOne(
      { positionId: new f.connection.base.Types.ObjectId(r.position.positionId) },
      { $set: { openQuantity: '999' } },
    );
  if (mode === 'third-trade')
    await f.privateModels.Trade.collection.updateOne(
      { _id: new f.connection.base.Types.ObjectId(r.trade.tradeId) },
      { $set: { quantity: '999' } },
    );
  await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toThrow();
});
it('upgrades only exact v12 metadata after a zero-write dry-run, preserving all retained records', async () => {
  const x = await thirdFixture(f),
    before = await snapshot();
  f.assertOwned();
  for (const k of ['Position', 'Trade', 'TradeAudit', 'Event', 'Receipt'] as const)
    await f.connection.db!.command({
      collMod: f.privateModels[k].collection.collectionName,
      validator: portfolioValidator(k, 'declared-v12'),
      validationLevel: 'strict',
      validationAction: 'error',
    });
  await f.privateModels.Event.collection.dropIndex('private_third_sequence_origin');
  const report = await preparePortfolioStorage(f.connection);
  expect(report.apply).toBe(false);
  expect(report.upgrades).toHaveLength(5);
  expect(report.missing.some((v) => v.endsWith('private_third_sequence_origin'))).toBe(true);
  expect(await snapshot()).toBe(before);
  await expect(post(x)).rejects.toThrow();
  await preparePortfolioStorage(f.connection, true);
  expect((await inspectPortfolioStorage(f.connection)).ready).toBe(true);
  expect(await snapshot()).toBe(before);
  expect((await post(x)).position.sequenceNo).toBe(3);
});
it.each([true, false])(
  'recovers unknown commit committed=%s without replaying a mutation',
  async (committed) => {
    const x = await thirdFixture(f),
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
        const r = await post(x, key);
        expect(await post(x, key)).toEqual(r);
      } else {
        await expect(post(x, key)).rejects.toMatchObject({ code: 'COMMAND_OUTCOME_UNCERTAIN' });
        expect(await snapshot()).toBe(before);
      }
    } finally {
      spy.mockRestore();
    }
  },
);
it('rolls back trade/position/control changes when receipt insertion fails', async () => {
  const x = await thirdFixture(f),
    before = await snapshot(),
    models = createDeclaredThirdSequenceModels(f.connection),
    spy = vi
      .spyOn(models.Receipt.collection, 'insertOne')
      .mockRejectedValueOnce(new Error('Artificial failed receipt'));
  try {
    await expect(post(x)).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
  } finally {
    spy.mockRestore();
  }
  expect(await snapshot()).toBe(before);
});

it('retains a reasoned second fee receipt and both advancement receipts after third buys', async () => {
  const x = await thirdFixture(f, 0, '1'),
    r = await post(x);
  await post(x, randomUUID(), thirdAdditionalInput(r));
  expect(
    await f.repository.amendCharges(
      x.token,
      x.closed.trade.tradeId,
      x.successorFee!.key,
      x.successorFee!.request,
    ),
  ).toEqual(x.successorFee!.result);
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
    await f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      x.positionId,
      x.successorCapitalKey,
      x.successorCapitalInput,
      purchasePolicy(),
    ),
  ).toEqual(x.successorOutcome);
});
it('blocks active reconciliation and does not run it', async () => {
  const x = await thirdFixture(f),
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
  await expect(post(x)).rejects.toMatchObject({ code: 'RECONCILIATION_REQUIRED' });
  expect(await snapshot()).toBe(before);
});

it.each(['revoked', 'disabled'])(
  'rechecks the live %s actor before new third purchases and receipt replay',
  async (mode) => {
    const x = await thirdFixture(f),
      key = randomUUID();
    await post(x, key);
    f.assertOwned();
    if (mode === 'revoked')
      await f.models.Session.collection.updateOne(
        { sessionTokenHash: x.token },
        { $set: { revokedAt: new Date() } },
      );
    else
      await f.models.User.collection.updateOne(
        { _id: new f.connection.base.Types.ObjectId(f.actors[0]!.ownerId) },
        { $set: { status: 'DISABLED' } },
      );
    const before = await snapshot();
    await expect(post(x, key)).rejects.toThrow();
    await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toThrow();
    expect(await snapshot()).toBe(before);
  },
);
