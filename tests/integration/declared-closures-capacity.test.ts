import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import {
  initializePurchase,
  purchasePolicy,
  saleInput,
} from '../support/declared-purchase-fixtures.js';
import { seedMaximumPurchasePosition } from '../support/declared-closure-fixtures.js';
import type { DeclaredResult } from '@darvas/contracts';
let f: Awaited<ReturnType<typeof startPortfolioFixture>>, maximum: DeclaredResult, token: string;
beforeAll(async () => {
  f = await startPortfolioFixture();
  const setup = await initializePurchase(f);
  token = setup.token;
  const first = await f.repository.recordPurchase(
    token,
    randomUUID(),
    setup.input,
    purchasePolicy(),
  );
  maximum = await seedMaximumPurchasePosition(f, first);
});
afterAll(async () => {
  await f?.close();
});
it('posts the 257th execution as one full sale and validates complete durable history without pruning', async () => {
  const input = saleInput(maximum);
  input.execution.executionPrice = '106.00';
  const closed = await f.repository.recordSale(token, randomUUID(), input, purchasePolicy());
  expect(closed.position).toMatchObject({
    status: 'CLOSED',
    openQuantity: '0',
    purchasedQuantity: '257',
    positionRevision: 257,
    targetRevision: 256,
    purchaseNotional: { value: { numerator: '25700', denominator: '1' }, exactDecimal: '25700' },
    targetPrice: { exactDecimal: '106' },
    accounting: { executionCount: 257, incompleteChargeCount: 257, capitalApplied: false },
  });
  expect((await f.repository.positions(token, maximum.portfolio.portfolioId))[0]!.record).toEqual(
    closed.position,
  );
  expect(await f.privateModels.Trade.countDocuments({})).toBe(257);
  expect(await f.privateModels.TradeAudit.countDocuments({})).toBe(257);
  expect(
    await f.privateModels.Event.countDocuments({ operation: 'RECORD_DECLARED_PURCHASE' }),
  ).toBe(256);
  expect(
    await f.privateModels.Event.countDocuments({ operation: 'RECORD_DECLARED_FULL_SALE' }),
  ).toBe(1);
  expect(await f.privateModels.CapitalLedger.countDocuments({})).toBe(0);
});
