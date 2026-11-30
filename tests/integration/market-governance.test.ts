import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  createMarketGovernanceRepository,
  createMarketGovernanceModels,
  inspectMarketGovernanceStorage,
  prepareMarketGovernanceStorage,
  provisionMarketApprovalPolicy,
  marketFingerprint,
  createPublishedAnalysisRepository,
} from '@darvas/database';
import { startAuthFixture } from '../support/mongo.js';
import { governanceNow, seedGovernanceFixture } from '../support/governance-fixtures.js';
let fixture: Awaited<ReturnType<typeof startAuthFixture>>,
  f: Awaited<ReturnType<typeof seedGovernanceFixture>>;
beforeAll(async () => {
  fixture = await startAuthFixture();
});
afterAll(async () => {
  await fixture?.close();
});
afterEach(() => vi.restoreAllMocks());
beforeEach(async () => {
  f = await seedGovernanceFixture(fixture);
});
const errorCode = async (promise: Promise<unknown>, code: string) =>
  expect(promise).rejects.toMatchObject({ code });
async function proposal() {
  await f.propose();
}
async function approved() {
  await proposal();
  return f.approve();
}
it('binds an independently approved synthetic package and exposes only a non-actionable authority receipt', async () => {
  await approved();
  const value = await f.repository.readAuthority(f.evidence.content.stockId);
  expect(value).toMatchObject({
    packageHash: f.evidence.packageHash,
    derivedStatus: 'DEFERRED',
    actionable: false,
  });
  expect(await f.repository.validateAuthority(value)).toBe(true);
  expect(JSON.stringify(value)).not.toMatch(
    /familyId|uploadedBy|password|email|sessionToken|provider|batchId/,
  );
});
it('does not grant authority to ordinary Admins automatically', async () => {
  f.capability.grants = [];
  await f.provision();
  await errorCode(f.propose(), 'APPROVAL_CAPABILITY_REQUIRED');
});
it('rejects unknown sessions and never accepts a caller-submitted reviewer', async () => {
  await errorCode(
    f.repository.propose('9'.repeat(64), {
      evidence: f.evidence,
      idempotencyKey: randomUUID(),
      reason: 'Synthetic',
    }),
    'UNAUTHORIZED',
  );
  await expect(
    f.repository.decide(f.approverHash, {
      packageHash: f.evidence.packageHash,
      action: 'APPROVE',
      expectedHeadId: null,
      idempotencyKey: randomUUID(),
      reason: 'Synthetic',
      reviewerId: f.primary.id,
    }),
  ).rejects.toThrow();
});
it.each(['MEMBER', 'DISABLED', 'REVOKED', 'EXPIRED'] as const)(
  'rejects %s accounts or sessions despite a capability',
  async (state) => {
    await proposal();
    if (state === 'MEMBER')
      await fixture.models.User.updateOne({ _id: f.secondary._id }, { $set: { role: 'MEMBER' } });
    if (state === 'DISABLED')
      await fixture.models.User.updateOne(
        { _id: f.secondary._id },
        { $set: { status: 'DISABLED' } },
      );
    if (state === 'REVOKED')
      await fixture.models.Session.updateOne(
        { userId: f.secondary._id },
        { $set: { revokedAt: governanceNow() } },
      );
    if (state === 'EXPIRED')
      await fixture.models.Session.updateOne(
        { userId: f.secondary._id },
        { $set: { expiresAt: governanceNow() } },
      );
    await errorCode(f.approve(), 'UNAUTHORIZED');
    await fixture.models.User.updateOne(
      { _id: f.secondary._id },
      { $set: { status: 'ACTIVE', role: 'ADMIN' } },
    );
  },
);
it('requires a separate approver unless the exact single-owner exception is provisioned', async () => {
  await proposal();
  await errorCode(f.approve(randomUUID(), f.proposerHash), 'INDEPENDENT_APPROVER_REQUIRED');
  f.capability.grants[0]!.singleOwnerException = {
    authorizationId: 'SYNTHETIC-EXCEPTION',
    reason: 'Explicit synthetic owner authorization',
  };
  await f.provision();
  const result = await f.approve(randomUUID(), f.proposerHash);
  const event = await f.gov.Event.findOne({ eventId: result.eventId });
  expect(event?.get('singleOwnerException.authorizationId')).toBe('SYNTHETIC-EXCEPTION');
});
it('refuses approval when no independent artifact verifier is configured', async () => {
  await proposal();
  const repository = createMarketGovernanceRepository(f.connection, undefined, governanceNow);
  await errorCode(
    repository.decide(f.approverHash, {
      packageHash: f.evidence.packageHash,
      action: 'APPROVE',
      expectedHeadId: null,
      idempotencyKey: randomUUID(),
      reason: 'Synthetic',
    }),
    'ARTIFACT_VERIFIER_REQUIRED',
  );
});
it('rejects an independent artifact verification failure without decision writes', async () => {
  await proposal();
  const repository = createMarketGovernanceRepository(
    f.connection,
    async () => {
      throw new Error('SYNTHETIC_MISSING_ARTIFACT');
    },
    governanceNow,
  );
  const count = await f.gov.Event.countDocuments();
  await expect(
    repository.decide(f.approverHash, {
      packageHash: f.evidence.packageHash,
      action: 'APPROVE',
      expectedHeadId: null,
      idempotencyKey: randomUUID(),
      reason: 'Synthetic',
    }),
  ).rejects.toThrow('SYNTHETIC_MISSING_ARTIFACT');
  expect(await f.gov.Event.countDocuments()).toBe(count);
});
it.each([
  'missing batch',
  'original hash',
  'adjustment version',
  'generation hash',
  'reference fingerprint',
  'ISIN',
] as const)('rejects changed %s binding', async (what) => {
  await proposal();
  if (what === 'missing batch') await f.models.ImportBatch.collection.deleteMany({});
  if (what === 'original hash')
    await f.models.ImportBatch.collection.updateOne(
      {},
      { $set: { 'preview.sha256': '9'.repeat(64) } },
    );
  if (what === 'adjustment version')
    await f.models.ImportBatch.collection.updateOne(
      {},
      { $set: { 'preview.source.adjustmentVersion': 'incompatible-synthetic' } },
    );
  if (what === 'generation hash')
    await f.models.Stock.collection.updateOne(
      {},
      { $set: { 'publication.sourceRevisionKey': '9'.repeat(64) } },
    );
  if (what === 'reference fingerprint')
    await f.models.Stock.collection.updateOne(
      {},
      { $set: { companyName: 'Changed synthetic identity' } },
    );
  if (what === 'ISIN')
    await f.connection
      .db!.collection('marketReferenceControl')
      .updateOne({}, { $set: { 'activation.bindings.0.security.isin': 'IN0000000002' } });
  await expect(f.approve()).rejects.toThrow();
  expect(await f.gov.Event.countDocuments({ outcome: { $in: ['APPROVED', 'SUPERSEDED'] } })).toBe(
    0,
  );
});
it('independently compares package hash with canonical content', async () => {
  f.evidence.content.adjustment.version = 'changed';
  await errorCode(f.propose(), 'PACKAGE_HASH_OR_CAPACITY');
});
it('replays duplicate approval requests as the same durable event', async () => {
  await proposal();
  const key = randomUUID();
  const one = await f.approve(key),
    two = await f.approve(key);
  expect(two).toEqual(one);
  expect(await f.gov.Event.countDocuments({ outcome: 'APPROVED' })).toBe(1);
});
it('concurrent identical approvals create one event', async () => {
  await proposal();
  const key = randomUUID();
  const results = await Promise.all([f.approve(key), f.approve(key)]);
  expect(results[0]).toEqual(results[1]);
});
it('rejects conflicting reuse of a durable idempotency key', async () => {
  await proposal();
  const key = randomUUID();
  await f.approve(key);
  await errorCode(
    f.repository.decide(f.approverHash, {
      packageHash: f.evidence.packageHash,
      action: 'APPROVE',
      expectedHeadId: null,
      idempotencyKey: key,
      reason: 'Changed payload',
    }),
    'IDEMPOTENCY_CONFLICT',
  );
});
it('preserves history and invalidates a captured authority receipt after revocation', async () => {
  const approval = await approved(),
    previous = await f.repository.readAuthority(f.evidence.content.stockId);
  const result = await f.repository.decide(f.approverHash, {
    packageHash: f.evidence.packageHash,
    action: 'REVOKE',
    expectedHeadId: approval.eventId,
    idempotencyKey: randomUUID(),
    reason: 'Synthetic revocation',
  });
  expect(result.outcome).toBe('REVOKED');
  expect(await f.repository.readAuthority(f.evidence.content.stockId)).toBeNull();
  expect(await f.repository.validateAuthority(previous)).toBe(false);
  expect(await f.gov.Event.countDocuments({ packageHash: f.evidence.packageHash })).toBe(3);
});
it('an old approval retry cannot reactivate a revoked approval', async () => {
  await proposal();
  const key = randomUUID(),
    approval = await f.approve(key);
  await f.repository.decide(f.approverHash, {
    packageHash: f.evidence.packageHash,
    action: 'REVOKE',
    expectedHeadId: approval.eventId,
    idempotencyKey: randomUUID(),
    reason: 'Synthetic',
  });
  expect(await f.approve(key)).toEqual(approval);
  expect(await f.repository.readAuthority(f.evidence.content.stockId)).toBeNull();
});
it('policy replacement invalidates prior authority without deleting history', async () => {
  await approved();
  const previous = await f.repository.readAuthority(f.evidence.content.stockId);
  f.capability.version = 'synthetic-v2';
  await f.provision();
  expect(await f.repository.validateAuthority(previous)).toBe(false);
  expect(await f.gov.Event.countDocuments({ outcome: 'APPROVED' })).toBe(1);
});
it('can explicitly reapprove the same immutable package under a newly reviewed policy', async () => {
  const first = await approved();
  const previousPolicyHash = marketFingerprint(f.capability);
  f.capability.version = 'synthetic-policy-renewal';
  await f.provision();
  const renewed = await f.approve(randomUUID(), f.approverHash, first.eventId);
  expect(renewed.outcome).toBe('SUPERSEDED');
  expect(await f.repository.readAuthority(f.evidence.content.stockId)).not.toBeNull();
  const oldPolicy = await f.gov.Event.findOne({
    outcome: 'POLICY_CHANGED',
    policyHash: previousPolicyHash,
  });
  expect(oldPolicy?.get('policySnapshot.version')).toBe('synthetic-policy-v1');
  expect(await f.gov.Evidence.countDocuments()).toBe(1);
});
it('concurrent decisions with different keys cannot overwrite the same expected head', async () => {
  await proposal();
  const decisions = await Promise.allSettled([f.approve(), f.approve()]);
  expect(decisions.filter((d) => d.status === 'fulfilled')).toHaveLength(1);
  expect(decisions.filter((d) => d.status === 'rejected')).toHaveLength(1);
  expect(await f.gov.Event.countDocuments({ outcome: 'APPROVED' })).toBe(1);
});
it('refuses new approval while an import is active', async () => {
  await proposal();
  await f.models.Stock.collection.updateOne(
    {},
    {
      $set: {
        'publication.state': 'IMPORTING',
        'publication.revision': 8,
        'publication.activeJobId': new f.connection.base.Types.ObjectId(),
      },
    },
  );
  await errorCode(f.approve(), 'GENERATION_BINDING_CHANGED');
});
it('dry-run capability provisioning writes nothing and stale plans are refused', async () => {
  const before = await f.gov.Event.countDocuments(),
    key = randomUUID();
  f.capability.version = 'synthetic-new';
  const plan = await provisionMarketApprovalPolicy(
    f.connection,
    f.capability,
    { idempotencyKey: key },
    governanceNow,
  );
  expect(await f.gov.Event.countDocuments()).toBe(before);
  await errorCode(
    provisionMarketApprovalPolicy(
      f.connection,
      f.capability,
      { idempotencyKey: key, apply: true, expectedPlanHash: '0'.repeat(64) },
      governanceNow,
    ),
    'PLAN_CHANGED',
  );
  expect(plan.apply).toBe(false);
});
it('model writes cannot update, delete, insert or save immutable evidence/events', async () => {
  await proposal();
  for (const model of [f.gov.Evidence, f.gov.Event]) {
    await expect(model.updateMany({}, { $set: { reason: 'changed' } })).rejects.toThrow();
    await expect(model.deleteMany({})).rejects.toThrow();
    await expect(model.insertMany([])).rejects.toThrow();
    const document = await model.findOne({}).orFail();
    await expect(document.save()).rejects.toThrow();
  }
});
it('never changes diagnostics or publication DEFERRED state after approval', async () => {
  await approved();
  const result = await createPublishedAnalysisRepository(f.connection).load({
    stockId: f.evidence.content.stockId,
    policy: f.policy,
    time: f.bundle.time,
  });
  expect(result.kind).toBe('LOADED');
  if (result.kind === 'LOADED')
    expect(result.bundle).toMatchObject({
      provenanceAttestation: 'UNATTESTED',
      publication: { derivedStatus: 'DEFERRED' },
      actionable: false,
    });
});
it('storage inspection and dry-run preparation create no collections', async () => {
  const other = await startAuthFixture();
  try {
    const before = await other.connection.db!.listCollections({}, { nameOnly: true }).toArray();
    createMarketGovernanceModels(other.connection);
    expect((await inspectMarketGovernanceStorage(other.connection)).ready).toBe(false);
    await prepareMarketGovernanceStorage(other.connection);
    await expect(
      createMarketGovernanceRepository(other.connection).readAuthority(f.evidence.content.stockId),
    ).rejects.toThrow('GOVERNANCE_PREPARATION_REQUIRED');
    expect(await other.connection.db!.listCollections({}, { nameOnly: true }).toArray()).toEqual(
      before,
    );
  } finally {
    await other.close();
  }
});
it('keeps unique idempotency indexes and audit collections free of TTL indexes', async () => {
  for (const model of Object.values(f.gov))
    expect((await model.listIndexes()).every((i) => i.expireAfterSeconds === undefined)).toBe(true);
  expect(
    (await f.gov.Event.listIndexes()).find((i) => i.name === 'approval_idempotency')?.unique,
  ).toBe(true);
});
it('refuses missing market uniqueness indexes without repairing them', async () => {
  await proposal();
  const unique = (await f.models.DailyPrice.listIndexes()).find((i) => i.unique)!;
  await f.models.DailyPrice.collection.dropIndex(unique.name!);
  try {
    await expect(f.approve()).rejects.toThrow('Market storage is missing or incompatible');
    expect((await f.models.DailyPrice.listIndexes()).some((i) => i.name === unique.name)).toBe(
      false,
    );
  } finally {
    await f.models.DailyPrice.createIndexes();
  }
});
it('approval and revocation do not modify identity/session records', async () => {
  const identityHash = async () => {
    const records = [];
    for (const model of Object.values(fixture.models))
      records.push(await model.collection.find({}).sort({ _id: 1 }).toArray());
    return marketFingerprint(records);
  };
  const before = await identityHash(),
    result = await approved();
  await f.repository.decide(f.approverHash, {
    packageHash: f.evidence.packageHash,
    action: 'REVOKE',
    expectedHeadId: result.eventId,
    idempotencyKey: randomUUID(),
    reason: 'Synthetic identity preservation',
  });
  expect(await identityHash()).toBe(before);
});
it('rejects proposal capability for a different exact package hash', async () => {
  f.evidence.content.artifacts[0]!.source.verificationNotes = 'Different synthetic review';
  f.seal();
  await errorCode(f.propose(), 'APPROVAL_CAPABILITY_REQUIRED');
});
it('serializes an approval against a concurrently changed published pointer', async () => {
  await proposal();
  const original = f.models.Stock.collection.updateOne.bind(f.models.Stock.collection);
  let changed = false;
  vi.spyOn(f.models.Stock.collection, 'updateOne').mockImplementation(
    async (...args: Parameters<typeof original>) => {
      if (!changed && (args[0] as Record<string, unknown>)['publication.publishedRevision']) {
        changed = true;
        await original(
          { _id: new f.connection.base.Types.ObjectId(f.evidence.content.stockId) },
          { $set: { 'publication.publishedRevision': 8 }, $inc: { __v: 1 } },
        );
      }
      return original(...args);
    },
  );
  await expect(f.approve()).rejects.toThrow();
  expect(changed).toBe(true);
  expect(await f.gov.Event.countDocuments({ outcome: 'APPROVED' })).toBe(0);
});
it('recovers a real committed approval after simulated lost commit acknowledgements without duplicate writes', async () => {
  await proposal();
  const key = randomUUID();
  const original = f.connection.startSession.bind(f.connection);
  let commits = 0;
  vi.spyOn(f.connection, 'startSession').mockImplementation(
    async (...args: Parameters<typeof original>) => {
      const session = await original(...args),
        commit = session.commitTransaction.bind(session);
      vi.spyOn(session, 'commitTransaction').mockImplementation(async () => {
        await commit();
        if (commits++ >= 1 && commits <= 4)
          throw Object.assign(new Error('Synthetic acknowledgement loss'), {
            hasErrorLabel: (label: string) => label === 'UnknownTransactionCommitResult',
          });
      });
      return session;
    },
  );
  const result = await f.approve(key);
  expect(result.outcome).toBe('APPROVED');
  expect(await f.gov.Event.countDocuments({ outcome: 'APPROVED' })).toBe(1);
});
it('rejects revoked authority even when a previous assessment read is concurrently pending', async () => {
  const approval = await approved();
  const captured = await f.repository.readAuthority(f.evidence.content.stockId);
  await f.repository.decide(f.approverHash, {
    packageHash: f.evidence.packageHash,
    action: 'REVOKE',
    expectedHeadId: approval.eventId,
    idempotencyKey: randomUUID(),
    reason: 'Synthetic boundary race',
  });
  expect(await f.repository.validateAuthority(captured)).toBe(false);
});
it('approval history contains no session hashes or private family administration', async () => {
  await approved();
  const events = await f.gov.Event.find({}).lean();
  const json = JSON.stringify(events);
  expect(json).not.toContain(f.proposerHash);
  expect(json).not.toContain(f.approverHash);
  expect(json).not.toMatch(/familyId|emailNormalized|passwordHash|uploadedBy/);
  expect(marketFingerprint(f.evidence.content)).toBe(f.evidence.packageHash);
});

