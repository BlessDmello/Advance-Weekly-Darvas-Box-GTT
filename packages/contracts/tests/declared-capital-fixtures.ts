import { declaredAccountingFixture } from './declared-fixtures.js';
export function declaredCapitalFixture() {
  const history = declaredAccountingFixture();
  history.base.purchases.basis.stockReferenceVersion = 'a'.repeat(64);
  for (const e of [history.base.purchases.commands[0]!, history.base.command])
    e.request.execution.charges = {
      completeness: 'FINAL',
      amount: '0',
      evidenceReference: 'Artificial final charge',
    };
  const i = history.base.purchases.identity;
  const source = {
    ownerId: i.ownerId,
    familyId: i.familyId,
    portfolioId: i.portfolioId,
    stockId: i.stockId,
    initialTargetPaise: '5000000',
    currentTargetPaise: '5000000',
    capitalPhase: 'READY_TO_FINALIZE' as const,
    allocationRevision: 3,
    streamRevision: 3,
    financialCommandRevision: 2,
    currentPositionId: i.positionId,
    sequenceNo: 1,
  };
  return {
    history,
    source,
    originalEvidenceHash: 'b'.repeat(64),
    outcomeId: '8'.repeat(24),
    recordedAt: '2026-01-09T00:00:00.000Z',
    request: {
      confirmed: true as const,
      reason: 'Artificial explicit capital application',
      expectedAccountingRevision: 0,
      expectedRevisions: {
        portfolioVersion: 1,
        streamRevision: 3,
        financialCommandRevision: 2,
        allocationRevision: 3,
        positionRevision: 2,
        targetRevision: 1,
      },
    },
  };
}
