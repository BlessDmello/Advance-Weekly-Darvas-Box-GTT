import { z } from 'zod';
import {
  marketObjectIdSchema,
  marketTimestampSchema,
  priceTextSchema,
  sessionDateSchema,
  tradingSessionSchema,
} from './market-data.js';
import { exactRationalSchema, exactDecimalTextSchema } from './indicators.js';
import { indicatorLineageSchema } from './eligibility.js';

export const POSITION_POLICY_VERSION = 'position-manual-exact-v1' as const;
export const POSITION_EVENT_LIMIT = 256;
const text = z.string().trim().min(1).max(120);
export const wholeShareQuantitySchema = z
  .string()
  .max(30)
  .regex(/^[1-9]\d*$/);
const nonnegativeQuantity = z
  .string()
  .max(30)
  .regex(/^(?:0|[1-9]\d*)$/);
export const positionIdentitySchema = z
  .object({
    ownerId: marketObjectIdSchema,
    portfolioId: marketObjectIdSchema,
    positionId: marketObjectIdSchema,
    stock: indicatorLineageSchema.shape.stock,
  })
  .strict();
/** Actual executions retain their original quoted units; no corporate-action conversion occurs here. */
export const positionBasisSchema = z
  .object({
    currency: z.literal('INR'),
    executionPriceBasis: z.literal('AS_EXECUTED'),
    corporateActionVersion: text,
    quoteUnitVersion: text,
    referenceVersion: text,
    calendarSource: tradingSessionSchema.shape.calendarSource,
    calendarVersion: tradingSessionSchema.shape.calendarVersion,
  })
  .strict();
export const positionExactAmountSchema = z
  .object({
    value: exactRationalSchema,
    exactDecimal: exactDecimalTextSchema.nullable(),
  })
  .strict();
export const positionExecutionSchema = z
  .object({
    quantity: wholeShareQuantitySchema,
    price: priceTextSchema,
    executedAt: marketTimestampSchema,
    verified: z.boolean(),
    evidenceId: text,
    session: tradingSessionSchema,
    sessionOpenedAt: marketTimestampSchema,
  })
  .strict();
export const positionTargetObservationSchema = z
  .object({
    observationId: text,
    corporateActionVersion: text,
    quoteUnitVersion: text,
    high: priceTextSchema,
    context: indicatorLineageSchema,
    verified: z.boolean(),
    executionUnitsVerified: z.boolean(),
    session: tradingSessionSchema,
    sessionOpenedAt: marketTimestampSchema,
    completedAt: marketTimestampSchema,
    availableAt: marketTimestampSchema,
    touchTiming: z
      .object({
        at: marketTimestampSchema,
        verified: z.boolean(),
        evidenceId: text,
      })
      .strict()
      .nullable(),
  })
  .strict();
const common = {
  policyVersion: z.literal(POSITION_POLICY_VERSION),
  commandId: z.uuid(),
  identity: positionIdentitySchema,
  basis: positionBasisSchema,
  expectedRevision: z.number().int().nonnegative().max(POSITION_EVENT_LIMIT),
  recordedAt: marketTimestampSchema,
};
export const positionPurchaseCommandSchema = z
  .object({
    ...common,
    type: z.literal('CONFIRM_PURCHASE'),
    manuallyConfirmed: z.boolean(),
    execution: positionExecutionSchema,
  })
  .strict();
export const positionSaleCommandSchema = z
  .object({
    ...common,
    type: z.literal('CONFIRM_FULL_SALE'),
    manuallyConfirmed: z.boolean(),
    execution: positionExecutionSchema,
    targetTouchEventId: z.string().min(1).max(800).nullable(),
  })
  .strict();
export const positionObserveCommandSchema = z
  .object({
    ...common,
    type: z.literal('OBSERVE_TARGET'),
    targetRevision: z.number().int().positive().max(POSITION_EVENT_LIMIT),
    observation: positionTargetObservationSchema,
  })
  .strict();
export const positionCommandSchema = z.discriminatedUnion('type', [
  positionPurchaseCommandSchema,
  positionSaleCommandSchema,
  positionObserveCommandSchema,
]);
export const positionTargetSchema = z
  .object({
    revision: z.number().int().positive().max(POSITION_EVENT_LIMIT),
    createdPositionRevision: z.number().int().positive().max(POSITION_EVENT_LIMIT),
    effectiveAt: marketTimestampSchema,
    quantity: wholeShareQuantitySchema,
    price: positionExactAmountSchema,
  })
  .strict();
export const positionSnapshotSchema = z
  .object({
    policyVersion: z.literal(POSITION_POLICY_VERSION),
    identity: positionIdentitySchema,
    basis: positionBasisSchema,
    revision: z.number().int().nonnegative().max(POSITION_EVENT_LIMIT),
    status: z.enum(['NO_POSITION', 'OPEN', 'TARGET_TOUCHED', 'CLOSED']),
    purchasedQuantity: nonnegativeQuantity,
    openQuantity: nonnegativeQuantity,
    purchaseNotional: positionExactAmountSchema,
    averagePurchasePrice: positionExactAmountSchema.nullable(),
    target: positionTargetSchema.nullable(),
    openedAt: marketTimestampSchema.nullable(),
    closedAt: marketTimestampSchema.nullable(),
    lastExecutionAt: marketTimestampSchema.nullable(),
    lastRecordedAt: marketTimestampSchema.nullable(),
    lastObservationSession: sessionDateSchema.nullable(),
    activeTargetTouchId: z.string().min(1).max(800).nullable(),
  })
  .strict();
