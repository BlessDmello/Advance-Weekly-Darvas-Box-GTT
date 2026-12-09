import { z } from 'zod';
import {
  marketObjectIdSchema as id,
  marketTimestampSchema as at,
  marketHashSchema as hash,
  compareDecimalText,
} from './market-data.js';
import { positionIdentitySchema, wholeShareQuantitySchema } from './positions.js';
import {
  portfolioExactAmountSchema,
  portfolioRevisionSchema as revision,
  portfolioRecordSchema,
  allocationTargetRecordSchema,
} from './portfolio.js';
import {
  MANUAL_RECORDING_POLICY_VERSION,
  manualExecutionInputSchema,
  manualExecutionTimestampSchema,
  manualExpectedRevisionsSchema,
  manualPurchaseRequestSchema,
  manualRecordingAssuranceSchema,
  manualRecordingBasisSchema,
} from './manual-recording.js';

export const DECLARED_PURCHASE_LIMIT = 256;
export const DECLARED_PURCHASE_OPERATION = 'RECORD_DECLARED_PURCHASE' as const;
const policy = z.literal(MANUAL_RECORDING_POLICY_VERSION);
const uuid = z.uuid().regex(/^[0-9a-f-]+$/);
const scope = { ownerId: id, familyId: id, portfolioId: id, stockId: id };
const label = z.string().trim().min(1).max(120);
// Storage originals are strings, not date-time metadata mapped to BSON Date.
const originalTime = z
  .string()
  .max(40)
  .regex(/^\d{4}-\d{2}-\d{2}T/)
  .refine((v) => manualExecutionTimestampSchema.safeParse(v).success);
const charge = z
  .object({
    completeness: z.enum(['INCOMPLETE', 'FINAL']),
    amount: manualExecutionInputSchema.shape.charges.options[0].shape.amount,
    evidenceReference: label.nullable(),
  })
  .strict()
  .refine((v) => v.completeness !== 'FINAL' || (v.amount !== null && v.evidenceReference !== null));
export const declaredExecutionSourceSchema = z
  .object({
    ...manualExecutionInputSchema.shape,
    executionRecordId: uuid,
    executedAt: originalTime,
    charges: charge,
    brokerOrderReference: label.nullable(),
    brokerExecutionReference: label.nullable(),
    notes: z.string().max(500).nullable(),
  })
  .strict();
export const declaredPurchaseRequestSchema = z
  .object({ ...manualPurchaseRequestSchema.shape, execution: declaredExecutionSourceSchema })
  .strict()
  .refine((v) => manualPurchaseRequestSchema.safeParse(v).success);
export function canonicalExecution(input: unknown) {
  const v = manualExecutionInputSchema.parse(input);
  return declaredExecutionSourceSchema.parse({
    ...v,
    executionRecordId: v.executionRecordId.toLowerCase(),
    brokerOrderReference: v.brokerOrderReference ?? null,
    brokerExecutionReference: v.brokerExecutionReference ?? null,
    notes: v.notes ?? null,
  });
}
export function canonicalPurchase(input: unknown) {
  const v = manualPurchaseRequestSchema.parse(input);
  return declaredPurchaseRequestSchema.parse({ ...v, execution: canonicalExecution(v.execution) });
}
export const declaredIdentitySchema = z
  .object({ ...scope, positionId: id, stock: positionIdentitySchema.shape.stock })
  .strict()
  .refine((v) => v.stock.stockId === v.stockId);
export const declaredPurchaseCommandSchema = z
  .object({
    eventId: uuid,
    tradeId: id,
    request: declaredPurchaseRequestSchema,
    recordedAt: at,
    financialCommandRevision: revision.min(1),
  })
  .strict();
const amount = portfolioExactAmountSchema.refine(
  (v) => v.value.numerator !== '0' && !v.value.numerator.startsWith('-'),
);
export const declaredPositionSchema = z
  .object({
    ...scope,
    positionId: id,
    stock: positionIdentitySchema.shape.stock,
    policyVersion: policy,
    assurance: manualRecordingAssuranceSchema,
    basis: manualRecordingBasisSchema,
    sequenceNo: z.literal(1),
    status: z.literal('OPEN'),
    positionRevision: revision.min(1).max(DECLARED_PURCHASE_LIMIT),
    targetRevision: revision.min(1).max(DECLARED_PURCHASE_LIMIT),
    financialCommandRevision: revision.min(1),
    purchasedQuantity: wholeShareQuantitySchema,
    openQuantity: wholeShareQuantitySchema,
    purchaseNotional: amount,
    averagePurchasePrice: amount,
    targetPrice: amount,
    openedAt: at,
    lastExecutionAt: at,
    lastRecordedAt: at,
    activeTargetTouchId: z.null(),
    lastFinancialEventId: uuid,
  })
  .strict()
  .refine(
    (v) =>
      v.stock.stockId === v.stockId &&
      v.purchasedQuantity === v.openQuantity &&
      v.targetRevision === v.positionRevision &&
      Date.parse(v.openedAt) <= Date.parse(v.lastExecutionAt) &&
      Date.parse(v.lastExecutionAt) <= Date.parse(v.lastRecordedAt),
  );
