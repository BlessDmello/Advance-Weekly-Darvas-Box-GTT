import type { ClientSession } from 'mongoose';
import type {
  declaredSuccessorCloseInputSchema,
  declaredSuccessorClosedRecordSchema,
} from '@darvas/contracts';
import type { Ports, Actor } from './portfolio-declared-context.js';
import { verifySuccessorCapitalProof } from './portfolio-successor-capital.js';
import { readChargeHistory } from './portfolio-charge-history.js';
/** Acyclic successor charge/capital proof. The caller validates origin and closure. */
export async function readSuccessorAccountingEvidence(
  p: Ports,
  actor: Actor,
  base: ReturnType<typeof declaredSuccessorCloseInputSchema.parse>,
  position: ReturnType<typeof declaredSuccessorClosedRecordSchema.parse>,
  session: ClientSession,
) {
  const history = await readChargeHistory(p, actor, base, position, session);
  const appliedOutcome = await verifySuccessorCapitalProof(
    p,
    actor,
    base,
    position,
    history,
    session,
  );
  return { ...history, appliedOutcome };
}
