import { expect, it, vi } from 'vitest';
import type { MarketReferencePolicy } from '@darvas/contracts';
import { syntheticPublishedBundle } from '../../../../../packages/strategy-core/tests/published-analysis-fixtures.js';
import { createPublishedAnalysisService } from './service.js';
const policy: MarketReferencePolicy = { stocks: [], calendars: [], priceSources: [] };
it('captures server providers and accepts only a stock selection at its call boundary', async () => {
  const bundle = syntheticPublishedBundle();
  const load = vi.fn(async () => ({ kind: 'LOADED' as const, bundle }));
  const service = createPublishedAnalysisService({
    repository: async () => ({ load }),
    policy: () => policy,
    trustedContext: () => bundle.time,
  });
  const result = await service.analyze(bundle.stock.stockId);
  expect(load).toHaveBeenCalledWith({ stockId: bundle.stock.stockId, policy, time: bundle.time });
  expect(result.kind).toBe('DIAGNOSTIC');
  expect(result.actionable).toBe(false);
});
it('does not log or leak underlying connection failures', async () => {
  const bundle = syntheticPublishedBundle();
  const service = createPublishedAnalysisService({
    repository: async () => {
      throw Error('Sensitive driver detail');
    },
    policy: () => policy,
    trustedContext: () => bundle.time,
  });
  expect(await service.analyze(bundle.stock.stockId)).toEqual({
    kind: 'LOAD_FAILURE',
    code: 'READ_FAILED',
    actionable: false,
  });
});
it('preserves explicit missing-publication failures without fabricated analysis', async () => {
  const bundle = syntheticPublishedBundle();
  const service = createPublishedAnalysisService({
    repository: async () => ({
      load: async () => ({
        kind: 'LOAD_FAILURE' as const,
        code: 'NO_PUBLISHED_DATA' as const,
        actionable: false as const,
      }),
    }),
    policy: () => policy,
    trustedContext: () => bundle.time,
  });
  expect(await service.analyze(bundle.stock.stockId)).toEqual({
    kind: 'LOAD_FAILURE',
    code: 'NO_PUBLISHED_DATA',
    actionable: false,
  });
});
it('rejects a supplied READY promotion before computation', async () => {
  const bundle = syntheticPublishedBundle();
  Object.assign(bundle.publication, { derivedStatus: 'READY' });
  const service = createPublishedAnalysisService({
    repository: async () => ({ load: async () => ({ kind: 'LOADED' as const, bundle }) }),
    policy: () => policy,
    trustedContext: () => bundle.time,
  });
  expect((await service.analyze(bundle.stock.stockId)).kind).toBe('LOAD_FAILURE');
});
