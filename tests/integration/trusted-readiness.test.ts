import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { marketFingerprint, createPublishedAnalysisRepository } from '@darvas/database';
import { readiness, analysis } from '@darvas/strategy-core';
import { createTrustedReadinessService } from '../../apps/api/src/modules/analysis/readiness.js';
import { startAuthFixture } from '../support/mongo.js';
import { seedGovernanceFixture } from '../support/governance-fixtures.js';
import { assessSyntheticReadiness } from '../support/synthetic-readiness.js';
import {
  extendSyntheticCalendar,
  syntheticCompletion,
  syntheticReadinessVersions,
} from '../../packages/strategy-core/tests/readiness-fixtures.js';
let fixture: Awaited<ReturnType<typeof startAuthFixture>>,
  f: Awaited<ReturnType<typeof seedGovernanceFixture>>,
  head: string;
beforeAll(async () => {
  fixture = await startAuthFixture();
});
afterAll(async () => {
  await fixture?.close();
});
afterEach(() => vi.restoreAllMocks());
beforeEach(async () => {
  f = await seedGovernanceFixture(fixture, extendSyntheticCalendar);
  await f.propose();
  head = (await f.approve()).eventId;
});
const capture = () =>
  f.repository.captureReadiness({
    stockId: f.evidence.content.stockId,
    policy: f.policy,
    time: f.bundle.time,
  });
