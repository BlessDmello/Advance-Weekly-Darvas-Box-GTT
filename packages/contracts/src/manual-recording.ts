import { z } from 'zod';
import { marketObjectIdSchema as id, priceTextSchema, sessionDateSchema } from './market-data.js';
import { wholeShareQuantitySchema } from './positions.js';
import { capitalChargeAmountSchema } from './capital-allocation.js';
import { portfolioRevisionSchema, portfolioExactAmountSchema } from './portfolio.js';

/** Contract/policy foundation only. No route, storage activation or declaration reducer exists. */
export const MANUAL_RECORDING_POLICY_VERSION = 'user-declared-bookkeeping-v1' as const;
const label = z.string().trim().min(1).max(120);
const reason = z.string().trim().min(1).max(500);

/** Preserve the supplied offset; normalization/recordedAt belong to a future server adapter. */
export const manualExecutionTimestampSchema = z.iso
  .datetime({ offset: true })
  .max(40)
  .refine((v) => {
    if (!sessionDateSchema.safeParse(v.slice(0, 10)).success) return false;
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(v))
      return false;
    const offset = v.match(/[+-](\d{2}):(\d{2})$/);
    return (
      Number.isFinite(Date.parse(v)) &&
      (!offset ||
        (offset[1]! < '14' && offset[2]! < '60') ||
        (offset[1] === '14' && offset[2] === '00'))
    );
  }, 'An actual timestamp with seconds and a valid explicit offset is required.');

export const manualChargeInputSchema = z.discriminatedUnion('completeness', [
  z
    .object({
      completeness: z.literal('INCOMPLETE'),
      amount: capitalChargeAmountSchema.nullable(),
      evidenceReference: label.nullable(),
    })
    .strict(),
  z
    .object({
      completeness: z.literal('FINAL'),
      amount: capitalChargeAmountSchema,
      evidenceReference: label,
    })
    .strict(),
]);
export const manualUnitDeclarationSchema = z
  .object({
    compatibility: z.enum(['DECLARED_COMPATIBLE', 'UNKNOWN']),
    explanation: reason,
  })
  .strict();
export const manualExpectedRevisionsSchema = z
  .object({
    portfolioVersion: portfolioRevisionSchema.min(1),
    streamRevision: portfolioRevisionSchema,
    financialCommandRevision: portfolioRevisionSchema,
    positionRevision: portfolioRevisionSchema,
    targetRevision: portfolioRevisionSchema,
    allocationRevision: portfolioRevisionSchema,
  })
  .strict();
export const manualExecutionInputSchema = z
  .object({
    executionRecordId: z.uuid(),
    executedAt: manualExecutionTimestampSchema,
    quantity: wholeShareQuantitySchema,
    executionPrice: priceTextSchema,
    manuallyConfirmed: z.literal(true),
    evidenceReference: label,
    brokerOrderReference: label.nullable().optional(),
    brokerExecutionReference: label.nullable().optional(),
    notes: z.string().trim().max(500).nullable().optional(),
    unitDeclaration: manualUnitDeclarationSchema,
    charges: manualChargeInputSchema,
  })
  .strict();
const common = {
  portfolioId: id,
  stockId: id,
  expectedRevisions: manualExpectedRevisionsSchema,
  execution: manualExecutionInputSchema,
};
/** UUID Idempotency-Key and strong If-Match remain separate future HTTP requirements. */
export const manualPurchaseRequestSchema = z
  .object({
    ...common,
    positionId: id.nullable(),
    triggerEventId: z.string().trim().min(1).max(800).nullable(),
  })
  .strict()
  .superRefine((v, ctx) => {
    const r = v.expectedRevisions;
    if (v.positionId === null && (r.positionRevision !== 0 || r.targetRevision !== 0))
      ctx.addIssue({
        code: 'custom',
        message: 'An initial sequence must name zero position/target revisions.',
      });
    if (v.positionId !== null && (r.positionRevision === 0 || r.targetRevision === 0))
      ctx.addIssue({
        code: 'custom',
        message: 'An additional purchase must name existing position/target revisions.',
      });
  });
