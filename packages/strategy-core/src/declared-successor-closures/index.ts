import {
  declaredSuccessorCloseInputSchema,
  declaredSuccessorClosedPositionSchema,
  DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION,
  freezeAnalysis,
} from '@darvas/contracts';
import { foldSuccessorPurchases } from '../declared-successor-purchases/index.js';
import { validateDeclaredClosure } from '../declared-closures/validation.js';
import { DeclaredPurchaseError } from '../declared-purchases/index.js';
/** Unverified declared closure only; no capital, market evidence or external effects. */
export function closePosition(input: unknown) {
  const { purchases, command } = declaredSuccessorCloseInputSchema.parse(input),
    folded = foldSuccessorPurchases(purchases);
  const r = folded.origin.originRevisions,
    n = folded.commands.length,
    e = command.request.expectedRevisions;
  if (
    e.streamRevision !== r.streamRevision + n ||
    e.allocationRevision !== r.allocationRevision + n
  )
    throw new DeclaredPurchaseError('VERSION_CONFLICT');
  const position = declaredSuccessorClosedPositionSchema.parse({
    ...validateDeclaredClosure(folded, command),
    policyVersion: DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION,
    sequenceNo: 2,
    origin: folded.origin,
  });
  return freezeAnalysis({ purchases: folded, command, position, actionable: false as const });
}
