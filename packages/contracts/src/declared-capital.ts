import { z } from 'zod';
import {
  marketObjectIdSchema as id,
  marketHashSchema as hash,
  marketTimestampSchema as at,
  stockIdentitySchema,
} from './market-data.js';
import {
  portfolioRevisionSchema as revision,
  portfolioExactAmountSchema as amount,
  allocationTargetRecordSchema,
} from './portfolio.js';
import {
  manualExpectedRevisionsSchema,
  manualRecordingAssuranceSchema,
} from './manual-recording.js';
import {
  declaredAccountingAssessmentSchema,
  declaredChargeViewSchema,
  DECLARED_AMENDMENT_LIMIT,
  declaredAccountingInputSchema,
} from './declared-accounting.js';
import { capitalPaiseSchema, CAPITAL_POLICY_VERSION } from './capital-allocation.js';

export const DECLARED_CAPITAL_POLICY_VERSION =
  'declared-capital-net-third-paise-half-up-v1' as const;
export const DECLARED_CAPITAL_OPERATION = 'APPLY_DECLARED_CAPITAL_OUTCOME' as const;
export const DECLARED_CAPITAL_OUTCOME_LIMIT = 1_048_576;
const uuid = z.uuid().regex(/^[0-9a-f-]+$/);
export const declaredCapitalRequestSchema = z
  .object({
    confirmed: z.literal(true),
    reason: z.string().trim().min(1).max(500),
    expectedRevisions: manualExpectedRevisionsSchema,
    expectedAccountingRevision: revision.max(DECLARED_AMENDMENT_LIMIT),
  })
  .strict();
export const declaredCapitalOutcomeSchema = z
  .object({
    policyVersion: z.literal(DECLARED_CAPITAL_POLICY_VERSION),
    arithmeticPolicyVersion: z.literal(CAPITAL_POLICY_VERSION),
    outcomeId: id,
    portfolioId: id,
    stockId: id,
    positionId: id,
    stock: stockIdentitySchema.extend({ stockId: id }),
    sequenceNo: z.literal(1),
    sourceAccounting: declaredAccountingAssessmentSchema,
    chargeBindings: z.array(declaredChargeViewSchema).min(2).max(257),
    originalEvidenceHash: hash,
    stockReferenceVersion: hash,
    initialTargetPaise: capitalPaiseSchema,
    previousTargetPaise: capitalPaiseSchema,
    exactIncrement: amount,
    postedIncrementPaise: capitalPaiseSchema,
    roundingDifference: amount,
    newTargetPaise: capitalPaiseSchema,
    sourceRevisions: manualExpectedRevisionsSchema,
    appliedRevisions: manualExpectedRevisionsSchema,
    reason: z.string().trim().min(1).max(500),
    appliedAt: at,
    assurance: manualRecordingAssuranceSchema,
  })
  .strict()
  .refine(
    (v) => v.previousTargetPaise === v.initialTargetPaise && validDeclaredCapitalOutcomeBindings(v),
    'Declared outcome scope, completeness and revisions must agree.',
  );
export const declaredCapitalResultSchema = z
  .object({
    operation: z.literal(DECLARED_CAPITAL_OPERATION),
    eventId: uuid,
    outcome: declaredCapitalOutcomeSchema,
    revisions: manualExpectedRevisionsSchema,
  })
  .strict()
  .refine((v) => JSON.stringify(v.revisions) === JSON.stringify(v.outcome.appliedRevisions));
