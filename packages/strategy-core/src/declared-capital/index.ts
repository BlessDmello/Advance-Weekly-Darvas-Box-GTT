import {
  declaredCapitalInputSchema,
  declaredCapitalOutcomeSchema,
  DECLARED_CAPITAL_POLICY_VERSION,
  DECLARED_CAPITAL_OUTCOME_LIMIT,
  CAPITAL_POLICY_VERSION,
  DECLARED_ACCOUNTING_PAYLOAD_LIMIT,
  freezeAnalysis,
} from '@darvas/contracts';
import { foldAccounting } from '../declared-accounting/index.js';
import { DeclaredPurchaseError } from '../declared-purchases/index.js';
import { capitalAmounts, nextCapitalRevision as next } from './kernel.js';
function fail(code: string): never {
  throw new DeclaredPurchaseError(code);
}
/** Declared mathematics/validation only. No authentication, mutation, clock or strict-evidence bypass. */
export function calculateOutcome(input: unknown) {
  const raw = input as { history?: unknown };
  if (
    JSON.stringify(raw.history)?.length > DECLARED_ACCOUNTING_PAYLOAD_LIMIT ||
    JSON.stringify(input).length > DECLARED_ACCOUNTING_PAYLOAD_LIMIT + 65_536
  )
    fail('HISTORY_CAPACITY_EXCEEDED');
  const v = declaredCapitalInputSchema.parse(input),
    folded = foldAccounting(v.history),
    p = folded.position,
    s = v.source,
    r = v.request;
  if (s.sequenceNo !== 1 || p.sequenceNo !== 1) fail('SEQUENCE_NOT_SUPPORTED');
  if (s.capitalPhase === 'CAPITAL_OUTCOME_APPLIED' || s.capitalPhase === 'NEXT_SEQUENCE_AVAILABLE')
    fail('SEQUENCE_ALREADY_APPLIED');
  if (
    s.currentPositionId !== p.positionId ||
    s.ownerId !== p.ownerId ||
    s.familyId !== p.familyId ||
    s.portfolioId !== p.portfolioId ||
    s.stockId !== p.stockId
  )
    fail('IDENTITY_MISMATCH');
  if (folded.assessment.availability !== 'AVAILABLE') fail('INCOMPLETE_ACTUAL_CHARGES');
  if (
    s.capitalPhase !== 'READY_TO_FINALIZE' ||
    s.financialCommandRevision !== folded.financialCommandRevision
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  if (
    !s.initialTargetPaise ||
    s.initialTargetPaise === '0' ||
    s.currentTargetPaise !== s.initialTargetPaise
  )
    fail('ALLOCATION_HISTORY_UNAVAILABLE');
  const expected = r.expectedRevisions;
  if (
    expected.streamRevision !== s.streamRevision ||
    expected.allocationRevision !== s.allocationRevision ||
    expected.financialCommandRevision !== s.financialCommandRevision ||
    expected.positionRevision !== p.positionRevision ||
    expected.targetRevision !== p.targetRevision ||
    r.expectedAccountingRevision !== folded.assessment.accountingRevision
  )
    fail('VERSION_CONFLICT');
  const lastAt = v.history.amendments.at(-1)?.recordedAt ?? p.lastRecordedAt;
  if (Date.parse(v.recordedAt) < Date.parse(lastAt)) fail('RECORDED_TIME_OUT_OF_ORDER');
  const calculated = capitalAmounts(
    p.purchaseNotional,
    v.history.base.command.request.execution.quantity,
    v.history.base.command.request.execution.executionPrice,
    folded.assessment.buyCharges!,
    folded.assessment.sellCharges!,
    s.currentTargetPaise,
  );
  const result = declaredCapitalOutcomeSchema.parse({
    policyVersion: DECLARED_CAPITAL_POLICY_VERSION,
    arithmeticPolicyVersion: CAPITAL_POLICY_VERSION,
    outcomeId: v.outcomeId,
    portfolioId: p.portfolioId,
    stockId: p.stockId,
    positionId: p.positionId,
    stock: p.stock,
    sequenceNo: 1,
    sourceAccounting: folded.assessment,
    chargeBindings: folded.views,
    originalEvidenceHash: v.originalEvidenceHash,
    stockReferenceVersion: p.basis.stockReferenceVersion,
    initialTargetPaise: s.initialTargetPaise,
    previousTargetPaise: s.currentTargetPaise,
    exactIncrement: calculated.exactIncrement,
    postedIncrementPaise: calculated.postedIncrementPaise,
    roundingDifference: calculated.roundingDifference,
    newTargetPaise: calculated.newTargetPaise,
    sourceRevisions: expected,
    appliedRevisions: {
      ...expected,
      streamRevision: next(s.streamRevision),
      financialCommandRevision: next(s.financialCommandRevision),
      allocationRevision: next(s.allocationRevision),
    },
    reason: r.reason,
    appliedAt: v.recordedAt,
    assurance: p.assurance,
  });
  if (JSON.stringify(result).length > DECLARED_CAPITAL_OUTCOME_LIMIT)
    fail('HISTORY_CAPACITY_EXCEEDED');
  return freezeAnalysis(result);
}
