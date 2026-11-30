import { readiness, eligibility } from '@darvas/strategy-core';
import type {
  TrustedReadinessSnapshot,
  NseCompletionEvidence,
  FrozenAnalysis,
  ReadinessEvaluation,
} from '@darvas/contracts';
import { syntheticReadinessVersions } from '../../packages/strategy-core/tests/readiness-fixtures.js';

/** Test-only READY/eligibility adapter. Outside production builds/exports/routes; no environment switch. */
export function assessSyntheticReadiness(
  snapshot: FrozenAnalysis<TrustedReadinessSnapshot>,
  completion: NseCompletionEvidence,
) {
  const evaluated = readiness.evaluateReadiness(snapshot, completion, syntheticReadinessVersions);
  return composeSyntheticScreening(evaluated);
}

/** Compose only in excluded test code, after the acceptance harness validates current authority. */
export function composeSyntheticScreening(evaluated: FrozenAnalysis<ReadinessEvaluation>) {
  if (evaluated.outcome !== 'PREREQUISITES_SATISFIED')
    return {
      scope: 'SYNTHETIC_TEST_ONLY' as const,
      status: evaluated.outcome,
      evaluated,
      eligibility: null,
      actionable: false as const,
    };
  const context = evaluated.lineage!,
    d = evaluated.evaluationSession!;
  const combined = eligibility.calculateEligibility({
    dma: evaluated.dma,
    car: evaluated.car,
    readiness: {
      evaluationSession: d,
      context,
      independentlyVerified: true,
      priceProvenanceVerified: true,
      completedThroughSession: d,
      quality: {
        valid: true,
        complete: true,
        freshness: 'FRESH',
        expectedSession: d,
        latestSession: d,
        calendarVersion: context.calendarVersion,
        missingSessions: [],
        missingSessionCount: 0,
        blockingErrorCount: 0,
        warningCount: 0,
      },
      publication: {
        verified: true,
        datasetRevision: context.datasetRevision,
        contentHash: context.contentHash,
        asOfSession: d,
        derivedStatus: 'READY',
      },
    },
  });
  return {
    scope: 'SYNTHETIC_TEST_ONLY' as const,
    status: 'READY' as const,
    evaluated,
    eligibility: combined,
    actionable: false as const,
  };
}
