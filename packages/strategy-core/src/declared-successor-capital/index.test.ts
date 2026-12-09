import { expect, it } from 'vitest';
import { successorClosureFixture } from '../../../contracts/tests/declared-successor-closure-fixtures.js';
import { calculateOutcome } from './index.js';
import { declaredCapital } from '@darvas/strategy-core';
function fixture() {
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

// Independent golden amounts: buy 2*90.10=180.20; sale 2*95.506=191.012; gross=10.812.
it.each([
  ['0', '10.812', '360', '10760'],
  ['10.812', '0', '0', '10400'],
  ['11', '-0.188', '0', '10400'],
  ['10.797', '0.015', '1', '10401'],
  ['10.797001', '0.014999', '0', '10400'],
  ['10.796999', '0.015001', '1', '10401'],
  ['0.812', '10', '333', '10733'],
])('posts exact successor fee=%s once', (fee, net, posted, target) => {
  const f = fixture();
  f.history.base.purchases.commands[0]!.request.execution.charges.amount = fee;
  const o = calculateOutcome(f);
  expect(o).toMatchObject({
    sequenceNo: 2,
    initialTargetPaise: '10000',
    previousTargetPaise: '10400',
    sourceAccounting: { netRealizedGain: { exactDecimal: net }, capitalApplied: false },
    postedIncrementPaise: posted,
    newTargetPaise: target,
    origin: f.history.base.purchases.origin,
    assurance: { brokerVerification: 'UNVERIFIED', actionable: false },
  });
});
it('retains repeating increment and signed rounding difference', () => {
  const f = fixture();
  f.history.base.purchases.commands[0]!.request.execution.charges.amount = '0.812';
  const o = calculateOutcome(f);
  expect(o.exactIncrement).toEqual({
    value: { numerator: '10', denominator: '3' },
    exactDecimal: null,
  });
  expect(o.roundingDifference).toEqual({
    value: { numerator: '-1', denominator: '300' },
    exactDecimal: null,
  });
});
it('never adds predecessor profit again or resets to the initial target', () =>
  expect(calculateOutcome(fixture()).newTargetPaise).toBe('10760'));
it('requires all actual charges to be FINAL', () => {
  const f = fixture();
  f.history.base.command.request.execution.charges = {
    completeness: 'INCOMPLETE',
    amount: '0',
    evidenceReference: null,
  };
  expect(() => calculateOutcome(f)).toThrow('INCOMPLETE_ACTUAL_CHARGES');
});
it.each(['initialTargetPaise', 'currentTargetPaise'])('rejects changed %s', (field) => {
  const f = fixture();
  f.source[field as 'initialTargetPaise'] = '99999';
  expect(() => calculateOutcome(f)).toThrow('ALLOCATION_HISTORY_UNAVAILABLE');
});
it.each([
  'positionRevision',
  'targetRevision',
  'streamRevision',
  'financialCommandRevision',
  'allocationRevision',
] as const)('rejects conflicting %s', (field) => {
  const f = fixture();
  f.request.expectedRevisions[field]++;
  expect(() => calculateOutcome(f)).toThrow('VERSION_CONFLICT');
});
it('rejects stale accounting and rebased live control', () => {
  const f = fixture();
  f.request.expectedAccountingRevision = 1;
  expect(() => calculateOutcome(f)).toThrow('VERSION_CONFLICT');
  const g = fixture();
  g.source.streamRevision++;
  expect(() => calculateOutcome(g)).toThrow('POSITION_HISTORY_UNAVAILABLE');
});
it('refuses a sequence-3 state or applied outcome', () => {
  const f = fixture();
  expect(() => calculateOutcome({ ...f, source: { ...f.source, sequenceNo: 3 } })).toThrow(
    'SEQUENCE_NOT_SUPPORTED',
  );
  expect(() =>
    calculateOutcome({ ...f, source: { ...f.source, capitalPhase: 'CAPITAL_OUTCOME_APPLIED' } }),
  ).toThrow('SEQUENCE_ALREADY_APPLIED');
});
it('preserves chronology and both replay/context bounds', () => {
  const f = fixture();
  expect(() => calculateOutcome({ ...f, recordedAt: '2026-01-01T00:00:00.000Z' })).toThrow(
    'RECORDED_TIME_OUT_OF_ORDER',
  );
  expect(() =>
    calculateOutcome({ ...f, history: { ...f.history, padding: 'x'.repeat(4194304) } }),
  ).toThrow('HISTORY_CAPACITY_EXCEEDED');
  expect(() => calculateOutcome({ ...f, padding: 'x'.repeat(4194304 + 65536) })).toThrow(
    'HISTORY_CAPACITY_EXCEEDED',
  );
});
it('preserves first-sequence rejection, deterministic frozen output and inputs', () => {
  const f = fixture(),
    before = structuredClone(f),
    a = calculateOutcome(f);
  expect(() => declaredCapital.calculateOutcome(f)).toThrow();
  expect(calculateOutcome(f)).toEqual(a);
  expect(f).toEqual(before);
  expect(Object.isFrozen(a.sourceAccounting)).toBe(true);
  expect(a.assurance.screeningReady).toBe(false);
});

it('rejects a carried target below the initial allocation even when both metadata copies agree', () => {
  const f = fixture();
  f.source.initialTargetPaise = '20000';
  f.history.base.purchases.origin.initialTargetPaise = '20000';
  expect(() => calculateOutcome(f)).toThrow('ALLOCATION_HISTORY_UNAVAILABLE');
});
