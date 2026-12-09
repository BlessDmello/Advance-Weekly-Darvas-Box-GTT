import {
  declaredCapitalOutcomeSchema,
  declaredSuccessorCapitalOutcomeSchema,
  declaredCapitalOutcomeDtoSchema,
  declaredSuccessorCapitalOutcomeDtoSchema,
  declaredCapitalResponseSchema,
  DECLARED_SUCCESSOR_CAPITAL_POLICY_VERSION,
} from '@darvas/contracts';
export function capitalResponse(value: { outcome: unknown; revisions: unknown }) {
  const successor =
    (value.outcome as { policyVersion?: unknown })?.policyVersion ===
    DECLARED_SUCCESSOR_CAPITAL_POLICY_VERSION;
  const outcome = (
    successor ? declaredSuccessorCapitalOutcomeSchema : declaredCapitalOutcomeSchema
  ).parse(value.outcome);
  const keys = Object.keys(
    (successor ? declaredSuccessorCapitalOutcomeDtoSchema : declaredCapitalOutcomeDtoSchema).shape,
  );
  return declaredCapitalResponseSchema.parse({
    data: {
      revisions: value.revisions,
      outcome: Object.fromEntries(keys.map((k) => [k, outcome[k as keyof typeof outcome]])),
    },
  });
}
