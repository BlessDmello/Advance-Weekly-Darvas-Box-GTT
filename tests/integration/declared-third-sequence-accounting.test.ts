import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  marketFingerprint,
  preparePortfolioStorage,
  verifyPortfolioStorage,
  inspectPortfolioStorage,
  createMarketModels,
} from '@darvas/database';
import { portfolioValidator } from '../../packages/database/src/portfolio-models.js';
import { createDeclaredThirdSequenceAccountingModels } from '../../packages/database/src/portfolio-record-schemas.js';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import { thirdSequenceAccountingFixture } from '../support/declared-third-sequence-accounting-fixtures.js';
import { chargeRequest } from '../support/declared-accounting-fixtures.js';
import { syntheticStock } from '../support/market-records.js';
import { purchasePolicy, initializePurchase } from '../support/declared-purchase-fixtures.js';
let f: Awaited<ReturnType<typeof startPortfolioFixture>>;
beforeAll(async () => {
  f = await startPortfolioFixture();
});
beforeEach(async () => {
  await f.reset();
  await createMarketModels(f.connection).Stock.collection.updateMany(
    {},
    {
      $set: { companyName: syntheticStock().companyName, status: 'ACTIVE' },
    },
  );
});
afterAll(async () => {
  vi.restoreAllMocks();
  await f?.close();
});
async function snapshot() {
  const rows = [];
  for (const [k, m] of Object.entries(f.privateModels))
    rows.push([k, await m.collection.find({}).sort({ _id: 1 }).toArray()]);
  return marketFingerprint(rows);
}
it.each([0, 1])('records exact private declared accounting for owner role %s', async (actor) => {
  const x = await thirdSequenceAccountingFixture(f, actor),
    beforeTrade = await f.privateModels.Trade.collection.find({}).sort({ _id: 1 }).toArray(),
    beforePosition = await f.privateModels.Position.collection.find({}).sort({ _id: 1 }).toArray();
  const a = await f.repository.amendCharges(
    x.token,
    x.buy.trade.tradeId,
    randomUUID(),
    chargeRequest(x.closed, x.buy.trade.tradeId, '1.00'),
  );
  expect(a.accounting.netRealizedGain).toBeNull();
  const b = await f.repository.amendCharges(
    x.token,
    x.closed.trade.tradeId,
    randomUUID(),
    chargeRequest(a, x.closed.trade.tradeId, '2.00'),
  );
  expect(b.accounting).toMatchObject({
    availability: 'AVAILABLE',
    netRealizedGain: { exactDecimal: '28.8' },
    capitalApplied: false,
    accountingRevision: 2,
  });
  const read = await f.repository.accounting(x.token, x.portfolioId, x.closed.position.positionId);
  expect(read.accounting).toEqual(b.accounting);
  expect(await f.repository.trade(x.token, x.buy.trade.tradeId)).toMatchObject({
    revision: 2,
    chargeRevision: 2,
    currentCharges: { amount: '1.00' },
    source: { charges: { amount: null } },
  });
  expect(
    (await f.repository.tradeAudit(x.token, x.buy.trade.tradeId)).map((r) => r.record.action),
  ).toEqual(['CREATED', 'CHARGES_REVISED']);
  expect(await f.privateModels.Trade.collection.find({}).sort({ _id: 1 }).toArray()).toEqual(
    beforeTrade,
  );
  expect(await f.privateModels.Position.collection.find({}).sort({ _id: 1 }).toArray()).toEqual(
    beforePosition,
  );
  expect(await f.privateModels.CapitalLedger.countDocuments({})).toBe(2);
  expect(
    (await f.repository.listRecords(x.token, x.portfolioId, 'Allocation'))[0]!.record,
  ).toMatchObject({ currentTargetPaise: '11460', sequenceNo: 3 });
});
it('computes revision-zero accounting with no writes for initially FINAL charges', async () => {
  const x = await thirdSequenceAccountingFixture(f, 0, true),
    before = await snapshot();
  expect(
    (await f.repository.accounting(x.token, x.portfolioId, x.closed.position.positionId))
      .accounting,
  ).toMatchObject({ accountingRevision: 0, netRealizedGain: { exactDecimal: '31.8' } });
  expect(await snapshot()).toBe(before);
});
it('preserves original purchase and sale receipts through multiple charge corrections', async () => {
  const x = await thirdSequenceAccountingFixture(f);
  const a = await f.repository.amendCharges(
    x.token,
    x.buy.trade.tradeId,
    randomUUID(),
    chargeRequest(x.closed, x.buy.trade.tradeId, '1'),
  );
  const key = randomUUID(),
    body = chargeRequest(a, x.closed.trade.tradeId, '2'),
    b = await f.repository.amendCharges(x.token, x.closed.trade.tradeId, key, body);
  const c = await f.repository.amendCharges(
    x.token,
    x.closed.trade.tradeId,
    randomUUID(),
    chargeRequest(b, x.closed.trade.tradeId, null, false),
  );
  expect(c.accounting).toMatchObject({ availability: 'INCOMPLETE', netRealizedGain: null });
  expect(await f.repository.amendCharges(x.token, x.closed.trade.tradeId, key, body)).toEqual(b);
  expect(
    (await f.repository.accounting(x.token, x.portfolioId, x.closed.position.positionId)).accounting
      .netRealizedGain,
  ).toBeNull();
  expect(await f.repository.recordPurchase(x.token, x.buyKey, x.input, purchasePolicy())).toEqual(
    x.buy,
  );
  expect(await f.repository.recordSale(x.token, x.saleKey, x.sale, purchasePolicy())).toEqual(
    x.closed,
  );
  const h = await f.repository.accountingAudit(
    x.token,
    x.portfolioId,
    x.closed.position.positionId,
  );
  expect(h.rows.map((e) => e.accounting.availability)).toEqual([
    'INCOMPLETE',
    'AVAILABLE',
    'INCOMPLETE',
  ]);
  expect(h.rows[1]!.accounting.netRealizedGain!.exactDecimal).toBe('28.8');
});
it.each(['zero', 'negative', 'fractional'] as const)(
  'supports %s net without applying capital',
  async (mode) => {
    const x = await thirdSequenceAccountingFixture(f, 0, true);
    const fees = mode === 'zero' ? '31.8' : mode === 'negative' ? '32.8' : '31.79999';
    const r = await f.repository.amendCharges(
      x.token,
      x.buy.trade.tradeId,
      randomUUID(),
      chargeRequest(x.closed, x.buy.trade.tradeId, fees),
    );
    expect(r.accounting.netRealizedGain!.exactDecimal).toBe(
      mode === 'zero' ? '0' : mode === 'negative' ? '-1' : '0.00001',
    );
    expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
  },
);
it('checks matching receipt before stale revisions and rejects altered intent', async () => {
  const x = await thirdSequenceAccountingFixture(f),
    key = randomUUID(),
    body = chargeRequest(x.closed, x.buy.trade.tradeId, '0');
  const r = await f.repository.amendCharges(x.token, x.buy.trade.tradeId, key, body);
  expect(
    await f.repository.amendCharges(x.token, x.buy.trade.tradeId, key.toUpperCase(), body),
  ).toEqual(r);
  await expect(
    f.repository.amendCharges(x.token, x.buy.trade.tradeId, key, { ...body, reason: 'Different' }),
  ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
});
it.each(['trade', 'charge', 'accounting', 'financial', 'position', 'target'] as const)(
  'rejects stale %s without writes',
  async (mode) => {
    const x = await thirdSequenceAccountingFixture(f),
      r = chargeRequest(x.closed, x.buy.trade.tradeId);
    if (mode === 'trade') r.expectedTradeRevision++;
    if (mode === 'charge') r.expectedChargeRevision++;
    if (mode === 'accounting') r.expectedAccountingRevision++;
    if (mode === 'financial') r.expectedRevisions.financialCommandRevision++;
    if (mode === 'position') r.expectedRevisions.positionRevision++;
    if (mode === 'target') r.expectedRevisions.targetRevision++;
    const before = await snapshot();
    await expect(
      f.repository.amendCharges(x.token, x.buy.trade.tradeId, randomUUID(), r),
    ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
    expect(await snapshot()).toBe(before);
  },
);
it.each([
  [0, 1],
  [0, 2],
  [1, 0],
])('denies foreign owner %s including Admin access to charges/accounting', async (owner, actor) => {
  const x = await thirdSequenceAccountingFixture(f, owner);
  const token = f.actors[actor]!.tokenHash;
  const before = await snapshot();
  await expect(
    f.repository.amendCharges(
      token,
      x.buy.trade.tradeId,
      randomUUID(),
      chargeRequest(x.closed, x.buy.trade.tradeId),
    ),
  ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await expect(
    f.repository.accounting(token, x.portfolioId, x.closed.position.positionId),
  ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  await expect(
    f.repository.accountingAudit(token, x.portfolioId, x.closed.position.positionId),
  ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  expect(await snapshot()).toBe(before);
});
it('rejects open positions without disrupting future purchases', async () => {
  const x = await initializePurchase(f),
    buy = await f.repository.recordPurchase(x.token, randomUUID(), x.input, purchasePolicy());
  const body = {
    reason: 'Actual charges',
    changes: { charges: { completeness: 'FINAL', amount: '0', evidenceReference: 'Synthetic' } },
    expectedRevisions: {
      ...x.input.expectedRevisions,
      streamRevision: buy.stream.streamRevision,
      financialCommandRevision: buy.stream.financialCommandRevision,
      allocationRevision: buy.stream.allocationRevision,
      positionRevision: 1,
      targetRevision: 1,
    },
    expectedTradeRevision: 1,
    expectedChargeRevision: 1,
    expectedAccountingRevision: 0,
  };
  await expect(
    f.repository.amendCharges(x.token, buy.trade.tradeId, randomUUID(), body),
  ).rejects.toMatchObject({ code: 'POSITION_NOT_CLOSED' });
});
it('serializes different-trade amendments and rejects stale concurrent accounting', async () => {
  const x = await thirdSequenceAccountingFixture(f);
  const r = await Promise.allSettled([
    f.repository.amendCharges(
      x.token,
      x.buy.trade.tradeId,
      randomUUID(),
      chargeRequest(x.closed, x.buy.trade.tradeId),
    ),
    f.repository.amendCharges(
      x.token,
      x.closed.trade.tradeId,
      randomUUID(),
      chargeRequest(x.closed, x.closed.trade.tradeId),
    ),
  ]);
  expect(r.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
  expect(r.filter((v) => v.status === 'rejected')).toHaveLength(1);
  expect(
    await f.privateModels.Event.countDocuments({
      operation: 'AMEND_DECLARED_CHARGES',
      positionId: new f.connection.base.Types.ObjectId(x.closed.position.positionId),
    }),
  ).toBe(1);
});
it('deduplicates concurrent identical keys', async () => {
  const x = await thirdSequenceAccountingFixture(f),
    key = randomUUID(),
    body = chargeRequest(x.closed, x.buy.trade.tradeId);
  const [a, b] = await Promise.all([
    f.repository.amendCharges(x.token, x.buy.trade.tradeId, key, body),
    f.repository.amendCharges(x.token, x.buy.trade.tradeId, key, body),
  ]);
  expect(a).toEqual(b);
  expect(
    await f.privateModels.TradeAudit.countDocuments({
      action: 'CHARGES_REVISED',
      positionId: new f.connection.base.Types.ObjectId(x.closed.position.positionId),
    }),
  ).toBe(1);
});
it('rolls back all changes on late receipt insertion failure', async () => {
  const x = await thirdSequenceAccountingFixture(f),
    before = await snapshot(),
    m = createDeclaredThirdSequenceAccountingModels(f.connection);
  const spy = vi
    .spyOn(m.Receipt.collection, 'insertOne')
    .mockRejectedValueOnce(new Error('Synthetic storage failure'));
  try {
    await expect(
      f.repository.amendCharges(
        x.token,
        x.buy.trade.tradeId,
        randomUUID(),
        chargeRequest(x.closed, x.buy.trade.tradeId),
      ),
    ).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
  } finally {
    spy.mockRestore();
  }
  expect(await snapshot()).toBe(before);
});
it('fails closed if an amendment audit or assessment is missing or inconsistent', async () => {
  const x = await thirdSequenceAccountingFixture(f);
  await f.repository.amendCharges(
    x.token,
    x.buy.trade.tradeId,
    randomUUID(),
    chargeRequest(x.closed, x.buy.trade.tradeId),
  );
  await f.privateModels.TradeAudit.collection.deleteOne({ action: 'CHARGES_REVISED' });
  await expect(
    f.repository.accounting(x.token, x.portfolioId, x.closed.position.positionId),
  ).rejects.toMatchObject({ code: 'POSITION_HISTORY_UNAVAILABLE' });
  await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toMatchObject({
    code: 'POSITION_HISTORY_UNAVAILABLE',
  });
});
it('requires explicit exact v14 upgrade with zero record rewrites', async () => {
  const x = await thirdSequenceAccountingFixture(f),
    before = await snapshot();
  for (const key of ['TradeAudit', 'Event', 'Receipt'] as const)
    await f.connection.db!.command({
      collMod: f.privateModels[key].collection.collectionName,
      validator: portfolioValidator(key, 'declared-v14'),
    });
  try {
    const dry = await preparePortfolioStorage(f.connection);
    expect(dry.upgrades).toHaveLength(3);
    await expect(verifyPortfolioStorage(f.connection)).rejects.toThrow(
      'PORTFOLIO_STORAGE_UNAVAILABLE',
    );
    expect((await inspectPortfolioStorage(f.connection)).upgrades).toHaveLength(3);
    expect(await snapshot()).toBe(before);
  } finally {
    await preparePortfolioStorage(f.connection, true);
  }
  expect(await snapshot()).toBe(before);
  expect(
    (await f.repository.accounting(x.token, x.portfolioId, x.closed.position.positionId)).accounting
      .accountingRevision,
  ).toBe(0);
});

it.each([true, false])(
  'recovers unknown commit with committed=%s without blind mutation replay',
  async (committed) => {
    const x = await thirdSequenceAccountingFixture(f),
      before = await snapshot(),
      start = f.connection.startSession.bind(f.connection);
    const spy = vi.spyOn(f.connection, 'startSession').mockImplementationOnce(async (...args) => {
      const session = await start(...args),
        commit = session.commitTransaction.bind(session);
      let done = false;
      session.commitTransaction = async () => {
        if (committed && !done) {
          await commit();
          done = true;
        }
        throw Object.assign(new Error('Synthetic lost ack'), {
          hasErrorLabel: (l: string) => l === 'UnknownTransactionCommitResult',
        });
      };
      return session;
    });
    try {
      const promise = f.repository.amendCharges(
        x.token,
        x.buy.trade.tradeId,
        randomUUID(),
        chargeRequest(x.closed, x.buy.trade.tradeId),
      );
      if (committed) {
        expect((await promise).accounting.accountingRevision).toBe(1);
        expect(
          await f.privateModels.Event.countDocuments({
            operation: 'AMEND_DECLARED_CHARGES',
            positionId: new f.connection.base.Types.ObjectId(x.closed.position.positionId),
          }),
        ).toBe(1);
      } else {
        await expect(promise).rejects.toMatchObject({ code: 'COMMAND_OUTCOME_UNCERTAIN' });
        expect(await snapshot()).toBe(before);
      }
    } finally {
      spy.mockRestore();
    }
  },
);
it.each(['expired', 'revoked', 'disabled-user', 'disabled-family'] as const)(
  'revalidates %s before charge receipt recovery',
  async (mode) => {
    const x = await thirdSequenceAccountingFixture(f),
      key = randomUUID(),
      r = chargeRequest(x.closed, x.buy.trade.tradeId);
    await f.repository.amendCharges(x.token, x.buy.trade.tradeId, key, r);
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
    await expect(
      f.repository.amendCharges(x.token, x.buy.trade.tradeId, key, r),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  },
);
it('paginates accounting by its fenced revision, independent of MongoDB insertion IDs', async () => {
  const x = await thirdSequenceAccountingFixture(f);
  const a = await f.repository.amendCharges(
    x.token,
    x.buy.trade.tradeId,
    randomUUID(),
    chargeRequest(x.closed, x.buy.trade.tradeId),
  );
  await f.repository.amendCharges(
    x.token,
    x.closed.trade.tradeId,
    randomUUID(),
    chargeRequest(a, x.closed.trade.tradeId),
  );
  const page = await f.repository.accountingAudit(
    x.token,
    x.portfolioId,
    x.closed.position.positionId,
    { limit: 1, afterRevision: 1 },
  );
  expect(page.rows).toHaveLength(1);
  expect(page.rows[0]!.accounting.accountingRevision).toBe(2);
});

it('retains model guards and unique charge/accounting revisions', async () => {
  const x = await thirdSequenceAccountingFixture(f),
    r = await f.repository.amendCharges(
      x.token,
      x.buy.trade.tradeId,
      randomUUID(),
      chargeRequest(x.closed, x.buy.trade.tradeId),
    ),
    m = createDeclaredThirdSequenceAccountingModels(f.connection);
  await expect(m.Event.updateOne({}, { $set: { accountingRevision: 9 } })).rejects.toThrow();
  const raw = await m.Event.collection.findOne({ eventId: r.eventId });
  await expect(
    m.Event.collection.insertOne({
      ...raw!,
      _id: new f.connection.base.Types.ObjectId(),
      eventId: randomUUID(),
      keyHash: 'a'.repeat(64),
    }),
  ).rejects.toMatchObject({ code: 11000 });
});

it('fails closed when the financial control advances without corresponding charge evidence', async () => {
  const x = await thirdSequenceAccountingFixture(f);
  await f.repository.amendCharges(
    x.token,
    x.buy.trade.tradeId,
    randomUUID(),
    chargeRequest(x.closed, x.buy.trade.tradeId),
  );
  await f.privateModels.Allocation.collection.updateOne(
    { portfolioId: new f.connection.base.Types.ObjectId(x.portfolioId) },
    { $inc: { financialCommandRevision: 1 } },
  );
  for (const read of [
    () => f.repository.trade(x.token, x.buy.trade.tradeId),
    () => f.repository.positions(x.token, x.portfolioId),
    () => f.repository.accounting(x.token, x.portfolioId, x.closed.position.positionId),
  ])
    await expect(read()).rejects.toMatchObject({ code: 'POSITION_HISTORY_UNAVAILABLE' });
});

it('allows historical fees after current identity becomes inactive and preserves all original receipts', async () => {
  const x = await thirdSequenceAccountingFixture(f),
    key = randomUUID(),
    body = chargeRequest(x.closed, x.buy.trade.tradeId, '1');
  const { createMarketModels } = await import('@darvas/database');
  const stock = createMarketModels(f.connection).Stock;
  await stock.collection.updateOne(
    { _id: new f.connection.base.Types.ObjectId(x.stockId) },
    { $set: { status: 'INACTIVE' } },
  );
  try {
    const r = await f.repository.amendCharges(x.token, x.buy.trade.tradeId, key, body);
    const same = chargeRequest(r, x.buy.trade.tradeId, '1');
    const reaffirm = await f.repository.amendCharges(
      x.token,
      x.buy.trade.tradeId,
      randomUUID(),
      same,
    );
    expect(reaffirm.accounting.accountingRevision).toBe(2);
    expect(await f.repository.amendCharges(x.token, x.buy.trade.tradeId, key, body)).toEqual(r);
    expect(await f.repository.recordPurchase(x.token, x.buyKey, x.input, purchasePolicy())).toEqual(
      x.buy,
    );
    expect(await f.repository.recordSale(x.token, x.saleKey, x.sale, purchasePolicy())).toEqual(
      x.closed,
    );
    expect(
      await f.repository.recordSale(
        x.token,
        x.predecessorSaleKey,
        x.predecessorSale,
        purchasePolicy(),
      ),
    ).toEqual(x.predecessorClosed);
    expect(
      (
        await f.repository.accounting(
          x.token,
          x.portfolioId,
          x.predecessorClosed.position.positionId,
        )
      ).accounting,
    ).toMatchObject({ capitalApplied: true, netRealizedGain: { exactDecimal: '31.8' } });
  } finally {
    await stock.collection.updateOne(
      { _id: new f.connection.base.Types.ObjectId(x.stockId) },
      { $set: { status: 'ACTIVE' } },
    );
  }
});
it('restores FINAL after demotion without overwriting the original execution or historical assessments', async () => {
  const x = await thirdSequenceAccountingFixture(f, 0, true),
    a = await f.repository.amendCharges(
      x.token,
      x.buy.trade.tradeId,
      randomUUID(),
      chargeRequest(x.closed, x.buy.trade.tradeId, null, false),
    );
  expect(a.accounting).toMatchObject({
    netRealizedGain: null,
    buyCharges: null,
    sellCharges: null,
    gainClassification: null,
  });
  const b = await f.repository.amendCharges(
    x.token,
    x.buy.trade.tradeId,
    randomUUID(),
    chargeRequest(a, x.buy.trade.tradeId, '0.00001'),
  );
  expect(b.accounting.netRealizedGain!.exactDecimal).toBe('31.79999');
  const history = await f.repository.accountingAudit(
    x.token,
    x.portfolioId,
    x.closed.position.positionId,
  );
  expect(history.initialAssessment.netRealizedGain!.exactDecimal).toBe('31.8');
  expect(history.rows[0]!.accounting.netRealizedGain).toBeNull();
  expect((await f.repository.trade(x.token, x.buy.trade.tradeId)).source.charges.amount).toBe('0');
});
it.each(['originHash', 'originalEvidenceHash', 'assessment', 'predecessor'] as const)(
  'rejects damaged successor fee %s',
  async (mode) => {
    const x = await thirdSequenceAccountingFixture(f),
      r = await f.repository.amendCharges(
        x.token,
        x.buy.trade.tradeId,
        randomUUID(),
        chargeRequest(x.closed, x.buy.trade.tradeId),
      );
    if (mode === 'predecessor')
      await f.privateModels.TradeAudit.collection.deleteOne({
        tradeId: new f.connection.base.Types.ObjectId(x.predecessorBuy.trade.tradeId),
        action: 'CREATED',
      });
    else
      await f.privateModels.Event.collection.updateOne(
        { eventId: r.eventId },
        {
          $set: {
            [mode === 'assessment' ? 'result.accounting.grossGain.exactDecimal' : mode]:
              mode === 'assessment' ? '999' : 'f'.repeat(64),
          },
        },
      );
    await expect(
      f.repository.accounting(x.token, x.portfolioId, x.closed.position.positionId),
    ).rejects.toThrow();
  },
);

it('rejects orphan fee audits on an OPEN third position', async () => {
  const { thirdClosureFixture } =
    await import('../support/declared-third-sequence-accounting-fixtures.js');
  const x = await thirdClosureFixture(f);
  const raw = await f.privateModels.TradeAudit.collection.findOne({
    action: 'CREATED',
    tradeId: new f.connection.base.Types.ObjectId(x.first.trade.tradeId),
  });
  await f.privateModels.TradeAudit.collection.insertOne(
    {
      ...raw!,
      _id: new f.connection.base.Types.ObjectId(),
      action: 'CHARGES_REVISED',
      auditEventId: randomUUID(),
      fromRevision: 1,
      toRevision: 2,
    },
    { bypassDocumentValidation: true },
  );
  await expect(f.repository.positions(x.token, x.portfolioId)).rejects.toThrow();
});

it('preserves both predecessor outcomes and advancement receipts after third fees', async () => {
  const x = await thirdSequenceAccountingFixture(f);
  await f.repository.amendCharges(
    x.token,
    x.buy.trade.tradeId,
    randomUUID(),
    chargeRequest(x.closed, x.buy.trade.tradeId, '1'),
  );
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
      x.predecessorClosed.position.positionId,
      x.successorCapitalKey,
      x.successorCapitalInput,
      purchasePolicy(),
    ),
  ).toEqual(x.successorOutcome);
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
});
it.each(['0', '31.8', '32.8'])(
  'denies third capital regardless of accounting amount %s',
  async (fee) => {
    const x = await thirdSequenceAccountingFixture(f, 0, true);
    const a = await f.repository.amendCharges(
      x.token,
      x.buy.trade.tradeId,
      randomUUID(),
      chargeRequest(x.closed, x.buy.trade.tradeId, fee),
    );
    const before = await snapshot();
    await expect(
      f.repository.applyCapitalOutcome(
        x.token,
        x.portfolioId,
        x.closed.position.positionId,
        randomUUID(),
        {
          confirmed: true,
          reason: 'Artificial denied third outcome',
          expectedRevisions: a.revisions,
          expectedAccountingRevision: a.accounting.accountingRevision,
        },
        purchasePolicy(),
      ),
    ).rejects.toMatchObject({ code: 'SEQUENCE_NOT_SUPPORTED' });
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
  },
);

it.each([
  'receipt',
  'orphan-receipt',
  'audit',
  'event-order',
  'stock-identity',
  'closure',
  'origin',
] as const)('rejects damaged third evidence: %s', async (mode) => {
  const x = await thirdSequenceAccountingFixture(f, 0, true);
  const r = await f.repository.amendCharges(
    x.token,
    x.buy.trade.tradeId,
    randomUUID(),
    chargeRequest(x.closed, x.buy.trade.tradeId, '1'),
  );
  const scope = { positionId: new f.connection.base.Types.ObjectId(x.closed.position.positionId) };
  f.assertOwned();
  if (mode === 'receipt')
    await f.privateModels.Receipt.collection.deleteOne({
      ...scope,
      operation: 'AMEND_DECLARED_CHARGES',
    });
  if (mode === 'orphan-receipt') {
    const raw = await f.privateModels.Receipt.collection.findOne({
      ...scope,
      operation: 'AMEND_DECLARED_CHARGES',
    });
    await f.privateModels.Receipt.collection.insertOne(
      {
        ...raw!,
        _id: new f.connection.base.Types.ObjectId(),
        keyHash: 'e'.repeat(64),
        auditEventId: randomUUID(),
      },
      { bypassDocumentValidation: true },
    );
  }
  if (mode === 'audit')
    await f.privateModels.TradeAudit.collection.updateOne(
      { eventId: r.eventId },
      { $set: { reason: 'Contradictory artificial reason' } },
    );
  if (mode === 'event-order')
    await f.privateModels.Event.collection.updateOne(
      { eventId: r.eventId },
      { $set: { 'command.recordedAt': '2020-01-01T00:00:00.000Z' } },
      { bypassDocumentValidation: true },
    );
  if (mode === 'stock-identity')
    await f.privateModels.Trade.collection.updateOne(
      { tradeId: new f.connection.base.Types.ObjectId(x.buy.trade.tradeId) },
      { $set: { 'stock.symbol': 'WRONG' } },
    );
  if (mode === 'closure')
    await f.privateModels.Event.collection.deleteOne({
      ...scope,
      operation: 'RECORD_DECLARED_FULL_SALE',
    });
  if (mode === 'origin')
    await f.privateModels.Event.collection.updateOne(
      { ...scope, operation: 'AMEND_DECLARED_CHARGES' },
      { $set: { originHash: 'f'.repeat(64) } },
    );
  await expect(
    f.repository.accounting(x.token, x.portfolioId, x.closed.position.positionId),
  ).rejects.toThrow();
});
it('uses retained identity after a current reference fingerprint change without changing new-execution authority', async () => {
  const x = await thirdSequenceAccountingFixture(f, 0, true);
  const { createMarketModels } = await import('@darvas/database');
  await createMarketModels(f.connection).Stock.collection.updateOne(
    { _id: new f.connection.base.Types.ObjectId(x.stockId) },
    { $set: { companyName: 'Changed artificial reference' } },
  );
  expect(
    (
      await f.repository.amendCharges(
        x.token,
        x.buy.trade.tradeId,
        randomUUID(),
        chargeRequest(x.closed, x.buy.trade.tradeId, '0'),
      )
    ).accounting.availability,
  ).toBe('AVAILABLE');
});
it('rejects unrecognized storage drift and repeats exact preparation without financial rewrites', async () => {
  await thirdSequenceAccountingFixture(f);
  const before = await snapshot();
  expect((await preparePortfolioStorage(f.connection, true)).ready).toBe(true);
  expect((await preparePortfolioStorage(f.connection, true)).ready).toBe(true);
  expect(await snapshot()).toBe(before);
  await f.connection.db!.command({
    collMod: f.privateModels.Event.collection.collectionName,
    validator: { $jsonSchema: { bsonType: 'object', required: ['unrecognized'] } },
  });
  await expect(preparePortfolioStorage(f.connection, true)).rejects.toThrow(
    'PORTFOLIO_STORAGE_CONFLICT',
  );
  await f.connection.db!.command({
    collMod: f.privateModels.Event.collection.collectionName,
    validator: portfolioValidator('Event'),
  });
});
