import {
  declaredThirdSequenceCloseInputSchema,
  declaredThirdSequenceClosedPositionSchema,
  DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION,
  freezeAnalysis,
} from '@darvas/contracts';
import { foldThirdSequencePurchases } from '../declared-third-sequence-purchases/index.js';
import { validateDeclaredClosure } from '../declared-closures/validation.js';
import { DeclaredPurchaseError } from '../declared-purchases/index.js';
/** Unverified declared closure only; no capital, market evidence or external effects. */
export function closePosition(input: unknown) {
  const { purchases, command } = declaredThirdSequenceCloseInputSchema.parse(input),
    folded = foldThirdSequencePurchases(purchases);
  const r = folded.origin.originRevisions,
    n = folded.commands.length,
    e = command.request.expectedRevisions;
  if (
    e.streamRevision !== r.streamRevision + n ||
    e.allocationRevision !== r.allocationRevision + n
  )
    throw new DeclaredPurchaseError('VERSION_CONFLICT');
  const position = declaredThirdSequenceClosedPositionSchema.parse({
    ...validateDeclaredClosure(folded, command),
    policyVersion: DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION,
    sequenceNo: 3,
    origin: folded.origin,
  });
  return freezeAnalysis({ purchases: folded, command, position, actionable: false as const });
}
