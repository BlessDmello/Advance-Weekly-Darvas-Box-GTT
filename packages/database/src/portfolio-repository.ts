import { DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION } from '@darvas/contracts';
import { DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION } from '@darvas/contracts';
import { purchaseOperations } from './portfolio-purchases.js';
import { declaredRecord } from './portfolio-record-schemas.js';
import { validationValue } from './models/market-options.js';
import {
  MANUAL_RECORDING_POLICY_VERSION,
  DECLARED_ACCOUNTING_POLICY_VERSION,
  DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION,
  DECLARED_CAPITAL_POLICY_VERSION,
  DECLARED_SUCCESSOR_CAPITAL_POLICY_VERSION,
  DECLARED_SEQUENCE_POLICY_VERSION,
  DECLARED_SUCCESSOR_SEQUENCE_POLICY_VERSION,
  DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION,
} from '@darvas/contracts';
import { randomUUID } from 'node:crypto';
import type { ClientSession, Connection } from 'mongoose';
import { z } from 'zod';
import { capitalAllocation } from '@darvas/strategy-core';
import {
  marketHashSchema,
  marketObjectIdSchema,
  stockIdentitySchema,
  freezeAnalysis,
  portfolioCreateIntentSchema,
  portfolioRenameIntentSchema,
  portfolioStreamIntentSchema,
  portfolioFenceIntentSchema,
  portfolioPageSchema,
  portfolioRecordSchema,
  allocationTargetRecordSchema,
  triggerStateRecordSchema,
  portfolioCommandReceiptRecordSchema,
  portfolioEventRecordSchema,
  portfolioCommittedResultSchema,
  PORTFOLIO_REVISION_LIMIT,
  DARVAS_LIFECYCLE_POLICY_VERSION,
  portfolioAllocationIntentSchema,
  marketReferencePolicySchema,
  stockRecordSchema,
} from '@darvas/contracts';
import type { MarketReferencePolicy } from '@darvas/contracts';
import type {
  PortfolioRecord,
  AllocationTargetRecord,
  PortfolioFoundationOperation,
  PortfolioCommittedResult,
  PortfolioExpectedRevisions,
} from '@darvas/contracts';
import { createAuthModels } from './models/index.js';
import {
  createPortfolioModels,
  portfolioDefinitions,
  type PortfolioModel,
  type PortfolioModelKey,
} from './portfolio-models.js';
import { recordInput } from './models/market-options.js';
import { verifyPortfolioStorage, PortfolioStorageError } from './portfolio-storage.js';
import { marketTransaction, transactionLabel } from './market-transaction.js';
import { marketFingerprint, stockReferenceFingerprint } from './market-content.js';
import { createMarketModels } from './market-models.js';