async function service(afterCapture?: () => Promise<void>) {
  const snapshot = await capture(),
    completion = syntheticCompletion(snapshot);
  return createTrustedReadinessService({
    repository: async () => ({
      captureReadiness: async () => {
        const captured = await capture();
        await afterCapture?.();
        return captured;
      },
      validateAuthority: (input) => f.repository.validateAuthority(input),
    }),
    context: () => ({
      time: f.bundle.time,
      policy: f.policy,
      versions: syntheticReadinessVersions,
    }),
    completionProvider: {
      issuerId: completion.issuerId,
      authorityVersion: completion.authorityVersion,
      resolve: async () => completion,
      isCurrent: async () => true,
    },
  });
}
async function stateHash() {
  fixture.assertOwned();
  const db = f.connection.db!,
    collections = await db.listCollections({}, { nameOnly: true }).toArray(),
    records = [];
  for (const c of collections.sort((a, b) => a.name.localeCompare(b.name)))
    records.push({
      name: c.name,
      rows: await db.collection(c.name).find({}).sort({ _id: 1 }).toArray(),
    });
  return marketFingerprint(records);
}
it('loads matching publication and governance evidence in a frozen, read-only snapshot', async () => {
  const before = await stateHash(),
    snapshot = await capture();
  expect(snapshot.authority?.packageHash).toBe(f.evidence.packageHash);
  expect(snapshot.approval?.content.generation.contentHash).toBe(snapshot.bundle.contentHash);
  expect(Object.isFrozen(snapshot.approval?.content)).toBe(true);
  expect(await stateHash()).toBe(before);
});
it('computes synthetic READY only in excluded test code and never changes production diagnostics', async () => {
  const snapshot = await capture(),
    completion = syntheticCompletion(snapshot);
  expect(assessSyntheticReadiness(structuredClone(snapshot), completion).status).toBe('READY');
  const current = await (await service()).assess(f.evidence.content.stockId);
  expect(current.status).toBe('UNAVAILABLE');
  expect(current.reasons).toContain('SCREENING_DISABLED');
  const diagnostic = await createPublishedAnalysisRepository(f.connection).load({
    stockId: f.evidence.content.stockId,
    policy: f.policy,
    time: f.bundle.time,
  });
  expect(diagnostic.kind).toBe('LOADED');
  if (diagnostic.kind === 'LOADED') {
    const result = analysis.analyzePublishedSnapshot(diagnostic.bundle, f.bundle.time);
    expect(result.kind).toBe('DIAGNOSTIC');
    if (result.kind === 'DIAGNOSTIC') expect(result.eligibility.status).toBe('UNAVAILABLE');
  }
});
it('produces zero database writes across a complete assessment and final authority check', async () => {
  const assessor = await service(),
    before = await stateHash();
  const result = await assessor.assess(f.evidence.content.stockId);
  expect(result.evaluation?.outcome).toBe('PREREQUISITES_SATISFIED');
  expect(await stateHash()).toBe(before);
});
it('pins the published generation and excludes an unfinished candidate generation', async () => {
  const existing = await f.models.DailyPrice.collection.findOne({});
  await f.models.DailyPrice.collection.insertOne({
    ...existing!,
    _id: new f.connection.base.Types.ObjectId(),
    datasetRevision: 8,
  });
  await f.models.Stock.collection.updateOne({}, { $set: { 'publication.revision': 8 } });
  const snapshot = await capture();
  expect(snapshot.bundle.datasetRevision).toBe(7);
  expect(snapshot.bundle.rows.every((r) => r.datasetRevision === 7)).toBe(true);
  expect(snapshot.authority).not.toBeNull();
});
it('retains explicit revoked-approval failure without removing its audit history', async () => {
  await f.repository.decide(f.approverHash, {
    packageHash: f.evidence.packageHash,
    action: 'REVOKE',
    expectedHeadId: head,
    idempotencyKey: randomUUID(),
    reason: 'Synthetic revocation',
  });
  const snapshot = await capture();
  expect(snapshot.authorityReason).toBe('APPROVAL_REVOKED');
  expect(
    readiness.evaluateReadiness(
      snapshot,
      syntheticCompletion({ ...snapshot, approval: f.evidence }),
      syntheticReadinessVersions,
    ).reasons,
  ).toContain('APPROVAL_REVOKED');
  expect(await f.gov.Event.countDocuments({ packageHash: f.evidence.packageHash })).toBe(3);
});
it('detects revocation between the pinned snapshot and final validation', async () => {
  const assessor = await service(async () => {
    await f.repository.decide(f.approverHash, {
      packageHash: f.evidence.packageHash,
      action: 'REVOKE',
      expectedHeadId: head,
      idempotencyKey: randomUUID(),
      reason: 'Synthetic race',
    });
  });
  const result = await assessor.assess(f.evidence.content.stockId);
  expect(result.reasons).toEqual(['AUTHORITY_CHANGED']);
  expect(result.receipt).toBeNull();
});
it('detects a complete concurrent publication without reusing the old generation approval', async () => {
  const assessor = await service(async () => {
    const rows = await f.models.DailyPrice.collection.find({ datasetRevision: 7 }).toArray();
    await f.models.DailyPrice.collection.insertMany(
      rows.map((row) => ({
        ...row,
        _id: new f.connection.base.Types.ObjectId(),
        datasetRevision: 8,
      })),
    );
    const hash = marketFingerprint(f.bundle.rows.map((row) => ({ ...row, datasetRevision: 8 })));
    await f.models.Stock.collection.updateOne(
      {},
      {
        $set: {
          'publication.revision': 8,
          'publication.publishedRevision': 8,
          'publication.sourceRevisionKey': hash,
        },
        $inc: { __v: 1 },
      },
    );
  });
  const result = await assessor.assess(f.evidence.content.stockId);
  expect(result.reasons).toEqual(['AUTHORITY_CHANGED']);
  expect(result.receipt).toBeNull();
});
it('detects reference activation changes during the assessment', async () => {
  const assessor = await service(async () => {
    await f.connection
      .db!.collection('marketReferenceControl')
      .updateOne({}, { $set: { 'activation.bundleHash': '9'.repeat(64) }, $inc: { fence: 1 } });
  });
  expect((await assessor.assess(f.evidence.content.stockId)).reasons).toEqual([
    'AUTHORITY_CHANGED',
  ]);
});
it('fails closed for unknown or expired authority policy', async () => {
  await f.gov.Control.collection.updateOne(
    { controlId: 'authority-v1' },
    { $set: { policy: null, policyHash: null }, $inc: { fence: 1 } },
  );
  const snapshot = await capture();
  expect(snapshot.authority).toBeNull();
  expect(snapshot.authorityReason).toBe('AUTHORITY_UNKNOWN');
});
it('does not accept a missing contributing import receipt', async () => {
  await f.models.ImportBatch.collection.deleteMany({});
  const snapshot = await capture();
  const result = readiness.evaluateReadiness(
    snapshot,
    syntheticCompletion(snapshot),
    syntheticReadinessVersions,
  );
  expect(result.outcome).toBe('UNAVAILABLE');
  expect(result.reasons).toContain('SOURCE_BINDING_CHANGED');
});
it('invalidates replayed receipts after a new authority event', async () => {
  const assessor = await service(),
    result = await assessor.assess(f.evidence.content.stockId);
  expect(await assessor.validateReceipt(f.evidence.content.stockId, result.receipt)).toBe(true);
  await f.repository.decide(f.approverHash, {
    packageHash: f.evidence.packageHash,
    action: 'REVOKE',
    expectedHeadId: head,
    idempotencyKey: randomUUID(),
    reason: 'Synthetic receipt invalidation',
  });
  expect(await assessor.validateReceipt(f.evidence.content.stockId, result.receipt)).toBe(false);
});
it('reads prices and approval state from the same snapshot across an interleaved revocation', async () => {
  const model = f.models.DailyPrice,
    original = model.find.bind(model);
  let once = false;
  vi.spyOn(model, 'find').mockImplementation((...args: Parameters<typeof original>) => {
    const query = original(...args),
      exec = query.exec.bind(query);
    query.exec = async (...parameters: Parameters<typeof exec>) => {
      const rows = await exec(...parameters);
      if (!once) {
        once = true;
        await f.repository.decide(f.approverHash, {
          packageHash: f.evidence.packageHash,
          action: 'REVOKE',
          expectedHeadId: head,
          idempotencyKey: randomUUID(),
          reason: 'Synthetic interleaved snapshot revocation',
        });
      }
      return rows;
    };
    return query;
  });
  const snapshot = await capture();
  expect(snapshot.authority?.headEventId).toBe(head);
  expect(snapshot.approval?.packageHash).toBe(f.evidence.packageHash);
  expect(await f.repository.validateAuthority(snapshot.authority)).toBe(false);
});
