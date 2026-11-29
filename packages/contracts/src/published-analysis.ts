import { z } from 'zod';
import {
  dailyOhlcvSchema,
  stockRecordSchema,
  datasetPublicationSchema,
  marketObjectIdSchema,
  marketHashSchema,
  marketTimestampSchema,
  sessionDateSchema,
  sourceProvenanceSchema,
} from './market-data.js';
import { dmaInputSchema, dmaResultSchema } from './indicators.js';
import { carResultSchema } from './car.js';
import { eligibilityResultSchema, sameIndicatorLineage } from './eligibility.js';
import { GENERATION_LIMITS } from './market-generations.js';

/** Supplied by a server-owned evidence provider, never inferred from prices or wall-clock defaults. */
export const analysisTimeContextSchema = z
  .object({
    asOf: marketTimestampSchema,
    expectedCompletedSession: sessionDateSchema.nullable(),
    completionEvidenceId: z.string().trim().min(1).max(120).nullable(),
    approvedReferenceBundleHash: marketHashSchema.nullable(),
  })
  .strict();
const calendar = dmaInputSchema.shape.calendar.shape;
export const publishedAnalysisBundleSchema = z
  .object({
    schemaVersion: z.literal('published-analysis-v1'),
    stock: stockRecordSchema
      .omit({ publication: true })
      .extend({ stockId: marketObjectIdSchema })
      .strict(),
    publication: datasetPublicationSchema,
    datasetRevision: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
    contentHash: marketHashSchema,
    rows: z.array(dailyOhlcvSchema).min(1).max(GENERATION_LIMITS.rows),
    references: z
      .object({
        stockApproved: z.boolean(),
        bundleMatched: z.boolean(),
        sourcePolicyApproved: z.boolean(),
        referenceVersion: marketHashSchema.nullable(),
        approvalHash: marketHashSchema,
        dataHash: marketHashSchema,
        calendar: z
          .object({
            source: z.string().min(1).max(500),
            version: z.string().min(1).max(120),
            from: sessionDateSchema,
            to: sessionDateSchema,
            days: calendar.days,
          })
          .strict()
          .nullable(),
      })
      .strict(),
    sources: z
      .array(
        z
          .object({
            batchId: marketObjectIdSchema,
            sha256: marketHashSchema,
            normalizedHash: marketHashSchema,
            source: sourceProvenanceSchema,
          })
          .strict(),
      )
      .max(GENERATION_LIMITS.rows),
    missingSourceBatchIds: z.array(marketObjectIdSchema).max(GENERATION_LIMITS.rows),
    time: analysisTimeContextSchema,
    provenanceAttestation: z.literal('UNATTESTED'),
    actionable: z.literal(false),
  })
  .strict()
  .superRefine((bundle, ctx) => {
    if (
      bundle.datasetRevision !== bundle.publication.publishedRevision ||
      bundle.contentHash !== bundle.publication.sourceRevisionKey ||
      bundle.rows.at(-1)?.sessionDate !== bundle.publication.asOfSession
    )
      ctx.addIssue({ code: 'custom', message: 'Publication identity is inconsistent.' });
    if (
      bundle.rows.some(
        (row, i) =>
          row.stockId !== bundle.stock.stockId ||
          row.datasetRevision !== bundle.datasetRevision ||
          (i > 0 && row.sessionDate <= bundle.rows[i - 1]!.sessionDate),
      )
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Rows must be unique, ordered and from the pinned stock/generation.',
      });
    if (
      bundle.references.bundleMatched !== (bundle.references.referenceVersion !== null) ||
      (bundle.references.referenceVersion !== null &&
        bundle.references.referenceVersion !== bundle.time.approvedReferenceBundleHash)
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Reference identity must match the supplied trusted binding.',
      });
    const receipts = new Set(bundle.sources.map((source) => source.batchId));
    const missing = new Set(bundle.missingSourceBatchIds);
    const used = new Set(bundle.rows.map((row) => row.sourceImportBatchId));
    if (
      receipts.size !== bundle.sources.length ||
      missing.size !== bundle.missingSourceBatchIds.length ||
      [...receipts].some((id) => !used.has(id) || missing.has(id)) ||
      [...missing].some((id) => !used.has(id)) ||
      [...used].some((id) => !receipts.has(id) && !missing.has(id))
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Source receipts must account for every originating batch.',
      });
  });
