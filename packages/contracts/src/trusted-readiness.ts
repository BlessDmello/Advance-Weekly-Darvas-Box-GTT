import { z } from 'zod';
import { marketHashSchema, marketTimestampSchema, sessionDateSchema } from './market-data.js';
import { nseSecurityIdentitySchema, sourceArtifactSchema } from './market-references.js';
import { marketAuthorityReceiptSchema, marketEvidencePackageSchema } from './market-governance.js';
import { publishedAnalysisBundleSchema } from './published-analysis.js';
import { dmaResultSchema } from './indicators.js';
import { carResultSchema } from './car.js';
import { indicatorLineageSchema } from './eligibility.js';

const version = z.string().trim().min(1).max(120);
/** An evidence DTO is not an authenticated provider. Only server composition supplies providers. */
export const nseCompletionEvidenceSchema = z
  .object({
    schemaVersion: z.literal('nse-completion-v1'),
    evidenceId: version,
    revision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    issuerId: version,
    authorityVersion: version,
    stockId: marketAuthorityReceiptSchema.shape.stockId,
    security: nseSecurityIdentitySchema,
    evaluationSession: sessionDateSchema,
    asOf: marketTimestampSchema,
    validUntil: marketTimestampSchema,
    referenceBundleHash: marketHashSchema,
    calendarSource: version,
    calendarVersion: version,
    calendarFingerprint: marketHashSchema,
    coverageThrough: sessionDateSchema,
    schedule: z
      .object({
        policyVersion: version,
        effectiveFrom: sessionDateSchema,
        effectiveTo: sessionDateSchema,
        sessionType: z.enum(['REGULAR', 'SPECIAL', 'MUHURAT']),
        casRegime: z.enum(['NONE', 'NSE_CAS_PHASE1', 'NSE_CAS_2026_12_07']),
        applicabilityArtifactId: version,
        scheduleArtifactId: version,
        continuousCloseAt: marketTimestampSchema,
        auctionCompletedAt: marketTimestampSchema.nullable(),
        dailyBarCompletedAt: marketTimestampSchema,
        dailyBarConvention: version,
      })
      .strict(),
    eod: z
      .object({
        session: sessionDateSchema,
        reportId: version,
        sha256: marketHashSchema,
        availableAt: marketTimestampSchema,
        state: z.literal('FINAL'),
        artifactId: version,
        reportVersion: version,
      })
      .strict(),
    artifacts: z.array(sourceArtifactSchema).min(1).max(20),
  })
  .strict()
  .superRefine((v, ctx) => {
    const error = (message: string) => ctx.addIssue({ code: 'custom', message });
    const s = v.schedule,
      ids = new Set(v.artifacts.map((a) => a.artifactId));
    if (
      ids.size !== v.artifacts.length ||
      ![s.applicabilityArtifactId, s.scheduleArtifactId, v.eod.artifactId].every((id) =>
        ids.has(id),
      )
    )
      error('Completion claims require unique, preserved governing evidence.');
    if (
      !v.artifacts.some(
        (a) =>
          a.artifactId === v.eod.artifactId &&
          a.sha256 === v.eod.sha256 &&
          a.source.publisher === 'NSE',
      )
    )
      error('The final EOD report must bind the preserved NSE artifact hash.');
    if (
      v.eod.session !== v.evaluationSession ||
      s.effectiveFrom > v.evaluationSession ||
      s.effectiveTo < v.evaluationSession
    )
      error('Completion and timing policy must cover the evaluation session.');
    if ((s.casRegime === 'NONE') !== (s.auctionCompletedAt === null))
      error('CAS applicability and auction completion conflict.');
    if (
      s.casRegime === 'NSE_CAS_2026_12_07' &&
      (v.evaluationSession < '2026-12-07' || s.effectiveFrom < '2026-12-07')
    )
      error('December 2026 CAS rules cannot be backdated.');
    if (
      Date.parse(s.continuousCloseAt) > Date.parse(s.auctionCompletedAt ?? s.dailyBarCompletedAt) ||
      Date.parse(s.auctionCompletedAt ?? s.continuousCloseAt) > Date.parse(s.dailyBarCompletedAt) ||
      Date.parse(s.dailyBarCompletedAt) > Date.parse(v.eod.availableAt) ||
      Date.parse(v.eod.availableAt) > Date.parse(v.asOf) ||
      v.artifacts.some((a) => Date.parse(a.source.acquiredAt) > Date.parse(v.asOf))
    )
      error('Session, final report and evidence availability must precede assessment.');
  });
