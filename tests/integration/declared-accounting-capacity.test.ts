import { declaredClosureResultSchema } from '@darvas/contracts';
import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, expect, it } from 'vitest';
import { marketFingerprint } from '@darvas/database';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import {
  initializePurchase,
  purchasePolicy,
  saleInput,
} from '../support/declared-purchase-fixtures.js';
import { seedMaximumPurchasePosition } from '../support/declared-closure-fixtures.js';
import { chargeRequest, seedChargeHistory } from '../support/declared-accounting-fixtures.js';
import type { DeclaredClosureResult, DeclaredChargeResult } from '@darvas/contracts';
let f: Awaited<ReturnType<typeof startPortfolioFixture>>,
  closed: DeclaredClosureResult,
  latest: DeclaredChargeResult,
  token: string,
  tradeId: string;
beforeAll(async () => {
  f = await startPortfolioFixture();
  const x = await initializePurchase(f);
  token = x.token;
  x.input.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Synthetic actual zero',
  };
  const first = await f.repository.recordPurchase(token, randomUUID(), x.input, purchasePolicy()),
    max = await seedMaximumPurchasePosition(f, first);
  tradeId = first.trade.tradeId;
  const sale = saleInput(max);
  sale.execution.executionPrice = '106.00';
  sale.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Synthetic actual zero',
  };
  closed = declaredClosureResultSchema.parse(
    await f.repository.recordSale(token, randomUUID(), sale, purchasePolicy()),
  );
  latest = await seedChargeHistory(f, closed, 1023);
});
afterAll(async () => {
  await f?.close();
});
it('handles all 257 executions at amendment 1024 and denies 1025 without pruning or capital writes', async () => {
  const r = await f.repository.amendCharges(
    token,
    tradeId,
    randomUUID(),
    chargeRequest(latest, tradeId, '1'),
  );
  expect(r.accounting).toMatchObject({
    accountingRevision: 1024,
    executionCount: 257,
    finalChargeCount: 257,
    netRealizedGain: { exactDecimal: '1541' },
    capitalApplied: false,
  });
  const read = await f.repository.accounting(
    token,
    closed.portfolio.portfolioId,
    closed.position.positionId,
  );
  expect(read.charges).toHaveLength(257);
  const page = await f.repository.trades(token, closed.portfolio.portfolioId, { limit: 100 });
  expect(page).toHaveLength(100);
  expect(await f.repository.trade(token, tradeId)).toMatchObject({
    chargeRevision: 1025,
    currentCharges: { amount: '1' },
  });
  expect(read.accounting).toEqual(r.accounting);
  const fingerprint = async () => {
    const a = [];
    for (const [k, m] of Object.entries(f.privateModels))
      a.push([k, await m.collection.find({}).sort({ _id: 1 }).toArray()]);
    return marketFingerprint(a);
  };
  const before = await fingerprint();
  await expect(
    f.repository.amendCharges(token, tradeId, randomUUID(), chargeRequest(r, tradeId, '2')),
  ).rejects.toMatchObject({ code: 'HISTORY_CAPACITY_EXCEEDED' });
  expect(await fingerprint()).toBe(before);
  expect(await f.privateModels.Trade.countDocuments()).toBe(257);
  expect(await f.privateModels.TradeAudit.countDocuments()).toBe(1281);
  expect(await f.privateModels.Event.countDocuments({ operation: 'AMEND_DECLARED_CHARGES' })).toBe(
    1024,
  );
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(0);
});
