import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, it, expect } from 'vitest';
import { marketFingerprint } from '@darvas/database';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import {
  initializePurchase,
  purchasePolicy,
  saleInput,
} from '../support/declared-purchase-fixtures.js';
import { seedMaximumPurchasePosition } from '../support/declared-closure-fixtures.js';
import { chargeRequest, seedChargeHistory } from '../support/declared-accounting-fixtures.js';
let f: Awaited<ReturnType<typeof startPortfolioFixture>>;
let capacity: {
  x: Awaited<ReturnType<typeof initializePurchase>>;
  first: Awaited<ReturnType<typeof f.repository.recordPurchase>>;
  closed: Awaited<ReturnType<typeof f.repository.recordSale>>;
  a: Awaited<ReturnType<typeof f.repository.accounting>>;
};
beforeAll(async () => {
  f = await startPortfolioFixture();
  // Disposable maximum-history construction is setup, not a larger command/test budget.
  const x = await initializePurchase(f);
  x.input.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Artificial actual zero',
  };
  const first = await f.repository.recordPurchase(x.token, randomUUID(), x.input, purchasePolicy()),
    max = await seedMaximumPurchasePosition(f, first),
    sale = saleInput(max);
  sale.execution.executionPrice = '106.00';
  sale.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Artificial actual zero',
  };
  const closed = await f.repository.recordSale(x.token, randomUUID(), sale, purchasePolicy()),
    history = await seedChargeHistory(f, closed, 1023);
  await f.repository.amendCharges(
    x.token,
    first.trade.tradeId,
    randomUUID(),
    chargeRequest(history, first.trade.tradeId, '1'),
  );
  const a = await f.repository.accounting(x.token, x.portfolioId, closed.position.positionId);
  capacity = { x, first, closed, a };
});
afterAll(async () => {
  await f?.close();
});
let application: Awaited<ReturnType<typeof applyMaximumOutcome>>;
async function applyMaximumOutcome() {
  const { x, closed, a } = capacity;
  const req = {
      confirmed: true,
      reason: 'Artificial maximum-capacity outcome',
      expectedAccountingRevision: 1024,
      expectedRevisions: a.revisions,
    },
    key = randomUUID();
  const applied = await f.repository.applyCapitalOutcome(
    x.token,
    x.portfolioId,
    closed.position.positionId,
    key,
    req,
    purchasePolicy(),
  );
  return { req, key, applied };
}
// Independent requests retain their original assertions and application budgets.
// A single test must not impose one 30-second clock on this entire multi-request workflow.
it('applies once with 257 executions and 1024 charge amendments', async () => {
  const { first, a } = capacity;
  expect(a.accounting).toMatchObject({
    accountingRevision: 1024,
    executionCount: 257,
    netRealizedGain: { exactDecimal: '1541' },
  });
  application = await applyMaximumOutcome();
  const { applied } = application;
  expect(applied.outcome).toMatchObject({ postedIncrementPaise: '51367', newTargetPaise: '61367' });
  expect(applied.outcome.exactIncrement).toEqual({
    value: { numerator: '1541', denominator: '3' },
    exactDecimal: null,
  });
  expect(applied.outcome.chargeBindings).toHaveLength(257);
  expect(
    applied.outcome.chargeBindings.find((v) => v.tradeId === first.trade.tradeId)?.chargeRevision,
  ).toBe(1025);
});
it('advances the maximum-history position and retains compact transition evidence', async () => {
  const { x, closed } = capacity;
  const { applied } = application;
  const advancement = await f.repository.advanceSequence(
    x.token,
    x.portfolioId,
    closed.trade.stockId,
    randomUUID(),
    {
      confirmed: true,
      reason: 'Artificial maximum-capacity advancement',
      priorPositionId: closed.position.positionId,
      priorOutcomeId: applied.outcome.outcomeId,
      expectedSequenceNo: 1,
      expectedAccountingRevision: 1024,
      expectedRevisions: applied.revisions,
    },
    purchasePolicy(),
  );
  expect(advancement.transition).toMatchObject({
    currentTargetPaise: '61367',
    initialTargetPaise: '10000',
    toSequenceNo: 2,
    currentPositionId: null,
  });
  for (const m of [f.privateModels.Event, f.privateModels.Receipt]) {
    const doc = await m.collection.findOne({ operation: 'ADVANCE_DECLARED_SEQUENCE' });
    expect(f.connection.base.mongo.BSON.calculateObjectSize(doc!)).toBeLessThan(65_536);
  }
});
it('reads retained applied accounting after maximum-history advancement', async () => {
  const { x, closed } = capacity;
  const { applied } = application;
  const read = await f.repository.capitalOutcome(
    x.token,
    x.portfolioId,
    closed.position.positionId,
  );
  expect(read.outcome).toEqual(applied.outcome);
  expect(
    (await f.repository.accounting(x.token, x.portfolioId, closed.position.positionId)).accounting
      .capitalApplied,
  ).toBe(true);
});
it('preserves complete maximum execution and charge histories', async () => {
  const { x } = capacity;
  expect(await f.repository.trades(x.token, x.portfolioId, { limit: 100 })).toHaveLength(100);
  expect(await f.privateModels.Trade.countDocuments()).toBe(257);
  expect(await f.privateModels.TradeAudit.countDocuments()).toBe(1281);
  expect(await f.privateModels.Event.countDocuments({ operation: 'AMEND_DECLARED_CHARGES' })).toBe(
    1024,
  );
});
it('replays the maximum outcome exactly and rejects a second application without writes', async () => {
  const { x, closed } = capacity;
  const { req, key, applied } = application;
  const snapshot = async () =>
    marketFingerprint(
      await Promise.all(
        Object.values(f.privateModels).map((m) => m.collection.find({}).sort({ _id: 1 }).toArray()),
      ),
    );
  const before = await snapshot();
  expect(
    await f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      closed.position.positionId,
      key,
      req,
      purchasePolicy(),
    ),
  ).toEqual(applied);
  await expect(
    f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      closed.position.positionId,
      randomUUID(),
      req,
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'SEQUENCE_ALREADY_APPLIED' });
  expect(await snapshot()).toBe(before);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(1);
  for (const model of [
    f.privateModels.CapitalLedger,
    f.privateModels.Event,
    f.privateModels.Receipt,
  ]) {
    const docs = await model.collection
      .find({ policyVersion: applied.outcome.policyVersion })
      .toArray();
    expect(docs).toHaveLength(1);
    expect(f.connection.base.mongo.BSON.calculateObjectSize(docs[0]!)).toBeLessThan(1_048_576);
  }
});