export const analysisLoadFailureCodeSchema = z.enum([
  'INVALID_REQUEST',
  'STORAGE_UNVERIFIED',
  'STOCK_NOT_FOUND',
  'NO_PUBLISHED_DATA',
  'PUBLICATION_INCONSISTENT',
  'REFERENCE_DATA_INVALID',
  'READ_FAILED',
]);
export const publishedAnalysisLoadResultSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('LOADED'), bundle: publishedAnalysisBundleSchema }).strict(),
  z
    .object({
      kind: z.literal('LOAD_FAILURE'),
      code: analysisLoadFailureCodeSchema,
      actionable: z.literal(false),
    })
    .strict(),
]);
export const analysisReasonSchema = z.enum([
  'INVALID_ANALYSIS_INPUT',
  'CONTEXT_MISMATCH',
  'EVALUATION_UNVERIFIED',
  'COMPLETION_UNVERIFIED',
  'COMPLETION_CONFLICT',
  'FRESHNESS_UNKNOWN',
  'STALE_DATA',
  'FUTURE_DATA',
  'REFERENCE_UNVERIFIED',
  'CALENDAR_UNVERIFIED',
  'CALENDAR_INCOMPLETE',
  'SOURCE_POLICY_UNAPPROVED',
  'PROVENANCE_UNATTESTED',
  'SOURCE_METADATA_MISSING',
  'UNSUPPORTED_PRICE_BASIS',
  'ADJUSTMENT_VERSION_CONFLICT',
  'INSUFFICIENT_HISTORY',
  'MISSING_SESSIONS',
  'DERIVED_PROCESSING_DEFERRED',
]);
const lineageSchema = z
  .object({
    stockId: marketObjectIdSchema,
    datasetRevision: z.number().int().min(1),
    contentHash: marketHashSchema,
    asOfSession: sessionDateSchema,
    referenceVersion: marketHashSchema.nullable(),
  })
  .strict();
export const publishedAnalysisResultSchema = z.discriminatedUnion('kind', [
  z
    .object({
      kind: z.literal('ANALYSIS_UNAVAILABLE'),
      actionable: z.literal(false),
      lineage: lineageSchema.nullable(),
      reasons: z.array(analysisReasonSchema).min(1).max(24),
    })
    .strict(),
  z
    .object({
      kind: z.literal('DIAGNOSTIC'),
      actionable: z.literal(false),
      derivedStatus: z.literal('DEFERRED'),
      lineage: lineageSchema,
      time: analysisTimeContextSchema,
      dma: dmaResultSchema,
      car: carResultSchema,
      eligibility: eligibilityResultSchema,
      reasons: z.array(analysisReasonSchema).min(1).max(24),
    })
    .strict()
    .superRefine((result, ctx) => {
      if (
        result.eligibility.status !== 'UNAVAILABLE' ||
        result.eligibility.eligible ||
        result.car.context.priceProvenanceVerified ||
        result.eligibility.readiness.priceProvenanceVerified ||
        result.eligibility.readiness.publication.derivedStatus !== 'DEFERRED'
      )
        ctx.addIssue({
          code: 'custom',
          message: 'Published diagnostics cannot manufacture actionable readiness.',
        });
      if (
        !result.reasons.includes('PROVENANCE_UNATTESTED') ||
        !result.reasons.includes('DERIVED_PROCESSING_DEFERRED') ||
        result.time.expectedCompletedSession !== result.dma.evaluationSession ||
        result.time.expectedCompletedSession !== result.car.evaluationSession ||
        result.time.expectedCompletedSession !== result.eligibility.evaluationSession ||
        !sameIndicatorLineage(result.dma.context, result.car.context) ||
        !sameIndicatorLineage(result.dma.context, result.eligibility.context)
      )
        ctx.addIssue({
          code: 'custom',
          message: 'Diagnostic versions, evaluation and evidence must remain coherent.',
        });
      for (const indicator of [result.dma, result.car, result.eligibility])
        if (
          indicator.context.stock.stockId !== result.lineage.stockId ||
          indicator.context.datasetRevision !== result.lineage.datasetRevision ||
          indicator.context.contentHash !== result.lineage.contentHash ||
          indicator.context.referenceVersion !== result.lineage.referenceVersion
        )
          ctx.addIssue({ code: 'custom', message: 'All diagnostics must retain pinned lineage.' });
    }),
]);
export type AnalysisTimeContext = z.infer<typeof analysisTimeContextSchema>;
export type PublishedAnalysisBundle = z.infer<typeof publishedAnalysisBundleSchema>;
export type PublishedAnalysisLoadResult = z.infer<typeof publishedAnalysisLoadResultSchema>;
export type PublishedAnalysisResult = z.infer<typeof publishedAnalysisResultSchema>;
export type AnalysisReason = z.infer<typeof analysisReasonSchema>;
export type AnalysisLoadFailureCode = z.infer<typeof analysisLoadFailureCodeSchema>;
export type FrozenAnalysis<T> = T extends readonly (infer U)[]
  ? readonly FrozenAnalysis<U>[]
  : T extends object
    ? { readonly [K in keyof T]: FrozenAnalysis<T[K]> }
    : T;
/** Only for parsed plain DTOs. No BSON, model instances, cycles or I/O. */
export function freezeAnalysis<T>(value: T): FrozenAnalysis<T> {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freezeAnalysis(child);
    Object.freeze(value);
  }
  return value as FrozenAnalysis<T>;
}
