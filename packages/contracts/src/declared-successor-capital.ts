import { z } from 'zod';
import {
  declaredCapitalOutcomeSchema,
  declaredCapitalRecordSchema,
  declaredCapitalEventSchema,
  declaredCapitalReceiptSchema,
  declaredCapitalResultSchema,
  declaredCapitalInputSchema,
  validDeclaredCapitalOutcomeBindings,
} from './declared-capital.js';
import {
  declaredSuccessorAccountingAssessmentSchema,
  declaredSuccessorAccountingInputSchema,
} from './declared-successor-accounting.js';
import { declaredSuccessorOriginSchema } from './declared-successor-purchases.js';
import { marketHashSchema } from './market-data.js';
export const DECLARED_SUCCESSOR_CAPITAL_POLICY_VERSION =
  'declared-successor-capital-net-third-paise-half-up-v1' as const;
const policy = z.literal(DECLARED_SUCCESSOR_CAPITAL_POLICY_VERSION);
export const declaredSuccessorCapitalOutcomeSchema = z
  .object({
    ...declaredCapitalOutcomeSchema.shape,
    policyVersion: policy,
    sequenceNo: z.literal(2),
    sourceAccounting: declaredSuccessorAccountingAssessmentSchema,
    origin: declaredSuccessorOriginSchema,
    originHash: marketHashSchema,
  })
  .strict()
  .refine(
    (v) =>
      validDeclaredCapitalOutcomeBindings(v) &&
      v.origin.portfolioId === v.portfolioId &&
      v.origin.stockId === v.stockId &&
      v.origin.priorPositionId !== v.positionId &&
      v.origin.initialTargetPaise === v.initialTargetPaise &&
      v.origin.currentTargetPaise === v.previousTargetPaise &&
      BigInt(v.previousTargetPaise) >= BigInt(v.initialTargetPaise) &&
      v.origin.stockReferenceVersion === v.stockReferenceVersion,
  );
export const declaredSuccessorCapitalResultSchema = z
  .object({
    ...declaredCapitalResultSchema.shape,
    outcome: declaredSuccessorCapitalOutcomeSchema,
  })
  .strict()
  .refine((v) => JSON.stringify(v.revisions) === JSON.stringify(v.outcome.appliedRevisions));
export const declaredSuccessorCapitalRecordSchema = z
  .object({
    ...declaredCapitalRecordSchema.shape,
    policyVersion: policy,
    outcome: declaredSuccessorCapitalOutcomeSchema,
  })
  .strict()
  .refine(
    (v) =>
      v.actorId === v.ownerId &&
      v.closedPositionId === v.positionId &&
      v.outcomeId === v.outcome.outcomeId &&
      v.positionId === v.outcome.positionId &&
      v.portfolioId === v.outcome.portfolioId &&
      v.stockId === v.outcome.stockId,
  );
export const declaredSuccessorCapitalEventSchema = z
  .object({
    ...declaredCapitalEventSchema.shape,
    policyVersion: policy,
    result: declaredSuccessorCapitalResultSchema,
  })
  .strict()
  .refine(
    (v) =>
      v.actorId === v.ownerId &&
      v.eventId === v.result.eventId &&
      v.result.outcome.portfolioId === v.portfolioId &&
      v.result.outcome.stockId === v.stockId &&
      v.result.outcome.positionId === v.positionId &&
      v.streamRevision === v.result.revisions.streamRevision &&
      v.financialCommandRevision === v.result.revisions.financialCommandRevision &&
      v.request.expectedAccountingRevision ===
        v.result.outcome.sourceAccounting.accountingRevision &&
      v.request.reason === v.result.outcome.reason &&
      JSON.stringify(v.request.expectedRevisions) ===
        JSON.stringify(v.result.outcome.sourceRevisions),
  );
export const declaredSuccessorCapitalReceiptSchema = z
  .object({
    ...declaredCapitalReceiptSchema.shape,
    policyVersion: policy,
    result: declaredSuccessorCapitalResultSchema,
  })
  .strict()
  .refine(
    (v) =>
      v.auditEventId === v.result.eventId &&
      v.result.outcome.portfolioId === v.portfolioId &&
      v.result.outcome.stockId === v.stockId &&
      v.result.outcome.positionId === v.positionId &&
      v.committedAt === v.result.outcome.appliedAt,
  );
export const declaredSuccessorCapitalInputSchema = z
  .object({
    ...declaredCapitalInputSchema.shape,
    history: declaredSuccessorAccountingInputSchema,
    originHash: marketHashSchema,
  })
  .strict();
export type DeclaredSuccessorCapitalOutcome = z.infer<typeof declaredSuccessorCapitalOutcomeSchema>;
export type DeclaredSuccessorCapitalResult = z.infer<typeof declaredSuccessorCapitalResultSchema>;