export class PortfolioError extends Error {
  constructor(
    readonly code: string,
    readonly versions?: {
      portfolioVersion: number;
      streamRevision?: number;
      financialCommandRevision?: number;
      allocationRevision?: number;
      positionRevision?: number;
      targetRevision?: number;
      tradeRevision?: number;
      chargeRevision?: number;
      accountingRevision?: number;
    },
  ) {
    super(code);
  }
}
const fail = (code: string): never => {
  throw new PortfolioError(code);
};
type Actor = { ownerId: string; familyId: string };
function checked<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  return result.success ? result.data : fail('PORTFOLIO_VALIDATION_FAILED');
}
const increment = (v: number) => (v < PORTFOLIO_REVISION_LIMIT ? v + 1 : fail('REVISION_CAPACITY'));
/** Internal, session-authenticated foundation only. No financial mutation callback/API is exposed. */
export function createPortfolioRepository(
  connection: Connection,
  clock: () => Date = () => new Date(),
) {
  const models = createPortfolioModels(connection),
    auth = createAuthModels(connection);
  const oid = (s: string) => new connection.base.Types.ObjectId(s);
  const scope = (actor: Actor, portfolioId?: string) => ({
    ownerId: oid(actor.ownerId),
    familyId: oid(actor.familyId),
    ...(portfolioId ? { portfolioId: oid(portfolioId) } : {}),
  });
  async function ready() {
    try {
      await verifyPortfolioStorage(connection);
    } catch (error) {
      if (error instanceof PortfolioStorageError) throw new PortfolioError(error.code);
      throw new PortfolioError('PORTFOLIO_STORAGE_UNAVAILABLE');
    }
  }
  async function actorFor(tokenHash: string, session: ClientSession): Promise<Actor> {
    if (!marketHashSchema.safeParse(tokenHash).success) return fail('UNAUTHORIZED');
    const login = await auth.Session.findOne({
      sessionTokenHash: tokenHash,
      revokedAt: null,
      expiresAt: { $gt: clock() },
    }).session(session);
    const user =
      login &&
      (await auth.User.findOne({
        _id: login.userId,
        status: 'ACTIVE',
        role: { $in: ['ADMIN', 'MEMBER'] },
      }).session(session));
    if (
      !user ||
      !(await auth.Family.exists({ _id: user.familyId, status: 'ACTIVE' }).session(session))
    )
      return fail('UNAUTHORIZED');
    return { ownerId: user._id.toHexString(), familyId: user.familyId.toHexString() };
  }
  async function parent(actor: Actor, portfolioId: string, session: ClientSession) {
    const document = await models.Portfolio.findOne({
      ...scope(actor, portfolioId),
      _id: oid(portfolioId),
    }).session(session);
    return document ? portfolioRecordSchema.parse(recordInput(document)) : fail('NOT_FOUND');
  }
  async function insert(
    model: PortfolioModel,
    value: unknown,
    session: ClientSession,
    recordId?: string,
    at = clock(),
  ) {
    const document = new model({
      ...(recordId ? { _id: oid(recordId) } : {}),
      ...(value as Record<string, unknown>),
    });
    await document.validate();
    await model.collection.insertOne(
      { ...document.toObject({ transform: false }), createdAt: at, updatedAt: at },
      { session },
    );
  }
  async function replace(
    model: PortfolioModel,
    where: Record<string, unknown>,
    value: unknown,
    session: ClientSession,
    at: Date,
  ) {
    const document = new model(value);
    await document.validate();
    const update = document.toObject({ transform: false }) as Record<string, unknown>;
    delete update._id;
    if (
      (await model.collection.updateOne(where, { $set: { ...update, updatedAt: at } }, { session }))
        .modifiedCount !== 1
    )
      fail('VERSION_CONFLICT');
  }
  async function receipt(
    actor: Actor,
    portfolioId: string,
    keyHash: string,
    intentHash: string,
    session: ClientSession,
  ) {
    const document = await models.Receipt.collection.findOne(
      {
        ...scope(actor, portfolioId),
        keyHash,
      },
      { session },
    );
    if (!document) return null;
    if (document.intentHash !== intentHash) return fail('IDEMPOTENCY_CONFLICT');
    const value = portfolioCommandReceiptRecordSchema.parse(validationValue(document));
    if (value.intentHash !== intentHash) return fail('IDEMPOTENCY_CONFLICT');
    await parent(actor, value.portfolioId, session);
    const event = await models.Event.findOne({
      ...scope(actor, value.portfolioId),
      eventId: value.auditEventId,
      keyHash,
      intentHash,
    }).session(session);
    if (!event) return fail('RECEIPT_AUDIT_UNAVAILABLE');
    portfolioEventRecordSchema.parse(recordInput(event));
    return freezeAnalysis(value.result);
  }
  async function mutate(
    operation: PortfolioFoundationOperation,
    tokenHash: string,
    rawKey: unknown,
    rawIntent: unknown,
    policy?: MarketReferencePolicy,
  ) {
    const key = checked(z.uuid(), rawKey).toLowerCase();
    const intent =
      operation === 'CREATE_PORTFOLIO'
        ? checked(portfolioCreateIntentSchema, rawIntent)
        : operation === 'RENAME_PORTFOLIO'
          ? checked(portfolioRenameIntentSchema, rawIntent)
          : operation === 'CREATE_STOCK_STREAM'
            ? checked(portfolioStreamIntentSchema, rawIntent)
            : operation === 'INITIALIZE_ALLOCATION'
              ? checked(portfolioAllocationIntentSchema, rawIntent)
              : checked(portfolioFenceIntentSchema, rawIntent);
    const keyHash = marketFingerprint({ key }),
      intentHash = marketFingerprint({ operation, intent });
    const eventId = randomUUID(),
      at = clock();
    // Server-derived namespace gives CREATE retries a known parent before any receipt
    // query. IDs are not authorization; the live actor and stored parent still govern.
    const portfolioFor = (actor: Actor) =>
      operation === 'CREATE_PORTFOLIO'
        ? marketFingerprint({ namespace: 'private-portfolio-v1', ...actor, keyHash }).slice(0, 24)
        : 'portfolioId' in intent
          ? intent.portfolioId
          : fail('PORTFOLIO_VALIDATION_FAILED');
    await ready();
    try {
      return await marketTransaction(connection, async (session) => {
        const actor = await actorFor(tokenHash, session);
        const portfolioId = portfolioFor(actor);
        if (operation !== 'CREATE_PORTFOLIO') await parent(actor, portfolioId, session);
        const previous = await receipt(actor, portfolioId, keyHash, intentHash, session);
        if (previous) return previous; // Original outcome before checking now-stale revisions.
        let portfolio: PortfolioRecord,
          stream: AllocationTargetRecord | null = null;
        const expected: PortfolioExpectedRevisions = {
          portfolioVersion: null,
          streamRevision: null,
          financialCommandRevision: null,
        };
        let stockId: string | null = null;
        if (operation === 'CREATE_PORTFOLIO') {
          const create = portfolioCreateIntentSchema.parse(intent);
          portfolio = portfolioRecordSchema.parse({
            ...actor,
            portfolioId,
            ...create,
            status: 'ACTIVE',
            version: 1,
            mutationFence: 0,
          });
          await insert(models.Portfolio, portfolio, session, portfolioId, at);
        } else {
          const input = portfolioStreamIntentSchema
            .partial({ stockId: true })
            .extend({
              name: z.string().optional(),
              expectedStreamRevision: z.number().optional(),
              expectedFinancialCommandRevision: z.number().optional(),
              initialTargetPaise: z.string().optional(),
              reason: z.string().optional(),
            })
            .parse(intent);
          portfolio = await parent(actor, input.portfolioId, session);
          if (portfolio.version !== input.expectedPortfolioVersion)
            throw new PortfolioError('VERSION_CONFLICT', { portfolioVersion: portfolio.version });
          if (portfolio.status !== 'ACTIVE') fail('PORTFOLIO_NOT_ACTIVE');
          expected.portfolioVersion = input.expectedPortfolioVersion;
          const before = portfolio;
          portfolio = { ...portfolio, mutationFence: increment(portfolio.mutationFence) };
          if (operation === 'RENAME_PORTFOLIO')
            portfolio = {
              ...portfolio,
              name: portfolioRenameIntentSchema.parse(intent).name,
              version: increment(portfolio.version),
            };
          await replace(
            models.Portfolio,
            {
              ...scope(actor, before.portfolioId),
              _id: oid(before.portfolioId),
              version: before.version,
              mutationFence: before.mutationFence,
              status: 'ACTIVE',
            },
            portfolio,
            session,
            at,
          );
          if (operation !== 'RENAME_PORTFOLIO') {
            stockId = input.stockId!;
            const streamScope = { ...scope(actor, portfolio.portfolioId), stockId: oid(stockId) };
            if (operation === 'INITIALIZE_ALLOCATION') {
              const allocationInput = portfolioAllocationIntentSchema.parse(intent);
              const approvals = marketReferencePolicySchema.parse(policy);
              const stockDoc = await createMarketModels(connection)
                .Stock.findById(stockId)
                .session(session);
              const stock = stockDoc && stockRecordSchema.safeParse(recordInput(stockDoc));
              if (
                !stock ||
                !stock.success ||
                stock.data.status !== 'ACTIVE' ||
                !approvals.stocks.some(
                  (entry) =>
                    entry.stockId === stockId &&
                    entry.fingerprint === stockReferenceFingerprint(stock.data),
                )
              )
                return fail('STOCK_REFERENCE_UNAVAILABLE');
              const doc = await models.Allocation.findOne(streamScope).session(session);
              const before = doc ? allocationTargetRecordSchema.parse(recordInput(doc)) : null;
              expected.streamRevision = allocationInput.expectedStreamRevision;
              expected.financialCommandRevision = allocationInput.expectedFinancialCommandRevision;
              if (
                (before?.streamRevision ?? 0) !== expected.streamRevision ||
                (before?.financialCommandRevision ?? 0) !== expected.financialCommandRevision
              )
                throw new PortfolioError('VERSION_CONFLICT', {
                  portfolioVersion: portfolio.version,
                  streamRevision: before?.streamRevision ?? 0,
                  financialCommandRevision: before?.financialCommandRevision ?? 0,
                });
              if (before && before.capitalPhase !== 'UNINITIALIZED')
                return fail('ALREADY_INITIALIZED');
              if (before) {
                const reference = await models.Trigger.findOne({
                  ...streamScope,
                  ruleVersion: DARVAS_LIFECYCLE_POLICY_VERSION,
                }).session(session);
                if (!reference) return fail('PORTFOLIO_STORAGE_UNAVAILABLE');
                triggerStateRecordSchema.parse(recordInput(reference));
              }
              const initialized = capitalAllocation.initializeCapitalTarget(
                allocationInput.initialTargetPaise,
              );
              stream = allocationTargetRecordSchema.parse({
                ...actor,
                portfolioId: portfolio.portfolioId,
                stockId,
                initialTargetPaise: initialized.initialTargetPaise,
                currentTargetPaise: initialized.currentTargetPaise,
                capitalPhase: initialized.phase,
                allocationRevision: 1,
                financialCommandRevision: before?.financialCommandRevision ?? 0,
                streamRevision: before ? increment(before.streamRevision) : 1,
                currentPositionId: null,
                sequenceNo: 0,
              });
              if (before)
                await replace(
                  models.Allocation,
                  {
                    ...streamScope,
                    streamRevision: before.streamRevision,
                    financialCommandRevision: before.financialCommandRevision,
                  },
                  stream,
                  session,
                  at,
                );
              else {
                await insert(models.Allocation, stream, session, undefined, at);
                await insert(
                  models.Trigger,
                  triggerStateRecordSchema.parse({
                    ...actor,
                    portfolioId: portfolio.portfolioId,
                    stockId,
                    ruleVersion: DARVAS_LIFECYCLE_POLICY_VERSION,
                    revision: 0,
                    referenceState: 'UNKNOWN',
                    lastAcceptedTrigger: null,
                    lastAcceptedSession: null,
                    acceptedEventId: null,
                    lineage: null,
                    seedSource: 'UNKNOWN',
                  }),
                  session,
                  undefined,
                  at,
                );
              }
            } else if (operation === 'CREATE_STOCK_STREAM') {
              const stock = await connection
                .db!.collection('stocks')
                .findOne(
                  { _id: oid(stockId) },
                  { session, projection: { exchange: 1, symbol: 1, series: 1 } },
                );
              if (
                !stock ||
                !stockIdentitySchema.safeParse({
                  exchange: stock.exchange,
                  symbol: stock.symbol,
                  series: stock.series,
                }).success
              )
                return fail('STOCK_REFERENCE_UNAVAILABLE');
              stream = allocationTargetRecordSchema.parse({
                ...actor,
                portfolioId: portfolio.portfolioId,
                stockId,
                initialTargetPaise: null,
                currentTargetPaise: null,
                capitalPhase: 'UNINITIALIZED',
                allocationRevision: 0,
                financialCommandRevision: 0,
                streamRevision: 0,
                currentPositionId: null,
                sequenceNo: 0,
              });
              await insert(models.Allocation, stream, session, undefined, at);
              await insert(
                models.Trigger,
                triggerStateRecordSchema.parse({
                  ...actor,
                  portfolioId: portfolio.portfolioId,
                  stockId,
                  ruleVersion: DARVAS_LIFECYCLE_POLICY_VERSION,
                  revision: 0,
                  referenceState: 'UNKNOWN',
                  lastAcceptedTrigger: null,
                  lastAcceptedSession: null,
                  acceptedEventId: null,
                  lineage: null,
                  seedSource: 'UNKNOWN',
                }),
                session,
                undefined,
                at,
              );
            } else {
              const input = portfolioFenceIntentSchema.parse(intent);
              expected.streamRevision = input.expectedStreamRevision;
              expected.financialCommandRevision = input.expectedFinancialCommandRevision;
              const document = await models.Allocation.findOne(streamScope).session(session);
              if (!document) return fail('NOT_FOUND');
              const before = allocationTargetRecordSchema.parse(recordInput(document));
              if (
                before.streamRevision !== input.expectedStreamRevision ||
                before.financialCommandRevision !== input.expectedFinancialCommandRevision
              )
                return fail('VERSION_CONFLICT');
              stream = { ...before, streamRevision: increment(before.streamRevision) };
              await replace(
                models.Allocation,
                {
                  ...streamScope,
                  streamRevision: before.streamRevision,
                  financialCommandRevision: before.financialCommandRevision,
                },
                stream,
                session,
                at,
              );
            }
          }
        }
        const result: PortfolioCommittedResult = portfolioCommittedResultSchema.parse({
          operation,
          eventId,
          portfolio,
          stream,
        });
        await insert(
          models.Event,
          portfolioEventRecordSchema.parse({
            ...actor,
            portfolioId: portfolio.portfolioId,
            stockId,
            eventId,
            keyHash,
            intentHash,
            operation,
            actorId: actor.ownerId,
            ...(operation === 'INITIALIZE_ALLOCATION'
              ? { reason: portfolioAllocationIntentSchema.parse(intent).reason }
              : {}),
            portfolioVersion: portfolio.version,
            mutationFence: portfolio.mutationFence,
            streamRevision: stream?.streamRevision ?? null,
            financialCommandRevision: stream?.financialCommandRevision ?? null,
            recordedAt: at.toISOString(),
          }),
          session,
          undefined,
          at,
        );
        await insert(
          models.Receipt,
          portfolioCommandReceiptRecordSchema.parse({
            ...actor,
            portfolioId: portfolio.portfolioId,
            stockId,
            keyHash,
            intentHash,
            operation,
            resourceType: stockId ? 'STOCK_STREAM' : 'PORTFOLIO',
            expectedRevisions: expected,
            status: 'COMMITTED',
            result,
            auditEventId: eventId,
            committedAt: at.toISOString(),
          }),
          session,
          undefined,
          at,
        );
        return freezeAnalysis(result);
      });
    } catch (error) {
      const unknown = transactionLabel(error, 'UnknownTransactionCommitResult');
      const duplicate =
        !!error && typeof error === 'object' && 'code' in error && error.code === 11000;
      if (unknown || duplicate) {
        try {
          const found = await marketTransaction(connection, async (session) => {
            const actor = await actorFor(tokenHash, session);
            return receipt(actor, portfolioFor(actor), keyHash, intentHash, session);
          });
          if (found) return found;
        } catch (recoveryError) {
          if (recoveryError instanceof PortfolioError) throw recoveryError;
        }
        const keyConflict =
          !!error &&
          typeof error === 'object' &&
          'keyPattern' in error &&
          !!error.keyPattern &&
          typeof error.keyPattern === 'object' &&
          'keyHash' in error.keyPattern;
        return fail(
          unknown
            ? 'COMMAND_OUTCOME_UNCERTAIN'
            : keyConflict
              ? 'IDEMPOTENCY_CONFLICT'
              : 'ALREADY_EXISTS',
        );
      }
      if (error instanceof PortfolioError) throw error;
      return fail('PORTFOLIO_STORAGE_UNAVAILABLE');
    }
  }
  async function read<T>(
    tokenHash: string,
    work: (actor: Actor, session: ClientSession) => Promise<T>,
  ) {
    await ready();
    try {
      return await marketTransaction(connection, async (session) =>
        work(await actorFor(tokenHash, session), session),
      );
    } catch (error) {
      if (error instanceof PortfolioError) throw error;
      return fail('PORTFOLIO_STORAGE_UNAVAILABLE');
    }
  }
  const keyFor = (key: PortfolioModelKey) =>
    Object.hasOwn(portfolioDefinitions, key) ? key : fail('PORTFOLIO_VALIDATION_FAILED');
  const purchases = purchaseOperations({
    connection,
    clock,
    models,
    ready,
    actorFor,
    parent,
    scope,
    read,
    insert,
    replace,
  });
  const parseRecord = (key: PortfolioModelKey, raw: unknown) => {
    const value = validationValue(raw) as Record<string, unknown>;
    return value.policyVersion === DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION ||
      value.policyVersion === MANUAL_RECORDING_POLICY_VERSION ||
      value.policyVersion === DECLARED_ACCOUNTING_POLICY_VERSION ||
      value.policyVersion === DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION ||
      value.policyVersion === DECLARED_CAPITAL_POLICY_VERSION ||
      value.policyVersion === DECLARED_SUCCESSOR_CAPITAL_POLICY_VERSION ||
      value.policyVersion === DECLARED_SEQUENCE_POLICY_VERSION ||
      value.policyVersion === DECLARED_SUCCESSOR_SEQUENCE_POLICY_VERSION ||
      value.policyVersion === DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION ||
      value.policyVersion === DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION
      ? declaredRecord(key, raw)
      : portfolioDefinitions[key][1].parse(value);
  };
  return {
    ...purchases,
    initializeAllocation: (
      tokenHash: string,
      key: unknown,
      intent: unknown,
      policy: MarketReferencePolicy,
    ) => mutate('INITIALIZE_ALLOCATION', tokenHash, key, intent, policy),
    async allocations(
      tokenHash: string,
      portfolioId: unknown,
      page: unknown = {},
      stockId?: unknown,
    ) {
      const id = checked(marketObjectIdSchema, portfolioId),
        query = checked(portfolioPageSchema, page);
      const stock = stockId === undefined ? undefined : checked(marketObjectIdSchema, stockId);
      return read(tokenHash, async (actor, session) => {
        const portfolio = await parent(actor, id, session);
        const docs = await models.Allocation.find({
          ...scope(actor, id),
          ...(stock ? { stockId: oid(stock) } : {}),
          ...(query.afterId ? { _id: { $gt: oid(query.afterId) } } : {}),
        })
          .sort({ _id: 1 })
          .limit(query.limit)
          .session(session);
        if (stock && !docs.length) return fail('NOT_FOUND');
        return freezeAnalysis({
          portfolio,
          records: docs.map((doc) => ({
            id: doc._id.toHexString(),
            record: allocationTargetRecordSchema.parse(recordInput(doc)),
          })),
        });
      });
    },
    createPortfolio: (tokenHash: string, key: unknown, intent: unknown) =>
      mutate('CREATE_PORTFOLIO', tokenHash, key, intent),
    renamePortfolio: (tokenHash: string, key: unknown, intent: unknown) =>
      mutate('RENAME_PORTFOLIO', tokenHash, key, intent),
    createStockStream: (tokenHash: string, key: unknown, intent: unknown) =>
      mutate('CREATE_STOCK_STREAM', tokenHash, key, intent),
    fenceStockStream: (tokenHash: string, key: unknown, intent: unknown) =>
      mutate('FENCE_STOCK_STREAM', tokenHash, key, intent),
    async listPortfolios(tokenHash: string, page: unknown = {}) {
      const query = checked(portfolioPageSchema, page);
      return read(tokenHash, async (actor, session) => {
        const docs = await models.Portfolio.find({
          ...scope(actor),
          ...(query.afterId ? { _id: { $gt: oid(query.afterId) } } : {}),
        })
          .sort({ _id: 1 })
          .limit(query.limit)
          .session(session);
        return freezeAnalysis(docs.map((doc) => portfolioRecordSchema.parse(recordInput(doc))));
      });
    },
    async getPortfolio(tokenHash: string, portfolioId: unknown) {
      const id = checked(marketObjectIdSchema, portfolioId);
      return read(tokenHash, async (actor, session) =>
        freezeAnalysis(await parent(actor, id, session)),
      );
    },
    async listRecords(
      tokenHash: string,
      portfolioId: unknown,
      modelKey: PortfolioModelKey,
      page: unknown = {},
    ) {
      const id = checked(marketObjectIdSchema, portfolioId),
        query = checked(portfolioPageSchema, page),
        key = keyFor(modelKey);
      return read(tokenHash, async (actor, session) => {
        await parent(actor, id, session);
        const docs = await models[key].collection
          .find(
            {
              ...scope(actor, id),
              ...(query.afterId ? { _id: { $gt: oid(query.afterId) } } : {}),
            },
            { session },
          )
          .sort({ _id: 1 })
          .limit(query.limit)
          .toArray();
        return freezeAnalysis(
          docs.map((doc) => ({
            id: doc._id.toHexString(),
            record: parseRecord(key, doc),
          })),
        );
      });
    },
    async getRecord(
      tokenHash: string,
      portfolioId: unknown,
      modelKey: PortfolioModelKey,
      recordId: unknown,
    ) {
      const id = checked(marketObjectIdSchema, portfolioId),
        key = keyFor(modelKey),
        record = checked(marketObjectIdSchema, recordId);
      return read(tokenHash, async (actor, session) => {
        await parent(actor, id, session);
        const doc = await models[key].collection.findOne(
          { ...scope(actor, id), _id: oid(record) },
          { session },
        );
        return doc ? freezeAnalysis(parseRecord(key, doc)) : fail('NOT_FOUND');
      });
    },
  };
}
