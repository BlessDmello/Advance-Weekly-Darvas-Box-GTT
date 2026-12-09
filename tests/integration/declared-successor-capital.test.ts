import { randomUUID } from 'node:crypto';
import { beforeAll, beforeEach, afterAll, it, expect, vi } from 'vitest';
import { createDeclaredSuccessorCapitalModels } from '../../packages/database/src/portfolio-record-schemas.js';
import { startPortfolioFixture, scopedPrivateRecords } from '../support/portfolio-fixtures.js';
import { successorCapitalFixture } from '../support/declared-successor-capital-fixtures.js';
import { purchasePolicy } from '../support/declared-purchase-fixtures.js';
import { chargeRequest } from '../support/declared-accounting-fixtures.js';
import { declaredSuccessorCapitalRecordSchema, stockRecordSchema } from '@darvas/contracts';
import { createMarketModels, stockReferenceFingerprint } from '@darvas/database';
import { recordInput } from '../../packages/database/src/models/market-options.js';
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
async function snapshot() {
  return JSON.stringify(
    await Promise.all(
      Object.values(f.privateModels).map((m) => m.collection.find({}).sort({ _id: 1 }).toArray()),
    ),
  );
}
function apply(
  x: Awaited<ReturnType<typeof successorCapitalFixture>>,
  key = randomUUID(),
  input = x.input,
) {
  return f.repository.applyCapitalOutcome(
    x.token,
    x.portfolioId,
    x.positionId,
    key,
    input,
    purchasePolicy(),
  );
}
it.each([0, 1])(
  'applies one declared outcome for owner role %s and preserves originals',
  async (actor) => {
    const x = await successorCapitalFixture(f, actor),
      originals = JSON.stringify(
        await f.privateModels.Trade.collection.find({}).sort({ _id: 1 }).toArray(),
      ),
      trigger = JSON.stringify(await f.privateModels.Trigger.collection.find({}).toArray());
    const result = await apply(x);
    expect(result.outcome).toMatchObject({
      postedIncrementPaise: '1060',
      previousTargetPaise: '10400',
      newTargetPaise: '11460',
      sequenceNo: 2,
      assurance: {
        evidenceKind: 'USER_DECLARED',
        brokerVerification: 'UNVERIFIED',
        screeningReady: false,
        actionable: false,
      },
    });
    expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
    expect(
      JSON.stringify(await f.privateModels.Trade.collection.find({}).sort({ _id: 1 }).toArray()),
    ).toBe(originals);
    expect(JSON.stringify(await f.privateModels.Trigger.collection.find({}).toArray())).toBe(
      trigger,
    );
    expect(
      (await f.repository.accounting(x.token, x.portfolioId, x.positionId)).accounting,
    ).toMatchObject({
      phase: 'CAPITAL_OUTCOME_APPLIED',
      capitalApplied: true,
      netRealizedGain: { exactDecimal: '31.8' },
    });
    expect(await f.repository.capitalOutcome(x.token, x.portfolioId, x.positionId)).toEqual({
      outcome: result.outcome,
      revisions: result.revisions,
    });
    expect(
      await f.repository.recordPurchase(x.token, x.buyKey, x.purchaseInput, purchasePolicy()),
    ).toEqual(x.buy);
    expect(await f.repository.recordSale(x.token, x.saleKey, x.sale, purchasePolicy())).toEqual(
      x.closed,
    );
    expect((await f.repository.trade(x.token, x.closed.trade.tradeId)).tradeId).toBe(
      x.closed.trade.tradeId,
    );
    expect(await f.repository.positions(x.token, x.portfolioId)).toHaveLength(2);
    expect(await f.repository.tradeAudit(x.token, x.closed.trade.tradeId)).toHaveLength(1);
    const before = await snapshot();
    await f.repository.capitalOutcome(x.token, x.portfolioId, x.positionId);
    await f.repository.accountingAudit(x.token, x.portfolioId, x.positionId);
    expect(await snapshot()).toBe(before);
  },
);
it('checks immutable receipt before stale revisions and rejects fresh-key double application', async () => {
  const x = await successorCapitalFixture(f),
    key = randomUUID(),
    first = await apply(x, key);
  await f.repository.renamePortfolio(x.token, randomUUID(), {
    portfolioId: x.portfolioId,
    name: 'Later metadata',
    expectedPortfolioVersion: 1,
  });
  const before = await snapshot();
  expect(await apply(x, key)).toEqual(first);
  await expect(apply(x, key, { ...x.input, reason: 'Changed intent' })).rejects.toMatchObject({
    code: 'IDEMPOTENCY_CONFLICT',
  });
  await expect(apply(x)).rejects.toMatchObject({ code: 'SEQUENCE_ALREADY_APPLIED' });
  expect(await snapshot()).toBe(before);
});
it.each([
  ['31.8', '0'],
  ['32.8', '-1'],
])('records exactly one zero-growth outcome with charge %s', async (fee, net) => {
  const x = await successorCapitalFixture(f),
    r = await f.repository.amendCharges(
      x.token,
      x.closed.trade.tradeId,
      randomUUID(),
      chargeRequest(x.closed, x.closed.trade.tradeId, fee),
    );
  const input = { ...x.input, expectedAccountingRevision: 1, expectedRevisions: r.revisions },
    key = randomUUID();
  const out = await apply(x, key, input);
  expect(out.outcome.sourceAccounting.netRealizedGain?.exactDecimal).toBe(net);
  expect(out.outcome.postedIncrementPaise).toBe('0');
  expect(out.outcome.newTargetPaise).toBe('10400');
  expect(await apply(x, key, input)).toEqual(out);
  await expect(apply(x, randomUUID(), input)).rejects.toMatchObject({
    code: 'SEQUENCE_ALREADY_APPLIED',
  });
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
});
it.each([
  'portfolioVersion',
  'streamRevision',
  'financialCommandRevision',
  'allocationRevision',
  'positionRevision',
  'targetRevision',
] as const)('rejects stale %s with no writes', async (field) => {
  const x = await successorCapitalFixture(f),
    before = await snapshot(),
    input = structuredClone(x.input);
  input.expectedRevisions[field]++;
  await expect(apply(x, randomUUID(), input)).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  expect(await snapshot()).toBe(before);
});
it('rejects stale accounting and incomplete charges without writes', async () => {
  const x = await successorCapitalFixture(f, 0, false),
    before = await snapshot();
  await expect(apply(x)).rejects.toMatchObject({ code: 'INCOMPLETE_ACTUAL_CHARGES' });
  await expect(
    apply(x, randomUUID(), { ...x.input, expectedAccountingRevision: 1 }),
  ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  expect(await snapshot()).toBe(before);
});
it.each([0, 2])('gives another Admin %s no private owner bypass', async (foreign) => {
  const x = await successorCapitalFixture(f, 1),
    token = f.actors[foreign]!.tokenHash,
    before = await snapshot();
  await expect(
    f.repository.applyCapitalOutcome(
      token,
      x.portfolioId,
      x.positionId,
      randomUUID(),
      x.input,
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await expect(
    f.repository.capitalOutcome(token, x.portfolioId, x.positionId),
  ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  expect(await snapshot()).toBe(before);
});
it('serializes competing applications and deduplicates identical commands', async () => {
  const x = await successorCapitalFixture(f),
    key = randomUUID();
  const results = await Promise.all([apply(x, key), apply(x, key)]);
  expect(results[0]).toEqual(results[1]);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
});
it('allows only one of two fresh-key outcomes', async () => {
  const x = await successorCapitalFixture(f),
    results = await Promise.allSettled([apply(x), apply(x)]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
});
it('serializes amendment versus application without applying stale fees', async () => {
  const x = await successorCapitalFixture(f),
    fee = chargeRequest(x.closed, x.closed.trade.tradeId, '1');
  const results = await Promise.allSettled([
    apply(x),
    f.repository.amendCharges(x.token, x.closed.trade.tradeId, randomUUID(), fee),
  ]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  const count = await f.privateModels.CapitalLedger.countDocuments();
  if (count === 2)
    expect(
      (await f.repository.capitalOutcome(x.token, x.portfolioId, x.positionId)).outcome
        .sourceAccounting.netRealizedGain?.exactDecimal,
    ).toBe('31.8');
  else
    expect(
      (await f.repository.accounting(x.token, x.portfolioId, x.positionId)).accounting
        .netRealizedGain?.exactDecimal,
    ).toBe('30.8');
});
it('blocks new fee amendments after application but replays their historical receipts', async () => {
  const x = await successorCapitalFixture(f),
    key = randomUUID(),
    req = chargeRequest(x.closed, x.closed.trade.tradeId, '1');
  const fee = await f.repository.amendCharges(x.token, x.closed.trade.tradeId, key, req),
    a = await f.repository.accounting(x.token, x.portfolioId, x.positionId);
  const input = { ...x.input, expectedRevisions: a.revisions, expectedAccountingRevision: 1 };
  await apply(x, randomUUID(), input);
  const before = await snapshot();
  expect(await f.repository.amendCharges(x.token, x.closed.trade.tradeId, key, req)).toEqual(fee);
  await expect(
    f.repository.amendCharges(
      x.token,
      x.closed.trade.tradeId,
      randomUUID(),
      chargeRequest(fee, x.closed.trade.tradeId, null, false),
    ),
  ).rejects.toMatchObject({ code: 'RECONCILIATION_REQUIRED' });
  expect(
    (await f.repository.accountingAudit(x.token, x.portfolioId, x.positionId)).rows[0]!.accounting
      .capitalApplied,
  ).toBe(false);
  expect(await snapshot()).toBe(before);
});
it('rolls back late receipt failure', async () => {
  const x = await successorCapitalFixture(f),
    before = await snapshot(),
    models = createDeclaredSuccessorCapitalModels(f.connection);
  const spy = vi
    .spyOn(models.Receipt.collection, 'insertOne')
    .mockRejectedValueOnce(new Error('Synthetic insert failure'));
  try {
    await expect(apply(x)).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
  } finally {
    spy.mockRestore();
  }
  expect(await snapshot()).toBe(before);
});
it.each([true, false])('recovers unknown commit outcome committed=%s', async (committed) => {
  const x = await successorCapitalFixture(f),
    before = await snapshot(),
    start = f.connection.startSession.bind(f.connection),
    key = randomUUID();
  const spy = vi.spyOn(f.connection, 'startSession').mockImplementationOnce(async (...args) => {
    const s = await start(...args),
      commit = s.commitTransaction.bind(s);
    let done = false;
    s.commitTransaction = async () => {
      if (committed && !done) {
        await commit();
        done = true;
      }
      throw Object.assign(new Error('Artificial missing acknowledgement'), {
        hasErrorLabel: (l: string) => l === 'UnknownTransactionCommitResult',
      });
    };
    return s;
  });
  try {
    if (committed) {
      const out = await apply(x, key);
      expect(await apply(x, key)).toEqual(out);
      expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
    } else {
      await expect(apply(x, key)).rejects.toMatchObject({ code: 'COMMAND_OUTCOME_UNCERTAIN' });
      expect(await snapshot()).toBe(before);
    }
  } finally {
    spy.mockRestore();
  }
});
it.each(['expired', 'revoked', 'disabled-user', 'disabled-family'] as const)(
  'rechecks %s before outcome receipt recovery',
  async (mode) => {
    const x = await successorCapitalFixture(f),
      key = randomUUID();
    await apply(x, key);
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
    await expect(apply(x, key)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(
      f.repository.capitalOutcome(x.token, x.portfolioId, x.positionId),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  },
);
it('refuses tampered mutable allocation even when its schema is valid', async () => {
  const x = await successorCapitalFixture(f);
  f.assertOwned();
  await f.privateModels.Allocation.collection.updateOne(
    { portfolioId: new f.connection.base.Types.ObjectId(x.portfolioId) },
    { $set: { initialTargetPaise: '20000', currentTargetPaise: '20000' } },
  );
  const before = await snapshot();
  await expect(apply(x)).rejects.toMatchObject({ code: 'POSITION_HISTORY_UNAVAILABLE' });
  expect(await snapshot()).toBe(before);
});
it('fails closed for corrupt applied calculation evidence', async () => {
  const x = await successorCapitalFixture(f);
  await apply(x);
  f.assertOwned();
  await f.privateModels.CapitalLedger.collection.updateOne(
    { closedPositionId: new f.connection.base.Types.ObjectId(x.positionId) },
    { $set: { 'outcome.reason': 'Unaudited replacement' } },
  );
  const before = await snapshot();
  await expect(
    f.repository.capitalOutcome(x.token, x.portfolioId, x.positionId),
  ).rejects.toMatchObject({ code: 'POSITION_HISTORY_UNAVAILABLE' });
  await expect(apply(x)).rejects.toMatchObject({ code: 'POSITION_HISTORY_UNAVAILABLE' });
  expect(await snapshot()).toBe(before);
});
it('rejects same-owner UUID reuse for another portfolio without leaking its receipt', async () => {
  const x = await successorCapitalFixture(f),
    key = randomUUID(),
    original = await apply(x, key);
  await f.repository.renamePortfolio(x.token, randomUUID(), {
    portfolioId: x.portfolioId,
    expectedPortfolioVersion: 1,
    name: 'Original artificial ledger',
  });
  const y = await successorCapitalFixture(f),
    before = await snapshot();
  await expect(apply(y, key)).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  expect(await snapshot()).toBe(before);
  expect(await apply(x, key)).toEqual(original);
});
it('blocks active reconciliation without executing it', async () => {
  const x = await successorCapitalFixture(f),
    a = f.actors[0]!,
    value = scopedPrivateRecords({
      ownerId: a.ownerId,
      familyId: a.familyId,
      portfolioId: x.portfolioId,
    }).Reconciliation;
  const doc = new f.privateModels.Reconciliation(value);
  await doc.validate();
  f.assertOwned();
  await f.privateModels.Reconciliation.collection.insertOne({
    ...doc.toObject({ transform: false }),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const before = await snapshot();
  await expect(apply(x)).rejects.toMatchObject({ code: 'RECONCILIATION_REQUIRED' });
  expect(await snapshot()).toBe(before);
});
it('denies inactive stock application while preserving historical applied reads', async () => {
  const x = await successorCapitalFixture(f),
    stocks = createMarketModels(f.connection).Stock,
    doc = (await stocks.findById(x.closed.trade.stockId))!;
  f.assertOwned();
  try {
    await stocks.collection.updateOne({ _id: doc._id }, { $set: { status: 'INACTIVE' } });
    await expect(apply(x)).rejects.toMatchObject({ code: 'STOCK_REFERENCE_UNAVAILABLE' });
    expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(1);
    await stocks.collection.updateOne({ _id: doc._id }, { $set: { status: 'ACTIVE' } });
    const key = randomUUID(),
      out = await apply(x, key);
    await stocks.collection.updateOne({ _id: doc._id }, { $set: { status: 'INACTIVE' } });
    expect(
      (await f.repository.capitalOutcome(x.token, x.portfolioId, x.positionId)).outcome,
    ).toEqual(out.outcome);
    expect(await apply(x, key)).toEqual(out);
  } finally {
    await stocks.collection.updateOne({ _id: doc._id }, { $set: { status: 'ACTIVE' } });
  }
});
it('registers guarded declared capital models without permitting ordinary writes', async () => {
  const x = await successorCapitalFixture(f);
  await apply(x);
  const models = createDeclaredSuccessorCapitalModels(f.connection),
    record = await models.CapitalLedger.findOne({
      closedPositionId: new f.connection.base.Types.ObjectId(x.positionId),
    });
  if (!record) throw new Error('Missing synthetic capital outcome.');
  expect(declaredSuccessorCapitalRecordSchema.safeParse(recordInput(record)).success).toBe(true);
  await expect(record!.save()).rejects.toThrow('append-only');
  await expect(
    models.CapitalLedger.updateOne({}, { $set: { reason: 'changed' } }),
  ).rejects.toThrow();
});
it('requires explicit recognized v10 preparation without rewriting financial records', async () => {
  const { portfolioValidator } = await import('../../packages/database/src/portfolio-models.js');
  const { preparePortfolioStorage, verifyPortfolioStorage, inspectPortfolioStorage } =
    await import('@darvas/database');
  const x = await successorCapitalFixture(f),
    before = await snapshot();
  f.assertOwned();
  for (const k of ['CapitalLedger', 'Event', 'Receipt'] as const)
    await f.connection.db!.command({
      collMod: f.privateModels[k].collection.collectionName,
      validator: portfolioValidator(k, 'declared-v10'),
    });
  try {
    const dry = await preparePortfolioStorage(f.connection);
    expect(dry.apply).toBe(false);
    expect(dry.upgrades).toHaveLength(3);
    await expect(verifyPortfolioStorage(f.connection)).rejects.toThrow(
      'PORTFOLIO_STORAGE_UNAVAILABLE',
    );
    await expect(apply(x)).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
    expect(await snapshot()).toBe(before);
  } finally {
    await preparePortfolioStorage(f.connection, true);
  }
  expect((await inspectPortfolioStorage(f.connection)).ready).toBe(true);
  expect(await snapshot()).toBe(before);
  expect((await apply(x)).outcome.postedIncrementPaise).toBe('1060');
});
it('requires current approved stock identity and reviews a changed frozen fingerprint', async () => {
  const x = await successorCapitalFixture(f),
    stocks = createMarketModels(f.connection).Stock,
    doc = (await stocks.findById(x.closed.trade.stockId))!;
  const original = stockRecordSchema.parse(recordInput(doc));
  f.assertOwned();
  try {
    await stocks.collection.updateOne({ _id: doc._id }, { $set: { symbol: 'ARTIFICIAL2' } });
    const changed = stockRecordSchema.parse(recordInput((await stocks.findById(doc._id))!));
    await expect(apply(x)).rejects.toMatchObject({ code: 'STOCK_REFERENCE_UNAVAILABLE' });
    const policy = purchasePolicy();
    policy.stocks = policy.stocks.map((s) => ({
      ...s,
      fingerprint: stockReferenceFingerprint(changed),
    }));
    await expect(
      f.repository.applyCapitalOutcome(
        x.token,
        x.portfolioId,
        x.positionId,
        randomUUID(),
        x.input,
        policy,
      ),
    ).rejects.toMatchObject({ code: 'REFERENCE_REVIEW_REQUIRED' });
    expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(1);
  } finally {
    await stocks.collection.updateOne({ _id: doc._id }, { $set: { symbol: original.symbol } });
  }
});

it('retains predecessor outcome, all original receipts, closure snapshots and no sequence 3 after successor application', async () => {
  const x = await successorCapitalFixture(f),
    key = randomUUID(),
    out = await apply(x, key);
  expect(
    (await f.repository.capitalOutcome(x.token, x.portfolioId, x.predecessorPositionId)).outcome,
  ).toEqual(x.applied.outcome);
  expect(
    (await f.repository.accounting(x.token, x.portfolioId, x.predecessorPositionId)).accounting,
  ).toMatchObject({ capitalApplied: true, netRealizedGain: { exactDecimal: '12' } });
  expect(
    await f.repository.recordPurchase(x.token, x.buyKey, x.purchaseInput, purchasePolicy()),
  ).toEqual(x.buy);
  expect(await f.repository.recordSale(x.token, x.saleKey, x.sale, purchasePolicy())).toEqual(
    x.closed,
  );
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
  const position = (await f.repository.positions(x.token, x.portfolioId)).find(
    (p) => p.record.positionId === x.positionId,
  )!.record;
  expect(position).toMatchObject({
    status: 'CLOSED',
    sequenceNo: 2,
    accounting: { capitalApplied: false, netGainAvailability: 'NOT_CALCULATED' },
  });
  expect(
    (await f.repository.listRecords(x.token, x.portfolioId, 'Allocation'))[0]!.record,
  ).toMatchObject({
    sequenceNo: 2,
    currentPositionId: x.positionId,
    initialTargetPaise: '10000',
    currentTargetPaise: '11460',
  });
  await expect(
    f.repository.advanceSequence(
      x.token,
      x.portfolioId,
      x.stockId,
      randomUUID(),
      {
        ...x.advancementInput,
        priorPositionId: x.positionId,
        priorOutcomeId: out.outcome.outcomeId,
        expectedRevisions: out.revisions,
      },
      purchasePolicy(),
    ),
  ).rejects.toThrow();
});
it.each([
  'origin',
  'predecessor',
  'charge-audit',
  'successor-outcome-event',
  'successor-outcome-receipt',
] as const)('fails closed for corrupt complete chain %s', async (mode) => {
  const x = await successorCapitalFixture(f),
    out = await apply(x);
  f.assertOwned();
  if (mode === 'origin')
    await f.privateModels.Position.collection.updateOne(
      { positionId: new f.connection.base.Types.ObjectId(x.positionId) },
      { $set: { 'origin.currentTargetPaise': '99999' } },
    );
  if (mode === 'predecessor')
    await f.privateModels.TradeAudit.collection.deleteOne({
      tradeId: new f.connection.base.Types.ObjectId(x.predecessorBuy.trade.tradeId),
      action: 'CREATED',
    });
  if (mode === 'charge-audit')
    await f.privateModels.TradeAudit.collection.deleteOne({ action: 'CHARGES_REVISED' });
  if (mode === 'successor-outcome-event')
    await f.privateModels.Event.collection.deleteOne({ eventId: out.eventId });
  if (mode === 'successor-outcome-receipt')
    await f.privateModels.Receipt.collection.deleteOne({ auditEventId: out.eventId });
  await expect(f.repository.capitalOutcome(x.token, x.portfolioId, x.positionId)).rejects.toThrow();
  await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toThrow();
});
