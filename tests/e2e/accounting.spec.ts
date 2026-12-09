import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('amends closed execution charges and revises private net accounting through the compiled proxy', async ({
  context,
  baseURL,
  browser,
}) => {
  const api = context.request;
  expect((await api.post('/api/v1/__test/session', { data: { role: 'MEMBER' } })).status()).toBe(
    200,
  );
  const csrf = (await (await api.get('/api/v1/auth/csrf')).json()).data.csrfToken as string;
  const headers = { Origin: baseURL!, 'X-CSRF-Token': csrf };
  const create = await api.post('/api/v1/portfolios', {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data: { name: `Artificial ledger ${randomUUID()}`, type: 'SWING' },
  });
  expect(create.status()).toBe(201);
  const portfolioId = (await create.json()).data.id as string;
  const stocks = await api.get('/api/v1/stocks?limit=25');
  expect(stocks.status()).toBe(200);
  const stockId = (await stocks.json()).data[0].id as string;
  const initialized = await api.put(`/api/v1/portfolios/${portfolioId}/allocations/${stockId}`, {
    headers: { ...headers, 'If-Match': '"1"', 'Idempotency-Key': randomUUID() },
    data: {
      initialTarget: '100.00',
      expectedStreamRevision: 0,
      expectedFinancialCommandRevision: 0,
      reason: 'Synthetic explicit budget',
    },
  });
  expect(initialized.status()).toBe(200);
  const input = {
    portfolioId,
    stockId,
    positionId: null as string | null,
    triggerEventId: null,
    expectedRevisions: {
      portfolioVersion: 1,
      streamRevision: 1,
      financialCommandRevision: 0,
      allocationRevision: 1,
      positionRevision: 0,
      targetRevision: 0,
    },
    execution: {
      executionRecordId: randomUUID(),
      executedAt: '2026-01-05T10:00:00+05:30',
      quantity: '2',
      executionPrice: '100.00',
      manuallyConfirmed: true,
      evidenceReference: 'Artificial declaration only',
      unitDeclaration: {
        compatibility: 'DECLARED_COMPATIBLE',
        explanation: 'Same artificial execution units',
      },
      charges: { completeness: 'INCOMPLETE', amount: null, evidenceReference: null },
    },
  };
  const key = randomUUID(),
    buyHeaders = { ...headers, 'If-Match': '"1"', 'Idempotency-Key': key };
  const first = await api.post('/api/v1/trades/buys', { headers: buyHeaders, data: input });
  expect(first.status()).toBe(201);
  const saved = await first.json();
  expect(saved.data.trade.assurance).toMatchObject({
    evidenceKind: 'USER_DECLARED',
    brokerVerification: 'UNVERIFIED',
    actionable: false,
    screeningReady: false,
  });
  expect(saved.data.position.targetPrice.exactDecimal).toBe('106');
  const next = structuredClone(input);
  next.positionId = saved.data.position.positionId;
  next.expectedRevisions = saved.data.revisions;
  next.execution.executionRecordId = randomUUID();
  next.execution.executedAt = '2026-01-06T10:00:00+05:30';
  next.execution.quantity = '1';
  next.execution.executionPrice = '101.00';
  const additional = await api.post('/api/v1/trades/buys', {
    headers: { ...buyHeaders, 'Idempotency-Key': randomUUID() },
    data: next,
  });
  expect(additional.status()).toBe(201);
  const additionalData = await additional.json();
  expect(additionalData.data.position.targetPrice.value).toEqual({
    numerator: '15953',
    denominator: '150',
  });
  const replay = await api.post('/api/v1/trades/buys', { headers: buyHeaders, data: input });
  expect(replay.status()).toBe(201);
  expect(await replay.json()).toEqual(saved);
  const sale = {
    portfolioId,
    stockId,
    positionId: additionalData.data.position.positionId,
    closureDeclaration: 'ALREADY_EXECUTED_FULL_SALE',
    expectedRevisions: additionalData.data.revisions,
    execution: {
      ...next.execution,
      executionRecordId: randomUUID(),
      executedAt: '2026-01-07T10:00:00+05:30',
      quantity: '3',
      executionPrice: '106.36',
    },
  };
  const saleKey = randomUUID(),
    saleHeaders = { ...buyHeaders, 'Idempotency-Key': saleKey };
  const closed = await api.post('/api/v1/trades/sells', { headers: saleHeaders, data: sale });
  expect(closed.status()).toBe(201);
  const closure = await closed.json();
  expect(closure.data.position).toMatchObject({
    status: 'CLOSED',
    openQuantity: '0',
    positionRevision: 3,
    targetRevision: 2,
  });
  expect(closure.data.accounting).toMatchObject({
    phase: 'CLOSED_AWAITING_CHARGES',
    capitalApplied: false,
    netGainAvailability: 'NOT_CALCULATED',
  });
  expect(closure.data.trade.assurance).toMatchObject({
    evidenceKind: 'USER_DECLARED',
    brokerVerification: 'UNVERIFIED',
    screeningReady: false,
    actionable: false,
  });
  expect(
    await (await api.post('/api/v1/trades/sells', { headers: saleHeaders, data: sale })).json(),
  ).toEqual(closure);
  expect(
    await (await api.post('/api/v1/trades/buys', { headers: buyHeaders, data: input })).json(),
  ).toEqual(saved);
  expect(
    (
      await api.post('/api/v1/trades/sells', {
        headers: { ...saleHeaders, 'Idempotency-Key': randomUUID() },
        data: sale,
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await api.patch(`/api/v1/trades/${closure.data.trade.tradeId}/charges`, { headers, data: {} })
    ).status(),
  ).toBe(404);
  const accountingPath = `/api/v1/portfolios/${portfolioId}/positions/${closure.data.position.positionId}/accounting`;
  async function amend(tradeId: string, amount: string | null, final = true, key = randomUUID()) {
    const r = await api.get(accountingPath);
    expect(r.status()).toBe(200);
    const current = (await r.json()).data;
    const view = current.charges.find((v: { tradeId: string }) => v.tradeId === tradeId);
    const body = {
      reason: 'Artificial actual charge review',
      changes: {
        charges: {
          completeness: final ? 'FINAL' : 'INCOMPLETE',
          amount,
          evidenceReference: final ? 'Synthetic statement' : null,
        },
      },
      expectedRevisions: current.revisions,
      expectedTradeRevision: view.revision,
      expectedChargeRevision: view.chargeRevision,
      expectedAccountingRevision: current.accounting.accountingRevision,
    };
    const response = await api.patch(`/api/v1/trades/${tradeId}`, {
      headers: { ...headers, 'Idempotency-Key': key, 'If-Match': `"${view.revision}"` },
      data: body,
    });
    expect(response.status()).toBe(200);
    return { body, response: await response.json(), key };
  }
  expect((await (await api.get(accountingPath)).json()).data.accounting.netRealizedGain).toBeNull();
  await amend(saved.data.trade.tradeId, '1.00');
  await amend(additionalData.data.trade.tradeId, '2.00');
  const final = await amend(closure.data.trade.tradeId, '3.00');
  expect(final.response.data.accounting.netRealizedGain.exactDecimal).toBe('12.08');
  expect(final.response.data.accounting.capitalApplied).toBe(false);
  await amend(closure.data.trade.tradeId, null, false);
  expect((await (await api.get(accountingPath)).json()).data.accounting.netRealizedGain).toBeNull();
  const replayed = await api.patch(`/api/v1/trades/${closure.data.trade.tradeId}`, {
    headers: {
      ...headers,
      'Idempotency-Key': final.key,
      'If-Match': `"${final.body.expectedTradeRevision}"`,
    },
    data: final.body,
  });
  expect(replayed.status()).toBe(200);
  expect(await replayed.json()).toEqual(final.response);
  const history = await api.get(accountingPath + '/audit?limit=2');
  expect(history.status()).toBe(200);
  const page = await history.json();
  expect(page.data).toHaveLength(2);
  expect(page.meta.nextCursor).toBe('a1_2');
  const tail = await api.get(accountingPath + '/audit?cursor=' + page.meta.nextCursor);
  expect((await tail.json()).data).toHaveLength(2);
  expect(
    await (await api.post('/api/v1/trades/sells', { headers: saleHeaders, data: sale })).json(),
  ).toEqual(closure);
  for (const path of [accountingPath, accountingPath + '/audit']) {
    const r = await api.get(path);
    expect(r.status()).toBe(200);
    expect(r.headers()['cache-control']).toContain('no-store');
    expect(JSON.stringify(await r.json())).not.toMatch(
      /familyId|originalEvidenceHash|intentHash|keyHash/,
    );
  }
  const positions = await api.get(`/api/v1/portfolios/${portfolioId}/positions`);
  expect(positions.status()).toBe(200);
  expect((await positions.json()).data[0].accounting).toEqual(closure.data.accounting);
  for (const path of [
    `/api/v1/trades?portfolioId=${portfolioId}`,
    `/api/v1/trades/${closure.data.trade.tradeId}`,
    `/api/v1/trades/${closure.data.trade.tradeId}/audit`,
    `/api/v1/portfolios/${portfolioId}/positions`,
  ]) {
    const r = await api.get(path);
    expect(r.status()).toBe(200);
    expect(r.headers()['cache-control']).toContain('no-store');
    expect(JSON.stringify(await r.json())).not.toMatch(
      /originalEvidenceHash|keyHash|intentHash|familyId/,
    );
  }
  const foreign = await browser.newContext({ baseURL: baseURL! });
  try {
    expect(
      (await foreign.request.post('/api/v1/__test/session', { data: { role: 'ADMIN' } })).status(),
    ).toBe(200);
    expect((await foreign.request.get(accountingPath)).status()).toBe(404);
    expect((await foreign.request.get(accountingPath + '/audit')).status()).toBe(404);
    expect(
      (await foreign.request.get(`/api/v1/trades/${closure.data.trade.tradeId}`)).status(),
    ).toBe(404);
  } finally {
    await foreign.close();
  }
  expect((await api.post('/api/v1/auth/logout', { headers, data: {} })).status()).toBe(204);
  expect((await api.get(`/api/v1/trades?portfolioId=${portfolioId}`)).status()).toBe(401);
  expect((await api.get(accountingPath)).status()).toBe(401);
});