const scope = { ownerId: id, familyId: id, portfolioId: id, stockId: id, positionId: id };
export const declaredCapitalRecordSchema = z
  .object({
    ...scope,
    policyVersion: z.literal(DECLARED_CAPITAL_POLICY_VERSION),
    closedPositionId: id,
    outcomeId: id,
    eventId: uuid,
    actorId: id,
    keyHash: hash,
    intentHash: hash,
    outcome: declaredCapitalOutcomeSchema,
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
export const declaredCapitalEventSchema = z
  .object({
    ...scope,
    policyVersion: z.literal(DECLARED_CAPITAL_POLICY_VERSION),
    operation: z.literal(DECLARED_CAPITAL_OPERATION),
    eventId: uuid,
    actorId: id,
    keyHash: hash,
    intentHash: hash,
    streamRevision: revision.min(1),
    financialCommandRevision: revision.min(1),
    request: declaredCapitalRequestSchema,
    result: declaredCapitalResultSchema,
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
export const declaredCapitalReceiptSchema = z
  .object({
    ...scope,
    policyVersion: z.literal(DECLARED_CAPITAL_POLICY_VERSION),
    operation: z.literal(DECLARED_CAPITAL_OPERATION),
    keyHash: hash,
    intentHash: hash,
    result: declaredCapitalResultSchema,
    auditEventId: uuid,
    committedAt: at,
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
export const declaredCapitalInputSchema = z
  .object({
    history: declaredAccountingInputSchema,
    source: allocationTargetRecordSchema,
    originalEvidenceHash: hash,
    outcomeId: id,
    recordedAt: at,
    request: declaredCapitalRequestSchema,
  })
  .strict();
export type DeclaredCapitalOutcome = z.infer<typeof declaredCapitalOutcomeSchema>;
export type DeclaredCapitalRequest = z.infer<typeof declaredCapitalRequestSchema>;
export type DeclaredCapitalResult = z.infer<typeof declaredCapitalResultSchema>;

/** Shared structural checks only. Each policy separately validates its allocation origin. */
export function validDeclaredCapitalOutcomeBindings(v: {
  stock: { stockId: string };
  stockId: string;
  portfolioId: string;
  positionId: string;
  sourceAccounting: {
    portfolioId: string;
    stockId: string;
    positionId: string;
    availability: string;
    executionCount: number;
    positionRevision: number;
    targetRevision: number;
  };
  chargeBindings: readonly { tradeId: string; currentCharges: { completeness: string } }[];
  initialTargetPaise: string;
  previousTargetPaise: string;
  newTargetPaise: string;
  postedIncrementPaise: string;
  sourceRevisions: z.infer<typeof manualExpectedRevisionsSchema>;
  appliedRevisions: z.infer<typeof manualExpectedRevisionsSchema>;
}) {
  return (
    v.stock.stockId === v.stockId &&
    v.sourceAccounting.portfolioId === v.portfolioId &&
    v.sourceAccounting.stockId === v.stockId &&
    v.sourceAccounting.positionId === v.positionId &&
    v.sourceAccounting.availability === 'AVAILABLE' &&
    v.chargeBindings.length === v.sourceAccounting.executionCount &&
    new Set(v.chargeBindings.map((c) => c.tradeId)).size === v.chargeBindings.length &&
    v.chargeBindings.every((c) => c.currentCharges.completeness === 'FINAL') &&
    v.initialTargetPaise !== '0' &&
    BigInt(v.newTargetPaise) === BigInt(v.previousTargetPaise) + BigInt(v.postedIncrementPaise) &&
    v.sourceRevisions.positionRevision === v.sourceAccounting.positionRevision &&
    v.sourceRevisions.targetRevision === v.sourceAccounting.targetRevision &&
    v.appliedRevisions.portfolioVersion === v.sourceRevisions.portfolioVersion &&
    v.appliedRevisions.positionRevision === v.sourceRevisions.positionRevision &&
    v.appliedRevisions.targetRevision === v.sourceRevisions.targetRevision &&
    v.appliedRevisions.streamRevision === v.sourceRevisions.streamRevision + 1 &&
    v.appliedRevisions.allocationRevision === v.sourceRevisions.allocationRevision + 1 &&
    v.appliedRevisions.financialCommandRevision === v.sourceRevisions.financialCommandRevision + 1
  );
}
