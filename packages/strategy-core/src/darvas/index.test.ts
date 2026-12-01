import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { darvas } from '@darvas/strategy-core';
import { DARVAS_WEEKLY_POLICY_VERSION } from '@darvas/contracts';
import {
  syntheticDarvasInput,
  syntheticWeeklyInput,
  syntheticIgnoreInput,
  addSyntheticSpecialSession,
  closeSyntheticSession,
} from '../../tests/darvas-fixtures.js';

describe('verified synthetic weekly primitives', () => {
  it.each(['2026-11-16', '2026-11-20', '2026-11-21', '2026-11-22'])(
    'assigns %s to the actual Monday-Sunday bucket',
    (date) => {
      expect(darvas.tradingWeekForSession(date)).toEqual({
        start: '2026-11-16',
        end: '2026-11-22',
        fridayLabel: '2026-11-20',
        timezone: 'Asia/Kolkata',
      });
    },
  );
  it('handles year boundaries without locale or timezone conversion', () => {
    expect(darvas.tradingWeekForSession('2027-01-01')).toEqual({
      start: '2026-12-28',
      end: '2027-01-03',
      fridayLabel: '2027-01-01',
      timezone: 'Asia/Kolkata',
    });
  });
  it.each(['2026-02-30', '20-Nov-2026', '2026-11-20T00:00:00Z'])(
    'rejects invalid date label %s',
    (date) => expect(() => darvas.tradingWeekForSession(date)).toThrow(),
  );
  it('builds the complete five-session HIGH and preserves the source lineage', () => {
    const input = syntheticWeeklyInput(),
      result = darvas.buildCompletedWeeklyBars(input),
      bar = result.bars[0]!;
    expect(bar).toMatchObject({
      availability: 'AVAILABLE',
      completion: 'COMPLETE',
      weeklyHigh: '110',
      highestSessions: ['2026-11-20'],
      missingSessions: [],
      pendingSessions: [],
      reasons: [],
    });
    expect(bar.supportingHighs).toEqual([
      { sessionDate: '2026-11-16', high: '101' },
      { sessionDate: '2026-11-17', high: '102' },
      { sessionDate: '2026-11-18', high: '103' },
      { sessionDate: '2026-11-19', high: '104' },
      { sessionDate: '2026-11-20', high: '110' },
    ]);
    expect(bar.verifiedSessions).toHaveLength(5);
    expect(result.context).toEqual(input.context);
    expect(result.actionable).toBe(false);
  });
  it('uses the previous week, even when current and future HIGHs are larger', () => {
    const result = darvas.calculateWeeklyCandidate(syntheticDarvasInput());
    expect(result.availability).toBe('AVAILABLE');
    expect(result.candidatePrice).toBe('110');
    expect(result.sourceWeek.start).toBe('2026-11-16');
    expect(result.sourceWeek.end).toBe('2026-11-22');
    expect(result.evaluationWeek.start).toBe('2026-11-23');
  });
  it('does not replace the prior candidate with the current week even on its completed Friday', () => {
    const input = syntheticWeeklyInput();
    input.evaluationSession = input.calendar.completedThroughSession = '2026-11-27';
    expect(darvas.buildCompletedWeeklyBars(input).bars[1]!.weeklyHigh).toBe('50000');
    const market = {
      evaluationSession: input.evaluationSession,
      context: input.context,
      calendar: input.calendar,
      observations: input.observations,
    };
    expect(darvas.calculateWeeklyCandidate(market).candidatePrice).toBe('110');
  });
  it('treats a Friday holiday as a verified closure, not missing HIGH data', () => {
    const input = syntheticDarvasInput();
    closeSyntheticSession(input, '2026-11-20');
    const result = darvas.calculateWeeklyCandidate(input);
    expect(result.candidatePrice).toBe('104');
    expect(result.source.highestSessions).toEqual(['2026-11-19']);
    expect(result.source.verifiedSessions).toHaveLength(4);
  });
  it.each([
    ['2026-11-21', '120'],
    ['2026-11-22', '130'],
  ] as const)('includes independently supplied special session %s', (date, high) => {
    const input = syntheticDarvasInput();
    addSyntheticSpecialSession(input, date, high);
    const result = darvas.calculateWeeklyCandidate(input);
    expect(result.candidatePrice).toBe(high);
    expect(result.source.highestSessions).toEqual([date]);
    expect(result.source.verifiedSessions?.at(-1)).toMatchObject({
      sessionDate: date,
      sessionType: 'SPECIAL',
      closeTimeLocal: '18:00',
    });
    expect(result.sourceWeek.fridayLabel).toBe('2026-11-20');
  });
  it('does not complete Friday while a verified Saturday live session remains pending', () => {
    const input = syntheticWeeklyInput();
    addSyntheticSpecialSession(input, '2026-11-21', '120');
    input.evaluationSession = input.calendar.completedThroughSession = '2026-11-20';
    const bar = darvas.buildCompletedWeeklyBars(input).bars[0]!;
    expect(bar.availability).toBe('INSUFFICIENT_DATA');
    expect(bar.completion).toBe('INCOMPLETE');
    expect(bar.pendingSessions).toEqual(['2026-11-21']);
    expect(bar.weeklyHigh).toBeNull();
  });
  it('does not let future completion metadata override the explicit evaluation session', () => {
    const input = syntheticWeeklyInput();
    addSyntheticSpecialSession(input, '2026-11-22', '130');
    input.evaluationSession = '2026-11-20';
    expect(darvas.buildCompletedWeeklyBars(input).bars[0]!.pendingSessions).toEqual(['2026-11-22']);
  });
  it('returns current-week diagnostics without exposing an unfinished maximum', () => {
    const bar = darvas.buildCompletedWeeklyBars(syntheticWeeklyInput()).bars[1]!;
    expect(bar).toMatchObject({
      availability: 'INSUFFICIENT_DATA',
      completion: 'INCOMPLETE',
      weeklyHigh: null,
      reasons: ['WEEK_NOT_COMPLETE'],
      pendingSessions: ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27'],
    });
  });
  it('returns no candidate for a wholly closed prior week, without falling back to the older week', () => {
    const input = syntheticDarvasInput();
    for (const date of ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'])
      closeSyntheticSession(input, date);
    const result = darvas.calculateWeeklyCandidate(input);
    expect(result).toMatchObject({
      availability: 'INSUFFICIENT_DATA',
      candidatePrice: null,
      reasons: ['NO_TRADING_SESSIONS'],
    });
    expect(result.source).toMatchObject({
      completion: 'COMPLETE',
      verifiedSessions: [],
      supportingHighs: [],
    });
    expect(result.sourceWeek.start).toBe('2026-11-16');
  });
  it.each([false, true])(
    'reports missing HIGH with null row=%s, never a partial maximum',
    (nullRow) => {
      const input = syntheticDarvasInput();
      if (nullRow) input.observations.find((row) => row.sessionDate === '2026-11-20')!.high = null;
      else
        input.observations = input.observations.filter((row) => row.sessionDate !== '2026-11-20');
      const result = darvas.calculateWeeklyCandidate(input);
      expect(result.availability).toBe('INSUFFICIENT_DATA');
      expect(result.reasons).toContain('MISSING_EXPECTED_HIGH');
      expect(result.source.missingSessions).toEqual(['2026-11-20']);
      expect(result.candidatePrice).toBeNull();
    },
  );
  it('rejects missing or unverified calendar evidence rather than deriving sessions from prices', () => {
    const input = syntheticDarvasInput();
    input.calendar.days.splice(5, 1);
    expect(darvas.calculateWeeklyCandidate(input).reasons).toContain('CALENDAR_INVALID');
    input.calendar.verified = false;
    expect(darvas.calculateWeeklyCandidate(input).reasons).toContain('CALENDAR_UNVERIFIED');
  });
  it('requires weekend closure evidence even after a completed ordinary Friday', () => {
    const input = syntheticWeeklyInput();
    input.evaluationSession = input.calendar.completedThroughSession = '2026-11-20';
    input.calendar.coverage!.to = '2026-11-20';
    input.calendar.days = input.calendar.days.filter((day) => day.sessionDate <= '2026-11-20');
    expect(darvas.buildCompletedWeeklyBars(input).bars[0]!.reasons).toEqual([
      'WEEK_COVERAGE_INCOMPLETE',
    ]);
  });
  it.each([
    ['duplicate', 'DUPLICATE_SESSION'],
    ['stock', 'DATASET_IDENTITY_MISMATCH'],
    ['generation', 'DATASET_IDENTITY_MISMATCH'],
    ['basis', 'INCONSISTENT_PRICE_BASIS'],
    ['adjustment', 'ADJUSTMENT_VERSION_MISMATCH'],
    ['closed', 'UNEXPECTED_SESSION'],
  ] as const)('rejects %s observations with an explicit reason', (scenario, reason) => {
    const input = syntheticDarvasInput(),
      row = input.observations[5]!;
    if (scenario === 'duplicate') input.observations.push({ ...row });
    if (scenario === 'stock') row.stockId = 'c'.repeat(24);
    if (scenario === 'generation') row.datasetRevision = 8;
    if (scenario === 'basis') row.priceBasis = 'RAW';
    if (scenario === 'adjustment') row.adjustmentVersion = 'incompatible-v2';
    if (scenario === 'closed') row.sessionDate = '2026-11-15';
    const result = darvas.calculateWeeklyCandidate(input);
    expect(result.availability).toBe('UNAVAILABLE');
    expect(result.reasons).toContain(reason);
    expect(result.candidatePrice).toBeNull();
  });
  it.each([
    'reference',
    'provenance',
    'coverage',
    'completion',
    'incomplete',
    'closed-evaluation',
    'calendar-version',
    'RAW',
    'BOTH',
    'UNKNOWN',
    'adjustment',
  ] as const)('fails closed for unavailable %s context', (scenario) => {
    const input = syntheticDarvasInput();
    if (scenario === 'reference') input.context.referenceVersion = null;
    if (scenario === 'provenance') input.context.priceProvenanceVerified = false;
    if (scenario === 'coverage') input.calendar.coverage = null;
    if (scenario === 'completion') input.calendar.completedThroughSession = null;
    if (scenario === 'incomplete') input.calendar.completedThroughSession = '2026-11-20';
    if (scenario === 'closed-evaluation') input.evaluationSession = '2026-11-22';
    if (scenario === 'calendar-version') input.calendar.days[0]!.calendarVersion = 'different';
    if (['RAW', 'BOTH', 'UNKNOWN'].includes(scenario))
      input.context.priceBasis = scenario as 'RAW' | 'BOTH' | 'UNKNOWN';
    if (scenario === 'adjustment') input.context.adjustmentVersion = null;
    const result = darvas.calculateWeeklyCandidate(input);
    expect(result.availability).toBe('UNAVAILABLE');
    expect(result.candidatePrice).toBeNull();
    expect(result.source.verifiedSessions).toBeNull();
  });
  it('keeps structurally valid future rows inert, including future duplicates and other identities', () => {
    const input = syntheticDarvasInput(),
      expected = darvas.calculateWeeklyCandidate(input);
    const future = {
      ...input.observations.find((row) => row.sessionDate === '2026-11-24')!,
      stockId: 'c'.repeat(24),
      datasetRevision: 99,
      high: '999999',
    };
    input.observations.push(future, { ...future });
    expect(darvas.calculateWeeklyCandidate(input)).toEqual(expected);
  });
  it('retains all equally highest supporting sessions without CAR-style anchor tie failure', () => {
    const input = syntheticDarvasInput();
    input.observations.find((row) => row.sessionDate === '2026-11-19')!.high = '110.00';
    const result = darvas.calculateWeeklyCandidate(input);
    expect(result.candidatePrice).toBe('110');
    expect(result.source.highestSessions).toEqual(['2026-11-19', '2026-11-20']);
  });
  it('does not accept CLOSE as HIGH or invent a HIGH from another column', () => {
    const input = syntheticDarvasInput();
    expect(() =>
      darvas.calculateWeeklyCandidate({
        ...input,
        observations: input.observations.map(({ high, ...row }) => ({ ...row, close: high })),
      }),
    ).toThrow();
  });
});

it('completes an ordinary Friday using explicit weekend closures, without waiting for Sunday', () => {
  const input = syntheticWeeklyInput();
  input.evaluationSession = input.calendar.completedThroughSession = '2026-11-20';
  expect(darvas.buildCompletedWeeklyBars(input).bars[0]).toMatchObject({
    availability: 'AVAILABLE',
    completion: 'COMPLETE',
    weeklyHigh: '110',
  });
});
it('keeps a Sunday evaluation in its actual bucket and selects the earlier source week', () => {
  const input = syntheticDarvasInput();
  addSyntheticSpecialSession(input, '2026-11-22', '130');
  input.evaluationSession = input.calendar.completedThroughSession = '2026-11-22';
  const result = darvas.calculateWeeklyCandidate(input);
  expect(result.evaluationWeek.start).toBe('2026-11-16');
  expect(result.sourceWeek.start).toBe('2026-11-09');
  expect(result.candidatePrice).toBe('54');
});
it('does not mark a future wholly closed bucket completed', () => {
  const input = syntheticWeeklyInput();
  input.evaluationSession = input.calendar.completedThroughSession = '2026-11-20';
  for (const date of ['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27'])
    closeSyntheticSession(input, date);
  expect(darvas.buildCompletedWeeklyBars(input).bars[1]).toMatchObject({
    completion: 'INCOMPLETE',
    availability: 'INSUFFICIENT_DATA',
    reasons: ['WEEK_NOT_COMPLETE'],
    weeklyHigh: null,
  });
});
it('excludes well-formed future data but still rejects malformed future numeric text', () => {
  const input = syntheticDarvasInput();
  input.observations.find((row) => row.sessionDate === '2026-11-24')!.high = 'NaN';
  expect(() => darvas.calculateWeeklyCandidate(input)).toThrow();
});

describe('exact accepted-reference band only', () => {
  it.each([
    ['97.249999', 'OUTSIDE_BAND'],
    ['97.25', 'IGNORED'],
    ['97.250001', 'IGNORED'],
    ['100', 'IGNORED'],
    ['102.749999', 'IGNORED'],
    ['102.75', 'IGNORED'],
    ['102.750001', 'OUTSIDE_BAND'],
  ] as const)('compares candidate %s at exact inclusive bounds', (price, outcome) => {
    const result = darvas.evaluateIgnorableRange(syntheticIgnoreInput(price));
    expect(result.availability).toBe('AVAILABLE');
    expect(result.outcome).toBe(outcome);
    expect(result.bounds).toEqual({
      lower: { numerator: '389', denominator: '4' },
      upper: { numerator: '411', denominator: '4' },
      lowerDecimal: '97.25',
      upperDecimal: '102.75',
      inclusive: true,
    });
    expect(result.actionable).toBe(false);
  });
  it('does not compare against weighted cost, CMP or executed fill price', () => {
    // With last accepted=100 and weighted cost=80, 101 is still IGNORED.
    const input = syntheticIgnoreInput('101');
    expect(darvas.evaluateIgnorableRange(input).outcome).toBe('IGNORED');
    for (const field of ['weightedAveragePrice', 'cmp', 'lastFillPrice'])
      expect(() => darvas.evaluateIgnorableRange({ ...input, [field]: '80' })).toThrow();
  });
  it('preserves long exact bounds beyond Decimal128 source precision', () => {
    const input = syntheticIgnoreInput('123456789012345678901234567890.1234');
    if (input.reference.state === 'KNOWN') input.reference.price = input.candidatePrice;
    const result = darvas.evaluateIgnorableRange(input);
    expect(result.outcome).toBe('IGNORED');
    expect(result.bounds?.lowerDecimal).toBe('120061727314506172731450617273.1450065');
    expect(result.bounds?.upperDecimal).toBe('126851850710185185071018518507.1017935');
  });
  it('distinguishes explicitly uninitialized from unknown or missing history', () => {
    const input = syntheticIgnoreInput();
    expect(
      darvas.evaluateIgnorableRange({ ...input, reference: { state: 'UNINITIALIZED' } }),
    ).toMatchObject({
      availability: 'AVAILABLE',
      outcome: 'FIRST_REFERENCE',
      bounds: null,
      comparisons: null,
    });
    expect(
      darvas.evaluateIgnorableRange({ ...input, reference: { state: 'UNKNOWN' } }),
    ).toMatchObject({
      availability: 'UNAVAILABLE',
      outcome: 'UNAVAILABLE',
      reasons: ['REFERENCE_HISTORY_UNKNOWN'],
      bounds: null,
    });
    const missing = {
      evaluationSession: input.evaluationSession,
      context: input.context,
      candidatePrice: input.candidatePrice,
    };
    expect(() => darvas.evaluateIgnorableRange(missing)).toThrow();
  });
  it('allows an older accepted generation without replacing its reference or provenance', () => {
    const input = syntheticIgnoreInput('101');
    input.context.datasetRevision = 8;
    input.context.contentHash = 'd'.repeat(64);
    const result = darvas.evaluateIgnorableRange(input);
    expect(result.outcome).toBe('IGNORED');
    expect(result.reference).toEqual(input.reference);
  });
  it.each(['stock', 'adjustment', 'reference', 'calendar', 'unverified', 'future'] as const)(
    'withholds the band for incompatible %s reference evidence',
    (scenario) => {
      const input = syntheticIgnoreInput();
      if (input.reference.state !== 'KNOWN') throw Error('fixture');
      if (scenario === 'stock') input.reference.context.stock.stockId = 'c'.repeat(24);
      if (scenario === 'adjustment') input.reference.context.adjustmentVersion = 'changed';
      if (scenario === 'reference') input.reference.context.referenceVersion = 'changed';
      if (scenario === 'calendar') input.reference.context.calendarVersion = 'changed';
      if (scenario === 'unverified') input.reference.context.priceProvenanceVerified = false;
      if (scenario === 'future') input.reference.acceptedSession = '2026-11-24';
      expect(darvas.evaluateIgnorableRange(input)).toMatchObject({
        availability: 'UNAVAILABLE',
        bounds: null,
        comparisons: null,
      });
    },
  );
  it('requires valid provenance even for an explicitly first reference', () => {
    const input = syntheticIgnoreInput();
    input.reference = { state: 'UNINITIALIZED' };
    input.context.priceProvenanceVerified = false;
    expect(darvas.evaluateIgnorableRange(input).outcome).toBe('UNAVAILABLE');
  });
});

it('is deterministic and leaves inputs immutable without clock, random, logging or network access', () => {
  const input = syntheticWeeklyInput(),
    band = syntheticIgnoreInput(),
    before = JSON.stringify({ input, band });
  const expected = darvas.buildCompletedWeeklyBars(input),
    candidate = darvas.calculateWeeklyCandidate(syntheticDarvasInput()),
    range = darvas.evaluateIgnorableRange(band);
  const now = vi.spyOn(Date, 'now').mockImplementation(() => {
    throw Error('clock');
  });
  const random = vi.spyOn(Math, 'random').mockImplementation(() => {
    throw Error('random');
  });
  const log = vi.spyOn(console, 'log').mockImplementation(() => {
    throw Error('log');
  });
  vi.stubGlobal('fetch', () => {
    throw Error('network');
  });
  function freeze(value: unknown) {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
  }
  try {
    freeze(input);
    freeze(band);
    expect(darvas.buildCompletedWeeklyBars(input)).toEqual(expected);
    expect(
      darvas.buildCompletedWeeklyBars({
        ...input,
        observations: [...input.observations].reverse(),
        weekStarts: [...input.weekStarts].reverse(),
      }),
    ).toEqual(expected);
    expect(darvas.calculateWeeklyCandidate(syntheticDarvasInput())).toEqual(candidate);
    expect(darvas.evaluateIgnorableRange(band)).toEqual(range);
    expect(JSON.stringify({ input, band })).toBe(before);
  } finally {
    now.mockRestore();
    random.mockRestore();
    log.mockRestore();
    vi.unstubAllGlobals();
  }
});
it('exports weekly primitives and pure lifecycle functions without transaction execution', () => {
  expect(Object.keys(darvas).sort()).toEqual([
    'buildCompletedWeeklyBars',
    'calculateWeeklyCandidate',
    'createTriggerState',
    'evaluateIgnorableRange',
    'observeBreakout',
    'reduceTriggerState',
    'status',
    'tradingWeekForSession',
    'validateTriggerState',
  ]);
  expect(syntheticDarvasInput().context.calculationPolicyVersion).toBe(
    DARVAS_WEEKLY_POLICY_VERSION,
  );
});
it('executes compiled primitives with writes, network and subprocesses denied', () => {
  const root = fileURLToPath(new URL('../../../../', import.meta.url));
  const script =
    "import {readFileSync} from 'node:fs'; import {darvas} from '@darvas/strategy-core'; const i=JSON.parse(readFileSync(0,'utf8'));process.stdout.write(JSON.stringify({candidate:darvas.calculateWeeklyCandidate(i.market).candidatePrice,band:darvas.evaluateIgnorableRange(i.band).outcome}));";
  const output = execFileSync(
    process.execPath,
    ['--permission', `--allow-fs-read=${root}`, '--input-type=module', '-e', script],
    {
      cwd: fileURLToPath(new URL('../../', import.meta.url)),
      input: JSON.stringify({
        market: syntheticDarvasInput(),
        band: syntheticIgnoreInput('102.75'),
      }),
      encoding: 'utf8',
      env: {
        NODE_DISABLE_COMPILE_CACHE: '1',
        ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
      },
    },
  );
  expect(JSON.parse(output)).toEqual({ candidate: '110', band: 'IGNORED' });
}, 10_000);
