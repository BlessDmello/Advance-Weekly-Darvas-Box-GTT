import type { ClientSession, Connection } from 'mongoose';
import {
  initialReferencePilotSchema,
  stockRecordSchema,
  type InitialReferencePilot,
  type MarketReferencePolicy,
  type StockRecord,
} from '@darvas/contracts';
import { createMarketModels } from './market-models.js';
import { recordInput } from './models/market-options.js';
import { marketFingerprint, stockReferenceFingerprint } from './market-content.js';
import { marketTransaction } from './market-transaction.js';
import { verifyMarketStorage } from './market-storage.js';
import {
  assertReferenceTarget,
  inspectReferenceStorage,
  referenceCollection,
  referenceControlId,
  referenceControlSchema,
  ReferenceOperationError,
} from './reference-storage.js';

export function referenceContentHash(value: { approval: unknown }) {
  const content = Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'approval'));
  return marketFingerprint(content);
}
function proposedStock(pilot: InitialReferencePilot, index: number): StockRecord {
  const entry = pilot.stocks.securities[index]!;
  const source = `manifest:${referenceContentHash(pilot.stocks)}`;
  const periods = entry.verifiedMembership
    .filter((period) => period.member)
    .map(({ from, to }) => ({ from, to, source }));
  const date = pilot.stocks.snapshot.effectiveDate;
  if (!periods.some((period) => period.from <= date && period.to >= date))
    periods.push({ from: date, to: date, source });
  return stockRecordSchema.parse({
    exchange: entry.security.exchange,
    symbol: entry.security.symbol,
    series: entry.security.series,
    companyName: entry.companyName,
    status: entry.status,
    nifty100Membership: periods.sort((a, b) => a.from.localeCompare(b.from)),
    publication: {
      state: 'UNAVAILABLE',
      revision: 0,
      publishedRevision: 0,
      activeJobId: null,
      asOfSession: null,
      sourceRevisionKey: null,
      derivedStatus: 'DEFERRED',
    },
  });
}

function proposedPolicy(
  pilot: InitialReferencePilot,
  bindings: { id: string; fingerprint: string }[],
): MarketReferencePolicy {
  return {
    stocks: bindings.map((binding) => ({ stockId: binding.id, fingerprint: binding.fingerprint })),
    calendars: [
      {
        source: pilot.calendar.calendarSource,
        version: pilot.calendar.calendarVersion,
        ...pilot.calendar.coverage,
        fingerprint: marketFingerprint(pilot.calendar.days.map((day) => day.record)),
      },
    ],
    priceSources: [
      {
        provider: pilot.priceSource.provider,
        reference: pilot.priceSource.reference,
        basis: 'RAW',
        adjustmentVersion: null,
      },
    ],
  };
}

