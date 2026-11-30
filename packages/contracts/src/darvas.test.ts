import { expect, it } from 'vitest';
import {
  DARVAS_WEEKLY_POLICY_VERSION,
  darvasAcceptedReferenceSchema,
  darvasWeekSchema,
  darvasMarketInputSchema,
  darvasWeeklyInputSchema,
  darvasCandidateResultSchema,
  darvasIgnoreInputSchema,
  darvasIgnoreResultSchema,
  darvasWeeklyBarSchema,
} from './darvas.js';
import {
  syntheticDarvasInput,
  syntheticIgnoreInput,
  syntheticWeeklyInput,
} from '../../strategy-core/tests/darvas-fixtures.js';

function bandResult() {
  return {
    ...syntheticIgnoreInput('102.75'),
    availability: 'AVAILABLE',
    outcome: 'IGNORED',
    reasons: [],
    bounds: {
      lower: { numerator: '389', denominator: '4' },
      upper: { numerator: '411', denominator: '4' },
      lowerDecimal: '97.25',
      upperDecimal: '102.75',
      inclusive: true,
    },
    comparisons: { candidateToLower: 1, candidateToUpper: 0 },
    actionable: false,
  };
}
function candidateResult() {
  const input = syntheticDarvasInput();
  const sourceWeek = {
    start: '2026-11-16',
    end: '2026-11-22',
    fridayLabel: '2026-11-20',
    timezone: 'Asia/Kolkata',
  };
  const source = {
    week: sourceWeek,
    availability: 'AVAILABLE',
    completion: 'COMPLETE',
    reasons: [],
    verifiedSessions: input.calendar.days.filter(
      (day) =>
        day.sessionDate >= sourceWeek.start && day.sessionDate <= sourceWeek.end && day.isOpen,
    ),
    supportingHighs: [
      { sessionDate: '2026-11-16', high: '101' },
      { sessionDate: '2026-11-17', high: '102' },
      { sessionDate: '2026-11-18', high: '103' },
      { sessionDate: '2026-11-19', high: '104' },
      { sessionDate: '2026-11-20', high: '110' },
    ],
    missingSessions: [],
    pendingSessions: [],
    weeklyHigh: '110',
    highestSessions: ['2026-11-20'],
  };
  return {
    evaluationSession: input.evaluationSession,
    context: input.context,
    evaluationWeek: {
      start: '2026-11-23',
      end: '2026-11-29',
      fridayLabel: '2026-11-27',
      timezone: 'Asia/Kolkata',
    },
    sourceWeek,
    source,
    candidatePrice: '110',
    availability: 'AVAILABLE',
    reasons: [],
    actionable: false,
  };
}
it('represents bounded browser-safe weekly inputs and serializable source evidence', () => {
  expect(
    darvasMarketInputSchema.parse(syntheticDarvasInput()).context.calculationPolicyVersion,
  ).toBe(DARVAS_WEEKLY_POLICY_VERSION);
  expect(darvasWeeklyInputSchema.parse(syntheticWeeklyInput()).weekStarts).toHaveLength(2);
  expect(
    darvasCandidateResultSchema.parse(JSON.parse(JSON.stringify(candidateResult()))).candidatePrice,
  ).toBe('110');
});
it.each(['2026-11-17', '2026-02-30'])('rejects invalid week start %s', (start) => {
  expect(
    darvasWeekSchema.safeParse({
      start,
      end: '2026-11-22',
      fridayLabel: '2026-11-20',
      timezone: 'Asia/Kolkata',
    }).success,
  ).toBe(false);
});
it('rejects inconsistent Sunday and Friday labels', () => {
  const week = candidateResult().sourceWeek;
  expect(darvasWeekSchema.safeParse({ ...week, end: '2026-11-21' }).success).toBe(false);
  expect(darvasWeekSchema.safeParse({ ...week, fridayLabel: '2026-11-19' }).success).toBe(false);
});
it('requires a recognized calculation policy without replacing existing indicator contracts', () => {
  const input = syntheticDarvasInput();
  expect(
    darvasMarketInputSchema.safeParse({
      ...input,
      context: { ...input.context, calculationPolicyVersion: 'arbitrary' },
    }).success,
  ).toBe(false);
});
it.each(['0', '-1', 'NaN', 'Infinity', '1e2', '1,000.00'])(
  'rejects invalid financial text %s',
  (candidatePrice) => {
    expect(
      darvasIgnoreInputSchema.safeParse({ ...syntheticIgnoreInput(), candidatePrice }).success,
    ).toBe(false);
  },
);
it('rejects missing reference state and synthetic numeric substitutes for unknown/uninitialized state', () => {
  expect(darvasAcceptedReferenceSchema.safeParse({}).success).toBe(false);
  expect(darvasAcceptedReferenceSchema.safeParse({ state: 'UNKNOWN', price: '0' }).success).toBe(
    false,
  );
  expect(
    darvasAcceptedReferenceSchema.safeParse({ state: 'UNINITIALIZED', price: '100' }).success,
  ).toBe(false);
});
it('rejects duplicate week requests and bounded resource overflows', () => {
  const input = syntheticWeeklyInput();
  expect(
    darvasWeeklyInputSchema.safeParse({ ...input, weekStarts: ['2026-11-16', '2026-11-16'] })
      .success,
  ).toBe(false);
  expect(darvasWeeklyInputSchema.safeParse({ ...input, weekStarts: [] }).success).toBe(false);
  expect(
    darvasMarketInputSchema.safeParse({
      ...syntheticDarvasInput(),
      observations: Array(20_001).fill(input.observations[0]),
    }).success,
  ).toBe(false);
});
it.each(['price', 'source-week', 'evidence', 'actionable'] as const)(
  'rejects contradictory %s candidate output',
  (scenario) => {
    const r = candidateResult();
    if (scenario === 'price') r.candidatePrice = '9999';
    if (scenario === 'source-week') r.sourceWeek = { ...r.evaluationWeek };
    if (scenario === 'evidence') r.source.supportingHighs.pop();
    if (scenario === 'actionable') r.actionable = true;
    expect(darvasCandidateResultSchema.safeParse(r).success).toBe(false);
  },
);
it('rejects incomplete weekly bars advertising a calculated maximum', () => {
  const bar = candidateResult().source;
  expect(
    darvasWeeklyBarSchema.safeParse({
      ...bar,
      availability: 'INSUFFICIENT_DATA',
      completion: 'INCOMPLETE',
      reasons: ['MISSING_EXPECTED_HIGH'],
    }).success,
  ).toBe(false);
});
it('represents reduced exact inclusive band evidence', () => {
  expect(darvasIgnoreResultSchema.parse(JSON.parse(JSON.stringify(bandResult()))).outcome).toBe(
    'IGNORED',
  );
});
it.each([
  'decimal',
  'ratio',
  'comparison',
  'outcome',
  'inclusive',
  'reference',
  'actionable',
] as const)('rejects inconsistent %s band evidence', (scenario) => {
  const r = bandResult();
  if (scenario === 'decimal') r.bounds.lowerDecimal = '97.24';
  if (scenario === 'ratio') r.bounds.lower.numerator = '390';
  if (scenario === 'comparison') r.comparisons.candidateToUpper = 1;
  if (scenario === 'outcome') r.outcome = 'OUTSIDE_BAND';
  if (scenario === 'inclusive') r.bounds.inclusive = false;
  if (scenario === 'reference') r.reference = { state: 'UNKNOWN' };
  if (scenario === 'actionable') r.actionable = true;
  expect(darvasIgnoreResultSchema.safeParse(r).success).toBe(false);
});
