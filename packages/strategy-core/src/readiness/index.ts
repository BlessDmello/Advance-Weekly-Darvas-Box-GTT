import {
  trustedReadinessSnapshotSchema,
  nseCompletionEvidenceSchema,
  readinessEvaluationSchema,
  readinessPolicyVersionsSchema,
  DMA_POLICY_VERSION,
  CAR_POLICY_VERSION,
  ELIGIBILITY_POLICY_VERSION,
  freezeAnalysis,
} from '@darvas/contracts';
import type {
  ReadinessEvaluation,
  ReadinessReason,
  DmaInput,
  CarInput,
  FrozenAnalysis,
} from '@darvas/contracts';
import { calculateDma } from '../dma/index.js';
import { calculateCar } from '../car/index.js';
import { validateIndicatorContext } from '../indicator-context.js';

/** Pure prerequisite evaluation, not approval authority or a production READY/ELIGIBLE emitter. */
export function evaluateReadiness(
  snapshotInput: unknown,
  completionInput: unknown,
  versionsInput: unknown,
): FrozenAnalysis<ReadinessEvaluation> {
  const snapshot = trustedReadinessSnapshotSchema.parse(snapshotInput);
  const bundle = snapshot.bundle,
    asOf = bundle.time.asOf,
    reasons = new Set<ReadinessReason>();
  const result: ReadinessEvaluation = {
    schemaVersion: 'readiness-evaluation-v1',
    outcome: 'UNAVAILABLE',
    asOf,
    evaluationSession: null,
    lineage: null,
    reasons: [],
    missingSessions: [],
    dma: null,
    car: null,
    actionable: false,
    publicationDerivedStatus: 'DEFERRED',
  };
  const finish = () =>
    freezeAnalysis(readinessEvaluationSchema.parse({ ...result, reasons: [...reasons] }));
  const parsed = nseCompletionEvidenceSchema.safeParse(completionInput);
  if (!parsed.success) {
    reasons.add(
      completionInput == null ? 'COMPLETION_PROVIDER_UNAVAILABLE' : 'COMPLETION_EVIDENCE_INVALID',
    );
    if (parsed.error.issues.some((i) => i.message.includes('CAS')))
      reasons.add('CAS_POLICY_MISMATCH');
    return finish();
  }
  const completion = parsed.data,
    d = completion.evaluationSession,
    cal = bundle.references.calendar;
  result.evaluationSession = d;
  const approval = snapshot.approval,
    authority = snapshot.authority;
  if (snapshot.authorityReason) reasons.add(snapshot.authorityReason);
  if (!authority || !approval) reasons.add(snapshot.authorityReason ?? 'APPROVAL_MISSING');
  if (!snapshot.approvalAt || Date.parse(snapshot.approvalAt) > Date.parse(asOf))
    reasons.add('APPROVAL_NOT_EFFECTIVE');
  const policy = readinessPolicyVersionsSchema.safeParse(versionsInput);
  if (
    !policy.success ||
    policy.data.dma !== DMA_POLICY_VERSION ||
    policy.data.car !== CAR_POLICY_VERSION ||
    policy.data.eligibility !== ELIGIBILITY_POLICY_VERSION
  )
    reasons.add('POLICY_VERSION_UNSUPPORTED');
  if (
    completion.asOf !== asOf ||
    completion.stockId !== bundle.stock.stockId ||
    completion.referenceBundleHash !== bundle.references.referenceVersion ||
    bundle.time.expectedCompletedSession !== d ||
    bundle.time.completionEvidenceId !== completion.evidenceId
  )
    reasons.add('COMPLETION_CONTEXT_MISMATCH');
  if (Date.parse(completion.validUntil) <= Date.parse(asOf)) reasons.add('COMPLETION_EXPIRED');
  const bases = new Set(bundle.rows.map((r) => r.provenance.basis)),
    versions = new Set(bundle.rows.map((r) => r.provenance.adjustmentVersion));
  const basis = bases.size === 1 ? bundle.rows[0]!.provenance.basis : 'UNKNOWN';
  const adjustmentVersion =
    versions.size === 1 ? bundle.rows[0]!.provenance.adjustmentVersion : null;
  if (basis !== 'ADJUSTED' || bundle.rows.some((r) => !r.adjusted))
    reasons.add('UNSUPPORTED_PRICE_BASIS');
  if (!adjustmentVersion || (approval && adjustmentVersion !== approval.content.adjustment.version))
    reasons.add('ADJUSTMENT_VERSION_MISMATCH');
  result.lineage = {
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
    referenceVersion: bundle.references.referenceVersion,
    priceBasis: basis,
    adjustmentVersion,
  };
  if (
    authority &&
    (authority.stockId !== bundle.stock.stockId ||
      authority.datasetRevision !== bundle.datasetRevision ||
      authority.contentHash !== bundle.contentHash ||
      authority.packageHash !== approval?.packageHash)
  )
    reasons.add('GENERATION_MISMATCH');
  if (approval) {
    const p = approval.content;
    if (
      p.stockId !== bundle.stock.stockId ||
      p.security.symbol !== bundle.stock.symbol ||
      p.security.series !== bundle.stock.series ||
      p.security.isin !== completion.security.isin ||
      p.security.symbol !== completion.security.symbol ||
      p.security.series !== completion.security.series ||
      p.generation.revision !== bundle.datasetRevision ||
      p.generation.contentHash !== bundle.contentHash ||
      p.generation.rowCount !== bundle.rows.length ||
      p.generation.from !== bundle.rows[0]!.sessionDate ||
      p.generation.to !== bundle.rows.at(-1)!.sessionDate
    )
      reasons.add('GENERATION_MISMATCH');
    if (
      p.references.bundleHash !== completion.referenceBundleHash ||
      p.references.calendarFingerprint !== completion.calendarFingerprint ||
      p.references.calendarVersion !== completion.calendarVersion ||
      p.references.calendarSource !== completion.calendarSource ||
      p.references.policyHash !== bundle.references.approvalHash ||
      p.references.dataHash !== bundle.references.dataHash
    )
      reasons.add('REFERENCE_MISMATCH');
    if (
      bundle.missingSourceBatchIds.length ||
      bundle.sources.length !== p.sources.length ||
      p.sources.some(
        (s) =>
          !bundle.sources.some(
            (b) =>
              b.batchId === s.batchId &&
              b.sha256 === s.sha256 &&
              b.normalizedHash === s.normalizedHash &&
              b.source.provider === s.provider &&
              b.source.reference === s.reference,
          ) || bundle.rows.filter((r) => r.sourceImportBatchId === s.batchId).length !== s.rowCount,
      )
    )
      reasons.add('SOURCE_BINDING_CHANGED');
  }
  if (
    !bundle.references.stockApproved ||
    !bundle.references.bundleMatched ||
    !bundle.references.sourcePolicyApproved ||
    !cal
  )
    reasons.add('REFERENCE_MISMATCH');
  if (bundle.publication.asOfSession! > d) reasons.add('FUTURE_DATA');
  if (bundle.publication.asOfSession! < d) reasons.add('STALE_DATA');
  const india = new Date(Date.parse(asOf) + 330 * 60_000).toISOString(),
    today = india.slice(0, 10),
    localTime = india.slice(11, 16);
  const lookback = new Date(Date.parse(`${d}T00:00:00Z`) - 364 * 86_400_000)
    .toISOString()
    .slice(0, 10);
  if (
    !cal ||
    cal.from > [lookback, bundle.rows[0]!.sessionDate].sort()[0]! ||
    cal.to < today ||
    completion.coverageThrough < today
  ) {
    reasons.add('CALENDAR_COVERAGE_UNKNOWN');
    reasons.add('FRESHNESS_UNKNOWN');
  }
  const calendar: DmaInput['calendar'] = {
    verified: !!cal && bundle.references.bundleMatched && bundle.references.stockApproved,
    coverage: cal ? { from: cal.from, to: cal.to } : null,
    completedThroughSession: d,
    days: cal?.days ?? [],
  };
  const issues = validateIndicatorContext({
    evaluationSession: d,
    context: result.lineage,
    calendar,
  });
  if (issues.some((i) => i.includes('CALENDAR'))) reasons.add('CALENDAR_INVALID');
  if (issues.some((i) => i.includes('EVALUATION') || i.includes('COMPLETION')))
    reasons.add('EVALUATION_UNVERIFIED');
  const day = cal?.days.find((day) => day.sessionDate === d);
  const close = new Date(
    Date.parse(completion.schedule.dailyBarCompletedAt) + 330 * 60_000,
  ).toISOString();
  if (
    !day?.isOpen ||
    close.slice(0, 10) !== d ||
    close.slice(11, 16) !== day.closeTimeLocal ||
    (completion.schedule.sessionType === 'REGULAR') !== (day.sessionType === 'REGULAR')
  )
    reasons.add('CAS_POLICY_MISMATCH');
  const latest =
    !issues.length && cal && cal.from <= today && cal.to >= today
      ? cal.days
          .filter(
            (day) =>
              day.isOpen &&
              (day.sessionDate < today ||
                (day.sessionDate === today && day.closeTimeLocal! <= localTime)),
          )
          .at(-1)?.sessionDate
      : null;
  if (latest && latest !== d) reasons.add('COMPLETION_OUTDATED');
  if (!latest) reasons.add('FRESHNESS_UNKNOWN');
  if (reasons.size) return finish();
  const context = result.lineage;
  result.dma = calculateDma({
    evaluationSession: d,
    context: { ...context, calculationPolicyVersion: DMA_POLICY_VERSION },
    calendar,
    observations: bundle.rows.map((r) => ({
      stockId: r.stockId,
      datasetRevision: r.datasetRevision,
      sessionDate: r.sessionDate,
      close: r.adjusted!.close,
      priceBasis: r.provenance.basis,
      adjustmentVersion: r.provenance.adjustmentVersion,
    })),
  } satisfies DmaInput);
  result.car = calculateCar({
    evaluationSession: d,
    context: {
      ...context,
      calculationPolicyVersion: CAR_POLICY_VERSION,
      priceProvenanceVerified: true,
    },
    calendar,
    observations: bundle.rows.map((r) => ({
      stockId: r.stockId,
      datasetRevision: r.datasetRevision,
      sessionDate: r.sessionDate,
      high: r.adjusted!.high,
      close: r.adjusted!.close,
      priceBasis: r.provenance.basis,
      adjustmentVersion: r.provenance.adjustmentVersion,
    })),
  } satisfies CarInput);
  const observed = new Set(bundle.rows.map((row) => row.sessionDate));
  result.missingSessions = [
    ...new Set([
      ...calendar.days
        .filter(
          (day) =>
            day.isOpen &&
            day.sessionDate >= bundle.rows[0]!.sessionDate &&
            day.sessionDate <= d &&
            !observed.has(day.sessionDate),
        )
        .map((day) => day.sessionDate),
      ...result.dma.sma200.missingSessions,
      ...result.car.missingHighSessions,
      ...result.car.missingCloseSessions,
    ]),
  ].sort();
  if (result.car.reasons.includes('ANCHOR_TIE_UNRESOLVED')) {
    reasons.add('ANCHOR_TIE_UNRESOLVED');
    reasons.add('CAR_UNAVAILABLE');
    return finish();
  }
  if (
    result.dma.availability !== 'AVAILABLE' ||
    result.car.availability !== 'AVAILABLE' ||
    result.missingSessions.length
  ) {
    const missingDma = result.dma.reasons.every(
      (r) => r.startsWith('HISTORY_SHORT_') || r === 'MISSING_EXPECTED_CLOSE',
    );
    const missingCar = result.car.reasons.every((r) =>
      ['MISSING_EXPECTED_HIGH', 'MISSING_EXPECTED_CLOSE', 'ANCHORED_HISTORY_SHORT'].includes(r),
    );
    if (!missingDma || !missingCar) {
      reasons.add('DMA_UNAVAILABLE');
      reasons.add('CAR_UNAVAILABLE');
      return finish();
    }
    result.outcome = 'INSUFFICIENT_DATA';
    reasons.add(
      result.missingSessions.length ? 'MISSING_EXPECTED_SESSIONS' : 'INSUFFICIENT_HISTORY',
    );
  } else result.outcome = 'PREREQUISITES_SATISFIED';
  return finish();
}
