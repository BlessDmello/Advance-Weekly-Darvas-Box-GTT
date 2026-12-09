import { z } from 'zod';
import {
  marketObjectIdSchema as id,
  marketHashSchema as hash,
  marketTimestampSchema as at,
} from './market-data.js';
import {
  allocationTargetRecordSchema,
  triggerStateRecordSchema,
  portfolioRevisionSchema as revision,
} from './portfolio.js';
import {
  manualExpectedRevisionsSchema,
  manualRecordingAssuranceSchema,
} from './manual-recording.js';
import { capitalPaiseSchema } from './capital-allocation.js';
import { DECLARED_AMENDMENT_LIMIT } from './declared-accounting.js';
import { declaredCapitalOutcomeSchema } from './declared-capital.js';

export const DECLARED_SEQUENCE_POLICY_VERSION = 'declared-first-sequence-advancement-v1' as const;
export const DECLARED_SEQUENCE_OPERATION = 'ADVANCE_DECLARED_SEQUENCE' as const;
export const DECLARED_SEQUENCE_PAYLOAD_LIMIT = 65_536;
const uuid = z.uuid().regex(/^[0-9a-f-]+$/);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export const declaredSequenceRequestSchema = z
  .object({
    confirmed: z.literal(true),
    reason: z.string().trim().min(1).max(500),
    priorPositionId: id,
    priorOutcomeId: id,
    expectedSequenceNo: z.literal(1),
    expectedAccountingRevision: revision.max(DECLARED_AMENDMENT_LIMIT),
    expectedRevisions: manualExpectedRevisionsSchema,
  })
  .strict();
export const declaredSequenceTransitionSchema = z
  .object({
    policyVersion: z.literal(DECLARED_SEQUENCE_POLICY_VERSION),
    portfolioId: id,
    stockId: id,
    priorPositionId: id,
    priorOutcomeId: id,
    fromSequenceNo: z.literal(1),
    toSequenceNo: z.literal(2),
    phase: z.literal('NEXT_SEQUENCE_AVAILABLE'),
    currentPositionId: z.null(),
    initialTargetPaise: capitalPaiseSchema,
    currentTargetPaise: capitalPaiseSchema,
    accountingRevision: revision.max(DECLARED_AMENDMENT_LIMIT),
    sourceRevisions: manualExpectedRevisionsSchema,
    appliedRevisions: manualExpectedRevisionsSchema,
    reason: z.string().trim().min(1).max(500),
    recordedAt: at,
    assurance: manualRecordingAssuranceSchema,
  })
  .strict()
  .refine(
    validDeclaredSequenceTransition,
    'Advancement preserves historical revisions and increments only stock control revisions.',
  );
export const declaredSequenceResultSchema = z
  .object({
    operation: z.literal(DECLARED_SEQUENCE_OPERATION),
    eventId: uuid,
    transition: declaredSequenceTransitionSchema,
  })
  .strict();
const scope = {
  ownerId: id,
  familyId: id,
  portfolioId: id,
  stockId: id,
  positionId: id,
  outcomeId: id,
};
export const declaredSequenceEventSchema = z
  .object({
    ...scope,
    policyVersion: z.literal(DECLARED_SEQUENCE_POLICY_VERSION),
    operation: z.literal(DECLARED_SEQUENCE_OPERATION),
    eventId: uuid,
    actorId: id,
    keyHash: hash,
    intentHash: hash,
    streamRevision: revision.min(1),
    financialCommandRevision: revision.min(1),
    source: allocationTargetRecordSchema,
    preservedTrigger: triggerStateRecordSchema,
    request: declaredSequenceRequestSchema,
    result: declaredSequenceResultSchema,
  })
  .strict()
  .refine(
    (v) => validDeclaredSequenceEvent(v, 1),
    'Sequence event scope, origin and result must agree.',
  );
export const declaredSequenceReceiptSchema = z
  .object({
    ...scope,
    policyVersion: z.literal(DECLARED_SEQUENCE_POLICY_VERSION),
    operation: z.literal(DECLARED_SEQUENCE_OPERATION),
    keyHash: hash,
    intentHash: hash,
    auditEventId: uuid,
    committedAt: at,
    result: declaredSequenceResultSchema,
  })
  .strict()
  .refine(validDeclaredSequenceReceipt);
export const declaredSequenceInputSchema = z
  .object({
    source: allocationTargetRecordSchema,
    outcome: declaredCapitalOutcomeSchema,
    request: declaredSequenceRequestSchema,
    eventId: uuid,
    recordedAt: at,
  })
  .strict();
