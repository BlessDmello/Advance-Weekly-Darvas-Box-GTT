import { z } from 'zod';
import {
  marketHashSchema,
  marketObjectIdSchema,
  marketTimestampSchema,
  sessionDateSchema,
} from './market-data.js';
import {
  nseSecurityIdentitySchema,
  sourceArtifactSchema,
  referenceEvidenceSchema,
} from './market-references.js';

const text = (max: number) => z.string().trim().min(1).max(max);
const count = z.number().int().min(1).max(20_000);
const evidence = z.array(referenceEvidenceSchema).min(1).max(20);
export const marketEvidenceContentSchema = z
  .object({
    schemaVersion: z.literal('market-provenance-v1'),
    stockId: marketObjectIdSchema,
    security: nseSecurityIdentitySchema,
    generation: z
      .object({
        revision: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
        contentHash: marketHashSchema,
        from: sessionDateSchema,
        to: sessionDateSchema,
        rowCount: count,
      })
      .strict(),
    sources: z
      .array(
        z
          .object({
            batchId: marketObjectIdSchema,
            originalArtifactId: referenceEvidenceSchema.shape.artifactId,
            sha256: marketHashSchema,
            normalizedHash: marketHashSchema,
            provider: text(120),
            reference: text(500),
            rowCount: count,
            sessionsHash: marketHashSchema,
          })
          .strict(),
      )
      .min(1)
      .max(512),
    adjustment: z
      .object({
        basis: z.literal('ADJUSTED'),
        version: text(120),
        effectiveFrom: sessionDateSchema,
        effectiveTo: sessionDateSchema,
        methodology: evidence,
      })
      .strict(),
    artifacts: z.array(sourceArtifactSchema).min(1).max(50),
    identityEvidence: evidence,
    usageEvidence: evidence,
    references: z
      .object({
        bundleHash: marketHashSchema,
        stockFingerprint: marketHashSchema,
        calendarSource: text(500),
        calendarVersion: text(120),
        calendarFrom: sessionDateSchema,
        calendarTo: sessionDateSchema,
        calendarFingerprint: marketHashSchema,
        policyHash: marketHashSchema,
        dataHash: marketHashSchema,
      })
      .strict(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (
      value.generation.from > value.generation.to ||
      value.adjustment.effectiveFrom > value.generation.from ||
      value.adjustment.effectiveTo < value.generation.to ||
      value.references.calendarFrom > value.generation.from ||
      value.references.calendarTo < value.generation.to
    )
      issue('Evidence must cover the entire published generation.');
    if (
      new Set(value.sources.map((s) => s.batchId)).size !== value.sources.length ||
      value.sources.reduce((sum, s) => sum + s.rowCount, 0) !== value.generation.rowCount
    )
      issue('Unique contributing batches must account for every generation row.');
    if (value.sources.some((s, i) => i > 0 && s.batchId <= value.sources[i - 1]!.batchId))
      issue('Contributing batches must be in canonical ID order.');
    const ids = new Set(value.artifacts.map((a) => a.artifactId));
    if (
      ids.size !== value.artifacts.length ||
      [...value.identityEvidence, ...value.usageEvidence, ...value.adjustment.methodology].some(
        (e) => !ids.has(e.artifactId),
      )
    )
      issue('Evidence must resolve to unique preserved source artifacts.');
    if (
      value.sources.some(
        (source) =>
          !value.artifacts.some(
            (artifact) =>
              artifact.artifactId === source.originalArtifactId &&
              artifact.sha256 === source.sha256 &&
              ['CSV', 'XLSX'].includes(artifact.mediaType),
          ),
      )
    )
      issue('Every batch must bind an original CSV/XLSX artifact with its matching byte hash.');
  });
/** Shape only: approval requires independent bytes/reviewer checks at the server boundary. */
export const marketEvidencePackageSchema = z
  .object({ content: marketEvidenceContentSchema, packageHash: marketHashSchema })
  .strict();
export type MarketEvidencePackage = z.infer<typeof marketEvidencePackageSchema>;
export const marketApprovalActionSchema = z.enum(['PROPOSE', 'APPROVE', 'REVOKE']);
export const marketApprovalPolicySchema = z
  .object({
    version: text(120),
    authorizedBy: text(120),
    reason: text(1000),
    effectiveAt: marketTimestampSchema,
    expiresAt: marketTimestampSchema,
    grants: z
      .array(
        z
          .object({
            userId: marketObjectIdSchema,
            packageHashes: z.array(marketHashSchema).min(1).max(100),
            actions: z.array(marketApprovalActionSchema).min(1).max(3),
            singleOwnerException: z
              .object({ authorizationId: text(120), reason: text(1000) })
              .strict()
              .nullable(),
          })
          .strict(),
      )
      .max(20),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (
      Date.parse(p.effectiveAt) >= Date.parse(p.expiresAt) ||
      new Set(p.grants.map((g) => g.userId)).size !== p.grants.length ||
      p.grants.some(
        (g) =>
          new Set(g.actions).size !== g.actions.length ||
          new Set(g.packageHashes).size !== g.packageHashes.length,
      )
    )
      ctx.addIssue({ code: 'custom', message: 'Policy interval and grants must be unambiguous.' });
  });
export type MarketApprovalPolicy = z.infer<typeof marketApprovalPolicySchema>;
export const marketProposalRequestSchema = z
  .object({ evidence: marketEvidencePackageSchema, idempotencyKey: z.uuid(), reason: text(1000) })
  .strict();
export const marketDecisionRequestSchema = z
  .object({
    packageHash: marketHashSchema,
    action: z.enum(['APPROVE', 'REVOKE']),
    expectedHeadId: z.uuid().nullable(),
    idempotencyKey: z.uuid(),
    reason: text(1000),
  })
  .strict();
export const marketApprovalReceiptSchema = z
  .object({
    eventId: z.uuid(),
    packageHash: marketHashSchema.nullable(),
    outcome: z.enum(['PROPOSED', 'APPROVED', 'SUPERSEDED', 'REVOKED', 'POLICY_CHANGED']),
    occurredAt: marketTimestampSchema,
  })
  .strict();
export type MarketApprovalReceipt = z.infer<typeof marketApprovalReceiptSchema>;
export const storedMarketEvidenceSchema = marketEvidencePackageSchema
  .extend({ proposedBy: marketObjectIdSchema, proposedAt: marketTimestampSchema })
  .strict();
export const marketApprovalEventSchema = marketApprovalReceiptSchema
  .extend({
    policySnapshot: marketApprovalPolicySchema.nullable(),
    actorKey: text(160),
    actorUserId: marketObjectIdSchema.nullable(),
    stockId: marketObjectIdSchema.nullable(),
    idempotencyKey: z.uuid(),
    requestHash: marketHashSchema,
    previousEventId: z.uuid().nullable(),
    previousPackageHash: marketHashSchema.nullable(),
    policyHash: marketHashSchema,
    reason: text(1000),
    singleOwnerException: z
      .object({ authorizationId: text(120), reason: text(1000) })
      .strict()
      .nullable(),
  })
  .strict();
export const marketTrustControlSchema = z
  .object({
    controlId: text(120),
    stockId: marketObjectIdSchema.nullable(),
    fence: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    headEventId: z.uuid().nullable(),
    activePackageHash: marketHashSchema.nullable(),
    policy: marketApprovalPolicySchema.nullable(),
    policyHash: marketHashSchema.nullable(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (
      v.controlId === 'authority-v1'
        ? v.stockId !== null ||
          v.activePackageHash !== null ||
          (v.policy === null) !== (v.policyHash === null)
        : v.controlId !== v.stockId || v.policy !== null || v.policyHash !== null
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Authority and stock controls have distinct scopes.',
      });
  });
export const marketAuthorityReceiptSchema = z
  .object({
    stockId: marketObjectIdSchema,
    packageHash: marketHashSchema,
    headEventId: z.uuid(),
    stockFence: z.number().int().nonnegative(),
    authorityFence: z.number().int().nonnegative(),
    datasetRevision: z.number().int().positive(),
    contentHash: marketHashSchema,
    derivedStatus: z.literal('DEFERRED'),
    actionable: z.literal(false),
  })
  .strict();
export type MarketAuthorityReceipt = z.infer<typeof marketAuthorityReceiptSchema>;