it('denies an Admin in another family without a global exact-package capability', async () => {
  const Types = f.connection.base.Types,
    userId = new Types.ObjectId();
  const family = await fixture.models.Family.create({
    name: 'Other synthetic family',
    createdBy: userId,
  });
  const original = await fixture.models.User.findById(f.primary._id)
    .select('+passwordHash')
    .orFail();
  const user = await fixture.models.User.create({
    _id: userId,
    familyId: family._id,
    emailNormalized: `other-${randomUUID()}@example.test`,
    displayName: 'Other synthetic Admin',
    passwordHash: original.passwordHash,
    role: 'ADMIN',
    status: 'ACTIVE',
  });
  const token = '8'.repeat(64);
  await fixture.models.Session.create({
    userId: user._id,
    sessionTokenHash: token,
    expiresAt: new Date('2026-11-30T12:00:00Z'),
  });
  const before = await f.gov.Event.countDocuments();
  await errorCode(
    f.repository.decide(token, {
      packageHash: f.evidence.packageHash,
      action: 'APPROVE',
      expectedHeadId: null,
      idempotencyKey: randomUUID(),
      reason: 'Synthetic unauthorized family',
    }),
    'APPROVAL_CAPABILITY_REQUIRED',
  );
  expect(await f.gov.Event.countDocuments()).toBe(before);
});

