import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import {
  createMarketModels,
  inspectMarketData,
  marketFingerprint,
  prepareMarketStorage,
  prepareReferenceStorage,
  reconcileReferencePilot,
} from '@darvas/database';
import { startAuthFixture } from '../support/mongo.js';
import { sealReferencePilot, syntheticReferencePilot } from '../support/reference-fixtures.js';
import { syntheticJob } from '../support/market-records.js';

let fixture: Awaited<ReturnType<typeof startAuthFixture>>;
beforeAll(async () => {
  fixture = await startAuthFixture();
  fixture.assertOwned();
  await prepareMarketStorage(fixture.connection, true);
  await prepareReferenceStorage(fixture.connection, true);
});
afterAll(async () => {
  await fixture?.close();
});
const connection = () => {
  fixture.assertOwned();
  return fixture.connection;
};
beforeEach(async () => {
  const db = connection().db!;
  for (const model of Object.values(createMarketModels(connection())))
    await model.collection.deleteMany({});
  await db
    .collection('marketReferenceControl')
    .updateOne({ _id: 'initial-pilot-v1' } as never, { $set: { fence: 0, activation: null } });
});
async function snapshot() {
  const db = connection().db!;
  const collections = await db.listCollections({}, { nameOnly: true }).toArray();
  const values = [];
  for (const collection of collections.sort((a, b) => a.name.localeCompare(b.name)))
    values.push({
      name: collection.name,
      rows: await db.collection(collection.name).find({}).sort({ _id: 1 }).toArray(),
    });
  return marketFingerprint(values);
}
async function apply(pilot = syntheticReferencePilot()) {
  const plan = await reconcileReferencePilot(connection(), pilot);
  return reconcileReferencePilot(connection(), pilot, {
    apply: true,
    expectedPlanHash: plan.planHash,
  });
}
it('dry-runs reference creation and read-only inspection with zero stored changes', async () => {
  const before = await snapshot();
  const plan = await reconcileReferencePilot(connection(), syntheticReferencePilot());
  expect(plan.apply).toBe(false);
  expect(plan.stocks.create).toBe(1);
  expect(plan.sessions.create).toBe(3);
  const report = await inspectMarketData(connection(), {
    stocks: [],
    calendars: [],
    priceSources: [],
  });
  expect(report.readOnly).toBe(true);
  expect(report.generationSchema).toBe('READY');
  expect(await snapshot()).toBe(before);
});
it('applies approved initial references, verifies fingerprints and leaves runtime activation explicit', async () => {
  const result = await apply();
  expect(result.apply).toBe(true);
  expect(result.runtimePolicyActivated).toBe(false);
  expect(result.policyCandidate?.stocks).toHaveLength(1);
  const report = await inspectMarketData(connection(), result.policyCandidate!);
  expect(report.references.approvedStocks).toBe(1);
  expect(report.references.calendars[0]?.verified).toBe(true);
  expect(report.screeningReady).toBe(false);
});
it('repeated application with the original plan is a verified no-op', async () => {
  const pilot = syntheticReferencePilot(),
    plan = await reconcileReferencePilot(connection(), pilot);
  await reconcileReferencePilot(connection(), pilot, {
    apply: true,
    expectedPlanHash: plan.planHash,
  });
  const before = await snapshot();
  await reconcileReferencePilot(connection(), pilot, {
    apply: true,
    expectedPlanHash: plan.planHash,
  });
  expect(await snapshot()).toBe(before);
});
it('preserves unknown history by storing only finite reviewed membership and the snapshot date', async () => {
  const pilot = syntheticReferencePilot();
  pilot.stocks.securities[0]!.verifiedMembership = [
    {
      from: '2025-01-01',
      to: '2025-01-02',
      member: true,
      evidence: pilot.stocks.snapshot.evidence,
    },
  ];
  sealReferencePilot(pilot);
  await apply(pilot);
  const stock = await createMarketModels(connection()).Stock.findOne().orFail();
  expect(stock.get('nifty100Membership').map((period) => [period.from, period.to])).toEqual([
    ['2025-01-01', '2025-01-02'],
    ['2026-11-26', '2026-11-26'],
  ]);
});
it('rejects unreviewed plan drift and active imports without partial initialization', async () => {
  const pilot = syntheticReferencePilot(),
    plan = await reconcileReferencePilot(connection(), pilot);
  await createMarketModels(connection()).ImportJob.create(syntheticJob());
  const before = await snapshot();
  await expect(
    reconcileReferencePilot(connection(), pilot, { apply: true, expectedPlanHash: plan.planHash }),
  ).rejects.toThrow('PLAN_CHANGED');
  const activePlan = await reconcileReferencePilot(connection(), pilot);
  await expect(
    reconcileReferencePilot(connection(), pilot, {
      apply: true,
      expectedPlanHash: activePlan.planHash,
    }),
  ).rejects.toThrow('ACTIVE_IMPORTS');
  expect(await snapshot()).toBe(before);
});
it('concurrent identical application converges on a single frozen pilot', async () => {
  const pilot = syntheticReferencePilot(),
    plan = await reconcileReferencePilot(connection(), pilot);
  const results = await Promise.all([
    reconcileReferencePilot(connection(), pilot, { apply: true, expectedPlanHash: plan.planHash }),
    reconcileReferencePilot(connection(), pilot, { apply: true, expectedPlanHash: plan.planHash }),
  ]);
  expect(results.every((result) => result.apply)).toBe(true);
  expect(await createMarketModels(connection()).Stock.countDocuments()).toBe(1);
  expect(await createMarketModels(connection()).TradingSession.countDocuments()).toBe(3);
});
it('concurrent incompatible pilots cannot both activate', async () => {
  const first = syntheticReferencePilot(),
    second = syntheticReferencePilot();
  second.stocks.securities[0]!.security.symbol = 'OTHER-SYNTH';
  sealReferencePilot(second);
  const a = await reconcileReferencePilot(connection(), first),
    b = await reconcileReferencePilot(connection(), second);
  const results = await Promise.allSettled([
    reconcileReferencePilot(connection(), first, { apply: true, expectedPlanHash: a.planHash }),
    reconcileReferencePilot(connection(), second, { apply: true, expectedPlanHash: b.planHash }),
  ]);
  expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
  expect(await createMarketModels(connection()).Stock.countDocuments()).toBe(1);
});
it('stock fencing forces a concurrent confirmation snapshot to retry after reference application', async () => {
  await apply();
  const db = connection().db!,
    models = createMarketModels(connection());
  await db
    .collection('marketReferenceControl')
    .updateOne({ _id: 'initial-pilot-v1' } as never, { $set: { activation: null, fence: 0 } });
  await models.TradingSession.collection.deleteMany({});
  const pilot = syntheticReferencePilot(),
    plan = await reconcileReferencePilot(connection(), pilot);
  let release!: () => void,
    observed!: () => void,
    attempts = 0;
  const continueConfirmation = new Promise<void>((resolve) => {
    release = resolve;
  });
  const snapshotObserved = new Promise<void>((resolve) => {
    observed = resolve;
  });
  // Test-only reproduction of confirmation's real stock CAS and queued-job write.
  const confirmation = connection().transaction(
    async (session) => {
      attempts++;
      const stock = await models.Stock.findOne().session(session).orFail();
      if (attempts === 1) {
        observed();
        await continueConfirmation;
      }
      const result = await models.Stock.collection.updateOne(
        { _id: stock._id, __v: stock.get('__v') },
        { $inc: { __v: 1 } },
        { session },
      );
      if (result.modifiedCount !== 1) throw new Error('Test confirmation fence lost.');
      await new models.ImportJob({ ...syntheticJob(), stockId: stock.id }).save({ session });
    },
    { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } },
  );
  await snapshotObserved;
  try {
    await reconcileReferencePilot(connection(), pilot, {
      apply: true,
      expectedPlanHash: plan.planHash,
    });
  } finally {
    release();
  }
  await confirmation;
  expect(attempts).toBeGreaterThanOrEqual(2);
  expect(await models.ImportJob.countDocuments()).toBe(1);
  expect(await models.TradingSession.countDocuments()).toBe(3);
});
it('refuses stock or calendar replacement and unsupported identity supersession', async () => {
  await apply();
  const before = await snapshot(),
    changed = syntheticReferencePilot();
  changed.calendar.days[1]!.record.closeTimeLocal = '14:30';
  sealReferencePilot(changed);
  const plan = await reconcileReferencePilot(connection(), changed);
  expect(plan.conflicts).toContain('CALENDAR_REPLACEMENT');
  expect(plan.sessions.conflict).toBe(1);
  await expect(
    reconcileReferencePilot(connection(), changed, {
      apply: true,
      expectedPlanHash: plan.planHash,
    }),
  ).rejects.toThrow('REFERENCE_CONFLICT');
  expect(await snapshot()).toBe(before);
});
it('detects stored fingerprint corruption and refuses to repair it', async () => {
  const result = await apply();
  await createMarketModels(connection()).Stock.collection.updateOne(
    {},
    { $set: { companyName: 'Synthetic corruption' } },
  );
  const before = await snapshot();
  const report = await inspectMarketData(connection(), result.policyCandidate!);
  expect(report.references.issues).toContain('UNAPPROVED_STOCK_STATE');
  await expect(
    reconcileReferencePilot(connection(), syntheticReferencePilot(), {
      apply: true,
      expectedPlanHash: result.planHash,
    }),
  ).rejects.toThrow();
  expect(await snapshot()).toBe(before);
});
it('rejects corrupted stored approval candidates instead of treating empty policy as verification', async () => {
  await apply();
  await connection()
    .db!.collection('marketReferenceControl')
    .updateOne({ _id: 'initial-pilot-v1' } as never, { $set: { 'activation.policy.stocks': [] } });
  const before = await snapshot();
  await expect(apply()).rejects.toThrow('POST_APPLICATION_VERIFICATION_FAILED');
  expect(await snapshot()).toBe(before);
});
it('reports missing market storage without creating collections or claiming known capacity', async () => {
  const name = `advanced_darvas_test_${'0'.repeat(32)}`;
  const bare = connection().useDb(name);
  const before = await bare.db!.listCollections().toArray();
  const report = await inspectMarketData(bare, { stocks: [], calendars: [], priceSources: [] });
  expect(report.storage.missingCollections).toHaveLength(7);
  expect(report.referenceStorage.ready).toBe(false);
  expect(report.capacity.generationUsage.available).toBe(false);
  expect(await bare.db!.listCollections().toArray()).toEqual(before);
});
it('does not modify identity data or private-resource sentinels', async () => {
  const db = connection().db!;
  await db
    .collection('privatePortfolioSentinel')
    .insertOne({ value: 'Synthetic private data sentinel' });
  const before = marketFingerprint({
    users: await db.collection('users').find({}).toArray(),
    families: await db.collection('families').find({}).toArray(),
    private: await db.collection('privatePortfolioSentinel').find({}).toArray(),
  });
  await apply();
  expect(
    marketFingerprint({
      users: await db.collection('users').find({}).toArray(),
      families: await db.collection('families').find({}).toArray(),
      private: await db.collection('privatePortfolioSentinel').find({}).toArray(),
    }),
  ).toBe(before);
});
