import {
  declaredSequenceInputSchema,
  declaredSequenceResultSchema,
  DECLARED_SEQUENCE_POLICY_VERSION,
  freezeAnalysis,
} from '@darvas/contracts';
import { sequenceTransition, validateSequencePayload } from './transition.js';
/** First-sequence-only declared transition. Strict execution-evidence reducers are unchanged. */
export function advanceSequence(input: unknown) {
  validateSequencePayload(input);
  const v = declaredSequenceInputSchema.parse(input);
  return freezeAnalysis(
    declaredSequenceResultSchema.parse(sequenceTransition(v, 1, DECLARED_SEQUENCE_POLICY_VERSION)),
  );
}