export type NseCompletionEvidence = z.infer<typeof nseCompletionEvidenceSchema>;
export const readinessReasonSchema = z.enum([
  'SCREENING_DISABLED',
  'TRUSTED_CONTEXT_UNAVAILABLE',
  'COMPLETION_PROVIDER_UNAVAILABLE',
  'EOD_EVIDENCE_MISSING',
  'COMPLETION_EVIDENCE_INVALID',
  'COMPLETION_AUTHORITY_CHANGED',
  'COMPLETION_OUTDATED',
  'COMPLETION_EXPIRED',
  'COMPLETION_CONTEXT_MISMATCH',
  'CAS_POLICY_MISMATCH',
  'APPROVAL_MISSING',
  'APPROVAL_REVOKED',
  'APPROVAL_SUPERSEDED',
  'APPROVAL_NOT_EFFECTIVE',
  'AUTHORITY_UNKNOWN',
  'AUTHORITY_CHANGED',
  'GENERATION_MISMATCH',
  'SOURCE_BINDING_CHANGED',
  'REFERENCE_MISMATCH',
  'CALENDAR_COVERAGE_UNKNOWN',
  'CALENDAR_INVALID',
  'EVALUATION_UNVERIFIED',
  'UNSUPPORTED_PRICE_BASIS',
  'ADJUSTMENT_VERSION_MISMATCH',
  'POLICY_VERSION_UNSUPPORTED',
  'STALE_DATA',
  'FUTURE_DATA',
  'FRESHNESS_UNKNOWN',
  'MISSING_EXPECTED_SESSIONS',
  'INSUFFICIENT_HISTORY',
  'DMA_UNAVAILABLE',
  'CAR_UNAVAILABLE',
  'ANCHOR_TIE_UNRESOLVED',
  'STORAGE_UNVERIFIED',
  'READ_FAILED',
  'NO_PUBLISHED_DATA',
  'INVALID_REQUEST',
]);
export type ReadinessReason = z.infer<typeof readinessReasonSchema>;
export const trustedReadinessSnapshotSchema = z
  .object({
    bundle: publishedAnalysisBundleSchema,
    authority: marketAuthorityReceiptSchema.nullable(),
    approval: marketEvidencePackageSchema.nullable(),
    approvalAt: marketTimestampSchema.nullable(),
    authorityReason: readinessReasonSchema.nullable(),
  })
  .strict();
export type TrustedReadinessSnapshot = z.infer<typeof trustedReadinessSnapshotSchema>;
export const readinessPolicyVersionsSchema = z
  .object({ dma: version, car: version, eligibility: version })
  .strict();
export const readinessEvaluationSchema = z
  .object({
    schemaVersion: z.literal('readiness-evaluation-v1'),
    outcome: z.enum(['PREREQUISITES_SATISFIED', 'INSUFFICIENT_DATA', 'UNAVAILABLE']),
    asOf: marketTimestampSchema,
    evaluationSession: sessionDateSchema.nullable(),
    lineage: indicatorLineageSchema.nullable(),
    reasons: z.array(readinessReasonSchema).max(40),
    missingSessions: z.array(sessionDateSchema).max(20_000),
    dma: dmaResultSchema.nullable(),
    car: carResultSchema.nullable(),
    actionable: z.literal(false),
    publicationDerivedStatus: z.literal('DEFERRED'),
  })
  .strict()
  .superRefine((r, ctx) => {
    if (
      r.outcome === 'PREREQUISITES_SATISFIED' &&
      (r.reasons.length ||
        !r.lineage ||
        !r.evaluationSession ||
        r.dma?.availability !== 'AVAILABLE' ||
        r.car?.availability !== 'AVAILABLE')
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Prerequisites require complete calculations, not positive classifications.',
      });
    if (r.outcome !== 'PREREQUISITES_SATISFIED' && !r.reasons.length)
      ctx.addIssue({ code: 'custom', message: 'Unavailable evaluations retain reasons.' });
  });
export type ReadinessEvaluation = z.infer<typeof readinessEvaluationSchema>;
export const screeningAssessmentStateSchema = z.enum(['READY', 'INSUFFICIENT_DATA', 'UNAVAILABLE']);
export const screeningAssessmentReceiptSchema = z
  .object({
    authority: marketAuthorityReceiptSchema,
    asOf: marketTimestampSchema,
    contextHash: marketHashSchema,
    completionHash: marketHashSchema,
    completionId: version,
    completionRevision: z.number().int().positive(),
    policyVersions: readinessPolicyVersionsSchema,
  })
  .strict();
export type ScreeningAssessmentReceipt = z.infer<typeof screeningAssessmentReceiptSchema>;
/** No production READY or ELIGIBLE variant exists in this phase. */
export const screeningAssessmentSchema = z
  .object({
    schemaVersion: z.literal('screening-assessment-v1'),
    status: z.enum(['INSUFFICIENT_DATA', 'UNAVAILABLE']),
    reasons: z.array(readinessReasonSchema).min(1).max(40),
    evaluation: readinessEvaluationSchema.nullable(),
    receipt: screeningAssessmentReceiptSchema.nullable(),
    screeningEnabled: z.literal(false),
    actionable: z.literal(false),
    publicationDerivedStatus: z.literal('DEFERRED'),
  })
  .strict();
export type ScreeningAssessment = z.infer<typeof screeningAssessmentSchema>;
