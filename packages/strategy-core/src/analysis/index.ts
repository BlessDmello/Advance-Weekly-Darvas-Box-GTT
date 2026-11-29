import {
  analysisTimeContextSchema,
  publishedAnalysisBundleSchema,
  publishedAnalysisResultSchema,
  freezeAnalysis,
  DMA_POLICY_VERSION,
  CAR_POLICY_VERSION,
} from '@darvas/contracts';
import type {
  AnalysisReason,
  PublishedAnalysisResult,
  DmaInput,
  CarInput,
  EligibilityReadiness,
} from '@darvas/contracts';
import { calculateDma } from '../dma/index.js';
import { calculateCar } from '../car/index.js';
import { calculateEligibility } from '../eligibility/index.js';
import { validateIndicatorContext } from '../indicator-context.js';

export const status = 'implemented' as const;
/** Diagnostic only. Trusted context comes from backend composition, never a request body. */
export function analyzePublishedSnapshot(input: unknown, trustedContext: unknown) {
  const parsed = publishedAnalysisBundleSchema.safeParse(input),
    time = analysisTimeContextSchema.safeParse(trustedContext);
  const unavailable = (
    reasons: AnalysisReason[],
    lineage: Extract<PublishedAnalysisResult, { kind: 'ANALYSIS_UNAVAILABLE' }>['lineage'] = null,
  ) =>
    freezeAnalysis(
      publishedAnalysisResultSchema.parse({
        kind: 'ANALYSIS_UNAVAILABLE',
        actionable: false,
        lineage,
        reasons,
      }),
    );
  if (!parsed.success || !time.success) return unavailable(['INVALID_ANALYSIS_INPUT']);
  const bundle = parsed.data;
  const lineage = {
    stockId: bundle.stock.stockId,
    datasetRevision: bundle.datasetRevision,
    contentHash: bundle.contentHash,
    asOfSession: bundle.publication.asOfSession!,
    referenceVersion: bundle.references.referenceVersion,
  };
  if (JSON.stringify(time.data) !== JSON.stringify(bundle.time))
    return unavailable(['CONTEXT_MISMATCH'], lineage);
  const reasons = new Set<AnalysisReason>(['PROVENANCE_UNATTESTED', 'DERIVED_PROCESSING_DEFERRED']);
  const d = time.data.expectedCompletedSession;
  if (!d) return unavailable([...reasons, 'EVALUATION_UNVERIFIED', 'FRESHNESS_UNKNOWN'], lineage);
  const lookback = new Date(Date.parse(`${d}T00:00:00Z`) - 364 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(lookback))
    return unavailable(['INVALID_ANALYSIS_INPUT'], lineage);
  if (bundle.publication.asOfSession! > d) return unavailable([...reasons, 'FUTURE_DATA'], lineage);
  if (!bundle.references.sourcePolicyApproved)
    return unavailable([...reasons, 'SOURCE_POLICY_UNAPPROVED'], lineage);
  if (!bundle.references.bundleMatched || !bundle.references.stockApproved)
    reasons.add('REFERENCE_UNVERIFIED');
  if (bundle.missingSourceBatchIds.length) reasons.add('SOURCE_METADATA_MISSING');
  const rows = bundle.rows;
  const bases = new Set(rows.map((row) => row.provenance.basis));
  const versions = new Set(rows.map((row) => row.provenance.adjustmentVersion));
  const basis = bases.size === 1 ? rows[0]!.provenance.basis : 'UNKNOWN';
  const adjustmentVersion = versions.size === 1 ? rows[0]!.provenance.adjustmentVersion : null;
  if (basis !== 'ADJUSTED') reasons.add('UNSUPPORTED_PRICE_BASIS');
  if (versions.size !== 1 || (basis === 'ADJUSTED' && !adjustmentVersion))
    reasons.add('ADJUSTMENT_VERSION_CONFLICT');
  const cal = bundle.references.calendar;
  const india = new Date(Date.parse(time.data.asOf) + 330 * 60_000).toISOString();
  const today = india.slice(0, 10),
    localTime = india.slice(11, 16);
  const context = {
    stock: {
      stockId: bundle.stock.stockId,
      exchange: bundle.stock.exchange,
      symbol: bundle.stock.symbol,
      series: bundle.stock.series,
    },
    datasetRevision: bundle.datasetRevision,
    contentHash: bundle.contentHash,
    calendarSource: cal?.source ?? null,
    calendarVersion: cal?.version ?? null,
    referenceVersion: bundle.references.stockApproved ? bundle.references.referenceVersion : null,
    priceBasis: basis,
    adjustmentVersion,
  };
  const approvedCalendar =
    !!cal && bundle.references.stockApproved && bundle.references.bundleMatched;
  let completed = !!time.data.completionEvidenceId && approvedCalendar;
  if (!time.data.completionEvidenceId) reasons.add('COMPLETION_UNVERIFIED');
  const day = cal?.days.find((day) => day.sessionDate === d);
  if (!day?.isOpen || d > today || (d === today && day.closeTimeLocal! > localTime)) {
    completed = false;
    reasons.add('COMPLETION_CONFLICT');
  }
  const calendar: DmaInput['calendar'] = {
    verified: approvedCalendar,
    coverage: cal ? { from: cal.from, to: cal.to } : null,
    completedThroughSession: completed ? d : null,
    days: cal?.days ?? [],
  };
  const calendarIssues = validateIndicatorContext({ evaluationSession: d, context, calendar });
  const calendarValid = calendarIssues.length === 0;
  if (!approvedCalendar) reasons.add('CALENDAR_UNVERIFIED');
  if (
    calendarIssues.some(
      (reason) =>
        reason === 'CALENDAR_INVALID' ||
        reason === 'CALENDAR_COVERAGE_UNKNOWN' ||
        reason === 'CALENDAR_REFERENCE_MISMATCH',
    )
  )
    reasons.add('CALENDAR_INCOMPLETE');
  // Verify the supplied EOD assertion; never fill an absent assertion from calendar/price rows.
  const coversNow = !!cal && cal.from <= today && cal.to >= today;
  const last =
    coversNow && calendarValid
      ? cal!.days
          .filter(
            (day) =>
              day.isOpen &&
              (day.sessionDate < today ||
                (day.sessionDate === today && day.closeTimeLocal! <= localTime)),
          )
          .at(-1)?.sessionDate
      : null;
  if (last && completed && last !== d) {
    completed = false;
    calendar.completedThroughSession = null;
    reasons.add('COMPLETION_CONFLICT');
  }
  const open = calendarValid
    ? calendar.days.filter((day) => day.isOpen && day.sessionDate <= d)
    : [];
  const firstDma = open.length >= 200 ? open.at(-200)!.sessionDate : (cal?.from ?? lookback);
  const requiredFrom = [lookback, firstDma].sort()[0]!;
  const coverageComplete = calendarValid && !!cal && cal.from <= requiredFrom && cal.to >= d;
  if (!coverageComplete) reasons.add('CALENDAR_INCOMPLETE');
  const observed = new Set(rows.map((row) => row.sessionDate));
  const missing = coverageComplete
    ? open
        .filter((day) => day.sessionDate >= requiredFrom && !observed.has(day.sessionDate))
        .map((day) => day.sessionDate)
    : [];
  if (missing.length) reasons.add('MISSING_SESSIONS');
  if (open.length < 200) reasons.add('INSUFFICIENT_HISTORY');
  const freshness =
    completed && calendarValid && coversNow && last === d
      ? bundle.publication.asOfSession === d
        ? 'FRESH'
        : 'STALE'
      : 'UNKNOWN';
  if (freshness === 'STALE') reasons.add('STALE_DATA');
  if (freshness === 'UNKNOWN') reasons.add('FRESHNESS_UNKNOWN');
  const dmaInput: DmaInput = {
    evaluationSession: d,
    context: { ...context, calculationPolicyVersion: DMA_POLICY_VERSION },
    calendar,
    observations: rows
      .filter((row) => row.provenance.basis === 'ADJUSTED' && row.adjusted !== null)
      .map((row) => ({
        stockId: row.stockId,
        datasetRevision: row.datasetRevision,
        sessionDate: row.sessionDate,
        close: row.adjusted!.close,
        priceBasis: row.provenance.basis,
        adjustmentVersion: row.provenance.adjustmentVersion,
      })),
  };
  const carInput: CarInput = {
    evaluationSession: d,
    context: {
      ...context,
      calculationPolicyVersion: CAR_POLICY_VERSION,
      priceProvenanceVerified: false,
    },
    calendar,
    observations: rows.map((row) => ({
      stockId: row.stockId,
      datasetRevision: row.datasetRevision,
      sessionDate: row.sessionDate,
      high: row.provenance.basis === 'ADJUSTED' ? (row.adjusted?.high ?? null) : null,
      close: row.provenance.basis === 'ADJUSTED' ? (row.adjusted?.close ?? null) : null,
      priceBasis: row.provenance.basis,
      adjustmentVersion: row.provenance.adjustmentVersion,
    })),
  };
  const dma = calculateDma(dmaInput),
    car = calculateCar(carInput);
  const valid = versions.size === 1 && bases.size === 1;
  const readiness: EligibilityReadiness = {
    evaluationSession: d,
    context,
    independentlyVerified:
      calendarValid &&
      completed &&
      bundle.references.stockApproved &&
      bundle.references.bundleMatched,
    priceProvenanceVerified: false,
    completedThroughSession: completed ? d : null,
    quality: {
      valid,
      complete: valid && coverageComplete && missing.length === 0,
      freshness,
      expectedSession: freshness === 'UNKNOWN' ? null : d,
      latestSession: bundle.publication.asOfSession,
      calendarVersion: calendarValid ? cal!.version : null,
      missingSessions: missing,
      missingSessionCount: missing.length,
      blockingErrorCount: valid ? 0 : 1,
      warningCount: reasons.size,
    },
    publication: {
      verified: true,
      datasetRevision: bundle.datasetRevision,
      contentHash: bundle.contentHash,
      asOfSession: bundle.publication.asOfSession,
      derivedStatus: 'DEFERRED',
    },
  };
  const eligibility = calculateEligibility({ readiness, dma, car });
  return freezeAnalysis(
    publishedAnalysisResultSchema.parse({
      kind: 'DIAGNOSTIC',
      actionable: false,
      derivedStatus: 'DEFERRED',
      lineage: { ...lineage, referenceVersion: context.referenceVersion },
      time: time.data,
      dma,
      car,
      eligibility,
      reasons: [...reasons],
    }),
  );
}
