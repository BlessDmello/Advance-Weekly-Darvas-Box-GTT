import { z } from 'zod';
import { marketObjectIdSchema, marketTimestampSchema, priceTextSchema } from './market-data.js';
import { exactDecimalTextSchema } from './indicators.js';
import {
  positionIdentitySchema,
  positionBasisSchema,
  positionExactAmountSchema,
  positionStateSchema,
} from './positions.js';

export const CAPITAL_POLICY_VERSION = 'capital-net-third-paise-half-up-v1' as const;
export const CAPITAL_EVENT_LIMIT = 128;
export const CAPITAL_PAYLOAD_LIMIT = 4_194_304;
const label = z.string().trim().min(1).max(120);
const eventId = z.string().min(1).max(800);
const count = z.number().int().nonnegative().max(CAPITAL_EVENT_LIMIT);
export const capitalPaiseSchema = z
  .string()
  .max(40)
  .regex(/^(?:0|[1-9]\d*)$/);
export const positiveCapitalPaiseSchema = capitalPaiseSchema.refine(
  (v) => v !== '0',
  'Initial allocation must be positive.',
);
const positivePaise = positiveCapitalPaiseSchema;
export const capitalChargeAmountSchema = exactDecimalTextSchema.refine(
  (v) => !v.startsWith('-'),
  'Charges must be nonnegative.',
);
export const capitalIdentitySchema = positionIdentitySchema.omit({ positionId: true });
export const actualChargeRecordSchema = z
  .object({
    policyVersion: z.literal(CAPITAL_POLICY_VERSION),
    identity: capitalIdentitySchema,
    positionId: marketObjectIdSchema,
    executionId: eventId,
    executionEvidenceId: label,
    amount: capitalChargeAmountSchema.nullable(),
    completeness: z.enum(['INCOMPLETE', 'FINAL']),
    evidenceId: label.nullable(),
    revision: z.number().int().positive().max(CAPITAL_EVENT_LIMIT),
    recordedAt: marketTimestampSchema,
    correctionReason: z.string().trim().min(1).max(500).nullable(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.completeness === 'FINAL' && (v.amount === null || v.evidenceId === null))
      ctx.addIssue({
        code: 'custom',
        message: 'Final charges need an actual amount and evidence.',
      });
    if (v.revision > 1 !== (v.correctionReason !== null))
      ctx.addIssue({ code: 'custom', message: 'Charge corrections require a reason.' });
  });
export const capitalChargeBindingSchema = z
  .object({ executionId: eventId, revision: count.refine((n) => n > 0) })
  .strict();
export const capitalAccountingLineageSchema = z
  .object({
    policyVersion: z.literal(CAPITAL_POLICY_VERSION),
    identity: positionIdentitySchema,
    basis: positionBasisSchema,
    positionRevision: z.number().int().positive().max(256),
    closureEventId: eventId,
    closedAt: marketTimestampSchema,
    chargeBindings: z.array(capitalChargeBindingSchema).min(2).max(256),
  })
  .strict();
export const closedSequenceAccountingSchema = z
  .object({
    lineage: capitalAccountingLineageSchema,
    purchaseNotional: positionExactAmountSchema,
    saleProceeds: positionExactAmountSchema,
    buyCharges: positionExactAmountSchema,
    sellCharges: positionExactAmountSchema,
    grossGain: positionExactAmountSchema,
    netRealizedGain: positionExactAmountSchema,
    exactIncrement: positionExactAmountSchema,
    postedIncrementPaise: capitalPaiseSchema,
    roundingDifference: positionExactAmountSchema,
    gainClassification: z.enum(['POSITIVE', 'ZERO', 'NEGATIVE']),
  })
  .strict();
export const capitalOutcomeSchema = z
  .object({
    id: eventId,
    accounting: closedSequenceAccountingSchema,
    chargeRecords: z.array(actualChargeRecordSchema).min(2).max(256),
    sourceAllocationRevision: count,
    previousTargetPaise: capitalPaiseSchema,
    newTargetPaise: capitalPaiseSchema,
    appliedAt: marketTimestampSchema,
  })
  .strict();
