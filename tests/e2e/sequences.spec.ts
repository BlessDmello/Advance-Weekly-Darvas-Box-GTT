import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('advances a declared sequence once with historical reads and receipts through the compiled proxy', async ({
  context,
  baseURL,
  browser,
}) => {
  const api = context.request;
  expect((await api.post('/api/v1/__test/session', { data: { role: 'MEMBER' } })).status()).toBe(
    200,
  );
  const csrf = (await (await api.get('/api/v1/auth/csrf')).json()).data.csrfToken as string;
  const headers = { Origin: baseURL!, 'X-CSRF-Token': csrf, 'If-Match': '"1"' };
  const post = (path: string, data: unknown, key = randomUUID()) =>
    api.post(path, { headers: { ...headers, 'Idempotency-Key': key }, data });
  const created = await post('/api/v1/portfolios', {
    name: `Artificial sequence ${randomUUID()}`,
    type: 'SWING',
  });
  expect(created.status()).toBe(201);
  const portfolioId = (await created.json()).data.id as string;
  const stocks = await api.get('/api/v1/stocks?limit=25');
  expect(stocks.status()).toBe(200);
  const stockId = (await stocks.json()).data[0].id as string;
  const allocationPath = `/api/v1/portfolios/${portfolioId}/allocations/${stockId}`;
  const initialized = await api.put(allocationPath, {
    headers: { ...headers, 'Idempotency-Key': randomUUID() },
    data: {
      initialTarget: '100.00',
      expectedStreamRevision: 0,
      expectedFinancialCommandRevision: 0,
      reason: 'Artificial explicit allocation',
    },
  });
  expect(initialized.status()).toBe(200);
  const buyInput = {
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
      evidenceReference: 'Artificial owner declaration',
      unitDeclaration: {
        compatibility: 'DECLARED_COMPATIBLE',
        explanation: 'Same synthetic units',
      },
      charges: {
        completeness: 'FINAL',
        amount: '0',
        evidenceReference: 'Artificial final actual zero',
      },
    },
  };
  const buyKey = randomUUID(),
    bought = await post('/api/v1/trades/buys', buyInput, buyKey);
  expect(bought.status()).toBe(201);
  const buy = await bought.json();
  const saleInput = {
    portfolioId,
    stockId,
    positionId: buy.data.position.positionId,
    closureDeclaration: 'ALREADY_EXECUTED_FULL_SALE',
    expectedRevisions: buy.data.revisions,
    execution: {
      ...buyInput.execution,
      executionRecordId: randomUUID(),
      executedAt: '2026-01-06T10:00:00+05:30',
      executionPrice: '106.00',
    },
  };
  const saleKey = randomUUID(),
    sold = await post('/api/v1/trades/sells', saleInput, saleKey);
  expect(sold.status()).toBe(201);
  const sale = await sold.json(),
    positionId = sale.data.position.positionId;
  const capitalPath = `/api/v1/portfolios/${portfolioId}/positions/${positionId}/capital-outcome`,
    accountingPath = capitalPath.replace('/capital-outcome', '/accounting');
  const ready = (await (await api.get(accountingPath)).json()).data;
  const capitalInput = {
    confirmed: true,
    reason: 'Artificial explicit capital outcome',
    expectedRevisions: ready.revisions,
    expectedAccountingRevision: ready.accounting.accountingRevision,
  };
  const capitalKey = randomUUID(),
    applied = await post(capitalPath, capitalInput, capitalKey);
  expect(applied.status()).toBe(201);
  const capital = await applied.json();
  expect(capital.data.outcome.newTargetPaise).toBe('10400');
  const path = `${allocationPath}/advance-sequence`,
    input = {
      confirmed: true,
      reason: 'Artificial explicit next-sequence review',
      priorPositionId: positionId,
      priorOutcomeId: capital.data.outcome.outcomeId,
      expectedSequenceNo: 1,
      expectedAccountingRevision: ready.accounting.accountingRevision,
      expectedRevisions: capital.data.revisions,
    };
  const key = randomUUID(),
    advanced = await post(path, input, key);
  expect(advanced.status()).toBe(200);
  const result = await advanced.json();
  expect(advanced.headers()['cache-control']).toContain('no-store');
  expect(result.data.transition).toMatchObject({
    fromSequenceNo: 1,
    toSequenceNo: 2,
    currentPositionId: null,
    initialTargetPaise: '10000',
    currentTargetPaise: '10400',
    phase: 'NEXT_SEQUENCE_AVAILABLE',
    appliedRevisions: {
      streamRevision: 5,
      financialCommandRevision: 4,
      allocationRevision: 5,
      positionRevision: 2,
      targetRevision: 1,
    },
    assurance: {
      evidenceKind: 'USER_DECLARED',
      brokerVerification: 'UNVERIFIED',
      screeningReady: false,
      actionable: false,
    },
  });
  expect(JSON.stringify(result)).not.toMatch(
    /ownerId|familyId|keyHash|intentHash|stockReferenceVersion|originalEvidenceHash/,
  );
  expect(await (await post(path, input, key)).json()).toEqual(result);
  expect((await post(path, input)).status()).toBe(409);
  const changed = await post(path, { ...input, reason: 'Changed intent' }, key);
  expect(changed.status()).toBe(409);
  expect((await changed.json()).error.code).toBe('IDEMPOTENCY_CONFLICT');
  for (const [route, data, oldKey, body] of [
    ['/api/v1/trades/buys', buyInput, buyKey, buy],
    ['/api/v1/trades/sells', saleInput, saleKey, sale],
    [capitalPath, capitalInput, capitalKey, capital],
  ] as const) {
    const replay = await post(route, data, oldKey);
    expect(replay.status()).toBe(201);
    expect(await replay.json()).toEqual(body);
  }
  expect(await (await api.get(capitalPath)).json()).toEqual(capital);
  const accounting = await api.get(accountingPath);
  expect(accounting.status()).toBe(200);
  expect((await accounting.json()).data.accounting.capitalApplied).toBe(true);
  expect(
    (await (await api.get(`/api/v1/portfolios/${portfolioId}/positions`)).json()).data,
  ).toHaveLength(1);
  expect(
    (await (await api.get(`/api/v1/trades?portfolioId=${portfolioId}`)).json()).data,
  ).toHaveLength(2);
  expect((await api.get(`/api/v1/trades/${sale.data.trade.tradeId}/audit`)).status()).toBe(200);
  const allocation = (await (await api.get(allocationPath)).json()).data;
  expect(allocation).toMatchObject({
    status: 'NEXT_SEQUENCE_AVAILABLE',
    currentTargetPaise: '10400',
    initialTargetPaise: '10000',
  });
  const unconfirmedUnitsBuy = {
    ...buyInput,
    expectedRevisions: {
      ...input.expectedRevisions,
      ...result.data.transition.appliedRevisions,
      positionRevision: 0,
      targetRevision: 0,
    },
    execution: {
      ...buyInput.execution,
      executionRecordId: randomUUID(),
      executedAt: '2026-01-08T10:00:00+05:30',
      unitDeclaration: { compatibility: 'UNKNOWN', explanation: 'Not confirmed' },
    },
  };
  const blocked = await post('/api/v1/trades/buys', unconfirmedUnitsBuy);
  expect(blocked.status()).toBe(409);
  expect((await blocked.json()).error.code).toBe('UNIT_COMPATIBILITY_UNKNOWN');
  const foreign = await browser.newContext({ baseURL: baseURL! });
  try {
    expect(
      (await foreign.request.post('/api/v1/__test/session', { data: { role: 'ADMIN' } })).status(),
    ).toBe(200);
    const token = (await (await foreign.request.get('/api/v1/auth/csrf')).json()).data.csrfToken;
    const denial = await foreign.request.post(path, {
      headers: { ...headers, 'X-CSRF-Token': token, 'Idempotency-Key': randomUUID() },
      data: input,
    });
    expect(denial.status()).toBe(404);
  } finally {
    await foreign.close();
  }
  expect((await api.post('/api/v1/auth/logout', { headers, data: {} })).status()).toBe(204);
  expect((await post(path, input, key)).status()).toBe(401);
});
