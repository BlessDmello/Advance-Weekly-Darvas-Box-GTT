import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { createPublishedAnalysisRepository, marketFingerprint } from '@darvas/database';
import { screeningAssessmentSchema } from '@darvas/contracts';
import { analysis } from '@darvas/strategy-core';
import { createTrustedReadinessService } from '../../apps/api/src/modules/analysis/readiness.js';
import { startAuthFixture } from '../support/mongo.js';
import { createSyntheticScreeningAcceptance } from '../support/synthetic-screening-acceptance.js';
import type { SyntheticScreeningCase } from '../support/synthetic-screening-acceptance.js';

let fixture: Awaited<ReturnType<typeof startAuthFixture>>;
let world: Awaited<ReturnType<typeof createSyntheticScreeningAcceptance>> | undefined;
beforeAll(async () => {
  fixture = await startAuthFixture();
});
afterEach(async () => {
  await world?.closeArchive();
  world = undefined;
});
afterAll(async () => {
  await fixture?.close();
});
async function setup(scenario: SyntheticScreeningCase = 'ELIGIBLE') {
  world = await createSyntheticScreeningAcceptance(fixture, scenario);
  return world;
}

it.each([
  ['ELIGIBLE', 'BULL', 'BUY_AVERAGE_OUT', 'ELIGIBLE'],
  ['BULL_CAR_NEGATIVE', 'BULL', 'AVOID_HOLD', 'NOT_ELIGIBLE'],
  ['BEAR_CAR_POSITIVE', 'BEAR', 'BUY_AVERAGE_OUT', 'NOT_ELIGIBLE'],
  ['FLAT_NEGATIVE', 'UNCONFIRMED', 'AVOID_HOLD', 'NOT_ELIGIBLE'],
] as const)(
  'accepts the complete artificial %s workflow without activating production',
  async (scenario, dma, car, combined) => {
    const w = await setup(scenario);
    await w.approve();
    const result = await w.accept();
    expect(result.status).toBe('READY');
    expect(result.scope).toBe('SYNTHETIC_TEST_ONLY');
    expect(result.actionable).toBe(false);
    expect(result.evaluated?.dma?.classification).toBe(dma);
    expect(result.evaluated?.car?.classification).toBe(car);
    expect(result.eligibility?.status).toBe(combined);
    expect(result.production).toMatchObject({
      status: 'UNAVAILABLE',
      screeningEnabled: false,
      actionable: false,
      publicationDerivedStatus: 'DEFERRED',
      reasons: ['SCREENING_DISABLED'],
    });
    expect(
      screeningAssessmentSchema.safeParse({ ...result.production, status: 'READY' }).success,
    ).toBe(false);
  },
);

it('independently binds original source, adjustment methodology and final EOD bytes to one complete generation', async () => {
  const w = await setup();
  await w.approve();
  const snapshot = await w.capture(),
    originals = await w.originalHashes(),
    completion = w.completion();
  expect(snapshot.bundle.rows).toHaveLength(200);
  expect(snapshot.bundle.rows.every((r) => r.datasetRevision === 7)).toBe(true);
  expect(snapshot.bundle.contentHash).toBe(marketFingerprint(snapshot.bundle.rows));
  expect(snapshot.approval?.content.generation.contentHash).toBe(snapshot.bundle.contentHash);
  expect(snapshot.approval?.packageHash).toBe(marketFingerprint(snapshot.approval!.content));
  expect(snapshot.bundle.sources[0]!.sha256).toBe(originals.price);
  expect(snapshot.approval?.content.sources[0]!.sha256).toBe(originals.price);
  expect(snapshot.approval?.content.artifacts[0]!.sha256).toBe(originals.method);
  expect(completion.artifacts[0]!.sha256).toBe(originals.method);
  expect(completion.eod.sha256).toBe(originals.eod);
  expect(w.f.primary.id).not.toBe(w.f.secondary.id);
  expect(snapshot.authority).not.toBeNull();
  expect(await w.repository.validateAuthority(snapshot.authority)).toBe(true);
  expect(await w.provider.isCurrent(completion)).toBe(true);
  expect(snapshot.bundle.references.calendar!.days).toHaveLength(367);
  expect(
    snapshot.bundle.references.calendar!.days.find((d) => d.sessionDate === '2026-11-21'),
  ).toMatchObject({ isOpen: true, closeTimeLocal: '13:00' });
  expect(
    snapshot.bundle.references.calendar!.days.find((d) => d.sessionDate === '2026-11-27'),
  ).toMatchObject({ isOpen: true, closeTimeLocal: '18:00' });
  expect(completion.schedule.dailyBarCompletedAt).toBe('2026-11-27T12:30:00.000Z');
  expect(completion.eod.availableAt).toBe('2026-11-27T13:00:00.000Z');
  const result = await w.accept();
  expect(result.eligibility?.status).toBe('ELIGIBLE');
  expect(result.evaluated?.dma?.cmp).toBe('101');
  for (const window of ['sma50', 'sma100', 'sma200'] as const)
    expect(result.evaluated?.dma?.[window].value).toBe('100');
  expect(result.evaluated?.car?.counts).toEqual({
    expectedHighSessions: 200,
    observedHighSessions: 200,
    expectedAnchoredCloses: 10,
    genuineAnchoredCloses: 10,
  });
  expect(result.evaluated?.car?.latestMeans.at(-1)?.value).toEqual({
    numerator: '193',
    denominator: '2',
  });
  expect(result.evaluated?.car?.comparisons).toEqual(Array<boolean>(9).fill(true));
});

