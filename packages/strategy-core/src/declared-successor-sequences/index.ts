import {
  declaredSuccessorSequenceInputSchema,
  declaredSuccessorSequenceResultSchema,
  DECLARED_SUCCESSOR_SEQUENCE_POLICY_VERSION,
  freezeAnalysis,
} from '@darvas/contracts';
import { sequenceTransition, validateSequencePayload } from '../declared-sequences/transition.js';
/** Only 2 -> 3. No money calculation, execution, authority bypass or side effect. */
export function advanceSequence(input: unknown) {
  validateSequencePayload(input);
  const v = declaredSuccessorSequenceInputSchema.parse(input);
  return freezeAnalysis(
    declaredSuccessorSequenceResultSchema.parse(
      sequenceTransition(v, 2, DECLARED_SUCCESSOR_SEQUENCE_POLICY_VERSION),
    ),
  );
}
