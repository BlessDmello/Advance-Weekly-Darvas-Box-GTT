import { declaredSuccessorClosureResultSchema } from '@darvas/contracts';
import { seedSuccessorChargeHistory } from '../support/declared-successor-accounting-fixtures.js';
import { successorSaleInput } from '../support/declared-successor-closure-fixtures.js';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { declaredSuccessorResultSchema } from '@darvas/contracts';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import {
  initializePurchase,
  purchasePolicy,
  saleInput,
} from '../support/declared-purchase-fixtures.js';
import { seedMaximumPurchasePosition } from '../support/declared-closure-fixtures.js';
import { seedChargeHistory, chargeRequest } from '../support/declared-accounting-fixtures.js';
import {
  seedSuccessorPurchases,
  successorAdditionalInput,
} from '../support/declared-successor-fixtures.js';
let f: Awaited<ReturnType<typeof startPortfolioFixture>>;
let state: Awaited<ReturnType<typeof setup>>;
async function setup() {
  const x = await initializePurchase(f);
  x.input.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Artificial actual zero',
  };
  const first = await f.repository.recordPurchase(x.token, randomUUID(), x.input, purchasePolicy()),
    max = await seedMaximumPurchasePosition(f, first),
    sale = saleInput(max);
  sale.execution.executionPrice = '106';
  sale.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Artificial actual zero',
  };
  const closed = await f.repository.recordSale(x.token, randomUUID(), sale, purchasePolicy()),
    history = await seedChargeHistory(f, closed, 1023);
  const amended = await f.repository.amendCharges(
    x.token,
    first.trade.tradeId,
    randomUUID(),
    chargeRequest(history, first.trade.tradeId, '1'),
  );
  const cap = await f.repository.applyCapitalOutcome(
    x.token,
    x.portfolioId,
    closed.position.positionId,
    randomUUID(),
    {
      confirmed: true,
      reason: 'Artificial maximum history outcome',
      expectedRevisions: amended.revisions,
      expectedAccountingRevision: 1024,
    },
    purchasePolicy(),
  );
  const advance = await f.repository.advanceSequence(
    x.token,
    x.portfolioId,
    closed.trade.stockId,
    randomUUID(),
    {
      confirmed: true,
      reason: 'Artificial maximum history successor',
      priorPositionId: closed.position.positionId,
      priorOutcomeId: cap.outcome.outcomeId,
      expectedSequenceNo: 1,
      expectedAccountingRevision: 1024,
      expectedRevisions: cap.revisions,
    },
    purchasePolicy(),
  );
  const input = {
    ...x.input,
    expectedRevisions: {
      ...advance.transition.appliedRevisions,
      positionRevision: 0,
      targetRevision: 0,
    },
    execution: {
      ...x.input.execution,
      executedAt: '2026-01-08T10:00:00+05:30',
      executionRecordId: randomUUID(),
    },
  };
  const key = randomUUID(),
    second = declaredSuccessorResultSchema.parse(
      await f.repository.recordPurchase(x.token, key, input, purchasePolicy()),
    );
  const maxSecond = await seedSuccessorPurchases(f, second),
    last = successorAdditionalInput(maxSecond);
  last.execution.executedAt = '2026-01-09T10:00:00+05:30';
  last.execution.executionPrice = '100.00';
  const lastKey = randomUUID(),
    final = declaredSuccessorResultSchema.parse(
      await f.repository.recordPurchase(x.token, lastKey, last, purchasePolicy()),
    );
  const successorSale = successorSaleInput(final);
  successorSale.execution.executionPrice = '106.00';
  const saleKey = randomUUID();
  const successorClosed = declaredSuccessorClosureResultSchema.parse(
    await f.repository.recordSale(x.token, saleKey, successorSale, purchasePolicy()),
  );
  const seeded = await seedSuccessorChargeHistory(f, successorClosed, 1023);
  const amendmentKey = randomUUID(),
    amendmentInput = chargeRequest(seeded, second.trade.tradeId, '1');
  const amendedSuccessor = await f.repository.amendCharges(
    x.token,
    second.trade.tradeId,
    amendmentKey,
    amendmentInput,
  );
  return {
    x,
    closed,
    cap,
    second,
    input,
    key,
    final,
    last,
    lastKey,
    successorClosed,
    amendedSuccessor,
    amendmentInput,
    amendmentKey,
    sale: successorSale,
    saleKey,
  };
}
beforeAll(async () => {
  f = await startPortfolioFixture();
  state = await setup();
});
afterAll(async () => {
  await f?.close();
});

