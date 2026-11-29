import {
  publishedAnalysisLoadResultSchema,
  analysisTimeContextSchema,
  marketReferencePolicySchema,
  freezeAnalysis,
} from '@darvas/contracts';
import type {
  AnalysisTimeContext,
  MarketReferencePolicy,
  FrozenAnalysis,
  PublishedAnalysisLoadResult,
} from '@darvas/contracts';
import { analysis } from '@darvas/strategy-core';

type Repository = {
  load(input: {
    stockId: string;
    policy: unknown;
    time: unknown;
  }): Promise<FrozenAnalysis<PublishedAnalysisLoadResult>>;
};
/** Internal composition only. No route, defaults, env loading or startup execution. */
export function createPublishedAnalysisService(dependencies: {
  repository(): Promise<Repository>;
  policy(): MarketReferencePolicy;
  trustedContext(): AnalysisTimeContext;
}) {
  return {
    async analyze(stockId: string) {
      try {
        const policy = freezeAnalysis(marketReferencePolicySchema.parse(dependencies.policy()));
        const time = freezeAnalysis(analysisTimeContextSchema.parse(dependencies.trustedContext()));
        const loaded = publishedAnalysisLoadResultSchema.parse(
          await (await dependencies.repository()).load({ stockId, policy, time }),
        );
        if (loaded.kind === 'LOAD_FAILURE') return freezeAnalysis(loaded);
        return analysis.analyzePublishedSnapshot(loaded.bundle, time);
      } catch {
        return freezeAnalysis({
          kind: 'LOAD_FAILURE' as const,
          code: 'READ_FAILED' as const,
          actionable: false as const,
        });
      }
    },
  };
}
