import type { Connection } from 'mongoose';
import {
  GENERATION_LIMITS,
  marketReferencePolicySchema,
  stockRecordSchema,
  tradingSessionSchema,
  type MarketReferencePolicy,
} from '@darvas/contracts';
import { createMarketModels } from './market-models.js';
import { inspectMarketStorage } from './market-storage.js';
import { marketFingerprint, stockReferenceFingerprint } from './market-content.js';
import { recordInput } from './models/market-options.js';
import {
  assertReferenceTarget,
  inspectReferenceStorage,
  referenceCollection,
  referenceControlId,
  referenceControlSchema,
} from './reference-storage.js';

/** Read-only observation. No preparation, migration, seeding, connection creation or repair. */
export async function inspectMarketData(
  connection: Connection,
  policyInput: MarketReferencePolicy,
) {
  assertReferenceTarget(connection);
  const policy = marketReferencePolicySchema.parse(policyInput);
  const storage = await inspectMarketStorage(connection);
  const referenceStorage = await inspectReferenceStorage(connection);
  const models = createMarketModels(connection);
  const stocks = await models.Stock.find({}).limit(1001);
  const days = await models.TradingSession.find({}).sort({ sessionDate: 1 }).limit(20_001);
  const validStocks = stocks.map((stock) => ({
    id: stock.id,
    result: stockRecordSchema.safeParse(recordInput(stock)),
  }));
  const validDays = days.map((day) => tradingSessionSchema.safeParse(recordInput(day)));
  let approvedStocks = 0;
  for (const stock of validStocks) {
    const parsed = stock.result;
    if (
      parsed.success &&
      policy.stocks.some(
        (approved) =>
          approved.stockId === stock.id &&
          approved.fingerprint === stockReferenceFingerprint(parsed.data),
      )
    )
      approvedStocks++;
  }
  const calendars = policy.calendars.map((approval) => {
    const records = validDays.flatMap((day) =>
      day.success && day.data.sessionDate >= approval.from && day.data.sessionDate <= approval.to
        ? [day.data]
        : [],
    );
    const expected = (Date.parse(approval.to) - Date.parse(approval.from)) / 86_400_000 + 1;
    const verified =
      records.length === expected &&
      records.every(
        (record, index) =>
          record.sessionDate ===
            new Date(Date.parse(approval.from) + index * 86_400_000).toISOString().slice(0, 10) &&
          record.calendarSource === approval.source &&
          record.calendarVersion === approval.version,
      ) &&
      marketFingerprint(records) === approval.fingerprint;
    return { from: approval.from, to: approval.to, records: records.length, expected, verified };
  });
  const groups = new Map<string, string[]>();
  for (const day of validDays)
    if (day.success) {
      const key = marketFingerprint({
        source: day.data.calendarSource,
        version: day.data.calendarVersion,
      });
      const dates = groups.get(key) ?? [];
      dates.push(day.data.sessionDate);
      groups.set(key, dates);
    }
  const storedCoverage = [...groups.values()].slice(0, 20).map((dates) => ({
    from: dates[0]!,
    to: dates.at(-1)!,
    records: dates.length,
    missingDates:
      (Date.parse(dates.at(-1)!) - Date.parse(dates[0]!)) / 86_400_000 + 1 - dates.length,
  }));
  const collectionNames = [
    ...Object.values(models).map((model) => model.collection.collectionName),
    referenceCollection,
  ];
  const usage = [];
  for (const name of collectionNames) {
    if (!(await connection.db!.listCollections({ name }, { nameOnly: true }).hasNext())) {
      usage.push({ collection: name, available: false, reason: 'ABSENT' });
      continue;
    }
    try {
      const stats = await connection.db!.command({ collStats: name, scale: 1, maxTimeMS: 5000 });
      if (
        ![stats.count, stats.size, stats.storageSize, stats.totalIndexSize].every(
          (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0,
        )
      )
        throw new Error('Statistics unavailable.');
      usage.push({
        collection: name,
        available: true,
        documents: Number(stats.count),
        dataBytes: Number(stats.size),
        storageBytes: Number(stats.storageSize),
        indexBytes: Number(stats.totalIndexSize),
      });
    } catch {
      usage.push({ collection: name, available: false, reason: 'UNAVAILABLE' });
    }
  }
  let generationUsage: {
    available: boolean;
    maximumStockBytes?: number;
    stocksAtCapacity?: number;
  } = { available: false };
  try {
    if (
      storage.missingCollections.includes('dailyPrices') ||
      storage.missingCollections.includes('priceRevisions')
    )
      throw new Error('Storage absent.');
    const rows = await models.DailyPrice.collection
      .aggregate<{ _id: unknown; bytes: number }>(
        [
          { $group: { _id: '$stockId', bytes: { $sum: { $bsonSize: '$$ROOT' } } } },
          { $limit: 1001 },
        ],
        { maxTimeMS: 5000 },
      )
      .toArray();
    const audits = await models.PriceRevision.collection
      .aggregate<{ _id: unknown; bytes: number }>(
        [
          { $group: { _id: '$stockId', bytes: { $sum: { $bsonSize: '$$ROOT' } } } },
          { $limit: 1001 },
        ],
        { maxTimeMS: 5000 },
      )
      .toArray();
    if (rows.length <= 1000 && audits.length <= 1000) {
      const sizes = new Map<string, number>();
      for (const row of [...rows, ...audits])
        sizes.set(String(row._id), (sizes.get(String(row._id)) ?? 0) + row.bytes);
      generationUsage = {
        available: true,
        maximumStockBytes: Math.max(0, ...sizes.values()),
        stocksAtCapacity: [...sizes.values()].filter(
          (bytes) => bytes >= GENERATION_LIMITS.stockBytes,
        ).length,
      };
    }
  } catch {
    /* Statistics permission/version support is optional, never fabricate zero. */
  }
  const coreReady = Object.values(storage).every((entries) => entries.length === 0);
  let legacyIndexes = false;
  if (!storage.missingCollections.includes('dailyPrices')) {
    const indexes = await models.DailyPrice.listIndexes();
    legacyIndexes = indexes.some(
      (index) => index.name === 'stock_session' && !('datasetRevision' in index.key),
    );
  }
  const state = referenceStorage.ready
    ? referenceControlSchema.parse(
        await connection
          .db!.collection(referenceCollection)
          .findOne({ _id: referenceControlId } as never),
      )
    : null;
  const issues = [];
  if (stocks.length > 1000 || days.length > 20_000 || groups.size > 20)
    issues.push('REFERENCE_REPORT_TRUNCATED');
  if (validStocks.some((stock) => !stock.result.success) || validDays.some((day) => !day.success))
    issues.push('INVALID_REFERENCE_RECORDS');
  if (approvedStocks !== stocks.length || policy.stocks.length !== approvedStocks)
    issues.push('UNAPPROVED_STOCK_STATE');
  if (
    !calendars.length ||
    calendars.some((calendar) => !calendar.verified) ||
    storedCoverage.some((coverage) => coverage.missingDates > 0)
  )
    issues.push('UNAPPROVED_OR_INCOMPLETE_CALENDAR');
  if (
    validDays.some(
      (day) =>
        day.success &&
        !policy.calendars.some(
          (approval) =>
            day.data.sessionDate >= approval.from &&
            day.data.sessionDate <= approval.to &&
            day.data.calendarSource === approval.source &&
            day.data.calendarVersion === approval.version,
        ),
    )
  )
    issues.push('UNAPPROVED_CALENDAR_RECORDS');
  if (
    policy.calendars.some((entry, index) =>
      policy.calendars.some(
        (other, otherIndex) =>
          otherIndex !== index && entry.from <= other.to && other.from <= entry.to,
      ),
    )
  )
    issues.push('AMBIGUOUS_CALENDAR_APPROVALS');
  if (state?.activation && marketFingerprint(state.activation.policy) !== marketFingerprint(policy))
    issues.push('RUNTIME_POLICY_DIFFERS_FROM_STORED_CANDIDATE');
  if (
    state?.activation &&
    (state.activation.bindings.length !== state.activation.policy.stocks.length ||
      state.activation.bindings.some((binding) => {
        const stock = validStocks.find((entry) => entry.id === binding.id);
        return (
          !stock?.result.success ||
          stockReferenceFingerprint(stock.result.data) !== binding.fingerprint ||
          !state.activation!.policy.stocks.some(
            (entry) => entry.stockId === binding.id && entry.fingerprint === binding.fingerprint,
          )
        );
      }))
  )
    issues.push('REFERENCE_CONTROL_BINDING_CONFLICT');
  return {
    readOnly: true,
    coreReady,
    storage,
    referenceStorage,
    generationSchema: coreReady
      ? 'READY'
      : legacyIndexes
        ? 'LEGACY_CANDIDATE_REQUIRES_REVIEW'
        : 'UNREADY_OR_UNKNOWN',
    recommendation: coreReady
      ? referenceStorage.ready
        ? 'NO_SCHEMA_CHANGE_INDICATED'
        : 'EXPLICIT_REFERENCE_PREPARATION_REQUIRED'
      : storage.incompatible.length
        ? legacyIndexes
          ? 'REVIEW_GENERATION_MIGRATION_DRY_RUN'
          : 'MANUAL_STORAGE_REVIEW'
        : 'REVIEW_STORAGE_PREPARATION',
    references: {
      stockRecords: Math.min(stocks.length, 1000),
      approvedStocks,
      sessionRecords: Math.min(days.length, 20_000),
      calendars,
      storedCoverage,
      issues,
      frozenPilotRecorded: !!state?.activation,
    },
    activeImports: await models.ImportJob.countDocuments({
      status: { $in: ['QUEUED', 'RUNNING', 'RETRY'] },
    }).maxTimeMS(5000),
    capacity: {
      collectionUsage: usage,
      generationUsage,
      perGenerationRows: GENERATION_LIMITS.rows,
      perGenerationBytes: GENERATION_LIMITS.bytes,
      perStockRetainedBytes: GENERATION_LIMITS.stockBytes,
      clusterQuotaVerified: false,
      automaticPruning: false,
    },
    screeningReady: false,
  };
}
