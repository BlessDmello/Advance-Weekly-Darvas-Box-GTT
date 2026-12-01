import { randomUUID } from 'node:crypto';
import {
  createMarketModels,
  createMarketGovernanceModels,
  prepareMarketStorage,
  prepareReferenceStorage,
  prepareMarketGovernanceStorage,
  createMarketRepository,
  marketFingerprint,
  stockReferenceFingerprint,
  provisionMarketApprovalPolicy,
  createMarketGovernanceRepository,
} from '@darvas/database';
import type { MarketReferencePolicy, PublishedAnalysisBundle } from '@darvas/contracts';
import { syntheticPublishedBundle } from '../../packages/strategy-core/tests/published-analysis-fixtures.js';
import {
  syntheticGovernanceEvidence,
  syntheticApprovalPolicy,
} from '../../packages/contracts/tests/governance-fixtures.js';
import { syntheticBatch } from './market-records.js';
import type { startAuthFixture } from './mongo.js';

export const governanceNow = () => new Date('2026-11-29T06:30:00.000Z');
export async function seedGovernanceFixture(
  fixture: Awaited<ReturnType<typeof startAuthFixture>>,
  customize?: (bundle: PublishedAnalysisBundle) => void,
) {
  fixture.assertOwned();
  const connection = fixture.connection,
    db = connection.db!,
    models = createMarketModels(connection),
    gov = createMarketGovernanceModels(connection),
    { Types } = connection.base;
  for (const model of [...Object.values(models), ...Object.values(gov)]) {
    if (await db.listCollections({ name: model.collection.collectionName }).hasNext())
      await model.collection.deleteMany({});
  }
  await prepareMarketStorage(connection, true);
  await prepareReferenceStorage(connection, true);
  await prepareMarketGovernanceStorage(connection, true);
  const bundle = syntheticPublishedBundle();
  customize?.(bundle);
  bundle.contentHash = marketFingerprint(bundle.rows);
  bundle.publication.sourceRevisionKey = bundle.contentHash;
  const { stockId, ...stock } = bundle.stock,
    now = governanceNow();
  await models.Stock.collection.insertOne({
    ...stock,
    _id: new Types.ObjectId(stockId),
    publication: bundle.publication,
    __v: 0,
    createdAt: now,
    updatedAt: now,
  } as never);
  await models.TradingSession.collection.insertMany(
    bundle.references.calendar!.days.map((day) => ({
      ...day,
      createdAt: now,
      updatedAt: now,
    })) as never[],
  );
  const prices = bundle.rows.map((row) => ({
    ...row,
    _id: new Types.ObjectId(),
    stockId: new Types.ObjectId(stockId),
    sourceImportBatchId: new Types.ObjectId(row.sourceImportBatchId),
    adjusted:
      row.adjusted &&
      Object.fromEntries(
        Object.entries(row.adjusted!).map(([key, price]) => [
          key,
          Types.Decimal128.fromString(price),
        ]),
      ),
    raw:
      row.raw &&
      Object.fromEntries(
        Object.entries(row.raw).map(([key, price]) => [key, Types.Decimal128.fromString(price)]),
      ),
    volume: Types.Decimal128.fromString(row.volume!),
    provenance: { ...row.provenance, declaredAt: new Date(row.provenance.declaredAt) },
    createdAt: now,
    updatedAt: now,
  }));
  await models.DailyPrice.collection.insertMany(prices);
  const batch = syntheticBatch();
  batch.stockId = stockId;
  Object.assign(batch.preview, {
    stockId,
    sha256: bundle.sources[0]!.sha256,
    normalizedHash: bundle.sources[0]!.normalizedHash,
    source: bundle.rows[0]!.provenance,
    range: { from: bundle.rows[0]!.sessionDate, to: bundle.rows.at(-1)!.sessionDate },
  });
  await models.ImportBatch.create({
    ...batch,
    _id: new Types.ObjectId(bundle.sources[0]!.batchId),
  });
  const calendar = bundle.references.calendar!;
  const basis = bundle.rows[0]!.provenance.basis;
  if (basis !== 'RAW' && basis !== 'ADJUSTED')
    throw new Error('Synthetic fixture supports RAW or ADJUSTED only.');
  const policy: MarketReferencePolicy = {
    stocks: [
      {
        stockId,
        fingerprint: stockReferenceFingerprint({ ...stock, publication: bundle.publication }),
      },
    ],
    calendars: [
      {
        source: calendar.source,
        version: calendar.version,
        from: calendar.from,
        to: calendar.to,
        fingerprint: marketFingerprint(calendar.days),
      },
    ],
    priceSources: [
      {
        provider: bundle.rows[0]!.provenance.provider,
        reference: bundle.rows[0]!.provenance.reference,
        basis,
        adjustmentVersion: bundle.rows[0]!.provenance.adjustmentVersion,
      },
    ],
  };
  const evidence = syntheticGovernanceEvidence();
  evidence.content.stockId = stockId;
  evidence.content.security = {
    exchange: stock.exchange,
    symbol: stock.symbol,
    series: stock.series,
    isin: 'IN0000000001',
  };
  evidence.content.generation = {
    revision: 7,
    contentHash: bundle.contentHash,
    from: bundle.rows[0]!.sessionDate,
    to: bundle.rows.at(-1)!.sessionDate,
    rowCount: bundle.rows.length,
  };
  evidence.content.adjustment.version =
    bundle.rows[0]!.provenance.adjustmentVersion ?? 'unsupported-raw-fixture';
  evidence.content.sources = bundle.sources.map((source) => ({
    batchId: source.batchId,
    originalArtifactId: 'synthetic-prices',
    sha256: source.sha256,
    normalizedHash: source.normalizedHash,
    provider: source.source.provider,
    reference: source.source.reference,
    rowCount: bundle.rows.filter((r) => r.sourceImportBatchId === source.batchId).length,
    sessionsHash: marketFingerprint(
      bundle.rows.filter((r) => r.sourceImportBatchId === source.batchId).map((r) => r.sessionDate),
    ),
  }));
  evidence.content.artifacts[1]!.sha256 = bundle.sources[0]!.sha256;
  await db.collection('marketReferenceControl').updateOne({ _id: 'initial-pilot-v1' } as never, {
    $set: {
      fence: 1,
      activation: {
        bundleHash: bundle.time.approvedReferenceBundleHash,
        bindings: [
          {
            id: stockId,
            security: evidence.content.security,
            fingerprint: policy.stocks[0]!.fingerprint,
          },
        ],
        policy,
        appliedAt: now.toISOString(),
      },
    },
  });
  const refs = await createMarketRepository(connection).references(
    stockId,
    { from: evidence.content.generation.from, to: evidence.content.generation.to },
    policy,
  );
  evidence.content.references = {
    bundleHash: bundle.time.approvedReferenceBundleHash!,
    stockFingerprint: policy.stocks[0]!.fingerprint,
    calendarSource: calendar.source,
    calendarVersion: calendar.version,
    calendarFrom: calendar.from,
    calendarTo: calendar.to,
    calendarFingerprint: marketFingerprint(calendar.days),
    policyHash: marketFingerprint(policy),
    dataHash: refs.dataHash,
  };
  const seal = () => {
    evidence.packageHash = marketFingerprint(evidence.content);
  };
  seal();
  const primary = await fixture.models.User.findOne({}).select('+passwordHash').orFail();
  await fixture.models.User.updateOne(
    { _id: primary._id },
    { $set: { status: 'ACTIVE', role: 'ADMIN' } },
  );
  const secondary = await fixture.models.User.findOneAndUpdate(
    { emailNormalized: 'synthetic-reviewer@example.test' },
    {
      $setOnInsert: {
        familyId: primary.familyId,
        displayName: 'Synthetic reviewer',
        passwordHash: primary.passwordHash,
        role: 'ADMIN',
        status: 'ACTIVE',
      },
    },
    { upsert: true, returnDocument: 'after' },
  );
  await fixture.models.Session.deleteMany({});
  const proposerHash = '1'.repeat(64),
    approverHash = '2'.repeat(64);
  // Authorization uses a frozen clock; MongoDB TTL uses the host clock.
  // Keep valid synthetic sessions alive under both without disabling TTL cleanup.
  const sessionExpiresAt = new Date(Math.max(now.getTime(), Date.now()) + 8 * 60 * 60 * 1000);
  for (const [user, tokenHash] of [
    [primary, proposerHash],
    [secondary, approverHash],
  ] as const)
    await fixture.models.Session.create({
      userId: user._id,
      sessionTokenHash: tokenHash,
      expiresAt: sessionExpiresAt,
    });
  const capability = syntheticApprovalPolicy();
  const provision = async () => {
    const key = randomUUID();
    const plan = await provisionMarketApprovalPolicy(
      connection,
      capability,
      { idempotencyKey: key },
      governanceNow,
    );
    return provisionMarketApprovalPolicy(
      connection,
      capability,
      { idempotencyKey: key, apply: true, expectedPlanHash: plan.planHash },
      governanceNow,
    );
  };
  const grants = () => {
    capability.grants = [
      {
        userId: primary.id,
        packageHashes: [evidence.packageHash],
        actions: ['PROPOSE', 'APPROVE', 'REVOKE'],
        singleOwnerException: null,
      },
      {
        userId: secondary.id,
        packageHashes: [evidence.packageHash],
        actions: ['APPROVE', 'REVOKE'],
        singleOwnerException: null,
      },
    ];
  };
  grants();
  await provision();
  const verifier = async () => {}; // Explicitly mocked evidence bytes; never real source authenticity.
  const repository = createMarketGovernanceRepository(connection, verifier, governanceNow);
  const propose = () =>
    repository.propose(proposerHash, {
      evidence,
      idempotencyKey: randomUUID(),
      reason: 'Synthetic proposal',
    });
  const approve = (key = randomUUID(), token = approverHash, head: string | null = null) =>
    repository.decide(token, {
      packageHash: evidence.packageHash,
      action: 'APPROVE',
      expectedHeadId: head,
      idempotencyKey: key,
      reason: 'Synthetic review',
    });
  return {
    connection,
    models,
    gov,
    bundle,
    evidence,
    policy,
    capability,
    primary,
    secondary,
    proposerHash,
    approverHash,
    repository,
    seal,
    grants,
    provision,
    propose,
    approve,
  };
}
