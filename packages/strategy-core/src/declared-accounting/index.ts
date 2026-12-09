import {
  declaredAccountingInputSchema,
  declaredAccountingAssessmentSchema,
  DECLARED_ACCOUNTING_POLICY_VERSION,
  DECLARED_ACCOUNTING_PAYLOAD_LIMIT,
  freezeAnalysis,
} from '@darvas/contracts';
import { closePosition } from '../declared-closures/index.js';
import { DeclaredPurchaseError } from '../declared-purchases/index.js';
import { replayCharges } from './kernel.js';
/** Legacy policy remains separately validated; no relabeling of successor inputs. */
export function foldAccounting(input: unknown) {
  if (JSON.stringify(input).length > DECLARED_ACCOUNTING_PAYLOAD_LIMIT)
    throw new DeclaredPurchaseError('HISTORY_CAPACITY_EXCEEDED');
  const { base, amendments } = declaredAccountingInputSchema.parse(input);
  const closed = closePosition(base);
  const replay = replayCharges(base, closed.position, amendments, (values) =>
    declaredAccountingAssessmentSchema.parse({
      ...values,
      policyVersion: DECLARED_ACCOUNTING_POLICY_VERSION,
    }),
  );
  return freezeAnalysis({ ...replay, position: closed.position });
}
