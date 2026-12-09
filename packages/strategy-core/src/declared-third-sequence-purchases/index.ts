import {
  declaredThirdSequenceFoldInputSchema,
  declaredThirdSequencePositionSchema,
  DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION,
  DECLARED_THIRD_SEQUENCE_PURCHASE_PAYLOAD_LIMIT,
  manualRecordingAssuranceSchema,
  MANUAL_RECORDING_POLICY_VERSION,
  freezeAnalysis,
} from '@darvas/contracts';
import { foldPurchaseCommands } from '../declared-purchases/fold.js';
import { DeclaredPurchaseError } from '../declared-purchases/index.js';
function fail(code: string): never {
  throw new DeclaredPurchaseError(code);
}
/** A proposal only: the repository independently authenticates every predecessor and origin binding. */
export function foldThirdSequencePurchases(input: unknown) {
  if (JSON.stringify(input).length > DECLARED_THIRD_SEQUENCE_PURCHASE_PAYLOAD_LIMIT)
    fail('HISTORY_CAPACITY_EXCEEDED');
  const { identity, basis, origin, commands } = declaredThirdSequenceFoldInputSchema.parse(input);
  if (basis.compatibility !== 'DECLARED_COMPATIBLE') fail('UNIT_COMPATIBILITY_UNKNOWN');
  if (
    origin.portfolioId !== identity.portfolioId ||
    origin.stockId !== identity.stockId ||
    origin.priorPositionId === identity.positionId
  )
    fail('IDENTITY_MISMATCH');
  if (
    basis.unitScopeId !== origin.unitScopeId ||
    basis.stockReferenceVersion !== origin.stockReferenceVersion
  )
    fail('REFERENCE_REVIEW_REQUIRED');
  const first = commands[0]!;
  if (Date.parse(first.request.execution.executedAt) <= Date.parse(origin.priorSaleAt))
    fail('EXECUTION_ORDER_UNKNOWN');
  if (Date.parse(first.recordedAt) < Date.parse(origin.advancementRecordedAt))
    fail('RECORDED_TIME_OUT_OF_ORDER');
  const e = first.request.expectedRevisions,
    r = origin.originRevisions;
  if (
    e.positionRevision !== 0 ||
    e.targetRevision !== 0 ||
    e.streamRevision !== r.streamRevision ||
    e.financialCommandRevision !== r.financialCommandRevision ||
    e.allocationRevision !== r.allocationRevision
  )
    fail('VERSION_CONFLICT');
  const state = foldPurchaseCommands(identity, basis, commands, (v) =>
    declaredThirdSequencePositionSchema.parse({
      ...v,
      policyVersion: DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION,
      sequenceNo: 3,
      origin,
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
  // Stock-control revisions continue from advancement; position revisions are local to this position.
  for (let i = 0; i < commands.length; i++) {
    const v = commands[i]!.request.expectedRevisions;
    if (
      v.streamRevision !== r.streamRevision + i ||
      v.allocationRevision !== r.allocationRevision + i ||
      v.financialCommandRevision !== r.financialCommandRevision + i
    )
      fail('VERSION_CONFLICT');
  }
  return freezeAnalysis({
    identity,
    basis,
    origin,
    commands,
    position: state!,
    actionable: false as const,
  });
}
