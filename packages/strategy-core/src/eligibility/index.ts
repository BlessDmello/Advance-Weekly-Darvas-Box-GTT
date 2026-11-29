import {
  eligibilityInputSchema,
  eligibilityResultSchema,
  ELIGIBILITY_POLICY_VERSION,
} from '@darvas/contracts';
import type { EligibilityReason, EligibilityResult, IndicatorLineage } from '@darvas/contracts';

export const status = 'implemented' as const;
const missingDmaReasons = new Set([
  'HISTORY_SHORT_50',
  'HISTORY_SHORT_100',
  'HISTORY_SHORT_200',
  'MISSING_EXPECTED_CLOSE',
]);
const missingCarReasons = new Set([
  'ANCHORED_HISTORY_SHORT',
  'MISSING_EXPECTED_HIGH',
  'MISSING_EXPECTED_CLOSE',
  'LOOKBACK_COVERAGE_INCOMPLETE',
]);

/** Compose recognized results and caller-bound independent evidence; never recalculate indicators. */
export function calculateEligibility(input: unknown): EligibilityResult {
  const checked = eligibilityInputSchema.parse(input);
  const { readiness, dma, car } = checked;
  const { context, evaluationSession, quality, publication } = readiness;
  const unavailable = new Set<EligibilityReason>();
  const insufficient = new Set<EligibilityReason>();
  if (!readiness.independentlyVerified) unavailable.add('READINESS_UNVERIFIED');
  if (!readiness.priceProvenanceVerified) unavailable.add('PRICE_PROVENANCE_UNVERIFIED');
  if (context.priceBasis !== 'ADJUSTED') unavailable.add('UNSUPPORTED_PRICE_BASIS');
  if (!context.adjustmentVersion) unavailable.add('ADJUSTMENT_VERSION_REQUIRED');
  if (!context.referenceVersion || !context.calendarVersion || !context.calendarSource)
    unavailable.add('REFERENCE_UNVERIFIED');
  if (!readiness.completedThroughSession) unavailable.add('COMPLETION_UNVERIFIED');
  else if (readiness.completedThroughSession < evaluationSession)
    unavailable.add('EVALUATION_SESSION_INCOMPLETE');
  if (!quality.valid) unavailable.add('INVALID_MARKET_DATA');
  if (!quality.complete || quality.missingSessionCount) insufficient.add('INCOMPLETE_MARKET_DATA');
  if (quality.freshness === 'STALE') unavailable.add('STALE_MARKET_DATA');
  else if (quality.freshness === 'UNKNOWN') unavailable.add('FRESHNESS_UNKNOWN');
  if (quality.calendarVersion !== context.calendarVersion)
    unavailable.add('QUALITY_CALENDAR_MISMATCH');
  if (
    quality.latestSession !== evaluationSession ||
    (quality.freshness === 'FRESH' && quality.expectedSession !== evaluationSession)
  )
    unavailable.add('EVALUATION_DATA_MISMATCH');
  if (!publication.verified) unavailable.add('PUBLICATION_UNVERIFIED');
  if (
    publication.datasetRevision !== context.datasetRevision ||
    publication.contentHash !== context.contentHash
  )
    unavailable.add('PUBLISHED_DATASET_MISMATCH');
  if (publication.asOfSession !== evaluationSession)
    unavailable.add('PUBLICATION_SESSION_MISMATCH');
  if (publication.derivedStatus === 'DEFERRED') unavailable.add('DERIVED_PROCESSING_DEFERRED');
  else if (publication.derivedStatus === 'UNKNOWN') unavailable.add('DERIVED_PROCESSING_UNKNOWN');

  function verifyLineage(lineage: IndicatorLineage, session: string) {
    if (
      (['stockId', 'exchange', 'symbol', 'series'] as const).some(
        (key) => lineage.stock[key] !== context.stock[key],
      )
    )
      unavailable.add('STOCK_IDENTITY_MISMATCH');
    if (session !== evaluationSession) unavailable.add('EVALUATION_SESSION_MISMATCH');
    if (lineage.datasetRevision !== context.datasetRevision)
      unavailable.add('DATASET_REVISION_MISMATCH');
    if (lineage.contentHash !== context.contentHash) unavailable.add('CONTENT_IDENTITY_MISMATCH');
    if (
      lineage.calendarSource !== context.calendarSource ||
      lineage.calendarVersion !== context.calendarVersion
    )
      unavailable.add('CALENDAR_REFERENCE_MISMATCH');
    if (lineage.referenceVersion !== context.referenceVersion)
      unavailable.add('REFERENCE_VERSION_MISMATCH');
    if (lineage.priceBasis !== context.priceBasis) unavailable.add('PRICE_BASIS_MISMATCH');
    if (lineage.adjustmentVersion !== context.adjustmentVersion)
      unavailable.add('ADJUSTMENT_VERSION_MISMATCH');
    if (lineage.priceBasis !== 'ADJUSTED') unavailable.add('UNSUPPORTED_PRICE_BASIS');
  }
  if (!dma) insufficient.add('DMA_RESULT_MISSING');
  else {
    verifyLineage(dma.context, dma.evaluationSession);
    if (dma.availability !== 'AVAILABLE') {
      if (dma.reasons.some((reason) => missingDmaReasons.has(reason)))
        insufficient.add('DMA_INSUFFICIENT_DATA');
      if (dma.reasons.some((reason) => !missingDmaReasons.has(reason)))
        unavailable.add('DMA_UNAVAILABLE');
    }
  }
  if (!car) insufficient.add('CAR_RESULT_MISSING');
  else {
    verifyLineage(car.context, car.evaluationSession);
    if (!car.context.priceProvenanceVerified) unavailable.add('PRICE_PROVENANCE_UNVERIFIED');
    if (car.reasons.includes('ANCHOR_TIE_UNRESOLVED')) unavailable.add('ANCHOR_TIE_UNRESOLVED');
    if (car.availability !== 'AVAILABLE') {
      if (car.reasons.some((reason) => missingCarReasons.has(reason)))
        insufficient.add('CAR_INSUFFICIENT_DATA');
      if (car.reasons.some((reason) => !missingCarReasons.has(reason)))
        unavailable.add('CAR_UNAVAILABLE');
    }
  }
  const reasons = [...unavailable, ...insufficient];
  let combined: EligibilityResult['status'];
  if (unavailable.size) combined = 'UNAVAILABLE';
  else if (insufficient.size) combined = 'INSUFFICIENT_DATA';
  else {
    if (dma!.classification !== 'BULL') reasons.push('DMA_NOT_BULL');
    if (car!.classification !== 'BUY_AVERAGE_OUT') reasons.push('CAR_NOT_CONFIRMED');
    combined = reasons.length ? 'NOT_ELIGIBLE' : 'ELIGIBLE';
  }
  return eligibilityResultSchema.parse({
    ...checked,
    evaluationSession,
    context,
    policyVersions: {
      eligibility: ELIGIBILITY_POLICY_VERSION,
      dma: dma?.context.calculationPolicyVersion ?? null,
      car: car?.context.calculationPolicyVersion ?? null,
    },
    status: combined,
    eligible: combined === 'ELIGIBLE',
    reasons,
  });
}