export type DeclaredSequenceRequest = z.infer<typeof declaredSequenceRequestSchema>;
export type DeclaredSequenceResult = z.infer<typeof declaredSequenceResultSchema>;

/** Shared structural invariants only. Legacy and successor policies retain literal sequence gates. */
type Revisions = z.infer<typeof manualExpectedRevisionsSchema>;
type TransitionBindings = {
  initialTargetPaise: string;
  currentTargetPaise: string;
  sourceRevisions: Revisions;
  appliedRevisions: Revisions;
};
export function validDeclaredSequenceTransition(v: TransitionBindings) {
  return (
    v.initialTargetPaise !== '0' &&
    v.currentTargetPaise !== '0' &&
    v.appliedRevisions.portfolioVersion === v.sourceRevisions.portfolioVersion &&
    v.appliedRevisions.positionRevision === v.sourceRevisions.positionRevision &&
    v.appliedRevisions.targetRevision === v.sourceRevisions.targetRevision &&
    v.appliedRevisions.streamRevision === v.sourceRevisions.streamRevision + 1 &&
    v.appliedRevisions.financialCommandRevision ===
      v.sourceRevisions.financialCommandRevision + 1 &&
    v.appliedRevisions.allocationRevision === v.sourceRevisions.allocationRevision + 1
  );
}
type ResultBinding = {
  eventId: string;
  transition: {
    portfolioId: string;
    stockId: string;
    priorPositionId: string;
    priorOutcomeId: string;
    reason: string;
    accountingRevision: number;
    initialTargetPaise: string;
    currentTargetPaise: string;
    sourceRevisions: Revisions;
    appliedRevisions: Revisions;
    recordedAt: string;
  };
};
type EventBinding = {
  ownerId: string;
  familyId: string;
  portfolioId: string;
  stockId: string;
  positionId: string;
  outcomeId: string;
  actorId: string;
  eventId: string;
  streamRevision: number;
  financialCommandRevision: number;
  source: z.infer<typeof allocationTargetRecordSchema>;
  preservedTrigger: z.infer<typeof triggerStateRecordSchema>;
  request: {
    priorPositionId: string;
    priorOutcomeId: string;
    reason: string;
    expectedAccountingRevision: number;
    expectedRevisions: Revisions;
  };
  result: ResultBinding;
};
export function validDeclaredSequenceEvent(v: EventBinding, sequence: 1 | 2) {
  const t = v.result.transition,
    s = v.source,
    r = v.request,
    g = v.preservedTrigger;
  return (
    v.actorId === v.ownerId &&
    v.eventId === v.result.eventId &&
    v.portfolioId === t.portfolioId &&
    v.stockId === t.stockId &&
    v.positionId === t.priorPositionId &&
    v.outcomeId === t.priorOutcomeId &&
    r.priorPositionId === v.positionId &&
    r.priorOutcomeId === v.outcomeId &&
    r.reason === t.reason &&
    r.expectedAccountingRevision === t.accountingRevision &&
    same(r.expectedRevisions, t.sourceRevisions) &&
    s.ownerId === v.ownerId &&
    s.familyId === v.familyId &&
    s.portfolioId === v.portfolioId &&
    s.stockId === v.stockId &&
    s.sequenceNo === sequence &&
    s.capitalPhase === 'CAPITAL_OUTCOME_APPLIED' &&
    s.currentPositionId === v.positionId &&
    s.initialTargetPaise === t.initialTargetPaise &&
    s.currentTargetPaise === t.currentTargetPaise &&
    s.streamRevision === t.sourceRevisions.streamRevision &&
    s.financialCommandRevision === t.sourceRevisions.financialCommandRevision &&
    s.allocationRevision === t.sourceRevisions.allocationRevision &&
    v.streamRevision === t.appliedRevisions.streamRevision &&
    v.financialCommandRevision === t.appliedRevisions.financialCommandRevision &&
    g.ownerId === v.ownerId &&
    g.familyId === v.familyId &&
    g.portfolioId === v.portfolioId &&
    g.stockId === v.stockId
  );
}
export function validDeclaredSequenceReceipt(v: {
  auditEventId: string;
  committedAt: string;
  portfolioId: string;
  stockId: string;
  positionId: string;
  outcomeId: string;
  result: ResultBinding;
}) {
  return (
    v.auditEventId === v.result.eventId &&
    v.committedAt === v.result.transition.recordedAt &&
    v.portfolioId === v.result.transition.portfolioId &&
    v.stockId === v.result.transition.stockId &&
    v.positionId === v.result.transition.priorPositionId &&
    v.outcomeId === v.result.transition.priorOutcomeId
  );
}
