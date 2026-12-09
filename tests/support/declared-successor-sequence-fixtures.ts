// Artificial declarations only; owned loopback fixture, no app environment or real provider.
import { randomUUID } from 'node:crypto';
import { declaredSuccessorSequenceRequestSchema } from '@darvas/contracts';
import { successorCapitalFixture } from './declared-successor-capital-fixtures.js';
import { chargeRequest } from './declared-accounting-fixtures.js';
import { purchasePolicy } from './declared-purchase-fixtures.js';
import type { startPortfolioFixture } from './portfolio-fixtures.js';
export async function successorSequenceFixture(
  f: Awaited<ReturnType<typeof startPortfolioFixture>>,
  actor = 0,
  fee = '0',
) {
  const x = await successorCapitalFixture(f, actor);
  let capitalInput = x.input;
  let successorFee:
    | {
        key: string;
        request: ReturnType<typeof chargeRequest>;
        result: Awaited<ReturnType<typeof f.repository.amendCharges>>;
      }
    | undefined;
  if (fee !== '0') {
    const key = randomUUID(),
      request = chargeRequest(x.closed, x.closed.trade.tradeId, fee);
    const a = await f.repository.amendCharges(x.token, x.closed.trade.tradeId, key, request);
    successorFee = { key, request, result: a };
    capitalInput = {
      ...capitalInput,
      expectedRevisions: a.revisions,
      expectedAccountingRevision: a.accounting.accountingRevision,
    };
  }
  const successorCapitalKey = randomUUID(),
    successorCapitalInput = capitalInput;
  const successorOutcome = await f.repository.applyCapitalOutcome(
    x.token,
    x.portfolioId,
    x.positionId,
    successorCapitalKey,
    capitalInput,
    purchasePolicy(),
  );
  const input = declaredSuccessorSequenceRequestSchema.parse({
    confirmed: true,
    reason: 'Artificial explicit successor advancement',
    priorPositionId: x.positionId,
    priorOutcomeId: successorOutcome.outcome.outcomeId,
    expectedSequenceNo: 2,
    expectedAccountingRevision: successorOutcome.outcome.sourceAccounting.accountingRevision,
    expectedRevisions: successorOutcome.revisions,
  });
  return {
    ...x,
    successorFee,
    successorCapitalKey,
    successorCapitalInput,
    successorOutcome,
    input,
    path: `/api/v1/portfolios/${x.portfolioId}/allocations/${x.stockId}/advance-sequence`,
  };
}
