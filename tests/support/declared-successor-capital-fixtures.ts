// Synthetic owner declarations only; never loads app .env or connects outside its owned fixture.
import { successorAccountingFixture } from './declared-successor-accounting-fixtures.js';
import { declaredCapitalRequestSchema } from '@darvas/contracts';
import type { startPortfolioFixture } from './portfolio-fixtures.js';
export async function successorCapitalFixture(
  f: Awaited<ReturnType<typeof startPortfolioFixture>>,
  actor = 0,
  final = true,
) {
  const x = await successorAccountingFixture(f, actor, final),
    a = await f.repository.accounting(x.token, x.portfolioId, x.closed.position.positionId);
  return {
    ...x,
    path: `/api/v1/portfolios/${x.portfolioId}/positions/${x.closed.position.positionId}/capital-outcome`,
    positionId: x.closed.position.positionId,
    purchaseInput: x.input,
    predecessorCapitalInput: x.capitalInput,
    predecessorPositionId: x.predecessorClosed.position.positionId,
    input: declaredCapitalRequestSchema.parse({
      confirmed: true,
      reason: 'Artificial explicit successor outcome',
      expectedRevisions: a.revisions,
      expectedAccountingRevision: a.accounting.accountingRevision,
    }),
  };
}
