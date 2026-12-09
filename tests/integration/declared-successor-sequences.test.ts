import { chargeRequest } from '../support/declared-accounting-fixtures.js';
import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, afterAll, expect, it, vi } from 'vitest';
import {
  marketFingerprint,
  createMarketModels,
  stockReferenceFingerprint,
  inspectPortfolioStorage,
  preparePortfolioStorage,
} from '@darvas/database';
import {
  declaredSuccessorSequenceEventSchema,
  declaredPurchaseEventSchema,
  stockRecordSchema,
  triggerStateRecordSchema,
  DECLARED_SEQUENCE_OPERATION,
} from '@darvas/contracts';
import { createDeclaredSuccessorSequenceModels } from '../../packages/database/src/portfolio-record-schemas.js';
import { recordInput } from '../../packages/database/src/models/market-options.js';
import { portfolioValidator } from '../../packages/database/src/portfolio-models.js';
import { startPortfolioFixture, scopedPrivateRecords } from '../support/portfolio-fixtures.js';
import { successorSequenceFixture } from '../support/declared-successor-sequence-fixtures.js';
import { successorCapitalFixture } from '../support/declared-successor-capital-fixtures.js';
import { purchasePolicy } from '../support/declared-purchase-fixtures.js';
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
const snapshot = async () =>
  marketFingerprint(
    await Promise.all(
      Object.values(f.privateModels).map((m) => m.collection.find({}).sort({ _id: 1 }).toArray()),
    ),
  );
type Fixture = Awaited<ReturnType<typeof successorSequenceFixture>>;
const advance = (
  x: Fixture,
  key = randomUUID(),
  input = x.input,
  token = x.token,
  policy = purchasePolicy(),
) => f.repository.advanceSequence(token, x.portfolioId, x.stockId, key, input, policy);

