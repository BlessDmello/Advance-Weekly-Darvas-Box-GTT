import { z } from 'zod';
import { carResultSchema, CAR_POLICY_VERSION } from './car.js';
import { dmaContextSchema, dmaResultSchema, DMA_POLICY_VERSION } from './indicators.js';
import { dataQualitySchema, marketHashSchema, sessionDateSchema } from './market-data.js';

export const ELIGIBILITY_POLICY_VERSION = 'eligibility-adjusted-exact-v1' as const;
export const indicatorLineageSchema = dmaContextSchema.omit({ calculationPolicyVersion: true });
export type IndicatorLineage = z.infer<typeof indicatorLineageSchema>;

/** Identity comparison only, not evidence that a dataset/reference was approved. */
export function sameIndicatorLineage(left: IndicatorLineage, right: IndicatorLineage): boolean {
  return (
    (['stockId', 'exchange', 'symbol', 'series'] as const).every(
      (key) => left.stock[key] === right.stock[key],
    ) &&
    (
      [
        'datasetRevision',
        'contentHash',
        'calendarSource',
        'calendarVersion',
        'referenceVersion',
        'priceBasis',
        'adjustmentVersion',
      ] as const
    ).every((key) => left[key] === right[key])
  );
}

export const eligibilityReadinessSchema = z
  .object({
    evaluationSession: sessionDateSchema,
    context: indicatorLineageSchema,
    independentlyVerified: z.boolean(),
    priceProvenanceVerified: z.boolean(),
    completedThroughSession: sessionDateSchema.nullable(),
    quality: dataQualitySchema,
    // Published-generation snapshot, not Stock's candidate allocator/import state.
    publication: z
      .object({
        verified: z.boolean(),
        datasetRevision: dmaContextSchema.shape.datasetRevision.nullable(),
        contentHash: marketHashSchema.nullable(),
        asOfSession: sessionDateSchema.nullable(),
        // Library-only evidence. This does not extend the persisted DEFERRED-only contract.
        derivedStatus: z.enum(['READY', 'DEFERRED', 'UNKNOWN']),
      })
      .strict(),
  })
  .strict();
export const eligibilityInputSchema = z
  .object({
    readiness: eligibilityReadinessSchema,
    dma: dmaResultSchema.nullable(),
    car: carResultSchema.nullable(),
  })
  .strict();

