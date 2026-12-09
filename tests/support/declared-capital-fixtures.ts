import { declaredCapitalRequestSchema } from '@darvas/contracts';
import { closedAccountingFixture } from './declared-accounting-fixtures.js';
import type { startPortfolioFixture } from './portfolio-fixtures.js';
export async function capitalFixture(
  f: Awaited<ReturnType<typeof startPortfolioFixture>>,
  actor = 0,
  final = true,
) {
  const x = await closedAccountingFixture(f, actor, final);
  const accounting = await f.repository.accounting(
    x.token,
    x.portfolioId,
    x.closed.position.positionId,
  );
  const input = declaredCapitalRequestSchema.parse({
    confirmed: true,
    reason: 'Artificial explicit outcome review',
    expectedRevisions: accounting.revisions,
    expectedAccountingRevision: accounting.accounting.accountingRevision,
  });
  return {
    ...x,
    purchaseInput: x.input,
    input,
    positionId: x.closed.position.positionId,
    path: `/api/v1/portfolios/${x.portfolioId}/positions/${x.closed.position.positionId}/capital-outcome`,
  };
}
