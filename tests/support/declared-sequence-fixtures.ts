// Artificial declared bookkeeping only; no broker or market-data authority.
import { randomUUID } from 'node:crypto';
import { declaredSequenceRequestSchema } from '@darvas/contracts';
import { capitalFixture } from './declared-capital-fixtures.js';
import { chargeRequest } from './declared-accounting-fixtures.js';
import { purchasePolicy } from './declared-purchase-fixtures.js';
import type { startPortfolioFixture } from './portfolio-fixtures.js';
export async function sequenceFixture(
  f: Awaited<ReturnType<typeof startPortfolioFixture>>,
  actor = 0,
  fee = '0',
) {
  const x = await capitalFixture(f, actor);
  const amendmentKey = randomUUID(),
    amendmentRequest = chargeRequest(x.closed, x.closed.trade.tradeId, fee);
  const amendment = await f.repository.amendCharges(
    x.token,
    x.closed.trade.tradeId,
    amendmentKey,
    amendmentRequest,
  );
  const capitalInput = {
    ...x.input,
    expectedRevisions: amendment.revisions,
    expectedAccountingRevision: 1,
  };
  const capitalKey = randomUUID(),
    applied = await f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      x.positionId,
      capitalKey,
      capitalInput,
      purchasePolicy(),
    );
  const input = declaredSequenceRequestSchema.parse({
    confirmed: true,
    reason: 'Artificial explicit sequence advancement',
    priorPositionId: x.positionId,
    priorOutcomeId: applied.outcome.outcomeId,
    expectedSequenceNo: 1,
    expectedAccountingRevision: 1,
    expectedRevisions: applied.revisions,
  });
  return {
    ...x,
    capitalInput,
    capitalKey,
    applied,
    input,
    amendment,
    amendmentKey,
    amendmentRequest,
    stockId: x.closed.trade.stockId,
    path: `/api/v1/portfolios/${x.portfolioId}/allocations/${x.closed.trade.stockId}/advance-sequence`,
  };
}
