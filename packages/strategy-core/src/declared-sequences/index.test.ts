import { expect, it } from 'vitest';
import { advanceSequence } from './index.js';
import { calculateOutcome } from '../declared-capital/index.js';
import { declaredCapitalFixture } from '../../../contracts/tests/declared-capital-fixtures.js';
import { PORTFOLIO_REVISION_LIMIT } from '@darvas/contracts';
function fixture(fee = '0') {
  const capital = declaredCapitalFixture();
  capital.history.base.command.request.execution.charges.amount = fee;
  const outcome = calculateOutcome(capital);
  return {
    outcome,
    source: {
      ...capital.source,
      capitalPhase: 'CAPITAL_OUTCOME_APPLIED',
      currentTargetPaise: outcome.newTargetPaise,
      streamRevision: 4,
      financialCommandRevision: 3,
      allocationRevision: 4,
    },
    request: {
      confirmed: true,
      reason: 'Artificial explicit advancement',
      priorPositionId: outcome.positionId,
      priorOutcomeId: outcome.outcomeId,
      expectedSequenceNo: 1,
      expectedAccountingRevision: 0,
      expectedRevisions: outcome.appliedRevisions,
    },
    eventId: '00000000-0000-4000-8000-000000000099',
    recordedAt: '2026-01-10T00:00:00.000Z',
  };
}
it.each([
  ['0', '5000400'],
  ['12', '5000000'],
  ['13', '5000000'],
])('preserves applied target with sale charge %s', (fee, target) => {
  const x = fixture(fee),
    before = JSON.stringify(x),
    r = advanceSequence(x);
  expect(r.transition).toMatchObject({
    fromSequenceNo: 1,
    toSequenceNo: 2,
    currentPositionId: null,
    phase: 'NEXT_SEQUENCE_AVAILABLE',
    initialTargetPaise: '5000000',
    currentTargetPaise: target,
    sourceRevisions: {
      streamRevision: 4,
      financialCommandRevision: 3,
      allocationRevision: 4,
      positionRevision: 2,
      targetRevision: 1,
    },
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
  expect(JSON.stringify(x)).toBe(before);
  expect(advanceSequence(x)).toEqual(r);
  expect(Object.isFrozen(r.transition)).toBe(true);
});
it.each([
  'streamRevision',
  'financialCommandRevision',
  'allocationRevision',
  'positionRevision',
  'targetRevision',
] as const)('rejects stale %s', (field) => {
  const x = fixture();
  x.request.expectedRevisions = {
    ...x.request.expectedRevisions,
    [field]: x.request.expectedRevisions[field] + 1,
  };
  expect(() => advanceSequence(x)).toThrow('VERSION_CONFLICT');
});
it('rejects mismatched outcome and position identities', () => {
  const x = fixture();
  x.request.priorOutcomeId = '9'.repeat(24);
  expect(() => advanceSequence(x)).toThrow('IDENTITY_MISMATCH');
  x.request.priorOutcomeId = x.outcome.outcomeId;
  x.source.currentPositionId = '9'.repeat(24);
  expect(() => advanceSequence(x)).toThrow('IDENTITY_MISMATCH');
});
it('requires an applied first outcome and rejects already advanced controls', () => {
  const x = fixture();
  x.source.capitalPhase = 'READY_TO_FINALIZE';
  expect(() => advanceSequence(x)).toThrow('OUTCOME_NOT_APPLIED');
  x.source.capitalPhase = 'NEXT_SEQUENCE_AVAILABLE';
  expect(() => advanceSequence(x)).toThrow('SEQUENCE_ALREADY_ADVANCED');
  x.source.capitalPhase = 'CAPITAL_OUTCOME_APPLIED';
  x.source.sequenceNo = 2;
  expect(() => advanceSequence(x)).toThrow('SEQUENCE_NOT_SUPPORTED');
});
it('does not rebase targets or accept a mismatched accounting revision', () => {
  const x = fixture();
  x.source.currentTargetPaise = '5000000';
  expect(() => advanceSequence(x)).toThrow('ALLOCATION_HISTORY_UNAVAILABLE');
  x.source.currentTargetPaise = x.outcome.newTargetPaise;
  x.request.expectedAccountingRevision = 1;
  expect(() => advanceSequence(x)).toThrow('VERSION_CONFLICT');
});
it('uses supplied bookkeeping time and fails before the applied outcome', () => {
  const x = fixture();
  x.recordedAt = '2026-01-08T00:00:00.000Z';
  expect(() => advanceSequence(x)).toThrow('RECORDED_TIME_OUT_OF_ORDER');
});
it('rejects overflow without changing the existing bound', () => {
  const x = fixture();
  x.source.streamRevision = PORTFOLIO_REVISION_LIMIT;
  x.outcome = {
    ...x.outcome,
    sourceRevisions: { ...x.outcome.sourceRevisions, streamRevision: PORTFOLIO_REVISION_LIMIT - 1 },
    appliedRevisions: { ...x.outcome.appliedRevisions, streamRevision: PORTFOLIO_REVISION_LIMIT },
  };
  x.request.expectedRevisions = x.outcome.appliedRevisions;
  expect(() => advanceSequence(x)).toThrow('REVISION_CAPACITY');
});
