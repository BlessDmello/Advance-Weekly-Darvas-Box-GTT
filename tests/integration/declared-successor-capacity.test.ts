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
  return { x, closed, cap, second, input, key, final, last, lastKey };
}
beforeAll(async () => {
  f = await startPortfolioFixture();
  state = await setup();
});
afterAll(async () => {
  await f?.close();
});
it('validates the complete maximum predecessor and successor histories in one owned snapshot', async () => {
  const { x, final } = state;
  expect(final.position).toMatchObject({
    sequenceNo: 2,
    positionRevision: 256,
    targetRevision: 256,
    purchasedQuantity: '257',
    averagePurchasePrice: { exactDecimal: '100' },
    targetPrice: { exactDecimal: '106' },
  });
  const positions = await f.repository.positions(x.token, x.portfolioId);
  expect(positions).toHaveLength(2);
  expect(await f.privateModels.Trade.countDocuments()).toBe(513);
  expect(await f.privateModels.TradeAudit.countDocuments()).toBe(1537);
  expect(await f.privateModels.Event.countDocuments({ operation: 'AMEND_DECLARED_CHARGES' })).toBe(
    1024,
  );
});
it('preserves maximum-history predecessor accounting after successor posting', async () => {
  const { x, closed } = state;
  expect(
    (await f.repository.accounting(x.token, x.portfolioId, closed.position.positionId)).accounting
      .capitalApplied,
  ).toBe(true);
});
it('preserves the original first successor receipt without truncating history', async () => {
  const { x, key, input, second } = state;
  expect(await f.repository.recordPurchase(x.token, key, input, purchasePolicy())).toEqual(second);
});
it('preserves the final successor receipt without truncating history', async () => {
  const { x, lastKey, last, final } = state;
  expect(await f.repository.recordPurchase(x.token, lastKey, last, purchasePolicy())).toEqual(
    final,
  );
});
it('rejects purchase 257 without any new trade or local revision', async () => {
  const { x, final } = state,
    input = successorAdditionalInput(final);
  input.execution.executedAt = '2026-01-10T10:00:00+05:30';
  await expect(
    f.repository.recordPurchase(x.token, randomUUID(), input, purchasePolicy()),
  ).rejects.toMatchObject({ code: 'HISTORY_CAPACITY_EXCEEDED' });
  expect(await f.privateModels.Trade.countDocuments()).toBe(513);
});
