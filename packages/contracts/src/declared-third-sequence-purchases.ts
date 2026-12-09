import { z } from 'zod';
import {
  marketObjectIdSchema as id,
  marketHashSchema as hash,
  marketTimestampSchema as at,
  compareDecimalText,
} from './market-data.js';
import {
  declaredPositionSchema,
  declaredTradeRecordSchema,
  declaredTradeAuditSchema,
  declaredPurchaseEventSchema,
  declaredPurchaseReceiptSchema,
  declaredPurchaseResultSchema,
  declaredIdentitySchema,
  declaredPurchaseCommandSchema,
  DECLARED_PURCHASE_LIMIT,
} from './declared-purchases.js';
import { manualExpectedRevisionsSchema, manualRecordingBasisSchema } from './manual-recording.js';
import { capitalPaiseSchema } from './capital-allocation.js';

export const DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION =
  'declared-third-sequence-purchases-v1' as const;
export const DECLARED_THIRD_SEQUENCE_PURCHASE_PAYLOAD_LIMIT = 1_048_576;
const policy = z.literal(DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION);
const uuid = z.uuid().regex(/^[0-9a-f-]+$/);
export const declaredThirdSequenceOriginSchema = z
  .object({
    portfolioId: id,
    stockId: id,
    priorPositionId: id,
    priorOutcomeId: id,
    advancementEventId: uuid,
    predecessorOriginHash: hash,
    priorEvidenceHash: hash,
    priorOutcomeHash: hash,
    advancementProofHash: hash,
    priorSaleAt: at,
    advancementRecordedAt: at,
    originRevisions: manualExpectedRevisionsSchema,
    initialTargetPaise: capitalPaiseSchema,
    currentTargetPaise: capitalPaiseSchema,
    stockReferenceVersion: hash,
    unitScopeId: uuid,
  })
  .strict()
  .refine(
    (v) =>
      v.initialTargetPaise !== '0' &&
      v.currentTargetPaise !== '0' &&
      Date.parse(v.priorSaleAt) <= Date.parse(v.advancementRecordedAt),
    'A successor requires a positive retained allocation and ordered predecessor evidence.',
  );
/** A distinct OPEN-only policy. Legacy and second-sequence policy schemas remain unchanged. */
export const declaredThirdSequencePositionSchema = z
  .object({
    ...declaredPositionSchema.shape,
    policyVersion: policy,
    sequenceNo: z.literal(3),
    origin: declaredThirdSequenceOriginSchema,
  })
  .strict()
  .refine(
    (v) =>
      v.stock.stockId === v.stockId &&
      v.purchasedQuantity === v.openQuantity &&
      v.targetRevision === v.positionRevision &&
      Date.parse(v.openedAt) <= Date.parse(v.lastExecutionAt) &&
      Date.parse(v.lastExecutionAt) <= Date.parse(v.lastRecordedAt) &&
      v.origin.portfolioId === v.portfolioId &&
      v.origin.stockId === v.stockId &&
      v.positionId !== v.origin.priorPositionId &&
      v.basis.unitScopeId === v.origin.unitScopeId &&
      v.basis.stockReferenceVersion === v.origin.stockReferenceVersion &&
      Date.parse(v.openedAt) > Date.parse(v.origin.priorSaleAt) &&
      Date.parse(v.lastRecordedAt) >= Date.parse(v.origin.advancementRecordedAt),
  );
export const declaredThirdSequencePositionRecordSchema =
  declaredThirdSequencePositionSchema.safeExtend({
    originalEvidenceHash: hash,
    originHash: hash,
  });
export const declaredThirdSequenceTradeRecordSchema = z
  .object({ ...declaredTradeRecordSchema.shape, policyVersion: policy, originHash: hash })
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
export const declaredThirdSequenceAuditSchema = z
  .object({
    ...declaredTradeAuditSchema.shape,
    policyVersion: policy,
    after: declaredThirdSequenceTradeRecordSchema,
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
export const declaredThirdSequenceEventSchema = z
  .object({
    ...declaredPurchaseEventSchema.shape,
    policyVersion: policy,
    originHash: hash,
    advancementEventId: uuid,
    origin: declaredThirdSequenceOriginSchema.nullable(),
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
      v.targetRevision === v.positionRevision &&
      (v.positionRevision === 1
        ? v.origin !== null &&
          v.origin.advancementEventId === v.advancementEventId &&
          v.origin.portfolioId === v.portfolioId &&
          v.origin.stockId === v.stockId &&
          v.origin.priorPositionId !== v.positionId
        : v.origin === null),
  );
export const declaredThirdSequenceResultSchema = z
  .object({
    ...declaredPurchaseResultSchema.shape,
    trade: declaredThirdSequenceTradeRecordSchema,
    position: declaredThirdSequencePositionRecordSchema,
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
      v.stream.sequenceNo === 3 &&
      v.stream.capitalPhase === 'SEQUENCE_OPEN' &&
      v.eventId === v.position.lastFinancialEventId &&
      v.trade.originHash === v.position.originHash &&
      v.stream.initialTargetPaise === v.position.origin.initialTargetPaise &&
      v.stream.currentTargetPaise === v.position.origin.currentTargetPaise,
  );
export const declaredThirdSequenceReceiptSchema = z
  .object({
    ...declaredPurchaseReceiptSchema.shape,
    policyVersion: policy,
    result: declaredThirdSequenceResultSchema,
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
export const declaredThirdSequenceFoldInputSchema = z
  .object({
    identity: declaredIdentitySchema,
    basis: manualRecordingBasisSchema,
    origin: declaredThirdSequenceOriginSchema,
    commands: z.array(declaredPurchaseCommandSchema).min(1).max(DECLARED_PURCHASE_LIMIT),
  })
  .strict();
export type DeclaredThirdSequenceOrigin = z.infer<typeof declaredThirdSequenceOriginSchema>;
export type DeclaredThirdSequencePosition = z.infer<typeof declaredThirdSequencePositionSchema>;
export type DeclaredThirdSequenceEvent = z.infer<typeof declaredThirdSequenceEventSchema>;
export type DeclaredThirdSequenceTrade = z.infer<typeof declaredThirdSequenceTradeRecordSchema>;
export type DeclaredThirdSequenceResult = z.infer<typeof declaredThirdSequenceResultSchema>;
