import { z } from 'zod';
import { marketHashSchema as hash, compareDecimalText } from './market-data.js';
import {
  declaredClosedPositionSchema,
  declaredSaleTradeSchema,
  declaredSaleAuditSchema,
  declaredClosureEventSchema,
  declaredClosureResultSchema,
  declaredClosureReceiptSchema,
  declaredClosureCommandSchema,
} from './declared-closures.js';
import {
  declaredSuccessorOriginSchema,
  declaredSuccessorFoldInputSchema,
} from './declared-successor-purchases.js';
export const DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION = 'declared-successor-closure-v1' as const;
const policy = z.literal(DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION);
export const declaredSuccessorClosedPositionSchema = z
  .object({
    ...declaredClosedPositionSchema.shape,
    policyVersion: policy,
    sequenceNo: z.literal(2),
    origin: declaredSuccessorOriginSchema,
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
      v.accounting.executionCount === v.positionRevision &&
      v.origin.portfolioId === v.portfolioId &&
      v.origin.stockId === v.stockId &&
      v.positionId !== v.origin.priorPositionId &&
      v.basis.unitScopeId === v.origin.unitScopeId &&
      v.basis.stockReferenceVersion === v.origin.stockReferenceVersion &&
      Date.parse(v.openedAt) > Date.parse(v.origin.priorSaleAt) &&
      Date.parse(v.lastRecordedAt) >= Date.parse(v.origin.advancementRecordedAt),
  );
export const declaredSuccessorClosedRecordSchema = declaredSuccessorClosedPositionSchema.safeExtend(
  { purchaseEvidenceHash: hash, originalEvidenceHash: hash, originHash: hash },
);
export const declaredSuccessorSaleSchema = z
  .object({ ...declaredSaleTradeSchema.shape, policyVersion: policy, originHash: hash })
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
export const declaredSuccessorSaleAuditSchema = z
  .object({
    ...declaredSaleAuditSchema.shape,
    policyVersion: policy,
    after: declaredSuccessorSaleSchema,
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
export const declaredSuccessorClosureEventSchema = z
  .object({
    ...declaredClosureEventSchema.shape,
    policyVersion: policy,
    origin: declaredSuccessorOriginSchema,
    originHash: hash,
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
      v.positionRevision === v.targetRevision + 1 &&
      v.origin.portfolioId === v.portfolioId &&
      v.origin.stockId === v.stockId,
  );
export const declaredSuccessorClosureResultSchema = z
  .object({
    ...declaredClosureResultSchema.shape,
    trade: declaredSuccessorSaleSchema,
    position: declaredSuccessorClosedRecordSchema,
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
      v.stream.sequenceNo === 2 &&
      v.stream.capitalPhase === v.position.accounting.phase &&
      v.eventId === v.position.saleEventId &&
      v.trade.originHash === v.position.originHash &&
      v.stream.initialTargetPaise === v.position.origin.initialTargetPaise &&
      v.stream.currentTargetPaise === v.position.origin.currentTargetPaise,
  );
export const declaredSuccessorClosureReceiptSchema = z
  .object({
    ...declaredClosureReceiptSchema.shape,
    policyVersion: policy,
    result: declaredSuccessorClosureResultSchema,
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
export const declaredSuccessorCloseInputSchema = z
  .object({ purchases: declaredSuccessorFoldInputSchema, command: declaredClosureCommandSchema })
  .strict();
export type DeclaredSuccessorClosedPosition = z.infer<typeof declaredSuccessorClosedPositionSchema>;
export type DeclaredSuccessorSale = z.infer<typeof declaredSuccessorSaleSchema>;
