import { expect, it, vi } from 'vitest';
import { createTrustedReadinessService } from './readiness.js';
import type { CompletionAuthorityProvider } from './readiness.js';
import {
  syntheticReadinessSnapshot,
  syntheticCompletion,
  syntheticReadinessVersions,
} from '../../../../../packages/strategy-core/tests/readiness-fixtures.js';
function setup() {
  const snapshot = syntheticReadinessSnapshot(),
    evidence = syntheticCompletion(snapshot);
  const repository = {
    captureReadiness: vi.fn(async () => structuredClone(snapshot)),
    validateAuthority: vi.fn(async () => true),
  };
  const provider = {
    issuerId: evidence.issuerId,
    authorityVersion: evidence.authorityVersion,
    resolve: vi.fn<CompletionAuthorityProvider['resolve']>(async () => structuredClone(evidence)),
    isCurrent: vi.fn(async () => true),
  };
  const context = {
    time: snapshot.bundle.time,
    policy: { stocks: [], calendars: [], priceSources: [] },
    versions: syntheticReadinessVersions,
  };
  const service = createTrustedReadinessService({
    repository: async () => repository,
    context: () => context,
    completionProvider: provider,
  });
  return { snapshot, evidence, repository, provider, context, service };
}
it('cannot emit production READY or ELIGIBLE even with a complete synthetic provider', async () => {
  const f = setup(),
    result = await f.service.assess(f.snapshot.bundle.stock.stockId);
  expect(result.status).toBe('UNAVAILABLE');
  expect(result.reasons).toContain('SCREENING_DISABLED');
  expect(result.evaluation?.outcome).toBe('PREREQUISITES_SATISFIED');
  expect(result.receipt).not.toBeNull();
  expect(result.actionable).toBe(false);
  expect(JSON.stringify(result)).not.toContain('ELIGIBLE');
});
it('missing completion authority fails closed without inventing a provider', async () => {
  const f = setup();
  const service = createTrustedReadinessService({
    repository: async () => f.repository,
    context: () => f.context,
  });
  expect((await service.assess(f.snapshot.bundle.stock.stockId)).reasons).toContain(
    'COMPLETION_PROVIDER_UNAVAILABLE',
  );
  expect(f.repository.captureReadiness).not.toHaveBeenCalled();
});
it.each(['revocation', 'provider', 'context'] as const)(
  'detects concurrent %s changes in its bounded final validation',
  async (what) => {
    const f = setup();
    if (what === 'revocation') f.repository.validateAuthority.mockResolvedValue(false);
    if (what === 'provider')
      f.provider.isCurrent.mockResolvedValueOnce(true).mockResolvedValue(false);
    if (what === 'context')
      f.repository.captureReadiness.mockImplementation(async () => {
        f.context.versions = {
          ...syntheticReadinessVersions,
          dma: 'changed-policy' as typeof syntheticReadinessVersions.dma,
        };
        return structuredClone(f.snapshot);
      });
    const result = await f.service.assess(f.snapshot.bundle.stock.stockId);
    expect(result.receipt).toBeNull();
    expect(result.status).toBe('UNAVAILABLE');
    expect(result.reasons).toContain(
      what === 'provider' ? 'COMPLETION_AUTHORITY_CHANGED' : 'AUTHORITY_CHANGED',
    );
    expect(f.repository.captureReadiness).toHaveBeenCalledTimes(1);
  },
);
it('rejects provider identity mismatch without relying on a VERIFIED flag', async () => {
  const f = setup();
  f.evidence.issuerId = 'unrecognized';
  expect((await f.service.assess(f.snapshot.bundle.stock.stockId)).reasons).toContain(
    'COMPLETION_CONTEXT_MISMATCH',
  );
});
it('returns sanitized infrastructure failure without exposing driver errors', async () => {
  const f = setup();
  f.repository.captureReadiness.mockRejectedValue(new Error('synthetic-sensitive-driver-detail'));
  const result = await f.service.assess(f.snapshot.bundle.stock.stockId);
  expect(result.reasons).toEqual(['READ_FAILED']);
  expect(JSON.stringify(result)).not.toContain('sensitive');
});
it('replayed or altered assessment receipts never bypass fresh authority validation', async () => {
  const f = setup(),
    first = await f.service.assess(f.snapshot.bundle.stock.stockId);
  expect(await f.service.validateReceipt(f.snapshot.bundle.stock.stockId, first.receipt)).toBe(
    true,
  );
  f.repository.validateAuthority.mockResolvedValue(false);
  expect(await f.service.validateReceipt(f.snapshot.bundle.stock.stockId, first.receipt)).toBe(
    false,
  );
});
it('does not accept caller objects containing READY, role or provider overrides', async () => {
  const f = setup();
  const result = await f.service.assess({
    stockId: f.snapshot.bundle.stock.stockId,
    ready: true,
    role: 'ADMIN',
  } as unknown as string);
  expect(result.reasons).toEqual(['INVALID_REQUEST']);
  expect(f.provider.resolve).not.toHaveBeenCalled();
});
it('missing or stale final EOD evidence cannot produce a receipt', async () => {
  const f = setup();
  f.evidence.validUntil = '2026-11-28T00:00:00.000Z';
  const result = await f.service.assess(f.snapshot.bundle.stock.stockId);
  expect(result.reasons).toContain('COMPLETION_EXPIRED');
  expect(result.receipt).toBeNull();
});
it('distinguishes a configured provider with no final report from an absent provider', async () => {
  const f = setup();
  f.provider.resolve.mockResolvedValue(null);
  expect((await f.service.assess(f.snapshot.bundle.stock.stockId)).reasons).toEqual([
    'EOD_EVIDENCE_MISSING',
  ]);
});
