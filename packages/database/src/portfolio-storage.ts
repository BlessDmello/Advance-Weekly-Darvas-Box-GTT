import type { Connection } from 'mongoose';
import { PORTFOLIO_STORAGE_VERSION } from '@darvas/contracts';
import {
  createPortfolioModels,
  portfolioDefinitions,
  portfolioValidator,
  type PortfolioModelKey,
} from './portfolio-models.js';
import { marketFingerprint } from './market-content.js';
import { assertTransactionSupport } from './auth-indexes.js';

export class PortfolioStorageError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
export function assertPortfolioTarget(connection: Connection) {
  if (
    !connection.db ||
    !(
      connection.name === 'advanced_darvas_dev' ||
      (/^advanced_darvas_test_[a-f\d]{32}$/.test(connection.name) &&
        connection.host === '127.0.0.1')
    )
  )
    throw new PortfolioStorageError('UNINTENDED_DATABASE');
}
/** Read-only inspection. No repair, documents, indexes, DDL or implicit defaults. */
export async function inspectPortfolioStorage(connection: Connection) {
  assertPortfolioTarget(connection);
  const missing: string[] = [],
    conflicts: string[] = [];
  const upgrades: string[] = [];
  for (const [key, model] of Object.entries(createPortfolioModels(connection))) {
    const name = model.collection.collectionName;
    const info = await connection.db!.listCollections({ name }, { nameOnly: false }).next();
    if (!info) {
      missing.push(name);
      continue;
    }
    const options = 'options' in info ? info.options : undefined;
    const validator = portfolioValidator(key as PortfolioModelKey);
    if (
      ['Position', 'Trade', 'TradeAudit', 'Event', 'Receipt', 'CapitalLedger'].includes(key) &&
      options?.validationLevel === 'strict' &&
      options.validationAction === 'error' &&
      options.collation === undefined &&
      marketFingerprint(options.validator) !== marketFingerprint(validator) &&
      [
        true,
        'planning-v2' as const,
        'declared-v3' as const,
        'declared-v4' as const,
        'declared-v5' as const,
        'declared-v6' as const,
        'declared-v7' as const,
        'declared-v8' as const,
        'declared-v9' as const,
        'declared-v10' as const,
        'declared-v11' as const,
        'declared-v12' as const,
        'declared-v13' as const,
        'declared-v14' as const,
      ].some(
        (profile) =>
          marketFingerprint(options.validator) ===
          marketFingerprint(portfolioValidator(key as PortfolioModelKey, profile)),
      )
    )
      upgrades.push(name);
    else if (
      options?.validationLevel !== 'strict' ||
      options.validationAction !== 'error' ||
      options.collation !== undefined ||
      marketFingerprint(options.validator) !== marketFingerprint(validator)
    )
      conflicts.push(`${name}:validator`);
    const indexes = await model.listIndexes();
    const expectedIndexes = model.schema.indexes();
    for (const [indexKey, expected] of expectedIndexes) {
      const found = indexes.find((i) => i.name === expected.name);
      if (!found) missing.push(`${name}:${String(expected.name)}`);
      else if (
        JSON.stringify(found.key) !== JSON.stringify(indexKey) ||
        !!found.unique !== !!expected.unique ||
        found.expireAfterSeconds !== undefined ||
        marketFingerprint(found.partialFilterExpression ?? null) !==
          marketFingerprint(expected.partialFilterExpression ?? null) ||
        found.sparse !== undefined ||
        found.collation !== undefined
      )
        conflicts.push(`${name}:${String(expected.name)}`);
    }
    if (
      indexes.some(
        (i) =>
          i.name !== '_id_' &&
          !expectedIndexes.some(([, e]) => e.name === i.name) &&
          (i.unique || i.expireAfterSeconds !== undefined),
      )
    )
      conflicts.push(`${name}:unexpected-constraint`);
    // Ordinary readiness inspects metadata only. Financial records are read/validated
    // exclusively under their live owner/family/authorized-parent scope.
  }
  return {
    schemaVersion: PORTFOLIO_STORAGE_VERSION,
    ready: !missing.length && !conflicts.length && !upgrades.length,
    missing,
    conflicts,
    upgrades,
  };
}
export async function verifyPortfolioStorage(connection: Connection) {
  if (!(await inspectPortfolioStorage(connection)).ready)
    throw new PortfolioStorageError('PORTFOLIO_STORAGE_UNAVAILABLE');
}
/** Explicit operator/test DDL. Never invoked by ordinary requests, health or authentication. */
export async function preparePortfolioStorage(connection: Connection, apply = false) {
  const report = await inspectPortfolioStorage(connection);
  if (!apply) return { apply, ...report };
  if (report.conflicts.length) throw new PortfolioStorageError('PORTFOLIO_STORAGE_CONFLICT');
  await assertTransactionSupport(connection);
  for (const [key, model] of Object.entries(createPortfolioModels(connection))) {
    const name = portfolioDefinitions[key as PortfolioModelKey][0];
    if (report.upgrades.includes(name))
      await connection.db!.command({
        collMod: name,
        validator: portfolioValidator(key as PortfolioModelKey),
        validationLevel: 'strict',
        validationAction: 'error',
        writeConcern: { w: 'majority' },
      });
    if (report.missing.includes(name))
      await model.createCollection({
        validator: portfolioValidator(key as PortfolioModelKey),
        validationLevel: 'strict',
        validationAction: 'error',
        writeConcern: { w: 'majority' },
      });
    await model.createIndexes();
  }
  const result = await inspectPortfolioStorage(connection);
  if (!result.ready) throw new PortfolioStorageError('PORTFOLIO_STORAGE_UNAVAILABLE');
  return { apply, ...result };
}
