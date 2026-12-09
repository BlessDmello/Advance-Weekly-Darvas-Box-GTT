import { z } from 'zod';
import {
  marketObjectIdSchema as id,
  marketHashSchema as hash,
  marketTimestampSchema as at,
  compareDecimalText,
} from './market-data.js';
import {
  portfolioRevisionSchema as revision,
  portfolioRecordSchema,
  allocationTargetRecordSchema,
} from './portfolio.js';
import {
  manualFullClosureRequestSchema,
  manualExpectedRevisionsSchema,
  manualRecordingAssuranceSchema,
} from './manual-recording.js';
import {
  declaredExecutionSourceSchema,
  canonicalExecution,
  declaredPositionSchema,
  declaredTradeRecordSchema,
  declaredTradeAuditSchema,
  declaredPurchaseEventSchema,
  declaredFoldInputSchema,
  DECLARED_PURCHASE_LIMIT,
} from './declared-purchases.js';

export const DECLARED_CLOSURE_OPERATION = 'RECORD_DECLARED_FULL_SALE' as const;
export const DECLARED_EXECUTION_LIMIT = DECLARED_PURCHASE_LIMIT + 1;
const uuid = z.uuid().regex(/^[0-9a-f-]+$/);
export const declaredClosureRequestSchema = z
  .object({ ...manualFullClosureRequestSchema.shape, execution: declaredExecutionSourceSchema })
  .strict()
  .refine((v) => manualFullClosureRequestSchema.safeParse(v).success);
export function canonicalSale(input: unknown) {
  const v = manualFullClosureRequestSchema.parse(input);
  return declaredClosureRequestSchema.parse({ ...v, execution: canonicalExecution(v.execution) });
}
/** Initial declarations only. FINAL is owner-reported, never independent verification. */
export const declaredAccountingStatusSchema = z
  .object({
    phase: z.enum(['CLOSED_AWAITING_CHARGES', 'READY_TO_FINALIZE']),
    capitalApplied: z.literal(false),
    executionCount: z.number().int().min(2).max(DECLARED_EXECUTION_LIMIT),
    finalChargeCount: z.number().int().min(0).max(DECLARED_EXECUTION_LIMIT),
    incompleteChargeCount: z.number().int().min(0).max(DECLARED_EXECUTION_LIMIT),
    netGainAvailability: z.literal('NOT_CALCULATED'),
    assurance: manualRecordingAssuranceSchema,
  })
  .strict()
  .refine(
    (v) =>
      v.finalChargeCount + v.incompleteChargeCount === v.executionCount &&
      (v.phase === 'READY_TO_FINALIZE') === (v.incompleteChargeCount === 0),
  );
export const declaredClosedPositionSchema = z
  .object({
    ...declaredPositionSchema.shape,
    status: z.literal('CLOSED'),
    openQuantity: z.literal('0'),
    positionRevision: revision.min(2).max(DECLARED_EXECUTION_LIMIT),
    closedAt: at,
    saleTradeId: id,
    saleEventId: uuid,
    accounting: declaredAccountingStatusSchema,
  })
  .strict()
  .refine(
    (v) =>
      v.stock.stockId === v.stockId &&
      v.positionRevision === v.targetRevision + 1 &&
      v.saleEventId === v.lastFinancialEventId &&
      v.closedAt === v.lastExecutionAt &&
      Date.parse(v.openedAt) < Date.parse(v.closedAt) &&
      Date.parse(v.closedAt) <= Date.parse(v.lastRecordedAt) &&
      v.accounting.executionCount === v.positionRevision,
  );
export const declaredClosedPositionRecordSchema = declaredClosedPositionSchema.safeExtend({
  purchaseEvidenceHash: hash,
  originalEvidenceHash: hash,
});
export const declaredSaleTradeSchema = z
  .object({ ...declaredTradeRecordSchema.shape, side: z.literal('SELL') })
  .strict()
  .refine(
    (v) =>
      v.stockId === v.stock.stockId &&
      v.quantity === v.source.quantity &&
      v.executionRecordId === v.source.executionRecordId &&
      compareDecimalText(v.executionPrice, v.source.executionPrice) === 0 &&
      v.originalPriceText === v.source.executionPrice &&
      v.originalTimestampText === v.source.executedAt &&
      Date.parse(v.executedAt) === Date.parse(v.originalTimestampText),
  );
