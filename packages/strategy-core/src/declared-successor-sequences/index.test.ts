import { expect, it } from 'vitest';
import { successorClosureFixture } from '../../../contracts/tests/declared-successor-closure-fixtures.js';
import { declaredSuccessorCapital, declaredSequences } from '@darvas/strategy-core';
import { PORTFOLIO_REVISION_LIMIT } from '@darvas/contracts';
import { advanceSequence } from './index.js';
function capitalInput() {
  const base = successorClosureFixture(),
    r = base.command.request.expectedRevisions,
    i = base.purchases.identity;
  base.purchases.commands[0]!.request.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Artificial actual zero',
  };
  const revisions = {
    ...r,
    streamRevision: r.streamRevision + 1,
    financialCommandRevision: r.financialCommandRevision + 1,
    allocationRevision: r.allocationRevision + 1,
    positionRevision: 2,
  };
  return {
    history: { base, amendments: [] },
    source: {
      ownerId: i.ownerId,
      familyId: i.familyId,
      portfolioId: i.portfolioId,
      stockId: i.stockId,
      initialTargetPaise: base.purchases.origin.initialTargetPaise,
      currentTargetPaise: base.purchases.origin.currentTargetPaise,
      capitalPhase: 'READY_TO_FINALIZE' as const,
      sequenceNo: 2,
      currentPositionId: i.positionId,
      streamRevision: revisions.streamRevision,
      financialCommandRevision: revisions.financialCommandRevision,
      allocationRevision: revisions.allocationRevision,
    },
    originalEvidenceHash: 'e'.repeat(64),
    originHash: 'f'.repeat(64),
    outcomeId: '8'.repeat(24),
    recordedAt: '2026-01-16T00:00:00.000Z',
    request: {
      confirmed: true as const,
      reason: 'Artificial explicit successor capital outcome',
      expectedAccountingRevision: 0,
      expectedRevisions: revisions,
    },
  };
}

function fixture(fee = '0') {
  const c = capitalInput();
  c.history.base.purchases.commands[0]!.request.execution.charges.amount = fee;
  const outcome = declaredSuccessorCapital.calculateOutcome(c);
  return {
    outcome,
    source: {
      ...c.source,
      capitalPhase: 'CAPITAL_OUTCOME_APPLIED',
      currentTargetPaise: outcome.newTargetPaise,
      streamRevision: 13,
      financialCommandRevision: 12,
      allocationRevision: 13,
    },
    request: {
      confirmed: true,
      reason: 'Artificial explicit 2 to 3 advancement',
      priorPositionId: outcome.positionId,
      priorOutcomeId: outcome.outcomeId,
      expectedSequenceNo: 2,
      expectedAccountingRevision: 0,
      expectedRevisions: {
        portfolioVersion: 1,
        streamRevision: 13,
        financialCommandRevision: 12,
        allocationRevision: 13,
        positionRevision: 2,
        targetRevision: 1,
      },
    },
    eventId: '00000000-0000-4000-8000-000000000099',
    recordedAt: '2026-01-20T00:00:00.000Z',
  };
}
// Golden transitions: no second increment. Amounts and revision increments are specified independently.
it.each([
  ['0', '10760'],
  ['10.812', '10400'],
  ['11', '10400'],
  ['10.797001', '10400'],
  ['0.812', '10733'],
])('preserves applied target for fee %s', (fee, target) => {
  const v = fixture(fee),
    before = structuredClone(v),
    r = advanceSequence(v);
  expect(r.transition).toMatchObject({
    fromSequenceNo: 2,
    toSequenceNo: 3,
    currentPositionId: null,
    phase: 'NEXT_SEQUENCE_AVAILABLE',
    initialTargetPaise: '10000',
    currentTargetPaise: target,
    accountingRevision: 0,
    appliedRevisions: {
      portfolioVersion: 1,
      streamRevision: 14,
      financialCommandRevision: 13,
      allocationRevision: 14,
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
  expect(v).toEqual(before);
  expect(advanceSequence(v)).toEqual(r);
  expect(Object.isFrozen(r.transition)).toBe(true);
  expect(() => declaredSequences.advanceSequence(v)).toThrow();
});
it.each([
  'streamRevision',
  'financialCommandRevision',
  'allocationRevision',
  'positionRevision',
  'targetRevision',
] as const)('rejects stale %s', (field) => {
  const v = fixture();
  v.request.expectedRevisions[field]++;
  expect(() => advanceSequence(v)).toThrow('VERSION_CONFLICT');
});
it.each(['priorPositionId', 'priorOutcomeId'] as const)('rejects mismatched %s', (field) => {
  const v = fixture();
  v.request[field] = '9'.repeat(24);
  expect(() => advanceSequence(v)).toThrow('IDENTITY_MISMATCH');
});
it('requires literal sequence 2 and an applied outcome', () => {
  const v = fixture();
  expect(() => advanceSequence({ ...v, source: { ...v.source, sequenceNo: 3 } })).toThrow(
    'SEQUENCE_NOT_SUPPORTED',
  );
  expect(() =>
    advanceSequence({ ...v, request: { ...v.request, expectedSequenceNo: 1 } }),
  ).toThrow();
  expect(() =>
    advanceSequence({ ...v, source: { ...v.source, capitalPhase: 'READY_TO_FINALIZE' } }),
  ).toThrow('OUTCOME_NOT_APPLIED');
  expect(() =>
    advanceSequence({ ...v, source: { ...v.source, capitalPhase: 'NEXT_SEQUENCE_AVAILABLE' } }),
  ).toThrow('SEQUENCE_ALREADY_ADVANCED');
});
it.each(['initialTargetPaise', 'currentTargetPaise'] as const)('rejects rebased %s', (field) => {
  const v = fixture();
  v.source[field] = '99999';
  expect(() => advanceSequence(v)).toThrow('ALLOCATION_HISTORY_UNAVAILABLE');
});
it('requires the exact accounting revision and supplied non-backdated time', () => {
  const v = fixture();
  v.request.expectedAccountingRevision++;
  expect(() => advanceSequence(v)).toThrow('VERSION_CONFLICT');
  v.request.expectedAccountingRevision = 0;
  v.recordedAt = '2026-01-01T00:00:00.000Z';
  expect(() => advanceSequence(v)).toThrow('RECORDED_TIME_OUT_OF_ORDER');
});
it('retains outcome/context capacity and revision ceilings', () => {
  const v = fixture();
  expect(() => advanceSequence({ ...v, padding: 'x'.repeat(1048576 + 65536) })).toThrow(
    'HISTORY_CAPACITY_EXCEEDED',
  );
  expect(() =>
    advanceSequence({ ...v, outcome: { ...v.outcome, padding: 'x'.repeat(1048576) } }),
  ).toThrow('HISTORY_CAPACITY_EXCEEDED');
  v.source.streamRevision = PORTFOLIO_REVISION_LIMIT;
  v.outcome = {
    ...v.outcome,
    sourceRevisions: { ...v.outcome.sourceRevisions, streamRevision: PORTFOLIO_REVISION_LIMIT - 1 },
    appliedRevisions: { ...v.outcome.appliedRevisions, streamRevision: PORTFOLIO_REVISION_LIMIT },
  };
  v.request.expectedRevisions.streamRevision = PORTFOLIO_REVISION_LIMIT;
  expect(() => advanceSequence(v)).toThrow('REVISION_CAPACITY');
});
