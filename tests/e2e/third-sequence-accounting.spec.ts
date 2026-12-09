import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

for (const boundaryOnly of [false, true]) {
  test(
    boundaryOnly
      ? 'denies third capital after compiled charge accounting'
      : 'amends third declared charges through compiled proxy and preserves historical accounting',
    async ({ context, baseURL, browser }) => {
      // Full two-closure/three-purchase workflow; individual backend budgets remain unchanged.
      test.setTimeout(60_000);
      const api = context.request;
      expect(
        (await api.post('/api/v1/__test/session', { data: { role: 'MEMBER' } })).status(),
      ).toBe(200);
      const csrf = (await (await api.get('/api/v1/auth/csrf')).json()).data.csrfToken as string;
      const headers = { Origin: baseURL!, 'X-CSRF-Token': csrf, 'If-Match': '"1"' };
      const receipts: {
        path: string;
        input: unknown;
        key: string;
        response: unknown;
        status: number;
      }[] = [];
      const post = async (path: string, input: unknown, status = 201) => {
        const key = randomUUID();
        const r = await api.post(path, {
          data: input,
          headers: { ...headers, 'Idempotency-Key': key },
        });
        expect(r.status()).toBe(status);
        expect(r.headers()['cache-control']).toContain('no-store');
        const response = await r.json();
        receipts.push({ path, input, key, response, status });
        return response.data;
      };
      const created = await post('/api/v1/portfolios', {
        name: `Artificial third ${randomUUID()}`,
        type: 'SWING',
      });
      const portfolioId = created.id as string;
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
      const execution = (date: string, price = '100.00', quantity = '2') => ({
        executionRecordId: randomUUID(),
        executedAt: `${date}T10:00:00+05:30`,
        quantity,
        executionPrice: price,
        manuallyConfirmed: true,
        evidenceReference: 'Artificial declared execution, not a broker record',
        unitDeclaration: {
          compatibility: 'DECLARED_COMPATIBLE',
          explanation: 'Fresh compatible synthetic units',
        },
        charges: {
          completeness: 'FINAL',
          amount: '0',
          evidenceReference: 'Artificial actual zero',
        },
      });
      let revisions = {
        portfolioVersion: 1,
        streamRevision: 1,
        financialCommandRevision: 0,
        allocationRevision: 1,
        positionRevision: 0,
        targetRevision: 0,
      };
      const closedPositions: string[] = [];
      for (const sequence of [1, 2]) {
        const bought = await post('/api/v1/trades/buys', {
          portfolioId,
          stockId,
          positionId: null,
          triggerEventId: null,
          expectedRevisions: { ...revisions, positionRevision: 0, targetRevision: 0 },
          execution: execution(sequence === 1 ? '2026-01-05' : '2026-01-08'),
        });
        const sold = await post('/api/v1/trades/sells', {
          portfolioId,
          stockId,
          positionId: bought.position.positionId,
          closureDeclaration: 'ALREADY_EXECUTED_FULL_SALE',
          expectedRevisions: bought.revisions,
          execution: execution(sequence === 1 ? '2026-01-06' : '2026-01-10', '106.00'),
        });
        const positionId = sold.position.positionId as string;
        closedPositions.push(positionId);
        const capitalPath = `/api/v1/portfolios/${portfolioId}/positions/${positionId}/capital-outcome`;
        const accounting = (
          await (await api.get(capitalPath.replace('/capital-outcome', '/accounting'))).json()
        ).data;
        const capital = await post(capitalPath, {
          confirmed: true,
          reason: 'Artificial explicit outcome',
          expectedRevisions: accounting.revisions,
          expectedAccountingRevision: accounting.accounting.accountingRevision,
        });
        expect(capital.outcome.newTargetPaise).toBe(sequence === 1 ? '10400' : '10800');
        const advanced = await post(
          `${allocationPath}/advance-sequence`,
          {
            confirmed: true,
            reason: 'Artificial explicit advancement',
            priorPositionId: positionId,
            priorOutcomeId: capital.outcome.outcomeId,
            expectedSequenceNo: sequence,
            expectedAccountingRevision: accounting.accounting.accountingRevision,
            expectedRevisions: capital.revisions,
          },
          200,
        );
        revisions = advanced.transition.appliedRevisions;
      }
      const first = await post('/api/v1/trades/buys', {
        portfolioId,
        stockId,
        positionId: null,
        triggerEventId: null,
        expectedRevisions: { ...revisions, positionRevision: 0, targetRevision: 0 },
        execution: execution('2026-01-12', '90.00'),
      });
      const current = await post('/api/v1/trades/buys', {
        portfolioId,
        stockId,
        positionId: first.position.positionId,
        triggerEventId: null,
        expectedRevisions: first.revisions,
        execution: execution('2026-01-13', '120.00', '1'),
      });
      expect(current.position).toMatchObject({
        sequenceNo: 3,
        status: 'OPEN',
        purchasedQuantity: '3',
        averagePurchasePrice: { exactDecimal: '100' },
        targetPrice: { exactDecimal: '106' },
        assurance: {
          evidenceKind: 'USER_DECLARED',
          brokerVerification: 'UNVERIFIED',
          strategyCompliance: 'UNASSESSED',
          actionable: false,
          screeningReady: false,
        },
      });
      expect(JSON.stringify(current)).not.toMatch(
        /originHash|priorOutcomeHash|predecessorOriginHash|advancementProofHash|originalEvidenceHash|ownerId|familyId|keyHash|intentHash/,
      );
      const allocation = (await (await api.get(allocationPath)).json()).data;
      expect(allocation.currentTargetPaise).toBe('10800');
      expect(allocation.initialTargetPaise).toBe('10000');
      expect(
        (await (await api.get(`/api/v1/portfolios/${portfolioId}/positions`)).json()).data.map(
          (p: { status: string }) => p.status,
        ),
      ).toEqual(['CLOSED', 'CLOSED', 'OPEN']);
      for (const id of closedPositions) {
        const accounting = await api.get(
          `/api/v1/portfolios/${portfolioId}/positions/${id}/accounting`,
        );
        expect(accounting.status()).toBe(200);
        expect((await accounting.json()).data.accounting.capitalApplied).toBe(true);
      }
      for (const path of [
        `/api/v1/trades/${current.trade.tradeId}`,
        `/api/v1/trades/${current.trade.tradeId}/audit`,
        `/api/v1/trades?portfolioId=${portfolioId}`,
      ]) {
        const r = await api.get(path);
        expect(r.status()).toBe(200);
        expect(r.headers()['cache-control']).toContain('no-store');
        expect(JSON.stringify(await r.json())).not.toMatch(
          /originHash|ownerId|familyId|intentHash|keyHash/,
        );
      }
      const closedThird = await post('/api/v1/trades/sells', {
        portfolioId,
        stockId,
        positionId: current.position.positionId,
        closureDeclaration: 'ALREADY_EXECUTED_FULL_SALE',
        expectedRevisions: current.revisions,
        execution: execution('2026-01-14', '106.00', '3'),
      });
      expect(closedThird.position).toMatchObject({
        sequenceNo: 3,
        status: 'CLOSED',
        openQuantity: '0',
        positionRevision: 3,
        targetRevision: 2,
        policyVersion: 'declared-third-sequence-closure-v1',
        assurance: {
          evidenceKind: 'USER_DECLARED',
          brokerVerification: 'UNVERIFIED',
          actionable: false,
          screeningReady: false,
        },
      });
      expect(closedThird.accounting).toMatchObject({
        capitalApplied: false,
        netGainAvailability: 'NOT_CALCULATED',
      });
      expect(
        (await (await api.get(`/api/v1/portfolios/${portfolioId}/positions`)).json()).data.map(
          (v: { status: string }) => v.status,
        ),
      ).toEqual(['CLOSED', 'CLOSED', 'CLOSED']);
      for (const path of [
        `/api/v1/trades/${closedThird.trade.tradeId}`,
        `/api/v1/trades/${closedThird.trade.tradeId}/audit`,
      ]) {
        const r = await api.get(path);
        expect(r.status()).toBe(200);
        expect(r.headers()['cache-control']).toContain('no-store');
        expect(JSON.stringify(await r.json())).not.toMatch(
          /originHash|ownerId|familyId|keyHash|intentHash/,
        );
      }
      const accountingPath = `/api/v1/portfolios/${portfolioId}/positions/${closedThird.position.positionId}/accounting`;
      async function amend(amount: string | null, final = true) {
        const before = (await (await api.get(accountingPath)).json()).data;
        const view = before.charges.find(
          (v: { tradeId: string }) => v.tradeId === current.trade.tradeId,
        );
        const key = randomUUID(),
          input = {
            reason: 'Artificial third actual fee review',
            changes: {
              charges: {
                completeness: final ? 'FINAL' : 'INCOMPLETE',
                amount,
                evidenceReference: final ? 'Artificial charge statement' : null,
              },
            },
            expectedRevisions: before.revisions,
            expectedTradeRevision: view.revision,
            expectedChargeRevision: view.chargeRevision,
            expectedAccountingRevision: before.accounting.accountingRevision,
          };
        const path = `/api/v1/trades/${current.trade.tradeId}`;
        const requestHeaders = {
          ...headers,
          'Idempotency-Key': key,
          'If-Match': `"${view.revision}"`,
        };
        const response = await api.patch(path, { data: input, headers: requestHeaders });
        expect(response.status()).toBe(200);
        expect(response.headers()['cache-control']).toContain('no-store');
        const body = await response.json();
        expect(JSON.stringify(body)).not.toMatch(
          /ownerId|familyId|originHash|originalEvidenceHash|keyHash|intentHash/,
        );
        return { path, input, requestHeaders, body };
      }
      const zero = (await (await api.get(accountingPath)).json()).data;
      expect(zero.accounting).toMatchObject({
        sequenceNo: 3,
        accountingRevision: 0,
        netRealizedGain: { exactDecimal: '18' },
        capitalApplied: false,
      });
      const firstFee = await amend('1.00001');
      // Independent fixture arithmetic: 2*90 + 120 = 300; 3*106 = 318;
      // gross 18 less the actual 1.00001 charge equals 16.99999.
      expect(firstFee.body.data.accounting.netRealizedGain.exactDecimal).toBe('16.99999');
      await amend(null, false);
      expect((await (await api.get(accountingPath)).json()).data.accounting).toMatchObject({
        netRealizedGain: null,
        buyCharges: null,
        sellCharges: null,
        gainClassification: null,
      });
      await amend('1.00001');
      await amend('1.00001');
      expect(
        await (
          await api.patch(firstFee.path, { data: firstFee.input, headers: firstFee.requestHeaders })
        ).json(),
      ).toEqual(firstFee.body);
      const audit = await api.get(accountingPath + '/audit?limit=1&cursor=a1_1');
      expect(audit.status()).toBe(200);
      expect((await audit.json()).data[0].accounting.accountingRevision).toBe(2);
      if (boundaryOnly) {
        const now = (await (await api.get(accountingPath)).json()).data;
        const denied = await api.post(accountingPath.replace('/accounting', '/capital-outcome'), {
          headers: { ...headers, 'Idempotency-Key': randomUUID() },
          data: {
            confirmed: true,
            reason: 'Artificial forbidden third capital',
            expectedRevisions: now.revisions,
            expectedAccountingRevision: now.accounting.accountingRevision,
          },
        });
        expect(denied.status()).toBe(409);
        expect((await denied.json()).error.code).toBe('SEQUENCE_NOT_SUPPORTED');
      }
      if (!boundaryOnly)
        for (const receipt of receipts) {
          const r = await api.post(receipt.path, {
            data: receipt.input,
            headers: { ...headers, 'Idempotency-Key': receipt.key },
          });
          expect(r.status()).toBe(receipt.status);
          expect(await r.json()).toEqual(receipt.response);
        }
      const foreign = await browser.newContext({ baseURL: baseURL! });
      try {
        expect(
          (
            await foreign.request.post('/api/v1/__test/session', { data: { role: 'ADMIN' } })
          ).status(),
        ).toBe(200);
        expect(
          (await foreign.request.get(`/api/v1/trades/${current.trade.tradeId}`)).status(),
        ).toBe(404);
        expect(
          (await foreign.request.get(`/api/v1/portfolios/${portfolioId}/positions`)).status(),
        ).toBe(404);
      } finally {
        await foreign.close();
      }
      expect((await api.post('/api/v1/auth/logout', { headers, data: {} })).status()).toBe(204);
      expect((await api.get(`/api/v1/portfolios/${portfolioId}/positions`)).status()).toBe(401);
    },
  );
}