export const declaredSaleAuditSchema = z
  .object({
    ...declaredTradeAuditSchema.shape,
    reason: z.literal('User-declared full sale'),
    after: declaredSaleTradeSchema,
  })
  .strict()
  .refine(
    (v) =>
      v.actorId === v.ownerId &&
      ['ownerId', 'familyId', 'portfolioId', 'stockId', 'positionId', 'tradeId'].every(
        (k) => v[k as 'ownerId'] === v.after[k as 'ownerId'],
      ) &&
      v.after.latestAuditEventId === v.auditEventId,
  );
export const declaredClosureCommandSchema = z
  .object({
    eventId: uuid,
    tradeId: id,
    request: declaredClosureRequestSchema,
    recordedAt: at,
    financialCommandRevision: revision.min(1),
  })
  .strict();
export const declaredClosureEventSchema = z
  .object({
    ...declaredPurchaseEventSchema.shape,
    operation: z.literal(DECLARED_CLOSURE_OPERATION),
    positionRevision: revision.min(2).max(DECLARED_EXECUTION_LIMIT),
    command: declaredClosureCommandSchema,
    basePurchaseEvidenceHash: hash,
  })
  .strict()
  .refine(
    (v) =>
      v.actorId === v.ownerId &&
      ['ownerId', 'familyId', 'portfolioId', 'stockId', 'positionId'].every(
        (k) => v[k as 'ownerId'] === v.identity[k as 'ownerId'],
      ) &&
      v.command.eventId === v.eventId &&
      v.command.request.portfolioId === v.portfolioId &&
      v.command.request.stockId === v.stockId &&
      v.command.request.positionId === v.positionId &&
      v.command.financialCommandRevision === v.financialCommandRevision &&
      v.positionRevision === v.targetRevision + 1,
  );
export const declaredClosureResultSchema = z
  .object({
    operation: z.literal(DECLARED_CLOSURE_OPERATION),
    eventId: uuid,
    portfolio: portfolioRecordSchema,
    stream: allocationTargetRecordSchema,
    trade: declaredSaleTradeSchema,
    position: declaredClosedPositionRecordSchema,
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
      v.trade.tradeId === v.position.saleTradeId &&
      v.trade.positionId === v.position.positionId &&
      v.stream.stockId === v.position.stockId &&
      v.stream.currentPositionId === v.position.positionId &&
      v.stream.capitalPhase === v.position.accounting.phase &&
      v.eventId === v.position.saleEventId,
  );
export const declaredClosureReceiptSchema = z
  .object({
    ownerId: id,
    familyId: id,
    portfolioId: id,
    stockId: id,
    policyVersion: declaredPositionSchema.shape.policyVersion,
    keyHash: hash,
    intentHash: hash,
    operation: z.literal(DECLARED_CLOSURE_OPERATION),
    resourceType: z.literal('DECLARED_FULL_SALE'),
    expectedRevisions: manualExpectedRevisionsSchema,
    status: z.literal('COMMITTED'),
    result: declaredClosureResultSchema,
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
      v.result.eventId === v.auditEventId,
  );
export const declaredCloseInputSchema = z
  .object({ purchases: declaredFoldInputSchema, command: declaredClosureCommandSchema })
  .strict();
export type DeclaredClosedPosition = z.infer<typeof declaredClosedPositionSchema>;
export type DeclaredSale = z.infer<typeof declaredSaleTradeSchema>;
export type DeclaredClosureResult = z.infer<typeof declaredClosureResultSchema>;
export type DeclaredClosureEvent = z.infer<typeof declaredClosureEventSchema>;