/** Future declaration only: full quantity/target/chronology checks require live owned state. */
export const manualFullClosureRequestSchema = z
  .object({
    ...common,
    positionId: id,
    closureDeclaration: z.literal('ALREADY_EXECUTED_FULL_SALE'),
  })
  .strict()
  .refine(
    (v) => v.expectedRevisions.positionRevision > 0 && v.expectedRevisions.targetRevision > 0,
    'A closure must name existing position and target revisions.',
  );

/** Server-classified evidence, never a client-settable authority or independently verified fill. */
export const manualRecordingAssuranceSchema = z
  .object({
    policyVersion: z.literal(MANUAL_RECORDING_POLICY_VERSION),
    evidenceKind: z.literal('USER_DECLARED'),
    brokerVerification: z.literal('UNVERIFIED'),
    strategyCompliance: z.literal('UNASSESSED'),
    screeningReady: z.literal(false),
    actionable: z.literal(false),
  })
  .strict();
/** Assigned by the server in a later phase. Nulls mean unknown, not an invented no-action epoch. */
export const manualRecordingBasisSchema = z
  .object({
    currency: z.literal('INR'),
    executionPriceBasis: z.literal('AS_EXECUTED'),
    unitScopeId: z.uuid(),
    compatibility: z.enum(['DECLARED_COMPATIBLE', 'UNKNOWN']),
    stockReferenceVersion: label,
    independentlyVerifiedCorporateActionVersion: z.null(),
    independentlyVerifiedQuoteUnitVersion: z.null(),
    independentlyVerifiedCalendarVersion: z.null(),
  })
  .strict();
export const manualRecordingReasonSchema = z.enum([
  'EXECUTION_ORDER_UNKNOWN',
  'EXECUTION_OUT_OF_ORDER',
  'FUTURE_EXECUTION',
  'UNIT_COMPATIBILITY_UNKNOWN',
  'CORPORATE_ACTION_REVIEW_REQUIRED',
  'MARKET_COMPARISON_UNAVAILABLE',
  'MISSING_ACTUAL_CHARGES',
  'INCOMPLETE_ACTUAL_CHARGES',
  'PARTIAL_SALE_NOT_SUPPORTED',
  'SALE_BELOW_TARGET',
  'RECONCILIATION_REQUIRED',
]);
const positiveAmount = portfolioExactAmountSchema.refine(
  (v) => v.value.numerator !== '0' && !v.value.numerator.startsWith('-'),
);
export const manualBookkeepingProjectionSchema = z.discriminatedUnion('availability', [
  z
    .object({
      availability: z.literal('AVAILABLE'),
      assurance: manualRecordingAssuranceSchema,
      basis: manualRecordingBasisSchema.refine((v) => v.compatibility === 'DECLARED_COMPATIBLE'),
      openQuantity: wholeShareQuantitySchema,
      purchaseNotional: positiveAmount,
      averagePurchasePrice: positiveAmount,
      targetPrice: positiveAmount,
      positionRevision: portfolioRevisionSchema.min(1),
      targetRevision: portfolioRevisionSchema.min(1),
      marketComparison: z.literal('UNAVAILABLE'),
    })
    .strict(),
  z
    .object({
      availability: z.literal('REVIEW_REQUIRED'),
      assurance: manualRecordingAssuranceSchema,
      reasons: z.array(manualRecordingReasonSchema).min(1).max(12),
    })
    .strict(),
]);

export type ManualExecutionInput = z.infer<typeof manualExecutionInputSchema>;
export type ManualChargeInput = z.infer<typeof manualChargeInputSchema>;
export type ManualUnitDeclaration = z.infer<typeof manualUnitDeclarationSchema>;
export type ManualExpectedRevisions = z.infer<typeof manualExpectedRevisionsSchema>;
export type ManualPurchaseRequest = z.infer<typeof manualPurchaseRequestSchema>;
export type ManualFullClosureRequest = z.infer<typeof manualFullClosureRequestSchema>;
export type ManualRecordingAssurance = z.infer<typeof manualRecordingAssuranceSchema>;
export type ManualRecordingBasis = z.infer<typeof manualRecordingBasisSchema>;
export type ManualRecordingReason = z.infer<typeof manualRecordingReasonSchema>;
export type ManualBookkeepingProjection = z.infer<typeof manualBookkeepingProjectionSchema>;
