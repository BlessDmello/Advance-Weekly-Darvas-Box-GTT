import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('explicitly applies a private declared capital outcome once through the compiled proxy', async ({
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
  const created = await api.post('/api/v1/portfolios', {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data: { name: `Artificial capital ${randomUUID()}`, type: 'SWING' },
  });
  expect(created.status()).toBe(201);
  const portfolioId = (await created.json()).data.id as string;
  const stocks = await api.get('/api/v1/stocks?limit=25');
  expect(stocks.status()).toBe(200);
  const stockId = (await stocks.json()).data[0].id as string;
  expect(
    (
      await api.put(`/api/v1/portfolios/${portfolioId}/allocations/${stockId}`, {
        headers: { ...headers, 'If-Match': '"1"', 'Idempotency-Key': randomUUID() },
        data: {
          initialTarget: '100.00',
          expectedStreamRevision: 0,
          expectedFinancialCommandRevision: 0,
          reason: 'Artificial explicit target',
        },
      })
    ).status(),
  ).toBe(200);
  const first = {
    portfolioId,
    stockId,
    positionId: null,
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
      evidenceReference: 'Synthetic owner declaration',
      unitDeclaration: {
        compatibility: 'DECLARED_COMPATIBLE',
        explanation: 'Same artificial units',
      },
      charges: { completeness: 'INCOMPLETE', amount: null, evidenceReference: null },
    },
  };
  const buy = await api.post('/api/v1/trades/buys', {
    headers: { ...headers, 'If-Match': '"1"', 'Idempotency-Key': randomUUID() },
    data: first,
  });
  expect(buy.status()).toBe(201);
  const purchased = (await buy.json()).data;
  const sale = {
    portfolioId,
    stockId,
    positionId: purchased.position.positionId,
    closureDeclaration: 'ALREADY_EXECUTED_FULL_SALE',
    expectedRevisions: purchased.revisions,
    execution: {
      ...first.execution,
      executionRecordId: randomUUID(),
      executedAt: '2026-01-06T10:00:00+05:30',
      executionPrice: '106.00',
    },
  };
  const saleKey = randomUUID(),
    closed = await api.post('/api/v1/trades/sells', {
      headers: { ...headers, 'If-Match': '"1"', 'Idempotency-Key': saleKey },
      data: sale,
    });
  expect(closed.status()).toBe(201);
  const original = await closed.json(),
    positionId = original.data.position.positionId;
  const accountingPath = `/api/v1/portfolios/${portfolioId}/positions/${positionId}/accounting`,
    path = accountingPath.replace('/accounting', '/capital-outcome');
  expect((await api.get(path)).status()).toBe(404);
  let amendment: { key: string; tradeId: string; body: unknown; reply: unknown } | undefined;
  for (const [tradeId, amount] of [
    [purchased.trade.tradeId, '1.00'],
    [original.data.trade.tradeId, '2.00'],
  ]) {
    const r = await api.get(accountingPath);
    expect(r.status()).toBe(200);
    const a = (await r.json()).data;
    const view = a.charges.find((v: { tradeId: string }) => v.tradeId === tradeId),
      key = randomUUID();
    const body = {
      reason: 'Synthetic final actual charges',
      changes: {
        charges: { completeness: 'FINAL', amount, evidenceReference: 'Artificial final note' },
      },
      expectedRevisions: a.revisions,
      expectedTradeRevision: view.revision,
      expectedChargeRevision: view.chargeRevision,
      expectedAccountingRevision: a.accounting.accountingRevision,
    };
    const response = await api.patch(`/api/v1/trades/${tradeId}`, {
      headers: { ...headers, 'If-Match': `"${view.revision}"`, 'Idempotency-Key': key },
      data: body,
    });
    expect(response.status()).toBe(200);
    amendment = { key, tradeId, body, reply: await response.json() };
  }
  const ready = (await (await api.get(accountingPath)).json()).data;
  expect(ready.accounting.netRealizedGain.exactDecimal).toBe('9');
  const command = {
      confirmed: true,
      reason: 'Explicit artificial capital outcome',
      expectedRevisions: ready.revisions,
      expectedAccountingRevision: ready.accounting.accountingRevision,
    },
    key = randomUUID();
  const applyHeaders = { ...headers, 'If-Match': '"1"', 'Idempotency-Key': key };
  const applied = await api.post(path, { headers: applyHeaders, data: command });
  expect(applied.status()).toBe(201);
  const outcome = await applied.json();
  expect(outcome.data.outcome).toMatchObject({
    previousTargetPaise: '10000',
    postedIncrementPaise: '300',
    newTargetPaise: '10300',
    sequenceNo: 1,
    assurance: {
      evidenceKind: 'USER_DECLARED',
      brokerVerification: 'UNVERIFIED',
      actionable: false,
      screeningReady: false,
    },
  });
  expect(JSON.stringify(outcome)).not.toMatch(
    /familyId|ownerId|keyHash|intentHash|originalEvidenceHash|stockReferenceVersion|passwordHash/,
  );
  expect((await api.get(path)).headers()['cache-control']).toContain('no-store');
  expect(await (await api.get(path)).json()).toEqual(outcome);
  expect(await (await api.post(path, { headers: applyHeaders, data: command })).json()).toEqual(
    outcome,
  );
  expect(
    (
      await api.post(path, {
        headers: { ...applyHeaders, 'Idempotency-Key': randomUUID() },
        data: command,
      })
    ).status(),
  ).toBe(409);
  expect((await (await api.get(accountingPath)).json()).data.accounting).toMatchObject({
    capitalApplied: true,
    phase: 'CAPITAL_OUTCOME_APPLIED',
    netRealizedGain: { exactDecimal: '9' },
  });
  const replay = await api.patch(`/api/v1/trades/${amendment!.tradeId}`, {
    headers: { ...headers, 'If-Match': '"1"', 'Idempotency-Key': amendment!.key },
    data: amendment!.body,
  });
  expect(replay.status()).toBe(200);
  expect(await replay.json()).toEqual(amendment!.reply);
  const denied = await api.patch(`/api/v1/trades/${amendment!.tradeId}`, {
    headers: { ...headers, 'If-Match': '"1"', 'Idempotency-Key': randomUUID() },
    data: amendment!.body,
  });
  expect(denied.status()).toBe(409);
  expect((await denied.json()).error.code).toBe('RECONCILIATION_REQUIRED');
  expect(
    await (
      await api.post('/api/v1/trades/sells', {
        headers: { ...headers, 'If-Match': '"1"', 'Idempotency-Key': saleKey },
        data: sale,
      })
    ).json(),
  ).toEqual(original);
  expect((await api.get(`/api/v1/trades?portfolioId=${portfolioId}`)).status()).toBe(200);
  expect((await api.get(`/api/v1/portfolios/${portfolioId}/positions`)).status()).toBe(200);
  const foreign = await browser.newContext({ baseURL: baseURL! });
  try {
    expect(
      (await foreign.request.post('/api/v1/__test/session', { data: { role: 'ADMIN' } })).status(),
    ).toBe(200);
    expect((await foreign.request.get(path)).status()).toBe(404);
  } finally {
    await foreign.close();
  }
  expect((await api.post('/api/v1/auth/logout', { headers, data: {} })).status()).toBe(204);
  expect((await api.get(path)).status()).toBe(401);
});
