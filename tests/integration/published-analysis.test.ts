import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  createPublishedAnalysisRepository,
  createMarketModels,
  prepareMarketStorage,
  prepareReferenceStorage,
  marketFingerprint,
  stockReferenceFingerprint,
} from '@darvas/database';
import type { MarketReferencePolicy, PublishedAnalysisBundle } from '@darvas/contracts';
import { analysis } from '@darvas/strategy-core';
import { startAuthFixture } from '../support/mongo.js';
import { syntheticBatch } from '../support/market-records.js';
import { syntheticPublishedBundle } from '../../packages/strategy-core/tests/published-analysis-fixtures.js';

let fixture: Awaited<ReturnType<typeof startAuthFixture>>;
let Types: typeof fixture.connection.base.Types;
let bundle: PublishedAnalysisBundle, policy: MarketReferencePolicy;
const models = () => createMarketModels(fixture.connection);
const db = () => {
  fixture.assertOwned();
  return fixture.connection.db!;
};
function priceDocuments(rows: PublishedAnalysisBundle['rows']) {
  return rows.map((row) => ({
    ...row,
    createdAt: new Date('2026-11-27T12:00:00Z'),
    updatedAt: new Date('2026-11-27T12:00:00Z'),
    stockId: new Types.ObjectId(row.stockId),
    sourceImportBatchId: new Types.ObjectId(row.sourceImportBatchId),
    adjusted:
      row.adjusted &&
      Object.fromEntries(
        Object.entries(row.adjusted).map(([key, value]) => [
          key,
          Types.Decimal128.fromString(value),
        ]),
      ),
    raw:
      row.raw &&
      Object.fromEntries(
        Object.entries(row.raw).map(([key, value]) => [key, Types.Decimal128.fromString(value)]),
      ),
    volume: row.volume === null ? null : Types.Decimal128.fromString(row.volume),
    provenance: { ...row.provenance, declaredAt: new Date(row.provenance.declaredAt) },
  }));
}
beforeAll(async () => {
  fixture = await startAuthFixture();
  Types = fixture.connection.base.Types;
});
afterAll(async () => {
  await fixture?.close();
});
afterEach(() => vi.restoreAllMocks());
beforeEach(async () => {
  fixture.assertOwned();
  for (const model of Object.values(models())) await model.collection.deleteMany({});
  await prepareMarketStorage(fixture.connection, true);
  await prepareReferenceStorage(fixture.connection, true);
  bundle = syntheticPublishedBundle();
  bundle.contentHash = marketFingerprint(bundle.rows);
  bundle.publication.sourceRevisionKey = bundle.contentHash;
  const { stockId, ...stock } = bundle.stock;
  await models().Stock.collection.insertOne({
    _id: new Types.ObjectId(stockId),
    createdAt: new Date('2026-11-27T12:00:00Z'),
    updatedAt: new Date('2026-11-27T12:00:00Z'),
    ...stock,
    publication: bundle.publication,
  } as never);
  await models().TradingSession.collection.insertMany(
    bundle.references.calendar!.days.map((day) => ({
      ...day,
      createdAt: new Date('2026-11-27T12:00:00Z'),
      updatedAt: new Date('2026-11-27T12:00:00Z'),
    })) as never[],
  );
  await models().DailyPrice.collection.insertMany(priceDocuments(bundle.rows) as never[]);
  const batch = syntheticBatch();
  Object.assign(batch, { stockId, confirmedAt: '2026-11-27T12:00:00.000Z' });
  Object.assign(batch.preview, {
    stockId,
    stockSymbol: undefined,
    sha256: bundle.sources[0]!.sha256,
    normalizedHash: bundle.sources[0]!.normalizedHash,
    source: bundle.rows[0]!.provenance,
    range: { from: bundle.rows[0]!.sessionDate, to: '2026-11-27' },
    quality: {
      valid: true,
      complete: true,
      freshness: 'FRESH',
      expectedSession: '2026-11-27',
      latestSession: '2026-11-27',
      calendarVersion: bundle.references.calendar!.version,
      missingSessions: [],
      missingSessionCount: 0,
      blockingErrorCount: 0,
      warningCount: 0,
    },
    rows: { read: 200, valid: 200, new: 200, changed: 0, unchanged: 0, rejected: 0 },
    expiresAt: '2026-11-27T12:20:00.000Z',
  });
  delete (batch.preview as unknown as Record<string, unknown>).stockSymbol;
  await models().ImportBatch.create({ ...batch, _id: new Types.ObjectId('f'.repeat(24)) });
  policy = {
    stocks: [
      {
        stockId,
        fingerprint: stockReferenceFingerprint({ ...stock, publication: bundle.publication }),
      },
    ],
    calendars: [
      {
        source: bundle.references.calendar!.source,
        version: bundle.references.calendar!.version,
        from: bundle.references.calendar!.from,
        to: bundle.references.calendar!.to,
        fingerprint: marketFingerprint(bundle.references.calendar!.days),
      },
    ],
    priceSources: [
      {
        provider: bundle.rows[0]!.provenance.provider,
        reference: bundle.rows[0]!.provenance.reference,
        basis: 'ADJUSTED',
        adjustmentVersion: bundle.rows[0]!.provenance.adjustmentVersion,
      },
    ],
  };
  await db()
    .collection('marketReferenceControl')
    .updateOne({ _id: 'initial-pilot-v1' } as never, {
      $set: {
        fence: 1,
        activation: {
          bundleHash: bundle.time.approvedReferenceBundleHash,
          bindings: [
            {
              id: stockId,
              security: {
                exchange: 'NSE',
                symbol: stock.symbol,
                series: stock.series,
                isin: 'INE123A01012',
              },
              fingerprint: policy.stocks[0]!.fingerprint,
            },
          ],
          policy,
          appliedAt: '2026-11-27T11:00:00.000Z',
        },
      },
    });
});
async function load() {
  return createPublishedAnalysisRepository(fixture.connection).load({
    stockId: bundle.stock.stockId,
    policy,
    time: bundle.time,
  });
}
async function stateHash() {
  const collections = await db().listCollections({}, { nameOnly: true }).toArray();
  const records = [];
  for (const c of collections.sort((a, b) => a.name.localeCompare(b.name)))
    records.push({
      name: c.name,
      rows: await db().collection(c.name).find({}).sort({ _id: 1 }).toArray(),
    });
  return marketFingerprint(records);
}
it('loads a frozen pinned generation and sanitized provenance without any database writes', async () => {
  const before = await stateHash();
  const result = await load();
  expect(result.kind).toBe('LOADED');
  expect(await stateHash()).toBe(before);
  if (result.kind !== 'LOADED') throw Error('Expected load');
  expect(result.bundle.datasetRevision).toBe(7);
  expect(result.bundle.contentHash).toBe(bundle.contentHash);
  expect(result.bundle.rows).toHaveLength(200);
  expect(result.bundle.references.bundleMatched).toBe(true);
  expect(result.bundle.references.stockApproved).toBe(true);
  expect(result.bundle.sources[0]!.sha256).toBe(bundle.sources[0]!.sha256);
  expect(Object.isFrozen(result.bundle.rows[0]!.adjusted)).toBe(true);
  expect(JSON.stringify(result.bundle)).not.toMatch(
    /familyId|uploadedBy|idempotencyKey|leaseOwner/,
  );
  const calculated = analysis.analyzePublishedSnapshot(result.bundle, bundle.time);
  expect(calculated.kind).toBe('DIAGNOSTIC');
  if (calculated.kind === 'DIAGNOSTIC') {
    expect(calculated.dma.classification).toBe('BULL');
    expect(calculated.car.reasons).toContain('PRICE_PROVENANCE_UNVERIFIED');
    expect(calculated.eligibility.status).toBe('UNAVAILABLE');
  }
});
it('does not expose candidate rows while retaining the prior publication', async () => {
  const candidate = bundle.rows.map((row) => ({ ...row, datasetRevision: 8 }));
  await models().DailyPrice.collection.insertMany(priceDocuments(candidate) as never[]);
  await models().Stock.collection.updateOne(
    { _id: new Types.ObjectId(bundle.stock.stockId) },
    {
      $set: {
        'publication.state': 'IMPORTING',
        'publication.revision': 8,
        'publication.activeJobId': new Types.ObjectId(),
      },
    },
  );
  const result = await load();
  expect(result.kind).toBe('LOADED');
  if (result.kind === 'LOADED')
    expect(result.bundle.rows.every((row) => row.datasetRevision === 7)).toBe(true);
});
it('pins prices, stock metadata and references across concurrent pointer publication', async () => {
  const candidate = bundle.rows.map((row) => ({ ...row, datasetRevision: 8 }));
  await models().DailyPrice.collection.insertMany(priceDocuments(candidate) as never[]);
  let signal!: () => void, release!: () => void;
  const pinned = new Promise<void>((resolve) => {
    signal = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const model = models().DailyPrice;
  const original = model.find.bind(model);
  let once = false;
  vi.spyOn(model, 'find').mockImplementation((...args: Parameters<typeof original>) => {
    const query = original(...args);
    const exec = query.exec.bind(query);
    query.exec = async () => {
      const rows = await exec();
      if (!once && query.getFilter().datasetRevision === 7) {
        once = true;
        signal();
        await gate;
      }
      return rows;
    };
    return query;
  });
  const pending = load();
  await pinned;
  try {
    await models().Stock.collection.updateOne(
      { _id: new Types.ObjectId(bundle.stock.stockId) },
      {
        $set: {
          'publication.revision': 8,
          'publication.publishedRevision': 8,
          'publication.sourceRevisionKey': marketFingerprint(candidate),
        },
      },
    );
  } finally {
    release();
  }
  const result = await pending;
  expect(result.kind).toBe('LOADED');
  if (result.kind === 'LOADED') {
    expect(result.bundle.datasetRevision).toBe(7);
    expect(result.bundle.publication.publishedRevision).toBe(7);
    expect(result.bundle.contentHash).toBe(bundle.contentHash);
  }
  expect((await load()).kind).toBe('LOADED');
});
it('fails explicitly when a required unique index is missing, without repair', async () => {
  await models().DailyPrice.collection.dropIndex('stock_generation_session');
  const before = await stateHash();
  expect(await load()).toEqual({
    kind: 'LOAD_FAILURE',
    code: 'STORAGE_UNVERIFIED',
    actionable: false,
  });
  expect(await stateHash()).toBe(before);
  expect(
    (await models().DailyPrice.collection.indexes()).some(
      (index) => index.name === 'stock_generation_session',
    ),
  ).toBe(false);
});
it.each(['missing row', 'corrupt hash'] as const)(
  'rejects %s without partial calculations',
  async (mode) => {
    if (mode === 'missing row')
      await models().DailyPrice.collection.deleteOne({
        stockId: new Types.ObjectId(bundle.stock.stockId),
        sessionDate: bundle.rows[0]!.sessionDate,
      });
    else
      await models().Stock.collection.updateOne(
        { _id: new Types.ObjectId(bundle.stock.stockId) },
        { $set: { 'publication.sourceRevisionKey': '0'.repeat(64) } },
      );
    const result = await load();
    expect(result.kind).toBe('LOAD_FAILURE');
    if (result.kind === 'LOAD_FAILURE') expect(result.code).toBe('PUBLICATION_INCONSISTENT');
  },
);
it('retains missing calendar/reference evidence without inventing authority', async () => {
  policy.calendars = [];
  const result = await load();
  expect(result.kind).toBe('LOADED');
  if (result.kind === 'LOADED') {
    expect(result.bundle.references.calendar).toBeNull();
    expect(result.bundle.references.bundleMatched).toBe(false);
    const diagnostic = analysis.analyzePublishedSnapshot(result.bundle, bundle.time);
    expect(diagnostic.actionable).toBe(false);
    expect(diagnostic.reasons).toContain('REFERENCE_UNVERIFIED');
  }
});
it('does not treat source-policy matching or stored VERIFIED values as attestation', async () => {
  const rows = bundle.rows.map((row) => ({
    ...row,
    provenance: { ...row.provenance, verification: 'VERIFIED' as const },
  }));
  await models().DailyPrice.collection.updateMany(
    {},
    { $set: { 'provenance.verification': 'VERIFIED' } },
  );
  await models().Stock.collection.updateOne(
    { _id: new Types.ObjectId(bundle.stock.stockId) },
    { $set: { 'publication.sourceRevisionKey': marketFingerprint(rows) } },
  );
  const result = await load();
  expect(result.kind).toBe('LOADED');
  if (result.kind === 'LOADED') {
    expect(result.bundle.provenanceAttestation).toBe('UNATTESTED');
    const diagnostic = analysis.analyzePublishedSnapshot(result.bundle, bundle.time);
    if (diagnostic.kind === 'DIAGNOSTIC') {
      expect(diagnostic.eligibility.eligible).toBe(false);
      expect(diagnostic.car.context.priceProvenanceVerified).toBe(false);
    } else throw Error('Expected diagnostic');
  }
});
it('returns no-publication distinctly from stock absence', async () => {
  await models().DailyPrice.collection.deleteMany({});
  await models().Stock.collection.updateOne(
    { _id: new Types.ObjectId(bundle.stock.stockId) },
    {
      $set: {
        publication: {
          state: 'UNAVAILABLE',
          revision: 7,
          publishedRevision: 0,
          activeJobId: null,
          asOfSession: null,
          sourceRevisionKey: null,
          derivedStatus: 'DEFERRED',
        },
      },
    },
  );
  expect(await load()).toEqual({
    kind: 'LOAD_FAILURE',
    code: 'NO_PUBLISHED_DATA',
    actionable: false,
  });
  await models().Stock.collection.deleteMany({});
  expect(await load()).toEqual({
    kind: 'LOAD_FAILURE',
    code: 'STOCK_NOT_FOUND',
    actionable: false,
  });
});
it('rejects observations on an explicitly approved closed date', async () => {
  const date = bundle.rows[0]!.sessionDate;
  const calendar = bundle.references.calendar!;
  const day = calendar.days.find((day) => day.sessionDate === date)!;
  day.isOpen = false;
  day.sessionType = 'CLOSED';
  day.closeTimeLocal = null;
  await models().TradingSession.collection.updateOne(
    { sessionDate: date },
    { $set: { isOpen: false, sessionType: 'CLOSED', closeTimeLocal: null } },
  );
  policy.calendars[0]!.fingerprint = marketFingerprint(calendar.days);
  await db()
    .collection('marketReferenceControl')
    .updateOne({ _id: 'initial-pilot-v1' } as never, { $set: { 'activation.policy': policy } });
  expect(await load()).toEqual({
    kind: 'LOAD_FAILURE',
    code: 'PUBLICATION_INCONSISTENT',
    actionable: false,
  });
});