it.each([
  ['0', '11460'],
  ['31.8', '10400'],
  ['32.8', '10400'],
  ['31.79999', '10400'],
])('advances applied successor with fee %s and no financial posting', async (fee, target) => {
  const x = await successorSequenceFixture(f, 0, fee),
    counts = await Promise.all(
      ['Position', 'Trade', 'TradeAudit', 'CapitalLedger'].map((k) =>
        f.privateModels[k as 'Position'].countDocuments(),
      ),
    ),
    trigger = await f.privateModels.Trigger.collection.findOne({});
  const result = await advance(x);
  expect(result.transition).toMatchObject({
    fromSequenceNo: 2,
    toSequenceNo: 3,
    phase: 'NEXT_SEQUENCE_AVAILABLE',
    currentPositionId: null,
    initialTargetPaise: '10000',
    currentTargetPaise: target,
    accountingRevision: fee === '0' ? 0 : 1,
    appliedRevisions: {
      portfolioVersion: 1,
      positionRevision: 2,
      targetRevision: 1,
      streamRevision: x.successorOutcome.revisions.streamRevision + 1,
      financialCommandRevision: x.successorOutcome.revisions.financialCommandRevision + 1,
      allocationRevision: x.successorOutcome.revisions.allocationRevision + 1,
    },
  });
  expect((await f.repository.allocations(x.token, x.portfolioId)).records[0]!.record).toMatchObject(
    {
      sequenceNo: 3,
      currentPositionId: null,
      currentTargetPaise: target,
      initialTargetPaise: '10000',
      capitalPhase: 'NEXT_SEQUENCE_AVAILABLE',
    },
  );
  expect(await f.privateModels.Trigger.collection.findOne({})).toEqual(trigger);
  expect(
    await Promise.all(
      ['Position', 'Trade', 'TradeAudit', 'CapitalLedger'].map((k) =>
        f.privateModels[k as 'Position'].countDocuments(),
      ),
    ),
  ).toEqual(counts);
  expect(
    await f.privateModels.Event.countDocuments({ operation: DECLARED_SEQUENCE_OPERATION }),
  ).toBe(2);
});
it('preserves both applied histories and every original receipt after clearing the successor pointer', async () => {
  const x = await successorSequenceFixture(f, 0, '1'),
    key = randomUUID();
  const physical = await f.privateModels.Position.collection.find({}).sort({ _id: 1 }).toArray();
  const beforeAudits = await Promise.all(
    [x.predecessorPositionId, x.positionId].map((id) =>
      f.repository.accountingAudit(x.token, x.portfolioId, id),
    ),
  );
  const r = await advance(x, key),
    before = await snapshot();
  expect(await advance(x, key)).toEqual(r);
  expect(
    await f.repository.recordPurchase(x.token, x.buyKey, x.purchaseInput, purchasePolicy()),
  ).toEqual(x.buy);
  expect(await f.repository.recordSale(x.token, x.saleKey, x.sale, purchasePolicy())).toEqual(
    x.closed,
  );
  const original = declaredPurchaseEventSchema.parse(
    recordInput((await f.privateModels.Event.findOne({ eventId: x.predecessorBuy.eventId }))!),
  );
  expect(
    await f.repository.recordPurchase(
      x.token,
      x.predecessorBuyKey,
      original.command.request,
      purchasePolicy(),
    ),
  ).toEqual(x.predecessorBuy);
  expect(
    await f.repository.recordSale(
      x.token,
      x.predecessorSaleKey,
      x.predecessorSale,
      purchasePolicy(),
    ),
  ).toEqual(x.predecessorClosed);
  expect(
    await f.repository.amendCharges(
      x.token,
      x.predecessorClosed.trade.tradeId,
      x.amendmentKey,
      x.amendmentRequest,
    ),
  ).toEqual(x.amendment);
  expect(
    await f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      x.predecessorPositionId,
      x.capitalKey,
      x.predecessorCapitalInput,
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
    await f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      x.positionId,
      x.successorCapitalKey,
      x.successorCapitalInput,
      purchasePolicy(),
    ),
  ).toEqual(x.successorOutcome);
  expect(
    await f.repository.amendCharges(
      x.token,
      x.closed.trade.tradeId,
      x.successorFee!.key,
      x.successorFee!.request,
    ),
  ).toEqual(x.successorFee!.result);
  for (const id of [x.predecessorPositionId, x.positionId]) {
    expect(
      (await f.repository.accounting(x.token, x.portfolioId, id)).accounting.capitalApplied,
    ).toBe(true);
    await f.repository.capitalOutcome(x.token, x.portfolioId, id);
  }
  expect(
    await Promise.all(
      [x.predecessorPositionId, x.positionId].map((id) =>
        f.repository.accountingAudit(x.token, x.portfolioId, id),
      ),
    ),
  ).toEqual(beforeAudits);
  expect(
    (await f.repository.positions(x.token, x.portfolioId)).map((v) => v.record.status),
  ).toEqual(['CLOSED', 'CLOSED']);
  await f.repository.tradeAudit(x.token, x.closed.trade.tradeId);
  await f.repository.trade(x.token, x.closed.trade.tradeId);
  expect(await f.privateModels.Position.collection.find({}).sort({ _id: 1 }).toArray()).toEqual(
    physical,
  );
  expect(await snapshot()).toBe(before);
});
it('replays before stale current state but rejects changed intent and a fresh second key', async () => {
  const x = await successorSequenceFixture(f),
    key = randomUUID(),
    r = await advance(x, key);
  await f.repository.renamePortfolio(x.token, randomUUID(), {
    portfolioId: x.portfolioId,
    expectedPortfolioVersion: 1,
    name: 'Artificial later name',
  });
  expect(await advance(x, key)).toEqual(r);
  await expect(advance(x, key, { ...x.input, reason: 'Different intent' })).rejects.toMatchObject({
    code: 'IDEMPOTENCY_CONFLICT',
  });
  await expect(advance(x)).rejects.toMatchObject({ code: 'SEQUENCE_ALREADY_ADVANCED' });
});
it.each([
  'portfolioVersion',
  'streamRevision',
  'financialCommandRevision',
  'allocationRevision',
  'positionRevision',
  'targetRevision',
] as const)('fences stale %s', async (field) => {
  const x = await successorSequenceFixture(f),
    before = await snapshot(),
    input = structuredClone(x.input);
  input.expectedRevisions[field]++;
  await expect(advance(x, randomUUID(), input)).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  expect(await snapshot()).toBe(before);
});
it('rejects stale accounting and a mismatched prior outcome', async () => {
  const x = await successorSequenceFixture(f),
    before = await snapshot();
  await expect(
    advance(x, randomUUID(), { ...x.input, expectedAccountingRevision: 999 }),
  ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  await expect(
    advance(x, randomUUID(), { ...x.input, priorOutcomeId: '9'.repeat(24) }),
  ).rejects.toMatchObject({ code: 'IDENTITY_MISMATCH' });
  expect(await snapshot()).toBe(before);
});
it.each([true, false])(
  'requires an applied outcome, including with final charges=%s',
  async (final) => {
    const x = await successorCapitalFixture(f, 0, final),
      before = await snapshot();
    await expect(
      f.repository.advanceSequence(
        x.token,
        x.portfolioId,
        x.stockId,
        randomUUID(),
        {
          confirmed: true,
          reason: 'Artificial attempt before application',
          priorPositionId: x.positionId,
          priorOutcomeId: '9'.repeat(24),
          expectedSequenceNo: 2,
          expectedAccountingRevision: 0,
          expectedRevisions: x.input.expectedRevisions,
        },
        purchasePolicy(),
      ),
    ).rejects.toMatchObject({ code: 'OUTCOME_NOT_APPLIED' });
    expect(await snapshot()).toBe(before);
  },
);
it.each([0, 2])('denies foreign Admin %s', async (actor) => {
  const x = await successorSequenceFixture(f, 1),
    before = await snapshot();
  await expect(advance(x, randomUUID(), x.input, f.actors[actor]!.tokenHash)).rejects.toMatchObject(
    { code: 'NOT_FOUND' },
  );
  expect(await snapshot()).toBe(before);
});
it('serializes same-key and competing fresh-key advancement', async () => {
  const x = await successorSequenceFixture(f),
    key = randomUUID();
  const same = await Promise.all([advance(x, key), advance(x, key)]);
  expect(same[0]).toEqual(same[1]);
  await f.reset();
  const y = await successorSequenceFixture(f);
  const different = await Promise.allSettled([advance(y), advance(y)]);
  expect(different.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(
    await f.privateModels.Event.countDocuments({ operation: DECLARED_SEQUENCE_OPERATION }),
  ).toBe(2);
});
it('rejects stale successor purchase input, new fee changes, capital reapplication or another advancement', async () => {
  const x = await successorSequenceFixture(f);
  const advanced = await advance(x);
  const before = await snapshot();
  await expect(
    f.repository.recordPurchase(
      x.token,
      randomUUID(),
      { ...x.purchaseInput, positionId: null },
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  await expect(
    f.repository.amendCharges(x.token, x.closed.trade.tradeId, randomUUID(), {
      ...chargeRequest(x.closed, x.closed.trade.tradeId, '1'),
      expectedRevisions: advanced.transition.appliedRevisions,
    }),
  ).rejects.toMatchObject({ code: 'RECONCILIATION_REQUIRED' });
  await expect(
    f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      x.positionId,
      randomUUID(),
      x.successorCapitalInput,
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'SEQUENCE_ALREADY_APPLIED' });
  await expect(advance(x)).rejects.toMatchObject({ code: 'SEQUENCE_ALREADY_ADVANCED' });
  expect(await snapshot()).toBe(before);
});
it.each([true, false])(
  'handles unknown commit committed=%s without blind replay',
  async (committed) => {
    const x = await successorSequenceFixture(f),
      before = await snapshot(),
      key = randomUUID(),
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
        throw Object.assign(new Error('Synthetic acknowledgement lost'), {
          hasErrorLabel: (l: string) => l === 'UnknownTransactionCommitResult',
        });
      };
      return s;
    });
    try {
      if (committed) {
        const r = await advance(x, key);
        expect(await advance(x, key)).toEqual(r);
      } else {
        await expect(advance(x, key)).rejects.toMatchObject({ code: 'COMMAND_OUTCOME_UNCERTAIN' });
        expect(await snapshot()).toBe(before);
      }
    } finally {
      spy.mockRestore();
    }
  },
);
it('rolls back control changes when receipt insertion fails', async () => {
  const x = await successorSequenceFixture(f),
    before = await snapshot(),
    models = createDeclaredSuccessorSequenceModels(f.connection);
  const spy = vi
    .spyOn(models.Receipt.collection, 'insertOne')
    .mockRejectedValueOnce(new Error('Artificial insert failure'));
  try {
    await expect(advance(x)).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
  } finally {
    spy.mockRestore();
  }
  expect(await snapshot()).toBe(before);
});
it.each(['expired', 'revoked', 'disabled-user', 'disabled-family'])(
  'requires live authority before %s receipt recovery',
  async (mode) => {
    const x = await successorSequenceFixture(f),
      key = randomUUID();
    await advance(x, key);
    if (mode === 'expired')
      await f.models.Session.updateOne(
        { sessionTokenHash: x.token },
        { $set: { expiresAt: new Date(0) } },
      );
    if (mode === 'revoked')
      await f.models.Session.updateOne(
        { sessionTokenHash: x.token },
        { $set: { revokedAt: new Date() } },
      );
    if (mode === 'disabled-user')
      await f.models.User.updateOne(
        { _id: f.actors[0]!.ownerId },
        { $set: { status: 'DISABLED' } },
      );
    if (mode === 'disabled-family')
      await f.models.Family.updateOne(
        { _id: f.actors[0]!.familyId },
        { $set: { status: 'DISABLED' } },
      );
    await expect(advance(x, key)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  },
);
it('requires current approved identity and reviews changed fingerprints, while receipt recovery remains historical', async () => {
  const x = await successorSequenceFixture(f),
    stocks = createMarketModels(f.connection).Stock,
    doc = (await stocks.findById(x.stockId))!;
  const original = stockRecordSchema.parse(recordInput(doc));
  f.assertOwned();
  try {
    await stocks.collection.updateOne({ _id: doc._id }, { $set: { status: 'INACTIVE' } });
    await expect(advance(x)).rejects.toMatchObject({ code: 'STOCK_REFERENCE_UNAVAILABLE' });
    await stocks.collection.updateOne(
      { _id: doc._id },
      { $set: { status: 'ACTIVE', symbol: 'ARTIFICIAL2' } },
    );
    const changed = stockRecordSchema.parse(recordInput((await stocks.findById(x.stockId))!)),
      policy = purchasePolicy();
    policy.stocks[0]!.fingerprint = stockReferenceFingerprint(changed);
    await expect(advance(x, randomUUID(), x.input, x.token, policy)).rejects.toMatchObject({
      code: 'REFERENCE_REVIEW_REQUIRED',
    });
    await stocks.collection.updateOne({ _id: doc._id }, { $set: { symbol: original.symbol } });
    const key = randomUUID(),
      result = await advance(x, key);
    await stocks.collection.updateOne({ _id: doc._id }, { $set: { status: 'INACTIVE' } });
    expect(await advance(x, key)).toEqual(result);
    expect(
      (await f.repository.capitalOutcome(x.token, x.portfolioId, x.positionId)).outcome,
    ).toEqual(x.successorOutcome.outcome);
  } finally {
    await stocks.collection.updateOne(
      { _id: doc._id },
      { $set: { status: 'ACTIVE', symbol: original.symbol } },
    );
  }
});
it('blocks reconciliation without executing it', async () => {
  const x = await successorSequenceFixture(f),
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
  await expect(advance(x)).rejects.toMatchObject({ code: 'RECONCILIATION_REQUIRED' });
  expect(await snapshot()).toBe(before);
});

it.each([
  'control',
  'predecessor-outcome',
  'successor-outcome',
  'advance-event',
  'advance-receipt',
  'predecessor-advance',
])('fails closed for corrupted %s after advancement', async (mode) => {
  const x = await successorSequenceFixture(f),
    r = await advance(x);
  f.assertOwned();
  if (mode === 'control')
    await f.privateModels.Allocation.collection.updateOne(
      {},
      { $set: { currentTargetPaise: '99999' } },
    );
  if (mode === 'predecessor-outcome' || mode === 'successor-outcome')
    await f.privateModels.CapitalLedger.collection.updateOne(
      {
        closedPositionId: new f.connection.base.Types.ObjectId(
          mode === 'predecessor-outcome' ? x.predecessorPositionId : x.positionId,
        ),
      },
      { $set: { 'outcome.reason': 'Artificial corrupt evidence' } },
    );
  if (mode === 'advance-event')
    await f.privateModels.Event.collection.updateOne(
      { eventId: r.eventId },
      { $set: { 'result.transition.reason': 'Artificial corrupt evidence' } },
    );
  if (mode === 'advance-receipt')
    await f.privateModels.Receipt.collection.deleteOne({ auditEventId: r.eventId });
  if (mode === 'predecessor-advance')
    await f.privateModels.Event.collection.deleteOne({ eventId: x.advanced.eventId });
  await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toThrow();
  await expect(f.repository.capitalOutcome(x.token, x.portfolioId, x.positionId)).rejects.toThrow();
});
it('recognizes only exact v11 metadata, with dry-run zero writes and no record rewrite', async () => {
  const x = await successorSequenceFixture(f),
    before = await snapshot();
  f.assertOwned();
  for (const k of ['Event', 'Receipt'] as const)
    await f.connection.db!.command({
      collMod: f.privateModels[k].collection.collectionName,
      validator: portfolioValidator(k, 'declared-v11'),
    });
  try {
    const dry = await preparePortfolioStorage(f.connection);
    expect(dry.apply).toBe(false);
    expect(dry.upgrades).toHaveLength(2);
    await expect(advance(x)).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
    expect(await snapshot()).toBe(before);
  } finally {
    await preparePortfolioStorage(f.connection, true);
  }
  expect((await inspectPortfolioStorage(f.connection)).ready).toBe(true);
  expect(await snapshot()).toBe(before);
  await advance(x);
});
it('guards writes and enforces one advancement per prior position natively', async () => {
  const x = await successorSequenceFixture(f),
    r = await advance(x),
    models = createDeclaredSuccessorSequenceModels(f.connection);
  const doc = (await models.Event.findOne({ eventId: r.eventId }))!;
  expect(declaredSuccessorSequenceEventSchema.safeParse(recordInput(doc)).success).toBe(true);
  await expect(doc.save()).rejects.toThrow();
  await expect(models.Event.updateOne({}, { $set: { reason: 'changed' } })).rejects.toThrow();
  f.assertOwned();
  await expect(
    models.Event.collection.insertOne({
      ...doc.toObject({ transform: false }),
      _id: new f.connection.base.Types.ObjectId(),
      eventId: randomUUID(),
      keyHash: 'd'.repeat(64),
      streamRevision: 999,
    }),
  ).rejects.toMatchObject({ code: 11000 });
});
it.each(['KNOWN', 'UNINITIALIZED'] as const)(
  'preserves synthetic %s trigger state without accepting a signal',
  async (state) => {
    const x = await successorSequenceFixture(f),
      doc = (await f.privateModels.Trigger.findOne())!,
      prior = triggerStateRecordSchema.parse(recordInput(doc));
    // Test-only supplied state, never a production acceptance provider or genuine NSE reference.
    const value = triggerStateRecordSchema.parse({
      ...prior,
      referenceState: state,
      lastAcceptedTrigger: state === 'KNOWN' ? '99.125' : null,
      lastAcceptedSession: state === 'KNOWN' ? '2026-01-02' : null,
      acceptedEventId: state === 'KNOWN' ? 'synthetic-preexisting-reference' : null,
      seedSource: state === 'KNOWN' ? 'REVIEWED_HISTORICAL' : 'EXPLICIT_EMPTY',
      lineage:
        state === 'KNOWN'
          ? {
              stock: x.applied.outcome.stock,
              datasetRevision: 1,
              contentHash: 'a'.repeat(64),
              calendarSource: 'Artificial only',
              calendarVersion: 'synthetic-calendar',
              referenceVersion: 'synthetic-reference',
              priceBasis: 'ADJUSTED',
              adjustmentVersion: 'synthetic-adjustment',
            }
          : null,
    });
    const replacement = new f.privateModels.Trigger(value);
    await replacement.validate();
    f.assertOwned();
    const raw = replacement.toObject({ transform: false }) as Record<string, unknown>;
    delete raw._id;
    await f.privateModels.Trigger.collection.updateOne({ _id: doc._id }, { $set: raw });
    const before = await f.privateModels.Trigger.collection.findOne({ _id: doc._id });
    await advance(x);
    expect(await f.privateModels.Trigger.collection.findOne({ _id: doc._id })).toEqual(before);
    expect(
      await f.privateModels.Event.countDocuments({ operation: DECLARED_SEQUENCE_OPERATION }),
    ).toBe(2);
  },
);

it('permits a metadata rename between outcome and advancement without changing historical outcome receipts', async () => {
  const x = await successorSequenceFixture(f);
  await f.repository.renamePortfolio(x.token, randomUUID(), {
    portfolioId: x.portfolioId,
    expectedPortfolioVersion: 1,
    name: 'Artificial renamed before advancement',
  });
  const r = await advance(x, randomUUID(), {
    ...x.input,
    expectedRevisions: { ...x.input.expectedRevisions, portfolioVersion: 2 },
  });
  expect(r.transition.appliedRevisions.portfolioVersion).toBe(2);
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
it('refuses missing server stock approval even for an unchanged retained fingerprint', async () => {
  const x = await successorSequenceFixture(f),
    before = await snapshot(),
    policy = purchasePolicy();
  policy.stocks = [];
  await expect(advance(x, randomUUID(), x.input, x.token, policy)).rejects.toMatchObject({
    code: 'STOCK_REFERENCE_UNAVAILABLE',
  });
  expect(await snapshot()).toBe(before);
});
