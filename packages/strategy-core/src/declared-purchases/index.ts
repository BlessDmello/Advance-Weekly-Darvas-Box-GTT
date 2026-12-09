import {
  declaredFoldInputSchema,
  declaredPositionSchema,
  manualRecordingAssuranceSchema,
  MANUAL_RECORDING_POLICY_VERSION,
  freezeAnalysis,
} from '@darvas/contracts';
import { foldPurchaseCommands } from './fold.js';

export class DeclaredPurchaseError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
const fail = (code: string): never => {
  throw new DeclaredPurchaseError(code);
};
/** Complete bounded fold, not authentication or independent execution verification. */
export function foldPurchases(input: unknown) {
  if (JSON.stringify(input).length > 1_048_576) fail('HISTORY_CAPACITY_EXCEEDED');
  const { identity, basis, commands } = declaredFoldInputSchema.parse(input);
  if (basis.compatibility !== 'DECLARED_COMPATIBLE') fail('UNIT_COMPATIBILITY_UNKNOWN');
  const state = foldPurchaseCommands(identity, basis, commands, (v) =>
    declaredPositionSchema.parse({
      ...v,
      policyVersion: MANUAL_RECORDING_POLICY_VERSION,
      sequenceNo: 1,
      assurance: manualRecordingAssuranceSchema.parse({
        policyVersion: MANUAL_RECORDING_POLICY_VERSION,
        evidenceKind: 'USER_DECLARED',
        brokerVerification: 'UNVERIFIED',
        strategyCompliance: 'UNASSESSED',
        screeningReady: false,
        actionable: false,
      }),
    }),
  );
  return freezeAnalysis({ identity, basis, commands, position: state, actionable: false as const });
}
