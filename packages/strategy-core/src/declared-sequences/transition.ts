import {
  DECLARED_SEQUENCE_OPERATION,
  DECLARED_SEQUENCE_PAYLOAD_LIMIT,
  DECLARED_CAPITAL_OUTCOME_LIMIT,
  PORTFOLIO_REVISION_LIMIT,
  type declaredSequenceInputSchema,
  type declaredSuccessorSequenceInputSchema,
} from '@darvas/contracts';
import { DeclaredPurchaseError } from '../declared-purchases/index.js';
function fail(code: string): never {
  throw new DeclaredPurchaseError(code);
}
const next = (v: number) => (v < PORTFOLIO_REVISION_LIMIT ? v + 1 : fail('REVISION_CAPACITY'));
export function validateSequencePayload(input: unknown) {
  const raw = input as { outcome?: unknown };
  if (
    JSON.stringify(raw.outcome)?.length > DECLARED_CAPITAL_OUTCOME_LIMIT ||
    JSON.stringify(input).length > DECLARED_CAPITAL_OUTCOME_LIMIT + DECLARED_SEQUENCE_PAYLOAD_LIMIT
  )
    fail('HISTORY_CAPACITY_EXCEEDED');
}
/** Shared binding/transition construction only; each wrapper enforces its own literal input policy. */
export function sequenceTransition(
  v:
    | ReturnType<typeof declaredSequenceInputSchema.parse>
    | ReturnType<typeof declaredSuccessorSequenceInputSchema.parse>,
  sequence: 1 | 2,
  policyVersion: string,
) {
  const s = v.source,
    o = v.outcome,
    r = v.request;
  if (s.capitalPhase === 'NEXT_SEQUENCE_AVAILABLE') fail('SEQUENCE_ALREADY_ADVANCED');
  if (s.sequenceNo !== sequence || o.sequenceNo !== sequence || r.expectedSequenceNo !== sequence)
    fail('SEQUENCE_NOT_SUPPORTED');
  if (s.capitalPhase !== 'CAPITAL_OUTCOME_APPLIED') fail('OUTCOME_NOT_APPLIED');
  if (
    s.currentPositionId !== o.positionId ||
    s.portfolioId !== o.portfolioId ||
    s.stockId !== o.stockId ||
    r.priorPositionId !== o.positionId ||
    r.priorOutcomeId !== o.outcomeId
  )
    fail('IDENTITY_MISMATCH');
  if (
    s.initialTargetPaise !== o.initialTargetPaise ||
    s.currentTargetPaise !== o.newTargetPaise ||
    s.streamRevision !== o.appliedRevisions.streamRevision ||
    s.financialCommandRevision !== o.appliedRevisions.financialCommandRevision ||
    s.allocationRevision !== o.appliedRevisions.allocationRevision
  )
    fail('ALLOCATION_HISTORY_UNAVAILABLE');
  const e = r.expectedRevisions;
  if (
    e.streamRevision !== s.streamRevision ||
    e.financialCommandRevision !== s.financialCommandRevision ||
    e.allocationRevision !== s.allocationRevision ||
    e.positionRevision !== o.appliedRevisions.positionRevision ||
    e.targetRevision !== o.appliedRevisions.targetRevision ||
    r.expectedAccountingRevision !== o.sourceAccounting.accountingRevision
  )
    fail('VERSION_CONFLICT');
  if (Date.parse(v.recordedAt) < Date.parse(o.appliedAt)) fail('RECORDED_TIME_OUT_OF_ORDER');
  return {
    operation: DECLARED_SEQUENCE_OPERATION,
    eventId: v.eventId,
    transition: {
      policyVersion: policyVersion,
      portfolioId: s.portfolioId,
      stockId: s.stockId,
      priorPositionId: o.positionId,
      priorOutcomeId: o.outcomeId,
      fromSequenceNo: sequence,
      toSequenceNo: sequence + 1,
      phase: 'NEXT_SEQUENCE_AVAILABLE',
      currentPositionId: null,
      initialTargetPaise: s.initialTargetPaise,
      currentTargetPaise: s.currentTargetPaise,
      accountingRevision: r.expectedAccountingRevision,
      sourceRevisions: e,
      appliedRevisions: {
        ...e,
        streamRevision: next(s.streamRevision),
        financialCommandRevision: next(s.financialCommandRevision),
        allocationRevision: next(s.allocationRevision),
      },
      reason: r.reason,
      recordedAt: v.recordedAt,
      assurance: o.assurance,
    },
  };
}
