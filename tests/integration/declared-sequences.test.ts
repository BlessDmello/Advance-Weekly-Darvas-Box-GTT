import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, afterAll, expect, it, vi } from 'vitest';
import {
  marketFingerprint,
  createMarketModels,
  stockReferenceFingerprint,
  inspectPortfolioStorage,
  preparePortfolioStorage,
  verifyPortfolioStorage,
} from '@darvas/database';
import {
  declaredSequenceEventSchema,
  stockRecordSchema,
  triggerStateRecordSchema,
  DECLARED_SEQUENCE_OPERATION,
} from '@darvas/contracts';
import { createDeclaredSequenceModels } from '../../packages/database/src/portfolio-record-schemas.js';
import { recordInput } from '../../packages/database/src/models/market-options.js';
import { portfolioValidator } from '../../packages/database/src/portfolio-models.js';
import { startPortfolioFixture, scopedPrivateRecords } from '../support/portfolio-fixtures.js';
import { sequenceFixture } from '../support/declared-sequence-fixtures.js';
import { capitalFixture } from '../support/declared-capital-fixtures.js';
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
type Fixture = Awaited<ReturnType<typeof sequenceFixture>>;
const advance = (
  x: Fixture,
  key = randomUUID(),
  input = x.input,
  token = x.token,
  policy = purchasePolicy(),
) => f.repository.advanceSequence(token, x.portfolioId, x.stockId, key, input, policy);
it.each([
  ['0', '10400'],
  ['12', '10000'],
  ['13', '10000'],
])(
  'advances positive/zero/negative net with fee %s and no financial posting',
  async (fee, target) => {
    const x = await sequenceFixture(f, 0, fee);
    const counts = await Promise.all(
      ['Position', 'Trade', 'TradeAudit', 'CapitalLedger'].map((k) =>
        f.privateModels[k as 'Position'].countDocuments(),
      ),
    );
    const trigger = await f.privateModels.Trigger.collection.findOne({});
    const r = await advance(x);
    expect(r.transition).toMatchObject({
      fromSequenceNo: 1,
      toSequenceNo: 2,
      currentPositionId: null,
      phase: 'NEXT_SEQUENCE_AVAILABLE',
      initialTargetPaise: '10000',
      currentTargetPaise: target,
      appliedRevisions: {
        streamRevision: 6,
        financialCommandRevision: 5,
        allocationRevision: 6,
        positionRevision: 2,
        targetRevision: 1,
      },
    });
    const stream = (await f.repository.allocations(x.token, x.portfolioId)).records[0]!.record;
    expect(stream).toMatchObject({
      sequenceNo: 2,
      currentPositionId: null,
      currentTargetPaise: target,
      initialTargetPaise: '10000',
      capitalPhase: 'NEXT_SEQUENCE_AVAILABLE',
    });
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
    ).toBe(1);
  },
);
it('keeps all historical reads, assessments and original receipts usable after pointer clearing', async () => {
  const x = await sequenceFixture(f),
    key = randomUUID(),
    beforePositions = await f.repository.positions(x.token, x.portfolioId),
    beforeAudit = await f.repository.accountingAudit(x.token, x.portfolioId, x.positionId);
  const first = await advance(x, key);
  expect(await f.repository.positions(x.token, x.portfolioId)).toEqual(beforePositions);
  expect(await f.repository.accountingAudit(x.token, x.portfolioId, x.positionId)).toEqual(
    beforeAudit,
  );
  expect(
    (await f.repository.accounting(x.token, x.portfolioId, x.positionId)).accounting,
  ).toMatchObject({ capitalApplied: true, phase: 'CAPITAL_OUTCOME_APPLIED' });
  expect((await f.repository.capitalOutcome(x.token, x.portfolioId, x.positionId)).outcome).toEqual(
    x.applied.outcome,
  );
  expect(await f.repository.trades(x.token, x.portfolioId)).toHaveLength(2);
  expect(await f.repository.tradeAudit(x.token, x.closed.trade.tradeId)).toHaveLength(2);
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
  expect(await advance(x, key)).toEqual(first);
  expect(await snapshot()).toBe(before);
});
it('replays before stale state and conflicts on changed intent or a fresh second command', async () => {
  const x = await sequenceFixture(f),
    key = randomUUID(),
    first = await advance(x, key);
  await f.repository.renamePortfolio(x.token, randomUUID(), {
    portfolioId: x.portfolioId,
    expectedPortfolioVersion: 1,
    name: 'Later synthetic metadata',
  });
  const before = await snapshot();
  expect(await advance(x, key)).toEqual(first);
  await expect(advance(x, key, { ...x.input, reason: 'Changed intent' })).rejects.toMatchObject({
    code: 'IDEMPOTENCY_CONFLICT',
  });
  await expect(advance(x)).rejects.toMatchObject({ code: 'SEQUENCE_ALREADY_ADVANCED' });
  await expect(
    f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      x.positionId,
      randomUUID(),
      x.capitalInput,
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'SEQUENCE_ALREADY_APPLIED' });
  expect(await snapshot()).toBe(before);
});
it.each([
  'portfolioVersion',
  'streamRevision',
  'financialCommandRevision',
  'allocationRevision',
  'positionRevision',
  'targetRevision',
] as const)('rejects stale %s without writes', async (field) => {
  const x = await sequenceFixture(f),
    before = await snapshot(),
    request = structuredClone(x.input);
  request.expectedRevisions[field]++;
  await expect(advance(x, randomUUID(), request)).rejects.toMatchObject({
    code: 'VERSION_CONFLICT',
  });
  expect(await snapshot()).toBe(before);
});
it('rejects stale accounting and wrong prior outcome without writes', async () => {
  const x = await sequenceFixture(f),
    before = await snapshot();
  await expect(
    advance(x, randomUUID(), { ...x.input, expectedAccountingRevision: 0 }),
  ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  await expect(
    advance(x, randomUUID(), { ...x.input, priorOutcomeId: '9'.repeat(24) }),
  ).rejects.toMatchObject({ code: 'IDENTITY_MISMATCH' });
  expect(await snapshot()).toBe(before);
});
it.each([true, false])('denies unapplied outcome with final charges=%s', async (final) => {
  const x = await capitalFixture(f, 0, final),
    before = await snapshot();
  await expect(
    f.repository.advanceSequence(
      x.token,
      x.portfolioId,
      x.closed.trade.stockId,
      randomUUID(),
      {
        confirmed: true,
        reason: 'Artificial attempt',
        priorPositionId: x.positionId,
        priorOutcomeId: '9'.repeat(24),
        expectedSequenceNo: 1,
        expectedAccountingRevision: 0,
        expectedRevisions: x.input.expectedRevisions,
      },
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'OUTCOME_NOT_APPLIED' });
  expect(await snapshot()).toBe(before);
});
it.each([0, 2])('denies foreign Admin %s without private details', async (foreign) => {
  const x = await sequenceFixture(f, 1),
    before = await snapshot();
  await expect(
    advance(x, randomUUID(), x.input, f.actors[foreign]!.tokenHash),
  ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  expect(await snapshot()).toBe(before);
});
it('serializes simultaneous identical commands', async () => {
  const x = await sequenceFixture(f),
    key = randomUUID(),
    r = await Promise.all([advance(x, key), advance(x, key)]);
  expect(r[0]).toEqual(r[1]);
  expect(
    await f.privateModels.Event.countDocuments({ operation: DECLARED_SEQUENCE_OPERATION }),
  ).toBe(1);
});
it('allows only one competing new-key advancement', async () => {
  const x = await sequenceFixture(f),
    r = await Promise.allSettled([advance(x), advance(x)]);
  expect(r.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
  expect(
    await f.privateModels.Event.countDocuments({ operation: DECLARED_SEQUENCE_OPERATION }),
  ).toBe(1);
});
it('rejects stale concurrent purchases but accepts a fresh confirmed successor', async () => {
  const x = await sequenceFixture(f),
    buy = structuredClone(x.purchaseInput);
  buy.execution.executedAt = '2026-01-08T10:00:00+05:30';
  buy.execution.executionRecordId = randomUUID();
  const r = await Promise.allSettled([
    advance(x),
    f.repository.recordPurchase(x.token, randomUUID(), buy, purchasePolicy()),
  ]);
  expect(r[0].status).toBe('fulfilled');
  expect(r[1].status).toBe('rejected');
  const control = (await f.repository.allocations(x.token, x.portfolioId)).records[0]!.record;
  buy.expectedRevisions = {
    ...x.input.expectedRevisions,
    streamRevision: control.streamRevision,
    financialCommandRevision: control.financialCommandRevision,
    allocationRevision: control.allocationRevision,
    positionRevision: 0,
    targetRevision: 0,
  };
  const successor = await f.repository.recordPurchase(x.token, randomUUID(), buy, purchasePolicy());
  expect(successor.position.sequenceNo).toBe(2);
  expect(await f.privateModels.Position.countDocuments()).toBe(2);
  expect(await f.privateModels.Trade.countDocuments()).toBe(3);
});
it.each([true, false])(
  'handles unknown commit committed=%s without blind replay',
  async (committed) => {
    const x = await sequenceFixture(f),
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
  const x = await sequenceFixture(f),
    before = await snapshot(),
    models = createDeclaredSequenceModels(f.connection);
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
    const x = await sequenceFixture(f),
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
  const x = await sequenceFixture(f),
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
    ).toEqual(x.applied.outcome);
  } finally {
    await stocks.collection.updateOne(
      { _id: doc._id },
      { $set: { status: 'ACTIVE', symbol: original.symbol } },
    );
  }
});
it('blocks reconciliation without executing it', async () => {
  const x = await sequenceFixture(f),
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
it.each(['control', 'event', 'receipt', 'outcome'])(
  'fails historical reads closed for corrupted %s',
  async (mode) => {
    const x = await sequenceFixture(f);
    await advance(x);
    f.assertOwned();
    if (mode === 'control')
      await f.privateModels.Allocation.collection.updateOne(
        {},
        { $set: { currentTargetPaise: '99999' } },
      );
    if (mode === 'event')
      await f.privateModels.Event.collection.updateOne(
        { operation: DECLARED_SEQUENCE_OPERATION },
        { $set: { 'result.transition.reason': 'Unaudited change' } },
      );
    if (mode === 'receipt')
      await f.privateModels.Receipt.collection.deleteOne({
        operation: DECLARED_SEQUENCE_OPERATION,
      });
    if (mode === 'outcome')
      await f.privateModels.CapitalLedger.collection.updateOne(
        {},
        { $set: { 'outcome.reason': 'Unaudited change' } },
      );
    await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toThrow();
    await expect(
      f.repository.capitalOutcome(x.token, x.portfolioId, x.positionId),
    ).rejects.toThrow();
  },
);
it('upgrades only recognized v6 metadata explicitly, with zero dry-run writes', async () => {
  const x = await sequenceFixture(f),
    before = await snapshot();
  f.assertOwned();
  for (const k of ['Event', 'Receipt'] as const)
    await f.connection.db!.command({
      collMod: f.privateModels[k].collection.collectionName,
      validator: portfolioValidator(k, 'declared-v6'),
    });
  try {
    const r = await preparePortfolioStorage(f.connection);
    expect(r.apply).toBe(false);
    expect(r.upgrades).toHaveLength(2);
    await expect(verifyPortfolioStorage(f.connection)).rejects.toThrow(
      'PORTFOLIO_STORAGE_UNAVAILABLE',
    );
    await expect(advance(x)).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
    expect(await snapshot()).toBe(before);
  } finally {
    await preparePortfolioStorage(f.connection, true);
  }
  expect((await inspectPortfolioStorage(f.connection)).ready).toBe(true);
  expect(await snapshot()).toBe(before);
  await advance(x);
});
it('guards ordinary writes and enforces one advancement per closed position natively', async () => {
  const x = await sequenceFixture(f);
  await advance(x);
  const models = createDeclaredSequenceModels(f.connection),
    doc = (await models.Event.findOne({ operation: DECLARED_SEQUENCE_OPERATION }))!;
  expect(declaredSequenceEventSchema.safeParse(recordInput(doc)).success).toBe(true);
  await expect(doc.save()).rejects.toThrow();
  await expect(models.Event.updateOne({}, { $set: { reason: 'changed' } })).rejects.toThrow();
  const raw = doc.toObject({ transform: false });
  f.assertOwned();
  await expect(
    models.Event.collection.insertOne({
      ...raw,
      _id: new f.connection.base.Types.ObjectId(),
      eventId: randomUUID(),
      keyHash: 'd'.repeat(64),
      streamRevision: 99,
    }),
  ).rejects.toMatchObject({ code: 11000 });
});
it.each(['KNOWN', 'UNINITIALIZED'] as const)(
  'preserves synthetic %s trigger state without accepting a signal',
  async (state) => {
    const x = await sequenceFixture(f),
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
    ).toBe(1);
  },
);
it('rejects owner-wide UUID reuse for another portfolio and preserves the original receipt', async () => {
  const x = await sequenceFixture(f),
    key = randomUUID(),
    first = await advance(x, key);
  await f.repository.renamePortfolio(x.token, randomUUID(), {
    portfolioId: x.portfolioId,
    expectedPortfolioVersion: 1,
    name: 'Earlier artificial sequence',
  });
  const y = await sequenceFixture(f),
    before = await snapshot();
  await expect(advance(y, key)).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  expect(await snapshot()).toBe(before);
  expect(await advance(x, key)).toEqual(first);
});
it('refuses missing stock approval even for an otherwise valid frozen reference', async () => {
  const x = await sequenceFixture(f),
    before = await snapshot(),
    policy = purchasePolicy();
  policy.stocks = [];
  await expect(advance(x, randomUUID(), x.input, x.token, policy)).rejects.toMatchObject({
    code: 'STOCK_REFERENCE_UNAVAILABLE',
  });
  expect(await snapshot()).toBe(before);
});
