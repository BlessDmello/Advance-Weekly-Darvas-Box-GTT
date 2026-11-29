import { carInputSchema, carResultSchema } from '@darvas/contracts';
import type { CarInput, CarReason, CarResult } from '@darvas/contracts';
import { validateIndicatorContext } from '../indicator-context.js';
import {
  add,
  compare,
  decimalRational,
  divide,
  exactDecimal,
  rational,
  serializeRational,
} from '../math/exact.js';

export const status = 'implemented' as const;

/** Exact application policy, not a claim of native Google Sheets parity or source approval. */
export function calculateCar(input: unknown): CarResult {
  const checked = carInputSchema.parse(input);
  const { evaluationSession, context, calendar } = checked;
  const from = new Date(Date.parse(`${evaluationSession}T00:00:00Z`) - 364 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const reasons = new Set<CarReason>(validateIndicatorContext(checked));
  const result: CarResult = {
    evaluationSession,
    context,
    lookback: { from, to: evaluationSession, inclusive: true },
    availability: 'UNAVAILABLE',
    classification: 'UNAVAILABLE',
    reasons: [],
    anchor: null,
    anchorEvidence: { highestHigh: null, candidateSessions: [] },
    counts: {
      expectedHighSessions: null,
      observedHighSessions: null,
      expectedAnchoredCloses: null,
      genuineAnchoredCloses: null,
    },
    missingHighSessions: [],
    missingCloseSessions: [],
    latestMeans: [],
    comparisons: [],
  };
  const finish = () => carResultSchema.parse({ ...result, reasons: [...reasons] });
  if (!context.priceProvenanceVerified) reasons.add('PRICE_PROVENANCE_UNVERIFIED');
  // Reject future rows rather than silently deriving a result from a contaminated input.
  if (checked.observations.some((row) => row.sessionDate > evaluationSession))
    reasons.add('FUTURE_OBSERVATION');
  if (reasons.size) return finish();
  if (calendar.coverage!.from > from || calendar.coverage!.to < evaluationSession) {
    reasons.add('LOOKBACK_COVERAGE_INCOMPLETE');
    return finish();
  }
  const expected = calendar.days.filter(
    (day) => day.isOpen && day.sessionDate >= from && day.sessionDate <= evaluationSession,
  );
  const expectedDates = new Set(expected.map((day) => day.sessionDate));
  const seen = new Set<string>();
  const rows = new Map<string, CarInput['observations'][number]>();
  for (const row of checked.observations) {
    if (seen.has(row.sessionDate)) reasons.add('DUPLICATE_SESSION');
    seen.add(row.sessionDate);
    if (row.stockId !== context.stock.stockId || row.datasetRevision !== context.datasetRevision)
      reasons.add('DATASET_IDENTITY_MISMATCH');
    if (row.priceBasis !== context.priceBasis) reasons.add('INCONSISTENT_PRICE_BASIS');
    if (row.adjustmentVersion !== context.adjustmentVersion)
      reasons.add('ADJUSTMENT_VERSION_MISMATCH');
    if (row.sessionDate < from) continue;
    if (!expectedDates.has(row.sessionDate)) reasons.add('UNEXPECTED_SESSION');
    rows.set(row.sessionDate, row);
  }
  if (reasons.size) return finish();
  result.missingHighSessions = expected
    .filter((day) => rows.get(day.sessionDate)?.high == null)
    .map((day) => day.sessionDate);
  result.counts.expectedHighSessions = expected.length;
  result.counts.observedHighSessions = expected.length - result.missingHighSessions.length;
  if (result.missingHighSessions.length) {
    reasons.add('MISSING_EXPECTED_HIGH');
    return finish();
  }
  let highest = rational(0n);
  for (const day of expected) {
    const high = rows.get(day.sessionDate)!.high!;
    const relation = compare(decimalRational(high), highest);
    if (relation > 0) {
      highest = decimalRational(high);
      result.anchorEvidence = { highestHigh: high, candidateSessions: [day.sessionDate] };
    } else if (relation === 0) result.anchorEvidence.candidateSessions.push(day.sessionDate);
  }
  if (result.anchorEvidence.candidateSessions.length > 1) {
    reasons.add('ANCHOR_TIE_UNRESOLVED');
    return finish();
  }
  const anchorSession = result.anchorEvidence.candidateSessions[0]!;
  result.anchor = { sessionDate: anchorSession, high: result.anchorEvidence.highestHigh! };
  const anchored = expected.filter((day) => day.sessionDate >= anchorSession);
  result.missingCloseSessions = anchored
    .filter((day) => rows.get(day.sessionDate)?.close == null)
    .map((day) => day.sessionDate);
  result.counts.expectedAnchoredCloses = anchored.length;
  result.counts.genuineAnchoredCloses = anchored.length - result.missingCloseSessions.length;
  if (result.missingCloseSessions.length) {
    reasons.add('MISSING_EXPECTED_CLOSE');
    return finish();
  }
  if (anchored.length < 10) {
    reasons.add('ANCHORED_HISTORY_SHORT');
    result.availability = result.classification = 'INSUFFICIENT_DATA';
    return finish();
  }
  let sum = rational(0n);
  const lastTen: ReturnType<typeof rational>[] = [];
  for (let i = 0; i < anchored.length; i++) {
    const day = anchored[i]!;
    sum = add(sum, decimalRational(rows.get(day.sessionDate)!.close!));
    const mean = divide(sum, rational(BigInt(i + 1)));
    if (i >= anchored.length - 10) {
      lastTen.push(mean);
      result.latestMeans.push({
        sessionDate: day.sessionDate,
        observationCount: i + 1,
        value: serializeRational(mean),
        exactDecimal: exactDecimal(mean),
      });
    }
  }
  result.comparisons = lastTen.slice(1).map((mean, i) => compare(mean, lastTen[i]!) > 0);
  result.availability = 'AVAILABLE';
  result.classification = result.comparisons.every(Boolean) ? 'BUY_AVERAGE_OUT' : 'AVOID_HOLD';
  return finish();
}