/** Trusted operator adapter. Caller must independently verify artifact bytes and reviewer trust first. */
export async function reconcileReferencePilot(
  connection: Connection,
  input: InitialReferencePilot,
  options: { apply?: boolean; expectedPlanHash?: string } = {},
) {
  assertReferenceTarget(connection);
  const pilot = initialReferencePilotSchema.parse(input);
  if (pilot.calendar.days.length > 3660 || pilot.stocks.supersedes || pilot.calendar.supersedes)
    throw new ReferenceOperationError('UNSUPPORTED_REPLACEMENT_OR_CAPACITY');
  for (const part of [pilot.stocks, pilot.calendar, pilot.priceSource])
    if (referenceContentHash(part) !== part.approval.reviewedContentSha256)
      throw new ReferenceOperationError('APPROVAL_HASH_MISMATCH');
  await verifyMarketStorage(connection);
  if (!(await inspectReferenceStorage(connection)).ready)
    throw new ReferenceOperationError('REFERENCE_PREPARATION_REQUIRED');
  const models = createMarketModels(connection);
  const control = connection.db!.collection(referenceCollection);
  const bundleHash = marketFingerprint(pilot);
  async function plan(session: ClientSession) {
    const state = referenceControlSchema.parse(
      await control.findOne({ _id: referenceControlId } as never, { session }),
    );
    const existing = await models.Stock.find({}).limit(1001).session(session);
    const sessions = await models.TradingSession.find({})
      .sort({ sessionDate: 1 })
      .limit(20_001)
      .session(session);
    if (existing.length > 1000 || sessions.length > 20_000)
      throw new ReferenceOperationError('REFERENCE_CAPACITY');
    const active = !!(await models.ImportJob.exists({
      status: { $in: ['QUEUED', 'RUNNING', 'RETRY'] },
    }).session(session));
    const conflicts: string[] = [];
    if (state.activation && state.activation.bundleHash !== bundleHash)
      conflicts.push('FROZEN_BUNDLE');
    const stocks = pilot.stocks.securities.map((entry, index) => {
      let conflict = false;
      const value = proposedStock(pilot, index);
      const document = existing.find(
        (stock) =>
          stock.get('exchange') === value.exchange &&
          stock.get('symbol') === value.symbol &&
          stock.get('series') === value.series,
      );
      if (document) {
        const current = stockRecordSchema.parse(recordInput(document));
        const binding = state.activation?.bindings.find((bound) => bound.id === document.id);
        if (
          stockReferenceFingerprint(current) !== stockReferenceFingerprint(value) ||
          (binding && marketFingerprint(binding.security) !== marketFingerprint(entry.security)) ||
          (binding && binding.fingerprint !== stockReferenceFingerprint(value)) ||
          (!binding && current.publication.revision !== 0)
        ) {
          conflicts.push('STOCK_IDENTITY_OR_CONTENT');
          conflict = true;
        }
      }
      return { value, document, conflict };
    });
    if (existing.some((document) => !stocks.some((stock) => stock.document?.id === document.id)))
      conflicts.push('UNBOUND_EXISTING_SECURITY');
    if (
      state.activation?.bindings.some(
        (binding) => !stocks.some((stock) => stock.document?.id === binding.id),
      )
    )
      conflicts.push('IDENTITY_BINDING');
    const expectedDays = new Map(
      pilot.calendar.days.map((day) => [day.record.sessionDate, day.record]),
    );
    let sessionConflicts = 0;
    for (const document of sessions) {
      const expected = expectedDays.get(document.get('sessionDate'));
      if (!expected || marketFingerprint(recordInput(document)) !== marketFingerprint(expected)) {
        conflicts.push('CALENDAR_REPLACEMENT');
        sessionConflicts++;
      }
    }
    const observed = new Set(sessions.map((day) => day.get('sessionDate') as string));
    const missingDays = pilot.calendar.days.filter((day) => !observed.has(day.record.sessionDate));
    const summary = {
      bundleHash,
      activeImports: active,
      stocks: {
        create: stocks.filter((stock) => !stock.document).length,
        unchanged: stocks.filter((stock) => stock.document && !stock.conflict).length,
        conflict: stocks.filter((stock) => stock.conflict).length,
      },
      sessions: {
        create: missingDays.length,
        unchanged: sessions.length - sessionConflicts,
        conflict: sessionConflicts,
      },
      conflicts: [...new Set(conflicts)].slice(0, 20),
    };
    const planHash = marketFingerprint({
      summary,
      controlFence: state.fence,
      existing: existing
        .map((stock) => ({
          id: stock.id,
          version: stock.get('__v'),
          reference: stockReferenceFingerprint(stockRecordSchema.parse(recordInput(stock))),
        }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    });
    return { state, existing, stocks, missingDays, summary, planHash };
  }
  const result = await marketTransaction(connection, async (session) => {
    const current = await plan(session);
    if (!options.apply)
      return {
        apply: false,
        ...current.summary,
        planHash: current.planHash,
        policyCandidate: null as MarketReferencePolicy | null,
      };
    if (
      current.state.activation?.bundleHash === bundleHash &&
      !current.summary.conflicts.length &&
      !current.summary.stocks.create &&
      !current.missingDays.length
    ) {
      await verifyStoredReferencePilot(connection, pilot, current.state.activation.policy, session);
      return {
        apply: true,
        ...current.summary,
        planHash: current.planHash,
        policyCandidate: current.state.activation.policy,
      };
    }
    if (!options.expectedPlanHash || options.expectedPlanHash !== current.planHash)
      throw new ReferenceOperationError('PLAN_CHANGED');
    if (current.summary.activeImports) throw new ReferenceOperationError('ACTIVE_IMPORTS');
    if (current.summary.conflicts.length) throw new ReferenceOperationError('REFERENCE_CONFLICT');
    const fenced = await control.updateOne(
      { _id: referenceControlId, fence: current.state.fence } as never,
      { $inc: { fence: 1 } },
      { session },
    );
    if (fenced.modifiedCount !== 1) throw new ReferenceOperationError('REFERENCE_FENCE_LOST');
    // Commit already CAS-writes its selected stock. Fencing every existing stock makes
    // active-job checks serializable against imports without modifying the HTTP contract.
    if (current.existing.length) {
      const locked = await models.Stock.collection.updateMany(
        { _id: { $in: current.existing.map((document) => document._id) } },
        { $inc: { __v: 1 } },
        { session },
      );
      if (locked.modifiedCount !== current.existing.length)
        throw new ReferenceOperationError('STOCK_FENCE_LOST');
    }
    const bindings = [];
    for (const [index, stock] of current.stocks.entries()) {
      const document = stock.document ?? (await new models.Stock(stock.value).save({ session }));
      bindings.push({
        id: document.id,
        security: pilot.stocks.securities[index]!.security,
        fingerprint: stockReferenceFingerprint(stock.value),
      });
    }
    // Reviewed operator-only native adapter: strict native validators remain enabled.
    // Batch sequential writes keep a five-year calendar inside the transaction budget.
    for (let offset = 0; offset < current.missingDays.length; offset += 100) {
      const now = new Date();
      await models.TradingSession.collection.insertMany(
        current.missingDays.slice(offset, offset + 100).map((day) => ({
          ...day.record,
          _id: new connection.base.Types.ObjectId(),
          createdAt: now,
          updatedAt: now,
          __v: 0,
        })),
        { session, ordered: true },
      );
    }
    const policy = proposedPolicy(pilot, bindings);
    await control.updateOne(
      { _id: referenceControlId } as never,
      {
        $set: {
          activation: {
            bundleHash,
            bindings,
            policy,
            appliedAt: current.state.activation?.appliedAt ?? new Date().toISOString(),
          },
        },
      },
      { session },
    );
    await verifyStoredReferencePilot(connection, pilot, policy, session);
    return { apply: true, ...current.summary, planHash: current.planHash, policyCandidate: policy };
  });
  if (result.apply && result.policyCandidate)
    await marketTransaction(connection, (session) =>
      verifyStoredReferencePilot(connection, pilot, result.policyCandidate!, session),
    );
  return { ...result, runtimePolicyActivated: false };
}

export async function verifyStoredReferencePilot(
  connection: Connection,
  pilot: InitialReferencePilot,
  policy: MarketReferencePolicy,
  session: ClientSession,
) {
  const repository = (await import('./market-repository.js')).createMarketRepository(connection);
  const models = createMarketModels(connection);
  const bindings = [];
  for (const [index, entry] of pilot.stocks.securities.entries()) {
    const document = await models.Stock.findOne({
      exchange: entry.security.exchange,
      symbol: entry.security.symbol,
      series: entry.security.series,
    })
      .session(session)
      .orFail();
    bindings.push({
      id: document.id,
      fingerprint: stockReferenceFingerprint(proposedStock(pilot, index)),
    });
  }
  if (marketFingerprint(policy) !== marketFingerprint(proposedPolicy(pilot, bindings)))
    throw new ReferenceOperationError('POST_APPLICATION_VERIFICATION_FAILED');
  for (const stock of policy.stocks) {
    const refs = await repository.references(
      stock.stockId,
      pilot.calendar.coverage,
      policy,
      session,
    );
    if (
      !refs.approved ||
      !refs.calendar ||
      marketFingerprint(refs.calendar.days) !== policy.calendars[0]!.fingerprint
    )
      throw new ReferenceOperationError('POST_APPLICATION_VERIFICATION_FAILED');
  }
}
