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
  declaredThirdSequenceOriginSchema,
  declaredThirdSequenceFoldInputSchema,
} from './declared-third-sequence-purchases.js';
export const DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION =
  'declared-third-sequence-closure-v1' as const;
const policy = z.literal(DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION);
export const declaredThirdSequenceClosedPositionSchema = z
  .object({
    ...declaredClosedPositionSchema.shape,
    policyVersion: policy,
    sequenceNo: z.literal(3),
    origin: declaredThirdSequenceOriginSchema,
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
export const declaredThirdSequenceClosedRecordSchema =
  declaredThirdSequenceClosedPositionSchema.safeExtend({
    purchaseEvidenceHash: hash,
    originalEvidenceHash: hash,
    originHash: hash,
  });
export const declaredThirdSequenceSaleSchema = z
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
export const declaredThirdSequenceSaleAuditSchema = z
  .object({
    ...declaredSaleAuditSchema.shape,
    policyVersion: policy,
    after: declaredThirdSequenceSaleSchema,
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
export const declaredThirdSequenceClosureEventSchema = z
  .object({
    ...declaredClosureEventSchema.shape,
    policyVersion: policy,
    origin: declaredThirdSequenceOriginSchema,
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
export const declaredThirdSequenceClosureResultSchema = z
  .object({
    ...declaredClosureResultSchema.shape,
    trade: declaredThirdSequenceSaleSchema,
    position: declaredThirdSequenceClosedRecordSchema,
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
      v.stream.sequenceNo === 3 &&
      v.stream.capitalPhase === v.position.accounting.phase &&
      v.eventId === v.position.saleEventId &&
      v.trade.originHash === v.position.originHash &&
      v.stream.initialTargetPaise === v.position.origin.initialTargetPaise &&
      v.stream.currentTargetPaise === v.position.origin.currentTargetPaise,
  );
export const declaredThirdSequenceClosureReceiptSchema = z
  .object({
    ...declaredClosureReceiptSchema.shape,
    policyVersion: policy,
    result: declaredThirdSequenceClosureResultSchema,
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
export const declaredThirdSequenceCloseInputSchema = z
  .object({
    purchases: declaredThirdSequenceFoldInputSchema,
    command: declaredClosureCommandSchema,
  })
  .strict();
export type DeclaredThirdSequenceClosedPosition = z.infer<
  typeof declaredThirdSequenceClosedPositionSchema
>;
export type DeclaredThirdSequenceSale = z.infer<typeof declaredThirdSequenceSaleSchema>;