export const positionEventSchema = z
  .object({
    id: z.string().min(1).max(800),
    kind: z.enum([
      'PURCHASE_CONFIRMED',
      'TARGET_TOUCHED',
      'TARGET_NOT_TOUCHED',
      'FULL_SALE_CONFIRMED',
    ]),
    command: positionCommandSchema,
    positionRevision: z.number().int().positive().max(POSITION_EVENT_LIMIT),
    targetRevision: z.number().int().positive().max(POSITION_EVENT_LIMIT),
    targetPrice: positionExactAmountSchema,
    openQuantity: nonnegativeQuantity,
    priceToTarget: z.union([z.literal(-1), z.literal(0), z.literal(1)]).nullable(),
  })
  .strict();
export const positionStateSchema = positionSnapshotSchema
  .extend({
    events: z.array(positionEventSchema).max(POSITION_EVENT_LIMIT),
  })
  .strict();
export const createPositionInputSchema = z
  .object({
    identity: positionIdentitySchema,
    basis: positionBasisSchema,
  })
  .strict();
export const reducePositionInputSchema = z
  .object({
    state: positionStateSchema,
    command: positionCommandSchema,
  })
  .strict();
export const positionReasonSchema = z.enum([
  'IDENTITY_MISMATCH',
  'BASIS_MISMATCH',
  'COMMAND_ID_CONFLICT',
  'STALE_POSITION_REVISION',
  'MANUAL_CONFIRMATION_REQUIRED',
  'EXECUTION_UNVERIFIED',
  'SESSION_UNVERIFIED',
  'SESSION_LINEAGE_MISMATCH',
  'SESSION_EVIDENCE_CONFLICT',
  'EXECUTION_OUTSIDE_SESSION',
  'FUTURE_EXECUTION',
  'RECORDED_TIME_OUT_OF_ORDER',
  'EXECUTION_OUT_OF_ORDER',
  'EXECUTION_ORDER_AMBIGUOUS',
  'EXECUTION_ALREADY_RECORDED',
  'EXECUTION_BEFORE_OBSERVATION_HORIZON',
  'POSITION_CLOSED',
  'NO_OPEN_POSITION',
  'QUANTITY_LIMIT',
  'PARTIAL_SALE_NOT_SUPPORTED',
  'SALE_QUANTITY_MISMATCH',
  'OBSERVATION_UNVERIFIED',
  'OBSERVATION_LINEAGE_MISMATCH',
  'UNSUPPORTED_PRICE_BASIS',
  'OBSERVATION_INCOMPLETE_OR_FUTURE',
  'OBSERVATION_OUT_OF_ORDER',
  'OBSERVATION_CONFLICT',
  'OBSERVATION_EXECUTION_CONFLICT',
  'OBSERVATION_BEFORE_TARGET',
  'TARGET_REVISION_MISMATCH',
  'TARGET_ORDER_AMBIGUOUS',
  'TOUCH_TIMING_UNVERIFIED',
  'TOUCH_EVIDENCE_CONFLICT',
  'TARGET_EVIDENCE_MISSING',
  'TARGET_EVIDENCE_STALE',
  'TARGET_EVIDENCE_AFTER_SALE',
  'SALE_BELOW_TARGET',
  'SALE_PRICE_OBSERVATION_CONFLICT',
  'EVENT_CAPACITY_EXCEEDED',
]);
export const positionTransitionSchema = z
  .object({
    status: z.enum(['APPLIED', 'DUPLICATE', 'REJECTED']),
    state: positionStateSchema,
    proposedEvents: z.array(positionEventSchema).max(1),
    reasons: z.array(positionReasonSchema).max(40),
    actionable: z.literal(false),
  })
  .strict()
  .superRefine((result, ctx) => {
    if (
      (result.status === 'APPLIED') !== (result.proposedEvents.length === 1) ||
      (result.status === 'REJECTED') !== result.reasons.length > 0 ||
      (result.status === 'APPLIED' &&
        result.proposedEvents[0]!.positionRevision !== result.state.revision)
    )
      ctx.addIssue({ code: 'custom', message: 'Position transition and evidence disagree.' });
  });
export type PositionIdentity = z.infer<typeof positionIdentitySchema>;
export type PositionBasis = z.infer<typeof positionBasisSchema>;
export type PositionSnapshot = z.infer<typeof positionSnapshotSchema>;
export type PositionState = z.infer<typeof positionStateSchema>;
export type PositionCommand = z.infer<typeof positionCommandSchema>;
export type PositionEvent = z.infer<typeof positionEventSchema>;
export type PositionReason = z.infer<typeof positionReasonSchema>;
export type PositionTransition = z.infer<typeof positionTransitionSchema>;
export type PositionExactAmount = z.infer<typeof positionExactAmountSchema>;
export type PositionTargetObservation = z.infer<typeof positionTargetObservationSchema>;