it('supersedes a prior package through an explicit new hash and preserves both records', async () => {
  const first = await approved();
  f.evidence.content.artifacts[0]!.source.verificationNotes = 'A new independent synthetic review';
  f.seal();
  f.grants();
  await f.provision();
  await proposal();
  const result = await f.approve(randomUUID(), f.approverHash, first.eventId);
  expect(result.outcome).toBe('SUPERSEDED');
  expect(await f.gov.Evidence.countDocuments()).toBe(2);
  expect((await f.repository.readAuthority(f.evidence.content.stockId))?.packageHash).toBe(
    f.evidence.packageHash,
  );
});

it('serializes approval with a concurrent reference activation change', async () => {
  await proposal();
  const collection = f.connection.db!.collection('marketReferenceControl'),
    original = collection.updateOne.bind(collection);
  let changed = false;
  // Driver collection objects are per call; intercept db.collection for this test only.
  const select = f.connection.db!.collection.bind(f.connection.db!);
  vi.spyOn(f.connection.db!, 'collection').mockImplementation(
    (...args: Parameters<typeof select>) => {
      if (args[0] !== 'marketReferenceControl') return select(...args);
      return collection;
    },
  );
  vi.spyOn(collection, 'updateOne').mockImplementation(
    async (...args: Parameters<typeof original>) => {
      if (!changed && (args[0] as Record<string, unknown>).fence !== undefined) {
        changed = true;
        await original({ _id: 'initial-pilot-v1' } as never, {
          $inc: { fence: 1 },
          $set: { 'activation.bundleHash': '9'.repeat(64) },
        });
      }
      return original(...args);
    },
  );
  await expect(f.approve()).rejects.toThrow();
  expect(changed).toBe(true);
  expect(await f.gov.Event.countDocuments({ outcome: 'APPROVED' })).toBe(0);
});

