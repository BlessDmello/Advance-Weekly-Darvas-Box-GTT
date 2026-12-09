import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('records owner-private unverified purchases and reads their audit through the compiled Next proxy', async ({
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
  expect((await additional.json()).data.position.targetPrice.value).toEqual({
    numerator: '15953',
    denominator: '150',
  });
  const replay = await api.post('/api/v1/trades/buys', { headers: buyHeaders, data: input });
  expect(replay.status()).toBe(201);
  expect(await replay.json()).toEqual(saved);
  for (const path of [
    `/api/v1/trades?portfolioId=${portfolioId}`,
    `/api/v1/trades/${saved.data.trade.tradeId}`,
    `/api/v1/trades/${saved.data.trade.tradeId}/audit`,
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
    expect((await foreign.request.get(`/api/v1/trades/${saved.data.trade.tradeId}`)).status()).toBe(
      404,
    );
  } finally {
    await foreign.close();
  }
  expect((await api.post('/api/v1/auth/logout', { headers, data: {} })).status()).toBe(204);
  expect((await api.get(`/api/v1/trades?portfolioId=${portfolioId}`)).status()).toBe(401);
});