export const declaredPositionRecordSchema = declaredPositionSchema.safeExtend({
  originalEvidenceHash: hash,
});
export const declaredTradeRecordSchema = z
  .object({
    ...scope,
    positionId: id,
    tradeId: id,
    stock: positionIdentitySchema.shape.stock,
    policyVersion: policy,
    assurance: manualRecordingAssuranceSchema,
    basis: manualRecordingBasisSchema,
    side: z.literal('BUY'),
    status: z.literal('ACTIVE'),
    revision: z.literal(1),
    chargeRevision: z.literal(1),
    executionRecordId: uuid,
    clientRequestId: uuid,
    quantity: wholeShareQuantitySchema,
    executionPrice: manualExecutionInputSchema.shape.executionPrice,
    originalPriceText: manualExecutionInputSchema.shape.executionPrice,
    executedAt: at,
    originalTimestampText: originalTime,
    source: declaredExecutionSourceSchema,
    linkage: z.literal('UNLINKED_MANUAL_TRADE'),
    originalEvidenceHash: hash,
    latestAuditEventId: uuid,
  })
  .strict()
  .refine(
    (v) =>
      v.stockId === v.stock.stockId &&
      v.quantity === v.source.quantity &&
      v.executionRecordId === v.source.executionRecordId &&
      v.originalPriceText === v.source.executionPrice &&
      compareDecimalText(v.executionPrice, v.originalPriceText) === 0 &&
      v.originalTimestampText === v.source.executedAt &&
      Date.parse(v.executedAt) === Date.parse(v.originalTimestampText),
  );
export const declaredTradeAuditSchema = z
  .object({
    ...scope,
    policyVersion: policy,
    tradeId: id,
    positionId: id,
    auditEventId: uuid,
    actorId: id,
    action: z.literal('CREATED'),
    reason: z.literal('User-declared purchase'),
    fromRevision: z.literal(0),
    toRevision: z.literal(1),
    before: z.null(),
    after: declaredTradeRecordSchema,
    recordedAt: at,
  })
  .strict()
  .refine(
    (v) =>
      v.actorId === v.ownerId &&
      v.after.ownerId === v.ownerId &&
      v.after.familyId === v.familyId &&
      v.after.portfolioId === v.portfolioId &&
      v.after.stockId === v.stockId &&
      v.after.positionId === v.positionId &&
      v.after.tradeId === v.tradeId &&
      v.after.latestAuditEventId === v.auditEventId,
  );
export const declaredPurchaseEventSchema = z
  .object({
    ...scope,
    policyVersion: policy,
    operation: z.literal(DECLARED_PURCHASE_OPERATION),
    eventId: uuid,
    keyHash: hash,
    intentHash: hash,
    actorId: id,
    positionId: id,
    positionRevision: revision.min(1).max(DECLARED_PURCHASE_LIMIT),
    targetRevision: revision.min(1),
    streamRevision: revision.min(1),
    financialCommandRevision: revision.min(1),
    portfolioVersion: revision.min(1),
    mutationFence: revision.min(1),
    identity: declaredIdentitySchema,
    basis: manualRecordingBasisSchema,
    command: declaredPurchaseCommandSchema,
  })
  .strict()
  .refine(
    (v) =>
      v.actorId === v.ownerId &&
      v.identity.ownerId === v.ownerId &&
      v.identity.familyId === v.familyId &&
      v.identity.portfolioId === v.portfolioId &&
      v.identity.stockId === v.stockId &&
      v.identity.positionId === v.positionId &&
      v.command.eventId === v.eventId &&
      v.command.request.portfolioId === v.portfolioId &&
      v.command.request.stockId === v.stockId &&
      v.command.financialCommandRevision === v.financialCommandRevision &&
      v.targetRevision === v.positionRevision,
  );
export const declaredPurchaseResultSchema = z
  .object({
    operation: z.literal(DECLARED_PURCHASE_OPERATION),
    eventId: uuid,
    portfolio: portfolioRecordSchema,
    stream: allocationTargetRecordSchema,
    trade: declaredTradeRecordSchema,
    position: declaredPositionRecordSchema,
  })
  .strict()
  .refine(
    (v) =>
      [v.trade, v.position, v.stream].every(
        (r) =>
          r.ownerId === v.portfolio.ownerId &&
          r.familyId === v.portfolio.familyId &&
          r.portfolioId === v.portfolio.portfolioId,
      ) &&
      v.trade.stockId === v.position.stockId &&
      v.trade.positionId === v.position.positionId &&
      v.stream.stockId === v.position.stockId &&
      v.stream.currentPositionId === v.position.positionId &&
      v.eventId === v.position.lastFinancialEventId,
  );
export const declaredPurchaseReceiptSchema = z
  .object({
    ...scope,
    policyVersion: policy,
    keyHash: hash,
    intentHash: hash,
    operation: z.literal(DECLARED_PURCHASE_OPERATION),
    resourceType: z.literal('DECLARED_PURCHASE'),
    expectedRevisions: manualExpectedRevisionsSchema,
    status: z.literal('COMMITTED'),
    result: declaredPurchaseResultSchema,
    auditEventId: uuid,
    committedAt: at,
  })
  .strict()
  .refine(
    (v) =>
      v.result.portfolio.ownerId === v.ownerId &&
      v.result.portfolio.familyId === v.familyId &&
      v.result.portfolio.portfolioId === v.portfolioId &&
      v.result.trade.stockId === v.stockId &&
      v.auditEventId === v.result.eventId,
  );
export const declaredFoldInputSchema = z
  .object({
    identity: declaredIdentitySchema,
    basis: manualRecordingBasisSchema,
    commands: z.array(declaredPurchaseCommandSchema).max(DECLARED_PURCHASE_LIMIT),
  })
  .strict();
export type DeclaredPosition = z.infer<typeof declaredPositionSchema>;
export type DeclaredCommand = z.infer<typeof declaredPurchaseCommandSchema>;
export type DeclaredTrade = z.infer<typeof declaredTradeRecordSchema>;
export type DeclaredResult = z.infer<typeof declaredPurchaseResultSchema>;
export type DeclaredEvent = z.infer<typeof declaredPurchaseEventSchema>;