it('does not retry a possibly committed operation when durable recovery cannot find its receipt', async () => {
  await proposal();
  const key = randomUUID();
  const original = f.connection.startSession.bind(f.connection);
  let mutations = 0;
  vi.spyOn(f.connection, 'startSession').mockImplementation(
    async (...args: Parameters<typeof original>) => {
      const session = await original(...args),
        commit = session.commitTransaction.bind(session),
        abort = session.abortTransaction.bind(session);
      let uncertain = false;
      vi.spyOn(session, 'commitTransaction').mockImplementation(async () => {
        // Only the decision transaction contains the newly staged audit event.
        if (
          uncertain ||
          (await f.gov.Event.countDocuments({ idempotencyKey: key }).session(session))
        ) {
          if (!uncertain) {
            uncertain = true;
            mutations++;
            await abort();
          }
          throw Object.assign(new Error('Synthetic unknown result'), {
            hasErrorLabel: (label: string) => label === 'UnknownTransactionCommitResult',
          });
        }
        return commit();
      });
      return session;
    },
  );
  await errorCode(f.approve(key), 'APPROVAL_OUTCOME_UNCERTAIN');
  expect(mutations).toBe(1);
  expect(await f.gov.Event.countDocuments({ idempotencyKey: key })).toBe(0);
});