export const capitalPhaseSchema = z.enum([
  'UNINITIALIZED',
  'ALLOCATION_INITIALIZED',
  'SEQUENCE_OPEN',
  'CLOSED_AWAITING_CHARGES',
  'READY_TO_FINALIZE',
  'CAPITAL_OUTCOME_APPLIED',
  'NEXT_SEQUENCE_AVAILABLE',
]);
const common = {
  policyVersion: z.literal(CAPITAL_POLICY_VERSION),
  commandId: z.uuid(),
  identity: capitalIdentitySchema,
  basis: positionBasisSchema,
  expectedRevision: count,
  recordedAt: marketTimestampSchema,
};
export const capitalCommandSchema = z.discriminatedUnion('type', [
  z
    .object({
      ...common,
      type: z.literal('INITIALIZE_ALLOCATION'),
      initialTargetPaise: positivePaise,
    })
    .strict(),
  z.object({ ...common, type: z.literal('SYNC_POSITION'), position: positionStateSchema }).strict(),
  z
    .object({ ...common, type: z.literal('RECORD_CHARGES'), record: actualChargeRecordSchema })
    .strict(),
  z
    .object({
      ...common,
      type: z.literal('APPLY_OUTCOME'),
      positionId: marketObjectIdSchema,
      expectedPositionRevision: z.number().int().positive().max(256),
      chargeBindings: z.array(capitalChargeBindingSchema).min(2).max(256),
    })
    .strict(),
  z.object({ ...common, type: z.literal('ADVANCE_SEQUENCE') }).strict(),
]);
export const capitalSnapshotSchema = z
  .object({
    policyVersion: z.literal(CAPITAL_POLICY_VERSION),
    identity: capitalIdentitySchema,
    basis: positionBasisSchema,
    revision: count,
    phase: capitalPhaseSchema,
    initialTargetPaise: capitalPaiseSchema.nullable(),
    currentTargetPaise: capitalPaiseSchema.nullable(),
    position: positionStateSchema.nullable(),
    chargeRecords: z.array(actualChargeRecordSchema).max(256),
    outcomes: z.array(capitalOutcomeSchema).max(CAPITAL_EVENT_LIMIT),
    lastRecordedAt: marketTimestampSchema.nullable(),
  })
  .strict();
export const capitalEventSchema = z
  .object({
    id: eventId,
    allocationRevision: count.refine((n) => n > 0),
    command: capitalCommandSchema,
    outcomeId: eventId.nullable(),
  })
  .strict();
export const capitalStateSchema = capitalSnapshotSchema
  .extend({ events: z.array(capitalEventSchema).max(CAPITAL_EVENT_LIMIT) })
  .strict();
export const createCapitalInputSchema = capitalSnapshotSchema.pick({ identity: true, basis: true });
export const reduceCapitalInputSchema = z
  .object({ state: capitalStateSchema, command: capitalCommandSchema })
  .strict();
export const capitalReasonSchema = z.enum([
  'IDENTITY_MISMATCH',
  'BASIS_MISMATCH',
  'COMMAND_ID_CONFLICT',
  'STALE_ALLOCATION_REVISION',
  'RECORDED_TIME_OUT_OF_ORDER',
  'ALREADY_INITIALIZED',
  'ALLOCATION_UNINITIALIZED',
  'PREVIOUS_ACCOUNTING_INCOMPLETE',
  'POSITION_NOT_STARTED',
  'POSITION_ALREADY_CURRENT',
  'POSITION_HISTORY_CONFLICT',
  'POSITION_REVISION_CONFLICT',
  'POSITION_NOT_CLOSED',
  'POSITION_TIME_CONFLICT',
  'CHARGE_EXECUTION_MISMATCH',
  'CHARGE_REVISION_CONFLICT',
  'CHARGE_TIME_CONFLICT',
  'MISSING_ACTUAL_CHARGES',
  'INCOMPLETE_ACTUAL_CHARGES',
  'CHARGE_BINDING_CONFLICT',
  'SEQUENCE_ALREADY_APPLIED',
  'RECONCILIATION_REQUIRED',
  'OUTCOME_NOT_APPLIED',
  'EVENT_CAPACITY_EXCEEDED',
  'ALLOCATION_LIMIT',
  'QUANTITY_LIMIT',
  'EXECUTION_ALREADY_ACCOUNTED',
]);
export const capitalTransitionSchema = z
  .object({
    status: z.enum(['APPLIED', 'DUPLICATE', 'REJECTED']),
    state: capitalStateSchema,
    proposedEvents: z.array(capitalEventSchema).max(1),
    reasons: z.array(capitalReasonSchema).max(30),
    actionable: z.literal(false),
    warnings: z.array(z.literal('OVER_ALLOCATED')).max(1),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (
      (v.status === 'APPLIED') !== (v.proposedEvents.length === 1) ||
      (v.status === 'REJECTED') !== v.reasons.length > 0 ||
      (v.status === 'APPLIED' && v.proposedEvents[0]!.allocationRevision !== v.state.revision)
    )
      ctx.addIssue({ code: 'custom', message: 'Capital transition and history disagree.' });
  });
