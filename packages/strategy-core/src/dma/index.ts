import { validateIndicatorContext } from '../indicator-context.js';
import { dmaInputSchema, dmaResultSchema } from '@darvas/contracts';
import type { DmaInput, DmaReason, DmaResult, DmaWindow } from '@darvas/contracts';
import {
  compare,
  decimalRational,
  divide,
  exactDecimal,
  mean,
  multiply,
  rational,
  serializeRational,
  subtract,
} from '../math/exact.js';

export const status = 'implemented' as const;
function unknownWindow<N extends 50 | 100 | 200>(requiredSessions: N) {
  return {
    requiredSessions,
    expectedSessions: null,
    availableSessions: null,
    fromSession: null,
    missingSessions: [],
    value: null,
  };
}

/** Pure calculation over caller-bound published context. Metadata is not proof of approval. */
export function calculateDma(input: unknown): DmaResult {
  const checked = dmaInputSchema.parse(input);
  const { evaluationSession, context, calendar } = checked;
  const reasons = new Set<DmaReason>();
  const result: DmaResult = {
    evaluationSession,
    context,
    availability: 'INSUFFICIENT_DATA',
    reasons: [],
    cmp: null,
    sma50: unknownWindow(50),
    sma100: unknownWindow(100),
    sma200: unknownWindow(200),
    classification: 'INSUFFICIENT_DATA',
    distance200Pct: null,
    comparisons: null,
  };
  const finish = () => dmaResultSchema.parse({ ...result, reasons: [...reasons] });
  for (const reason of validateIndicatorContext(checked)) reasons.add(reason);
  if (reasons.size) return finish();
  const expected = calendar.days
    .filter((day) => day.isOpen && day.sessionDate <= evaluationSession)
    .slice(-200);
  const dates = new Set(expected.map((day) => day.sessionDate));
  const first = expected[0]!.sessionDate; // Evaluation is verified open, so the set cannot be empty.
  const rows = new Map<string, DmaInput['observations'][number]>();
  const seen = new Set<string>();
  for (const row of checked.observations) {
    // Future observations are inert. Supplied past history must still have one identity/basis.
    if (row.sessionDate > evaluationSession) continue;
    if (seen.has(row.sessionDate)) reasons.add('DUPLICATE_SESSION');
    seen.add(row.sessionDate);
    if (row.stockId !== context.stock.stockId || row.datasetRevision !== context.datasetRevision)
      reasons.add('DATASET_IDENTITY_MISMATCH');
    if (row.priceBasis !== context.priceBasis) reasons.add('INCONSISTENT_PRICE_BASIS');
    if (row.adjustmentVersion !== context.adjustmentVersion)
      reasons.add('ADJUSTMENT_VERSION_MISMATCH');
    if (row.sessionDate < first) continue;
    if (!dates.has(row.sessionDate)) reasons.add('UNEXPECTED_SESSION');
    rows.set(row.sessionDate, row);
  }
  if (reasons.size) return finish();
  result.cmp = rows.get(evaluationSession)?.close ?? null;
  function window<N extends 50 | 100 | 200>(
    requiredSessions: N,
  ): DmaWindow & { requiredSessions: N } {
    const selected = expected.slice(-requiredSessions);
    const missingSessions = selected
      .filter((day) => !rows.has(day.sessionDate))
      .map((day) => day.sessionDate);
    if (selected.length < requiredSessions) reasons.add(`HISTORY_SHORT_${requiredSessions}`);
    if (missingSessions.length) reasons.add('MISSING_EXPECTED_CLOSE');
    const complete = selected.length === requiredSessions && !missingSessions.length;
    return {
      requiredSessions,
      expectedSessions: selected.length,
      availableSessions: selected.length - missingSessions.length,
      fromSession: selected[0]?.sessionDate ?? null,
      missingSessions,
      value: complete
        ? exactDecimal(mean(selected.map((day) => rows.get(day.sessionDate)!.close)))!
        : null,
    };
  }
  result.sma50 = window(50);
  result.sma100 = window(100);
  result.sma200 = window(200);
  if (reasons.size) return finish();
  const cmp = decimalRational(result.cmp!),
    sma50 = decimalRational(result.sma50.value!),
    sma100 = decimalRational(result.sma100.value!),
    sma200 = decimalRational(result.sma200.value!);
  const distance = divide(multiply(subtract(cmp, sma200), rational(100n)), sma200);
  const evidence = {
    cmpToSma50: compare(cmp, sma50),
    cmpToSma100: compare(cmp, sma100),
    cmpToSma200: compare(cmp, sma200),
    distanceToBullLower: compare(distance, decimalRational('0.01')),
    distanceToBullUpper: compare(distance, decimalRational('10')),
    distanceToBearLower: compare(distance, decimalRational('-10')),
    distanceToBearUpper: compare(distance, decimalRational('-0.01')),
    bullBand: { lower: '0.01' as const, upper: '10' as const, inclusive: true as const },
    bearBand: { lower: '-10' as const, upper: '-0.01' as const, inclusive: true as const },
  };
  const allAbove =
    evidence.cmpToSma50 === 1 && evidence.cmpToSma100 === 1 && evidence.cmpToSma200 === 1;
  const allBelow =
    evidence.cmpToSma50 === -1 && evidence.cmpToSma100 === -1 && evidence.cmpToSma200 === -1;
  result.availability = 'AVAILABLE';
  result.classification =
    allAbove && evidence.distanceToBullLower >= 0 && evidence.distanceToBullUpper <= 0
      ? 'BULL'
      : allBelow && evidence.distanceToBearLower >= 0 && evidence.distanceToBearUpper <= 0
        ? 'BEAR'
        : 'UNCONFIRMED';
  result.distance200Pct = serializeRational(distance);
  result.comparisons = evidence;
  return finish();
}
