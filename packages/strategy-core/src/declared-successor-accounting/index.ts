import {
  declaredSuccessorAccountingInputSchema,
  declaredSuccessorAccountingAssessmentSchema,
  DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION,
  DECLARED_ACCOUNTING_PAYLOAD_LIMIT,
  freezeAnalysis,
} from '@darvas/contracts';
import { closePosition } from '../declared-successor-closures/index.js';
import { DeclaredPurchaseError } from '../declared-purchases/index.js';
import { replayCharges } from '../declared-accounting/kernel.js';
/** Sequence-2 accounting never invokes the legacy closure policy or applies capital. */
export function foldAccounting(input: unknown) {
  if (JSON.stringify(input).length > DECLARED_ACCOUNTING_PAYLOAD_LIMIT)
    throw new DeclaredPurchaseError('HISTORY_CAPACITY_EXCEEDED');
  const { base, amendments } = declaredSuccessorAccountingInputSchema.parse(input);
  const closed = closePosition(base),
    r = base.command.request.expectedRevisions;
  for (const [i, c] of amendments.entries()) {
    if (
      c.request.expectedRevisions.streamRevision !== r.streamRevision + 1 + i ||
      c.request.expectedRevisions.allocationRevision !== r.allocationRevision + 1 + i
    )
      throw new DeclaredPurchaseError('VERSION_CONFLICT');
  }
  const replay = replayCharges(base, closed.position, amendments, (values) =>
    declaredSuccessorAccountingAssessmentSchema.parse({
      ...values,
      policyVersion: DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION,
      sequenceNo: 2,
    }),
  );
  return freezeAnalysis({ ...replay, position: closed.position });
}