it('posts the 257th successor execution as one full sale with exact retained target', async () => {
  const { successorClosed: r } = state;
  expect(r.position).toMatchObject({
    sequenceNo: 2,
    status: 'CLOSED',
    positionRevision: 257,
    targetRevision: 256,
    purchasedQuantity: '257',
    openQuantity: '0',
    averagePurchasePrice: { exactDecimal: '100' },
    targetPrice: { exactDecimal: '106' },
    accounting: {
      executionCount: 257,
      capitalApplied: false,
      netGainAvailability: 'NOT_CALCULATED',
    },
  });
  expect(await f.privateModels.Trade.countDocuments()).toBe(514);
  expect(await f.privateModels.TradeAudit.countDocuments()).toBe(2562);
  expect(await f.privateModels.Event.countDocuments({ operation: 'AMEND_DECLARED_CHARGES' })).toBe(
    2048,
  );
});
it('reads both maximum-history closed positions in one owned snapshot', async () => {
  expect(
    (await f.repository.positions(state.x.token, state.x.portfolioId)).map((v) => v.record.status),
  ).toEqual(['CLOSED', 'CLOSED']);
});
it('replays the original first successor purchase after maximum closure', async () => {
  const { x, key, input, second } = state;
  expect(await f.repository.recordPurchase(x.token, key, input, purchasePolicy())).toEqual(second);
});
it('replays the original last successor purchase after maximum closure', async () => {
  const { x, lastKey, last, final } = state;
  expect(await f.repository.recordPurchase(x.token, lastKey, last, purchasePolicy())).toEqual(
    final,
  );
});
it('replays the original maximum successor sale exactly', async () => {
  const { x, saleKey, sale, successorClosed } = state;
  expect(await f.repository.recordSale(x.token, saleKey, sale, purchasePolicy())).toEqual(
    successorClosed,
  );
});
it('retains predecessor applied accounting without mixing successor proceeds', async () => {
  const { x, closed } = state;
  const r = await f.repository.accounting(x.token, x.portfolioId, closed.position.positionId);
  expect(r.accounting).toMatchObject({
    capitalApplied: true,
    netRealizedGain: { exactDecimal: '1541' },
  });
});
it('rejects a second successor sale without creating an execution or outcome', async () => {
  const { x, sale } = state;
  await expect(
    f.repository.recordSale(
      x.token,
      randomUUID(),
      { ...sale, execution: { ...sale.execution, executionRecordId: randomUUID() } },
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'POSITION_CLOSED' });
  expect(await f.privateModels.Trade.countDocuments()).toBe(514);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(1);
});

it('retains both 257 execution and 1024 amendment histories independently', async () => {
  const { x, amendedSuccessor: r, closed, successorClosed } = state;
  expect(r.accounting).toMatchObject({
    sequenceNo: 2,
    accountingRevision: 1024,
    executionCount: 257,
    capitalApplied: false,
  });
  const current = await f.repository.accounting(
    x.token,
    x.portfolioId,
    successorClosed.position.positionId,
  );
  expect(current.accounting).toEqual(r.accounting);
  expect(current.charges).toHaveLength(257);
  const old = await f.repository.accounting(x.token, x.portfolioId, closed.position.positionId);
  expect(old.accounting).toMatchObject({ capitalApplied: true, accountingRevision: 1024 });
});
it('replays the exact 1024th successor charge receipt under maximum predecessor and successor histories', async () => {
  const { x, second, amendmentKey, amendmentInput, amendedSuccessor } = state;
  expect(
    await f.repository.amendCharges(x.token, second.trade.tradeId, amendmentKey, amendmentInput),
  ).toEqual(amendedSuccessor);
});
it('rejects successor amendment 1025 without pruning history or increasing transaction budgets', async () => {
  const { x, second, amendedSuccessor: r } = state;
  await expect(
    f.repository.amendCharges(
      x.token,
      second.trade.tradeId,
      randomUUID(),
      chargeRequest(r, second.trade.tradeId, '1'),
    ),
  ).rejects.toMatchObject({ code: 'HISTORY_CAPACITY_EXCEEDED' });
  expect(await f.privateModels.Event.countDocuments({ operation: 'AMEND_DECLARED_CHARGES' })).toBe(
    2048,
  );
});
it('retains the first and final successor accounting assessments at maximum capacity', async () => {
  const { x, successorClosed } = state;
  const p = await f.repository.accountingAudit(
    x.token,
    x.portfolioId,
    successorClosed.position.positionId,
    { afterRevision: 1023, limit: 100 },
  );
  expect(p.initialAssessment.accountingRevision).toBe(0);
  expect(p.rows).toHaveLength(1);
  expect(p.rows[0]!.accounting.accountingRevision).toBe(1024);
});

it('keeps both complete replay inputs below the independent code-unit bound and each audit document below BSON capacity', async () => {
  const { closed, successorClosed } = state;
  for (const position of [closed.position, successorClosed.position]) {
    const rows = await f.privateModels.Event.collection
      .find({ positionId: new f.connection.base.Types.ObjectId(position.positionId) })
      .toArray();
    const purchases = rows
      .filter((r) => r.operation === 'RECORD_DECLARED_PURCHASE')
      .sort((a, b) => a.positionRevision - b.positionRevision);
    const sale = rows.find((r) => r.operation === 'RECORD_DECLARED_FULL_SALE')!;
    const amendments = rows
      .filter((r) => r.operation === 'AMEND_DECLARED_CHARGES')
      .sort((a, b) => a.accountingRevision - b.accountingRevision);
    expect(purchases).toHaveLength(256);
    expect(amendments).toHaveLength(1024);
    const json = JSON.stringify({
      base: {
        purchases: {
          identity: purchases[0]!.identity,
          basis: purchases[0]!.basis,
          ...(position.sequenceNo === 2 ? { origin: purchases[0]!.origin } : {}),
          commands: purchases.map((r) => r.command),
        },
        command: sale.command,
      },
      amendments: amendments.map((r) => r.command),
    });
    expect(json.length).toBeLessThanOrEqual(4194304);
  }
  const sizes = await f.privateModels.Event.collection
    .aggregate([{ $group: { _id: null, maximum: { $max: { $bsonSize: '$$ROOT' } } } }])
    .toArray();
  expect(sizes[0]!.maximum).toBeLessThan(16 * 1024 * 1024);
});