export const closedSequenceAssessmentSchema = z
  .object({
    status: z.enum(['AVAILABLE', 'UNAVAILABLE']),
    accounting: closedSequenceAccountingSchema.nullable(),
    reasons: z.array(capitalReasonSchema).max(30),
    actionable: z.literal(false),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (
      (v.status === 'AVAILABLE') !== (v.accounting !== null) ||
      (v.status === 'UNAVAILABLE') !== v.reasons.length > 0
    )
      ctx.addIssue({ code: 'custom', message: 'Accounting availability is inconsistent.' });
  });
export const capitalQuantityInputSchema = z
  .object({
    state: capitalStateSchema,
    proposedPrice: priceTextSchema,
    estimatedOrderCharges: capitalChargeAmountSchema,
  })
  .strict();
export const capitalQuantityAssessmentSchema = z
  .object({
    status: z.enum(['AVAILABLE', 'UNAVAILABLE']),
    policyVersion: z.literal(CAPITAL_POLICY_VERSION),
    identity: capitalIdentitySchema,
    allocationRevision: count,
    positionRevision: z.number().int().nonnegative().max(256).nullable(),
    proposedPrice: priceTextSchema,
    estimatedOrderCharges: capitalChargeAmountSchema,
    targetPaise: capitalPaiseSchema.nullable(),
    purchaseNotional: positionExactAmountSchema.nullable(),
    buyCharges: positionExactAmountSchema.nullable(),
    usedAllocation: positionExactAmountSchema.nullable(),
    remainingAllocation: positionExactAmountSchema.nullable(),
    suggestedQuantity: z
      .string()
      .max(30)
      .regex(/^(?:0|[1-9]\d*)$/)
      .nullable(),
    estimatedTotalCost: positionExactAmountSchema.nullable(),
    reasons: z.array(capitalReasonSchema).max(30),
    warnings: z
      .array(z.enum(['OVER_ALLOCATED', 'BUDGET_EXHAUSTED', 'ORDER_CHARGES_EXCEED_REMAINING']))
      .max(3),
    manualOverridesAllowed: z.literal(true),
    brokerageCashVerified: z.literal(false),
    actionable: z.literal(false),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (
      (v.status === 'AVAILABLE') !== (v.suggestedQuantity !== null) ||
      (v.status === 'UNAVAILABLE') !== v.reasons.length > 0 ||
      (v.status === 'AVAILABLE' &&
        [
          v.targetPaise,
          v.purchaseNotional,
          v.buyCharges,
          v.usedAllocation,
          v.remainingAllocation,
          v.estimatedTotalCost,
        ].some((x) => x === null))
    )
      ctx.addIssue({ code: 'custom', message: 'Quantity availability is inconsistent.' });
  });
export type CapitalIdentity = z.infer<typeof capitalIdentitySchema>;
export type ActualChargeRecord = z.infer<typeof actualChargeRecordSchema>;
export type CapitalCommand = z.infer<typeof capitalCommandSchema>;
export type CapitalState = z.infer<typeof capitalStateSchema>;
export type CapitalSnapshot = z.infer<typeof capitalSnapshotSchema>;
export type CapitalEvent = z.infer<typeof capitalEventSchema>;
export type CapitalReason = z.infer<typeof capitalReasonSchema>;
export type CapitalOutcome = z.infer<typeof capitalOutcomeSchema>;
export type ClosedSequenceAccounting = z.infer<typeof closedSequenceAccountingSchema>;
export type CapitalQuantityAssessment = z.infer<typeof capitalQuantityAssessmentSchema>;
