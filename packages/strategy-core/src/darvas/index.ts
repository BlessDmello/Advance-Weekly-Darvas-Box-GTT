import {
  darvasWeekSchema,
  sessionDateSchema,
  darvasWeeklyInputSchema,
  darvasWeeklyResultSchema,
  darvasMarketInputSchema,
  darvasCandidateResultSchema,
  darvasIgnoreInputSchema,
  darvasIgnoreResultSchema,
  darvasReasonSchema,
} from '@darvas/contracts';
import type {
  DarvasMarketInput,
  DarvasReason,
  DarvasWeek,
  DarvasWeeklyBar,
  DarvasWeeklyResult,
  DarvasCandidateResult,
  DarvasIgnoreResult,
  TradingSession,
} from '@darvas/contracts';
import { validateIndicatorContext } from '../indicator-context.js';
import {
  compare,
  decimalRational,
  exactDecimal,
  multiply,
  rational,
  serializeRational,
} from '../math/exact.js';

export const status = 'weekly-primitives-implemented' as const;
export {
  createTriggerState,
  observeBreakout,
  reduceTriggerState,
  validateTriggerState,
} from './lifecycle.js';
const dayMs = 86_400_000;
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00.000Z`);
const shifted = (date: string, days: number) =>
  sessionDateSchema.parse(new Date(dayNumber(date) + days * dayMs).toISOString().slice(0, 10));

/** Date-label arithmetic only. Never infers an NSE open session or a completion instant. */
export function tradingWeekForSession(input: unknown): DarvasWeek {
  const date = sessionDateSchema.parse(input);
  const start = shifted(date, -((new Date(dayNumber(date)).getUTCDay() + 6) % 7));
  return darvasWeekSchema.parse({
    start,
    end: shifted(start, 6),
    fridayLabel: shifted(start, 4),
    timezone: 'Asia/Kolkata',
  });
}
function contextReasons(input: DarvasMarketInput): DarvasReason[] {
  const reasons = new Set<DarvasReason>(
    validateIndicatorContext(input).map((reason) => darvasReasonSchema.parse(reason)),
  );
  if (!input.context.priceProvenanceVerified) reasons.add('PRICE_PROVENANCE_UNVERIFIED');
  const seen = new Set<string>();
  const days = new Map(input.calendar.days.map((day) => [day.sessionDate, day]));
  for (const row of input.observations) {
    // Inert future data cannot complete a week, alter a maximum, or invalidate past identity.
    if (row.sessionDate > input.evaluationSession) continue;
    if (seen.has(row.sessionDate)) reasons.add('DUPLICATE_SESSION');
    seen.add(row.sessionDate);
    if (
      row.stockId !== input.context.stock.stockId ||
      row.datasetRevision !== input.context.datasetRevision
    )
      reasons.add('DATASET_IDENTITY_MISMATCH');
    if (row.priceBasis !== input.context.priceBasis) reasons.add('INCONSISTENT_PRICE_BASIS');
    if (row.adjustmentVersion !== input.context.adjustmentVersion)
      reasons.add('ADJUSTMENT_VERSION_MISMATCH');
    if (input.calendar.verified && input.calendar.coverage && !days.get(row.sessionDate)?.isOpen)
      reasons.add('UNEXPECTED_SESSION');
  }
  return [...reasons].sort();
}
function assessWeek(
  input: DarvasMarketInput,
  week: DarvasWeek,
  failures: DarvasReason[],
  rows: Map<string, DarvasMarketInput['observations'][number]>,
  days: Map<string, TradingSession>,
): DarvasWeeklyBar {
  const base: DarvasWeeklyBar = {
    week,
    availability: 'UNAVAILABLE',
    completion: 'UNKNOWN',
    reasons: [...failures],
    verifiedSessions: null,
    supportingHighs: [],
    missingSessions: [],
    pendingSessions: [],
    weeklyHigh: null,
    highestSessions: [],
  };
  if (failures.length) return base;
  const coverage = input.calendar.coverage!;
  if (coverage.from > week.start || coverage.to < week.end) {
    base.reasons = ['WEEK_COVERAGE_INCOMPLETE'];
    return base;
  }
  // Look up the seven supplied records. Date arithmetic never manufactures classifications.
  const expected = Array.from({ length: 7 }, (_, i) => days.get(shifted(week.start, i))!).filter(
    (day) => day.isOpen,
  );
  base.verifiedSessions = expected;
  base.pendingSessions = expected
    .filter((day) => day.sessionDate > input.evaluationSession)
    .map((day) => day.sessionDate);
  const completed = expected.filter((day) => day.sessionDate <= input.evaluationSession);
  base.missingSessions = completed
    .filter((day) => rows.get(day.sessionDate)?.high == null)
    .map((day) => day.sessionDate);
  base.supportingHighs = completed
    .filter((day) => rows.get(day.sessionDate)?.high != null)
    .map((day) => ({ sessionDate: day.sessionDate, high: rows.get(day.sessionDate)!.high! }));
  base.availability = 'INSUFFICIENT_DATA';
  base.completion = 'INCOMPLETE';
  if (base.pendingSessions.length || week.start > input.evaluationSession)
    base.reasons.push('WEEK_NOT_COMPLETE');
  if (base.missingSessions.length) base.reasons.push('MISSING_EXPECTED_HIGH');
  if (base.reasons.length) return base;
  base.completion = 'COMPLETE';
  if (!expected.length) {
    base.reasons.push('NO_TRADING_SESSIONS');
    return base;
  }
  let highest = decimalRational(base.supportingHighs[0]!.high);
  for (const row of base.supportingHighs) {
    const value = decimalRational(row.high);
    if (compare(value, highest) > 0) highest = value;
  }
  base.weeklyHigh = exactDecimal(highest)!;
  base.highestSessions = base.supportingHighs
    .filter((row) => compare(decimalRational(row.high), highest) === 0)
    .map((row) => row.sessionDate);
  base.availability = 'AVAILABLE';
  return base;
}
/** Fully covered bars only expose HIGH; incomplete/unknown/closed weeks retain diagnostics, never a partial maximum. */
export function buildCompletedWeeklyBars(input: unknown): DarvasWeeklyResult {
  const checked = darvasWeeklyInputSchema.parse(input);
  const failures = contextReasons(checked);
  const rows = new Map(
    checked.observations
      .filter((row) => row.sessionDate <= checked.evaluationSession)
      .map((row) => [row.sessionDate, row]),
  );
  const days = new Map(checked.calendar.days.map((day) => [day.sessionDate, day]));
  const bars = [...checked.weekStarts]
    .sort()
    .map((start) => assessWeek(checked, tradingWeekForSession(start), failures, rows, days));
  const availability = bars.some((bar) => bar.availability === 'UNAVAILABLE')
    ? 'UNAVAILABLE'
    : bars.some((bar) => bar.availability === 'INSUFFICIENT_DATA')
      ? 'INSUFFICIENT_DATA'
      : 'AVAILABLE';
  return darvasWeeklyResultSchema.parse({
    evaluationSession: checked.evaluationSession,
    context: checked.context,
    availability,
    reasons: [...new Set(bars.flatMap((bar) => bar.reasons))],
    bars,
    actionable: false,
  });
}
/** Immediate prior Monday-Sunday bucket only. Never picks the current or an older nonempty week. */
export function calculateWeeklyCandidate(input: unknown): DarvasCandidateResult {
  const checked = darvasMarketInputSchema.parse(input);
  const evaluationWeek = tradingWeekForSession(checked.evaluationSession);
  const sourceWeek = tradingWeekForSession(shifted(evaluationWeek.start, -7));
  const source = buildCompletedWeeklyBars({ ...checked, weekStarts: [sourceWeek.start] }).bars[0]!;
  return darvasCandidateResultSchema.parse({
    evaluationSession: checked.evaluationSession,
    context: checked.context,
    evaluationWeek,
    sourceWeek,
    availability: source.availability,
    reasons: source.reasons,
    source,
    candidatePrice: source.weeklyHigh,
    actionable: false,
  });
}
/** Arithmetic comparison, never reference acceptance, mutation, eligibility, a fill or a recommendation. */
export function evaluateIgnorableRange(input: unknown): DarvasIgnoreResult {
  const checked = darvasIgnoreInputSchema.parse(input);
  const { context, reference } = checked;
  const reasons = new Set<DarvasReason>();
  if (!context.referenceVersion) reasons.add('REFERENCE_UNVERIFIED');
  if (!context.calendarSource || !context.calendarVersion) reasons.add('CALENDAR_COVERAGE_UNKNOWN');
  if (!context.priceProvenanceVerified) reasons.add('PRICE_PROVENANCE_UNVERIFIED');
  if (context.priceBasis !== 'ADJUSTED') reasons.add('UNSUPPORTED_PRICE_BASIS');
  if (!context.adjustmentVersion) reasons.add('ADJUSTMENT_VERSION_REQUIRED');
  if (reference.state === 'UNKNOWN') reasons.add('REFERENCE_HISTORY_UNKNOWN');
  if (reference.state === 'KNOWN') {
    const old = reference.context;
    if (reference.acceptedSession > checked.evaluationSession) reasons.add('REFERENCE_FROM_FUTURE');
    // Old generation/hash are retained: normal publication must not reset a persistent accepted reference.
    if (
      (['stockId', 'exchange', 'symbol', 'series'] as const).some(
        (key) => old.stock[key] !== context.stock[key],
      ) ||
      old.priceBasis !== context.priceBasis ||
      old.adjustmentVersion !== context.adjustmentVersion ||
      old.referenceVersion !== context.referenceVersion ||
      old.calendarSource !== context.calendarSource ||
      old.calendarVersion !== context.calendarVersion ||
      !old.priceProvenanceVerified
    )
      reasons.add('REFERENCE_LINEAGE_INCOMPATIBLE');
  }
  const result: DarvasIgnoreResult = {
    ...checked,
    availability: 'UNAVAILABLE',
    outcome: 'UNAVAILABLE',
    reasons: [...reasons],
    bounds: null,
    comparisons: null,
    actionable: false,
  };
  if (reasons.size) return darvasIgnoreResultSchema.parse(result);
  result.availability = 'AVAILABLE';
  if (reference.state === 'UNINITIALIZED') {
    result.outcome = 'FIRST_REFERENCE';
    return darvasIgnoreResultSchema.parse(result);
  }
  if (reference.state !== 'KNOWN') throw new Error('Unknown reference cannot reach arithmetic.');
  const last = decimalRational(reference.price),
    candidate = decimalRational(checked.candidatePrice);
  const lower = multiply(last, rational(389n, 400n)),
    upper = multiply(last, rational(411n, 400n));
  result.bounds = {
    lower: serializeRational(lower),
    upper: serializeRational(upper),
    lowerDecimal: exactDecimal(lower)!,
    upperDecimal: exactDecimal(upper)!,
    inclusive: true,
  };
  result.comparisons = {
    candidateToLower: compare(candidate, lower),
    candidateToUpper: compare(candidate, upper),
  };
  result.outcome =
    result.comparisons.candidateToLower >= 0 && result.comparisons.candidateToUpper <= 0
      ? 'IGNORED'
      : 'OUTSIDE_BAND';
  return darvasIgnoreResultSchema.parse(result);
}