it('returns no screening result when provenance approval is missing', async () => {
  const w = await setup(),
    result = await w.accept();
  expect(result.status).toBe('UNAVAILABLE');
  expect(result.production.reasons).toContain('APPROVAL_MISSING');
  expect(result.eligibility).toBeNull();
});
it('rejects revoked evidence while retaining its audit history', async () => {
  const w = await setup();
  await w.approve();
  await w.revoke();
  const result = await w.accept();
  expect(result.production.reasons).toContain('APPROVAL_REVOKED');
  expect(result.eligibility).toBeNull();
  expect(await w.f.gov.Event.countDocuments({ packageHash: w.f.evidence.packageHash })).toBe(3);
});
it('rejects a changed stored generation hash instead of mixing data and approval', async () => {
  const w = await setup();
  await w.approve();
  await w.f.models.Stock.collection.updateOne(
    {},
    { $set: { 'publication.sourceRevisionKey': '9'.repeat(64) } },
  );
  const result = await w.accept();
  expect(result.status).toBe('UNAVAILABLE');
  expect(result.production.receipt).toBeNull();
  expect(result.eligibility).toBeNull();
});
it.each([
  ['MISSING_SESSION', 'MISSING_EXPECTED_SESSIONS', 'INSUFFICIENT_DATA'],
  ['STALE', 'STALE_DATA', 'UNAVAILABLE'],
  ['ANCHOR_TIE', 'ANCHOR_TIE_UNRESOLVED', 'UNAVAILABLE'],
] as const)(
  'preserves %s as a data-readiness failure, not a negative stock classification',
  async (scenario, reason, status) => {
    const w = await setup(scenario);
    await w.approve();
    const result = await w.accept();
    expect(result.status).toBe(status);
    expect(result.production.reasons).toContain(reason);
    expect(result.eligibility).toBeNull();
  },
);
it('does not let a valid final EOD report certify unknown later calendar coverage or freshness', async () => {
  const w = await setup();
  await w.approve();
  w.changeAsOf('2026-11-30T06:30:00.000Z');
  const result = await w.accept();
  expect(result.production.reasons).toContain('CALENDAR_COVERAGE_UNKNOWN');
  expect(result.production.reasons).toContain('FRESHNESS_UNKNOWN');
  expect(result.eligibility).toBeNull();
});
it('requires final EOD evidence even with approved adjusted prices and complete history', async () => {
  const w = await setup();
  await w.approve();
  w.missingEod();
  const result = await w.accept();
  expect(result.production.reasons).toEqual(['EOD_EVIDENCE_MISSING']);
  expect(result.eligibility).toBeNull();
});
it.each(['RAW', 'MIXED_VERSIONS'] as const)(
  'refuses to approve %s prices for the trusted adjusted pathway',
  async (scenario) => {
    const w = await setup(scenario);
    await expect(w.approve()).rejects.toThrow('ADJUSTMENT_OR_SOURCE_CONFLICT');
    expect(await w.f.gov.Event.countDocuments({ outcome: 'APPROVED' })).toBe(0);
    expect((await w.accept()).eligibility).toBeNull();
  },
);
it.each(['publication', 'approval'] as const)(
  'denies an assessment when %s changes after snapshot capture',
  async (race) => {
    const w = await setup();
    await w.approve();
    const result = await w.accept(race === 'publication' ? w.publishNext : w.supersede);
    expect(result.production.reasons).toEqual(['AUTHORITY_CHANGED']);
    expect(result.production.receipt).toBeNull();
    expect(result.eligibility).toBeNull();
    if (race === 'publication') expect((await w.accept()).eligibility).toBeNull();
  },
);
it('invalidates replayed receipts after revocation and rejects a forged completion binding', async () => {
  const w = await setup();
  await w.approve();
  const service = w.createService(),
    result = await service.assess(w.f.bundle.stock.stockId);
  expect(result.receipt).not.toBeNull();
  expect(await service.validateReceipt(w.f.bundle.stock.stockId, result.receipt)).toBe(true);
  expect(
    await service.validateReceipt(w.f.bundle.stock.stockId, {
      ...result.receipt!,
      completionHash: '0'.repeat(64),
    }),
  ).toBe(false);
  await w.revoke();
  expect(await service.validateReceipt(w.f.bundle.stock.stockId, result.receipt)).toBe(false);
});
it('invalidates a receipt at a different explicit evaluation instant', async () => {
  const w = await setup();
  await w.approve();
  const service = w.createService(),
    result = await service.assess(w.f.bundle.stock.stockId);
  w.changeAsOf('2026-11-29T07:00:00.000Z');
  expect(await service.validateReceipt(w.f.bundle.stock.stockId, result.receipt)).toBe(false);
});
it('denies a Member despite an exact-package capability grant', async () => {
  const w = await setup();
  await w.f.connection
    .db!.collection('users')
    .updateOne(
      { _id: new w.f.connection.base.Types.ObjectId(w.f.primary.id) },
      { $set: { role: 'MEMBER' } },
    );
  const before = await w.f.gov.Event.countDocuments({});
  await expect(w.approve()).rejects.toThrow('UNAUTHORIZED');
  expect(await w.f.gov.Event.countDocuments({})).toBe(before);
});
it('denies an Admin without the separately granted global approval capability', async () => {
  const w = await setup();
  w.f.capability.grants = [];
  await w.f.provision();
  const before = await w.f.gov.Event.countDocuments({});
  await expect(w.approve()).rejects.toThrow('APPROVAL_CAPABILITY_REQUIRED');
  expect(await w.f.gov.Event.countDocuments({})).toBe(before);
});
it('rejects tampered original methodology bytes before storing an approval', async () => {
  const w = await setup();
  await w.tamperMethod();
  await expect(w.approve()).rejects.toThrow('ARTIFACT_CHECKSUM_OR_CHANGE');
  expect(await w.f.gov.Event.countDocuments({ outcome: 'APPROVED' })).toBe(0);
});
it('fails closed if independently bound completion evidence becomes invalid after approval', async () => {
  const w = await setup();
  await w.approve();
  await w.tamperMethod();
  const result = await w.accept();
  expect(result.status).toBe('UNAVAILABLE');
  expect(result.eligibility).toBeNull();
});
it('performs no database mutations during the complete read-only acceptance pathway', async () => {
  const w = await setup();
  await w.approve();
  const before = await w.stateHash();
  expect((await w.accept()).eligibility?.status).toBe('ELIGIBLE');
  expect(await w.stateHash()).toBe(before);
});
it('keeps the diagnostic and provider-free production pathways unavailable despite synthetic approval', async () => {
  const w = await setup();
  await w.approve();
  const loaded = await createPublishedAnalysisRepository(w.f.connection).load({
    stockId: w.f.bundle.stock.stockId,
    policy: w.f.policy,
    time: w.context.time,
  });
  expect(loaded.kind).toBe('LOADED');
  if (loaded.kind === 'LOADED') {
    const diagnostic = analysis.analyzePublishedSnapshot(loaded.bundle, w.context.time);
    expect(diagnostic.kind).toBe('DIAGNOSTIC');
    if (diagnostic.kind === 'DIAGNOSTIC') expect(diagnostic.eligibility.status).toBe('UNAVAILABLE');
  }
  const service = createTrustedReadinessService({
    repository: async () => w.repository,
    context: () => w.context,
  });
  expect((await service.assess(w.f.bundle.stock.stockId)).reasons).toEqual([
    'COMPLETION_PROVIDER_UNAVAILABLE',
  ]);
  const untrusted = { stockId: w.f.bundle.stock.stockId, ready: true, provider: 'synthetic' };
  // @ts-expect-error Deliberately exercise rejected untrusted runtime input.
  const rejected = await service.assess(untrusted);
  expect(rejected.reasons).toEqual(['INVALID_REQUEST']);
  expect(await w.f.gov.Event.countDocuments({ outcome: 'APPROVED' })).toBe(1);
});
