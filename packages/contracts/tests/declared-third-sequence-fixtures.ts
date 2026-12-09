import { declaredFixture } from './declared-fixtures.js';
export function declaredThirdSequenceFixture() {
  const x = declaredFixture();
  x.basis.stockReferenceVersion = 'a'.repeat(64);
  const command = x.commands[0]!;
  command.request.execution.executedAt = '2026-01-07T10:00:00+05:30';
  command.request.execution.executionPrice = '90.10';
  command.request.execution.quantity = '2';
  command.recordedAt = '2026-01-12T00:00:00.000Z';
  command.financialCommandRevision = 10;
  command.request.expectedRevisions = {
    portfolioVersion: 1,
    streamRevision: 10,
    financialCommandRevision: 9,
    allocationRevision: 10,
    positionRevision: 0,
    targetRevision: 0,
  };
  return {
    ...x,
    origin: {
      portfolioId: x.identity.portfolioId,
      stockId: x.identity.stockId,
      priorPositionId: '9'.repeat(24),
      priorOutcomeId: '8'.repeat(24),
      advancementEventId: '00000000-0000-4000-8000-000000000090',
      predecessorOriginHash: 'e'.repeat(64),
      priorEvidenceHash: 'b'.repeat(64),
      priorOutcomeHash: 'c'.repeat(64),
      advancementProofHash: 'd'.repeat(64),
      priorSaleAt: '2026-01-06T04:30:00.000Z',
      advancementRecordedAt: '2026-01-11T00:00:00.000Z',
      originRevisions: {
        portfolioVersion: 1,
        streamRevision: 10,
        financialCommandRevision: 9,
        allocationRevision: 10,
        positionRevision: 2,
        targetRevision: 1,
      },
      initialTargetPaise: '10000',
      currentTargetPaise: '10400',
      stockReferenceVersion: x.basis.stockReferenceVersion,
      unitScopeId: x.basis.unitScopeId,
    },
  };
}
export function thirdAdditionalFixture() {
  const x = declaredThirdSequenceFixture(),
    command = structuredClone(x.commands[0]!);
  command.eventId = '00000000-0000-4000-8000-000000000091';
  command.tradeId = '7'.repeat(24);
  command.request.positionId = x.identity.positionId;
  command.request.execution.executionRecordId = '00000000-0000-4000-8000-000000000092';
  command.request.execution.executedAt = '2026-01-08T10:00:00+05:30';
  command.request.execution.executionPrice = '110.30';
  command.request.execution.quantity = '1';
  command.request.expectedRevisions = {
    portfolioVersion: 1,
    streamRevision: 11,
    financialCommandRevision: 10,
    allocationRevision: 11,
    positionRevision: 1,
    targetRevision: 1,
  };
  command.financialCommandRevision = 11;
  command.recordedAt = '2026-01-13T00:00:00.000Z';
  x.commands.push(command);
  return x;
}
