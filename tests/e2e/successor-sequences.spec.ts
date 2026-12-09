import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('advances successor to sequence 3 once with frozen capital and complete historical receipts through the compiled proxy', async ({
  context,
  baseURL,
  browser,
}) => {
  // Complete two-sequence workflow, not an individual request/transaction deadline.
  test.setTimeout(60_000);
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

  const successorInput = {
    ...buyInput,
    expectedRevisions: {
      ...result.data.transition.appliedRevisions,
      positionRevision: 0,
      targetRevision: 0,
    },
    execution: {
      ...buyInput.execution,
      executionRecordId: randomUUID(),
      executedAt: '2026-01-07T10:00:00+05:30',
      executionPrice: '90.10',
      quantity: '2',
      unitDeclaration: {
        compatibility: 'DECLARED_COMPATIBLE',
        explanation: 'Fresh artificial same-unit confirmation',
      },
    },
  };
  const successorKey = randomUUID(),
    response = await post('/api/v1/trades/buys', successorInput, successorKey);
  expect(response.status()).toBe(201);
  const successor = await response.json();
  expect(successor.data.position).toMatchObject({
    sequenceNo: 2,
    status: 'OPEN',
    policyVersion: 'declared-successor-purchases-v1',
    averagePurchasePrice: { exactDecimal: '90.1' },
    targetPrice: { exactDecimal: '95.506' },
    assurance: {
      evidenceKind: 'USER_DECLARED',
      brokerVerification: 'UNVERIFIED',
      screeningReady: false,
      actionable: false,
    },
  });
  expect(successor.data.position.positionId).not.toBe(positionId);
  expect(JSON.stringify(successor)).not.toMatch(
    /ownerId|familyId|originHash|priorOutcomeId|advancementProofHash|keyHash|stockReferenceVersion/,
  );
  expect(response.headers()['cache-control']).toContain('no-store');
  const additional = {
    ...successorInput,
    positionId: successor.data.position.positionId,
    expectedRevisions: successor.data.revisions,
    execution: {
      ...successorInput.execution,
      executionRecordId: randomUUID(),
      executedAt: '2026-01-08T10:00:00+05:30',
      quantity: '1',
      executionPrice: '110.30',
    },
  };
  const additionalKey = randomUUID(),
    second = await post('/api/v1/trades/buys', additional, additionalKey);
  expect(second.status()).toBe(201);
  const current = await second.json();
  expect(current.data.position).toMatchObject({
    sequenceNo: 2,
    purchasedQuantity: '3',
    targetPrice: { value: { numerator: '30793', denominator: '300' }, exactDecimal: null },
  });
  const positions = await api.get(`/api/v1/portfolios/${portfolioId}/positions`);
  expect(positions.status()).toBe(200);
  expect((await positions.json()).data).toHaveLength(2);
  expect(
    (await (await api.get(`/api/v1/trades?portfolioId=${portfolioId}`)).json()).data,
  ).toHaveLength(4);
  expect((await api.get(`/api/v1/trades/${current.data.trade.tradeId}/audit`)).status()).toBe(200);

  const closureInput = {
    ...saleInput,
    positionId: current.data.position.positionId,
    expectedRevisions: current.data.revisions,
    execution: {
      ...saleInput.execution,
      executionRecordId: randomUUID(),
      executedAt: '2026-01-10T10:00:00+05:30',
      quantity: '3',
      executionPrice: '106.00',
      unitDeclaration: {
        compatibility: 'DECLARED_COMPATIBLE',
        explanation: 'Fresh artificial full-sale unit confirmation',
      },
    },
  };
  const closureKey = randomUUID(),
    closedResponse = await post('/api/v1/trades/sells', closureInput, closureKey);
  expect(closedResponse.status()).toBe(201);
  const closed = await closedResponse.json();
  expect(closed.data.position).toMatchObject({
    sequenceNo: 2,
    status: 'CLOSED',
    openQuantity: '0',
    purchasedQuantity: '3',
    positionRevision: 3,
    targetRevision: 2,
    policyVersion: 'declared-successor-closure-v1',
  });
  expect(closed.data.accounting).toMatchObject({
    capitalApplied: false,
    netGainAvailability: 'NOT_CALCULATED',
    executionCount: 3,
  });
  expect(closed.data.position.assurance).toMatchObject({
    evidenceKind: 'USER_DECLARED',
    brokerVerification: 'UNVERIFIED',
    screeningReady: false,
    actionable: false,
  });
  expect(closedResponse.headers()['cache-control']).toContain('no-store');
  expect(JSON.stringify(closed)).not.toMatch(
    /ownerId|familyId|originHash|originalEvidenceHash|purchaseEvidenceHash|keyHash|stockReferenceVersion/,
  );

  const successorAccountingPath = `/api/v1/portfolios/${portfolioId}/positions/${closed.data.position.positionId}/accounting`;
  async function amend(
    tradeId: string,
    amount: string | null,
    final = true,
    retained?: { key: string; body: unknown; revision: number },
  ) {
    const current = (await (await api.get(successorAccountingPath)).json()).data;
    const view = current.charges.find((v: { tradeId: string }) => v.tradeId === tradeId);
    const command = retained ?? {
      key: randomUUID(),
      revision: view.revision,
      body: {
        reason: 'Synthetic actual fee review',
        changes: {
          charges: {
            completeness: final ? 'FINAL' : 'INCOMPLETE',
            amount,
            evidenceReference: final ? 'Artificial fee statement' : null,
          },
        },
        expectedRevisions: current.revisions,
        expectedTradeRevision: view.revision,
        expectedChargeRevision: view.chargeRevision,
        expectedAccountingRevision: current.accounting.accountingRevision,
      },
    };
    const response = await api.patch(`/api/v1/trades/${tradeId}`, {
      headers: { ...headers, 'If-Match': `"${command.revision}"`, 'Idempotency-Key': command.key },
      data: command.body,
    });
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toContain('no-store');
    const result = await response.json();
    expect(JSON.stringify(result)).not.toMatch(
      /originHash|originalEvidenceHash|ownerId|familyId|keyHash|intentHash/,
    );
    return { command, result };
  }
  // Three successor shares: 318 proceeds minus 290.5 purchase cost minus 1.00001 fees.
  const firstFee = await amend(successor.data.trade.tradeId, '1.00001');
  expect(firstFee.result.data.accounting).toMatchObject({
    sequenceNo: 2,
    netRealizedGain: { exactDecimal: '26.49999' },
    capitalApplied: false,
  });
  await amend(successor.data.trade.tradeId, null, false);
  expect((await (await api.get(successorAccountingPath)).json()).data.accounting).toMatchObject({
    netRealizedGain: null,
    buyCharges: null,
    sellCharges: null,
    gainClassification: null,
  });
  await amend(successor.data.trade.tradeId, '1.00001');
  await amend(successor.data.trade.tradeId, '1.00001'); // reasoned reaffirmation with fresh UUID
  await amend(closed.data.trade.tradeId, '0'); // independently reaffirm the successor sale fees
  const feeHistory = await api.get(successorAccountingPath + '/audit');
  expect(feeHistory.status()).toBe(200);
  expect((await feeHistory.json()).data).toHaveLength(5);
  const changedTrade = await api.get(`/api/v1/trades/${successor.data.trade.tradeId}`);
  expect(changedTrade.headers().etag).toBe('"5"');
  expect((await changedTrade.json()).data.source.charges.amount).toBe('0');

  const successorCapitalPath = successorAccountingPath.replace('/accounting', '/capital-outcome');
  const readySuccessor = (await (await api.get(successorAccountingPath)).json()).data;
  const successorCapitalInput = {
      confirmed: true,
      reason: 'Artificial explicit successor reinvestment',
      expectedRevisions: readySuccessor.revisions,
      expectedAccountingRevision: readySuccessor.accounting.accountingRevision,
    },
    successorCapitalKey = randomUUID();
  const appliedSuccessor = await post(
    successorCapitalPath,
    successorCapitalInput,
    successorCapitalKey,
  );
  expect(appliedSuccessor.status()).toBe(201);
  const successorCapital = await appliedSuccessor.json();
  expect(successorCapital.data.outcome).toMatchObject({
    sequenceNo: 2,
    initialTargetPaise: '10000',
    previousTargetPaise: '10400',
    postedIncrementPaise: '883',
    newTargetPaise: '11283',
    sourceAccounting: { netRealizedGain: { exactDecimal: '26.49999' }, capitalApplied: false },
  });
  expect(JSON.stringify(successorCapital)).not.toMatch(
    /originHash|priorOutcomeHash|advancementProofHash|originalEvidenceHash|ownerId|familyId|keyHash|intentHash/,
  );
  const successorAdvanceInput = {
      confirmed: true,
      reason: 'Artificial explicit advancement 2 to 3',
      priorPositionId: closed.data.position.positionId,
      priorOutcomeId: successorCapital.data.outcome.outcomeId,
      expectedSequenceNo: 2,
      expectedAccountingRevision: readySuccessor.accounting.accountingRevision,
      expectedRevisions: successorCapital.data.revisions,
    },
    successorAdvanceKey = randomUUID();
  const advancedResponse = await post(path, successorAdvanceInput, successorAdvanceKey);
  expect(advancedResponse.status()).toBe(200);
  const advancedSuccessor = await advancedResponse.json();
  expect(advancedSuccessor.data.transition).toMatchObject({
    fromSequenceNo: 2,
    toSequenceNo: 3,
    currentPositionId: null,
    phase: 'NEXT_SEQUENCE_AVAILABLE',
    initialTargetPaise: '10000',
    currentTargetPaise: '11283',
    accountingRevision: 5,
    appliedRevisions: { positionRevision: 3, targetRevision: 2 },
  });
  expect(JSON.stringify(advancedSuccessor)).not.toMatch(
    /originHash|ownerId|familyId|keyHash|intentHash|stockReferenceVersion/,
  );
  const currentAllocation = (await (await api.get(allocationPath)).json()).data;
  expect(currentAllocation).toMatchObject({
    status: 'NEXT_SEQUENCE_AVAILABLE',
    currentTargetPaise: '11283',
    streamRevision: advancedSuccessor.data.transition.appliedRevisions.streamRevision,
    financialCommandRevision:
      advancedSuccessor.data.transition.appliedRevisions.financialCommandRevision,
    allocationRevision: advancedSuccessor.data.transition.appliedRevisions.allocationRevision,
  });
  // Retained sequence-2 input is stale; this does not exercise a fresh third purchase.
  expect(
    (await post('/api/v1/trades/buys', { ...successorInput, positionId: null })).status(),
  ).toBe(409);
  const blocked = await api.patch(`/api/v1/trades/${successor.data.trade.tradeId}`, {
    headers: { ...headers, 'Idempotency-Key': randomUUID(), 'If-Match': '"5"' },
    data: {
      ...(firstFee.command.body as object),
      reason: 'Artificial blocked new amendment',
      expectedTradeRevision: 5,
      expectedChargeRevision: 5,
      expectedAccountingRevision: readySuccessor.accounting.accountingRevision,
      expectedRevisions: advancedSuccessor.data.transition.appliedRevisions,
    },
  });
  expect(blocked.status()).toBe(409);
  expect((await blocked.json()).error.code).toBe('RECONCILIATION_REQUIRED');
  expect(
    (await amend(successor.data.trade.tradeId, '1.00001', true, firstFee.command)).result,
  ).toEqual(firstFee.result);
  for (const [route, body, receipt, want] of [
    ['/api/v1/trades/sells', closureInput, closureKey, closed],
    ['/api/v1/trades/buys', successorInput, successorKey, successor],
    ['/api/v1/trades/buys', additional, additionalKey, current],
    ['/api/v1/trades/buys', buyInput, buyKey, buy],
    ['/api/v1/trades/sells', saleInput, saleKey, sale],
    [capitalPath, capitalInput, capitalKey, capital],
    [successorCapitalPath, successorCapitalInput, successorCapitalKey, successorCapital],
    [path, input, key, result],
    [path, successorAdvanceInput, successorAdvanceKey, advancedSuccessor],
  ] as const) {
    const replay = await post(route, body, receipt);
    expect(replay.status()).toBe(route === path ? 200 : 201);
    expect(await replay.json()).toEqual(want);
  }
  const closedPositions = await api.get(`/api/v1/portfolios/${portfolioId}/positions`);
  expect(closedPositions.status()).toBe(200);
  expect((await closedPositions.json()).data.map((p: { status: string }) => p.status)).toEqual([
    'CLOSED',
    'CLOSED',
  ]);
  const trade = await api.get(`/api/v1/trades/${closed.data.trade.tradeId}`);
  expect(trade.status()).toBe(200);
  expect((await trade.json()).data.side).toBe('SELL');
  expect((await api.get(`/api/v1/trades/${closed.data.trade.tradeId}/audit`)).status()).toBe(200);
  expect(
    (await (await api.get(`/api/v1/trades?portfolioId=${portfolioId}`)).json()).data,
  ).toHaveLength(5);
  expect((await (await api.get(accountingPath)).json()).data.accounting.capitalApplied).toBe(true);
  for (const suffix of ['accounting', 'accounting/audit']) {
    const denied = await api.get(
      `/api/v1/portfolios/${portfolioId}/positions/${closed.data.position.positionId}/${suffix}`,
    );
    expect(denied.status()).toBe(200);
    expect(JSON.stringify(await denied.json())).not.toContain('originHash');
  }
  expect((await post(path, successorAdvanceInput)).status()).toBe(409);
  const foreign = await browser.newContext({ baseURL: baseURL! });
  try {
    expect(
      (await foreign.request.post('/api/v1/__test/session', { data: { role: 'ADMIN' } })).status(),
    ).toBe(200);
    expect(
      (await foreign.request.get(`/api/v1/trades/${closed.data.trade.tradeId}`)).status(),
    ).toBe(404);
    expect(
      (await foreign.request.get(`/api/v1/portfolios/${portfolioId}/positions`)).status(),
    ).toBe(404);
  } finally {
    await foreign.close();
  }
  expect((await api.post('/api/v1/auth/logout', { headers, data: {} })).status()).toBe(204);
  expect((await post('/api/v1/trades/sells', closureInput, closureKey)).status()).toBe(401);
});