export const eligibilityReasonSchema = z.enum([
  'READINESS_UNVERIFIED',
  'PRICE_PROVENANCE_UNVERIFIED',
  'UNSUPPORTED_PRICE_BASIS',
  'ADJUSTMENT_VERSION_REQUIRED',
  'REFERENCE_UNVERIFIED',
  'COMPLETION_UNVERIFIED',
  'EVALUATION_SESSION_INCOMPLETE',
  'INVALID_MARKET_DATA',
  'INCOMPLETE_MARKET_DATA',
  'STALE_MARKET_DATA',
  'FRESHNESS_UNKNOWN',
  'QUALITY_CALENDAR_MISMATCH',
  'EVALUATION_DATA_MISMATCH',
  'PUBLICATION_UNVERIFIED',
  'PUBLISHED_DATASET_MISMATCH',
  'PUBLICATION_SESSION_MISMATCH',
  'DERIVED_PROCESSING_DEFERRED',
  'DERIVED_PROCESSING_UNKNOWN',
  'STOCK_IDENTITY_MISMATCH',
  'EVALUATION_SESSION_MISMATCH',
  'DATASET_REVISION_MISMATCH',
  'CONTENT_IDENTITY_MISMATCH',
  'CALENDAR_REFERENCE_MISMATCH',
  'REFERENCE_VERSION_MISMATCH',
  'PRICE_BASIS_MISMATCH',
  'ADJUSTMENT_VERSION_MISMATCH',
  'DMA_RESULT_MISSING',
  'CAR_RESULT_MISSING',
  'DMA_INSUFFICIENT_DATA',
  'CAR_INSUFFICIENT_DATA',
  'DMA_UNAVAILABLE',
  'CAR_UNAVAILABLE',
  'ANCHOR_TIE_UNRESOLVED',
  'DMA_NOT_BULL',
  'CAR_NOT_CONFIRMED',
]);
export const eligibilityStatusSchema = z.enum([
  'ELIGIBLE',
  'NOT_ELIGIBLE',
  'INSUFFICIENT_DATA',
  'UNAVAILABLE',
]);
export const eligibilityResultSchema = eligibilityInputSchema
  .extend({
    evaluationSession: sessionDateSchema,
    context: indicatorLineageSchema,
    policyVersions: z
      .object({
        eligibility: z.literal(ELIGIBILITY_POLICY_VERSION),
        dma: z.literal(DMA_POLICY_VERSION).nullable(),
        car: z.literal(CAR_POLICY_VERSION).nullable(),
      })
      .strict(),
    status: eligibilityStatusSchema,
    eligible: z.boolean(),
    reasons: z.array(eligibilityReasonSchema).max(40),
  })
  .superRefine((result, ctx) => {
    const issue = () =>
      ctx.addIssue({ code: 'custom', message: 'Eligibility status and evidence disagree.' });
    if (
      result.evaluationSession !== result.readiness.evaluationSession ||
      !sameIndicatorLineage(result.context, result.readiness.context) ||
      result.eligible !== (result.status === 'ELIGIBLE') ||
      new Set(result.reasons).size !== result.reasons.length ||
      result.policyVersions.dma !== (result.dma?.context.calculationPolicyVersion ?? null) ||
      result.policyVersions.car !== (result.car?.context.calculationPolicyVersion ?? null)
    )
      issue();
    const calculated = result.status === 'ELIGIBLE' || result.status === 'NOT_ELIGIBLE';
    if (!calculated) {
      if (!result.reasons.length) issue();
      const knownMissing: readonly z.infer<typeof eligibilityReasonSchema>[] = [
        'INCOMPLETE_MARKET_DATA',
        'DMA_RESULT_MISSING',
        'CAR_RESULT_MISSING',
        'DMA_INSUFFICIENT_DATA',
        'CAR_INSUFFICIENT_DATA',
      ];
      if (
        result.reasons.some(
          (reason) => reason === 'DMA_NOT_BULL' || reason === 'CAR_NOT_CONFIRMED',
        ) ||
        (result.status === 'INSUFFICIENT_DATA'
          ? result.reasons.some((reason) => !knownMissing.includes(reason))
          : !result.reasons.some((reason) => !knownMissing.includes(reason)))
      )
        issue();
      return;
    }
    const { readiness, dma, car } = result;
    const { quality, publication, context, evaluationSession } = readiness;
    if (
      !dma ||
      !car ||
      dma.availability !== 'AVAILABLE' ||
      car.availability !== 'AVAILABLE' ||
      dma.evaluationSession !== evaluationSession ||
      car.evaluationSession !== evaluationSession ||
      !sameIndicatorLineage(context, dma.context) ||
      !sameIndicatorLineage(context, car.context) ||
      !readiness.independentlyVerified ||
      !readiness.priceProvenanceVerified ||
      !car.context.priceProvenanceVerified ||
      !readiness.completedThroughSession ||
      readiness.completedThroughSession < evaluationSession ||
      !quality.valid ||
      !quality.complete ||
      quality.missingSessionCount !== 0 ||
      quality.freshness !== 'FRESH' ||
      quality.expectedSession !== evaluationSession ||
      quality.latestSession !== evaluationSession ||
      quality.calendarVersion !== context.calendarVersion ||
      context.priceBasis !== 'ADJUSTED' ||
      !context.adjustmentVersion ||
      !context.referenceVersion ||
      !context.calendarVersion ||
      !context.calendarSource ||
      !publication.verified ||
      publication.datasetRevision !== context.datasetRevision ||
      publication.contentHash !== context.contentHash ||
      publication.asOfSession !== evaluationSession ||
      publication.derivedStatus !== 'READY'
    )
      issue();
    const negativeReasons: z.infer<typeof eligibilityReasonSchema>[] = [];
    if (dma && dma.classification !== 'BULL') negativeReasons.push('DMA_NOT_BULL');
    if (car && car.classification !== 'BUY_AVERAGE_OUT') negativeReasons.push('CAR_NOT_CONFIRMED');
    if (
      result.status === 'ELIGIBLE'
        ? result.reasons.length !== 0 || negativeReasons.length !== 0
        : negativeReasons.length === 0 ||
          result.reasons.length !== negativeReasons.length ||
          negativeReasons.some((reason) => !result.reasons.includes(reason))
    )
      issue();
  });
export type EligibilityInput = z.infer<typeof eligibilityInputSchema>;
export type EligibilityReadiness = z.infer<typeof eligibilityReadinessSchema>;
export type EligibilityResult = z.infer<typeof eligibilityResultSchema>;
export type EligibilityReason = z.infer<typeof eligibilityReasonSchema>;
