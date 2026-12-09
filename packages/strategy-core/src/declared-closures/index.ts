import {
  declaredCloseInputSchema,
  declaredClosedPositionSchema,
  freezeAnalysis,
} from '@darvas/contracts';
import { foldPurchases } from '../declared-purchases/index.js';
import { validateDeclaredClosure } from './validation.js';
/** Legacy policy wrapper retains every evidence and sequence constraint. */
export function closePosition(input: unknown) {
  const { purchases, command } = declaredCloseInputSchema.parse(input),
    folded = foldPurchases(purchases);
  const position = declaredClosedPositionSchema.parse(validateDeclaredClosure(folded, command));
  return freezeAnalysis({ purchases: folded, command, position, actionable: false as const });
}
