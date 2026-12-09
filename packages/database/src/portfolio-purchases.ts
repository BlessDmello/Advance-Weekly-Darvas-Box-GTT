import { postThirdSequencePurchase } from './portfolio-third-sequence-purchases.js';
import { postSuccessorPurchase } from './portfolio-successor-purchases.js';
import { accountingOperations } from './portfolio-accounting.js';
import { capitalOperations } from './portfolio-capital.js';
import { sequenceOperations } from './portfolio-sequences.js';
import {
  createDeclaredContext,
  type Ports,
  type TradeLedgerProof,
} from './portfolio-declared-context.js';
import { closureOperations } from './portfolio-closures.js';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { declaredPurchases } from '@darvas/strategy-core';
import {
  canonicalPurchase,
  declaredPositionRecordSchema,
  declaredTradeRecordSchema,
  declaredTradeAuditSchema,
  declaredPurchaseReceiptSchema,
  declaredPurchaseEventSchema,
  declaredPurchaseResultSchema,
  declaredIdentitySchema,
  manualRecordingBasisSchema,
  MANUAL_RECORDING_POLICY_VERSION,
  DECLARED_PURCHASE_OPERATION,
  DECLARED_PURCHASE_LIMIT,
  portfolioPageSchema,
  marketObjectIdSchema,
  marketReferencePolicySchema,
  stockRecordSchema,
  allocationTargetRecordSchema,
  triggerStateRecordSchema,
  DARVAS_LIFECYCLE_POLICY_VERSION,
  freezeAnalysis,
  PORTFOLIO_REVISION_LIMIT,
} from '@darvas/contracts';
import type { MarketReferencePolicy } from '@darvas/contracts';
import { createMarketModels } from './market-models.js';
import { validationValue, recordInput } from './models/market-options.js';
import { marketFingerprint, stockReferenceFingerprint } from './market-content.js';
import { marketTransaction, transactionLabel } from './market-transaction.js';
import { PortfolioError } from './portfolio-repository.js';

function fail(code: string): never {
  throw new PortfolioError(code);
}
const next = (v: number) => (v < PORTFOLIO_REVISION_LIMIT ? v + 1 : fail('REVISION_CAPACITY'));
const plain = (v: unknown) => validationValue(v);
const equal = (a: unknown, b: unknown) => marketFingerprint(a) === marketFingerprint(b);
/** Audited declared-only adapter. Live authority helpers belong to the existing repository. */
export function purchaseOperations(p: Ports) {
  const { connection, models } = p;
  const context = createDeclaredContext(p);
  const {
    declared,
    oid,
    collection,
    stockScope,
    receipt,
    openLedger: ledger,
    parentForTrade,
    checkedTrade,
    auditRecord,
  } = context;
  async function recordPurchase(
    token: string,
    rawKey: unknown,
    rawInput: unknown,
    rawPolicy: MarketReferencePolicy,
  ) {
    const key = z.uuid().parse(rawKey).toLowerCase(),
      request = canonicalPurchase(rawInput),
      policy = marketReferencePolicySchema.parse(rawPolicy);
    const keyHash = marketFingerprint({ key }),
      intentHash = marketFingerprint({ operation: DECLARED_PURCHASE_OPERATION, intent: request });
    const eventId = randomUUID(),
      auditId = randomUUID(),
      tradeId = new connection.base.Types.ObjectId().toHexString(),
      newPositionId = new connection.base.Types.ObjectId().toHexString(),
      unitScopeId = randomUUID(),
      at = p.clock();
    await p.ready();
    try {
      return await marketTransaction(connection, async (session) => {
        const actor = await p.actorFor(token, session),
          parent = await p.parent(actor, request.portfolioId, session);
        const old = await receipt(actor, request.portfolioId, keyHash, intentHash, session);
        if (old) {
          if (old.operation !== DECLARED_PURCHASE_OPERATION) fail('IDEMPOTENCY_CONFLICT');
          return old;
        }
        if (parent.status !== 'ACTIVE') fail('PORTFOLIO_NOT_ACTIVE');
        if (request.triggerEventId !== null) fail('TRIGGER_LINK_UNAVAILABLE');
        if (request.execution.unitDeclaration.compatibility !== 'DECLARED_COMPATIBLE')
          fail('UNIT_COMPATIBILITY_UNKNOWN');
        const where = stockScope(actor, request.portfolioId, request.stockId);
        const streamDoc = await models.Allocation.findOne(where).session(session);
        if (!streamDoc) fail('ALLOCATION_UNINITIALIZED');
        const stream = allocationTargetRecordSchema.parse(recordInput(streamDoc));
        if (
          stream.initialTargetPaise === null ||
          stream.currentTargetPaise === null ||
          stream.capitalPhase === 'UNINITIALIZED'
        )
          fail('ALLOCATION_UNINITIALIZED');
        if (await models.Reconciliation.exists({ ...where, active: true }).session(session))
          fail('RECONCILIATION_REQUIRED');
        const reference = await models.Trigger.findOne({
          ...where,
          ruleVersion: DARVAS_LIFECYCLE_POLICY_VERSION,
        }).session(session);
        if (!reference) fail('PORTFOLIO_STORAGE_UNAVAILABLE');
        triggerStateRecordSchema.parse(recordInput(reference));
        if (stream.sequenceNo === 2)
          return postSuccessorPurchase(
            p,
            context,
            actor,
            parent,
            stream,
            request,
            policy,
            session,
            { eventId, auditId, tradeId, newPositionId, key, keyHash, intentHash, at },
          );
        if (stream.sequenceNo === 3)
          return postThirdSequencePurchase(
            p,
            context,
            actor,
            parent,
            stream,
            request,
            policy,
            session,
            { eventId, auditId, tradeId, newPositionId, key, keyHash, intentHash, at },
          );
        if (stream.sequenceNo > 2) fail('SEQUENCE_NOT_SUPPORTED');
        const previous = stream.currentPositionId
          ? await ledger(actor, request.portfolioId, stream.currentPositionId, session)
          : null;
        if (previous && previous.position.stockId !== request.stockId)
          fail('POSITION_HISTORY_UNAVAILABLE');
        if (
          !previous &&
          (stream.sequenceNo !== 0 || stream.capitalPhase !== 'ALLOCATION_INITIALIZED')
        )
          fail('PREVIOUS_ACCOUNTING_INCOMPLETE');
        if (previous && stream.capitalPhase !== 'SEQUENCE_OPEN')
          fail('PREVIOUS_ACCOUNTING_INCOMPLETE');
        if (
          previous &&
          (stream.sequenceNo !== 1 ||
            stream.financialCommandRevision !== previous.position.financialCommandRevision)
        )
          fail('POSITION_HISTORY_UNAVAILABLE');
        const expected = request.expectedRevisions;
        const versions = {
          portfolioVersion: parent.version,
          streamRevision: stream.streamRevision,
          financialCommandRevision: stream.financialCommandRevision,
          allocationRevision: stream.allocationRevision,
          positionRevision: previous?.position.positionRevision ?? 0,
          targetRevision: previous?.position.targetRevision ?? 0,
        };
        if (
          !equal(versions, expected) ||
          (request.positionId ?? null) !== (stream.currentPositionId ?? null)
        )
          throw new PortfolioError('VERSION_CONFLICT', versions);
        const stockDoc = await createMarketModels(connection)
          .Stock.findById(request.stockId)
          .session(session);
        const stock = stockDoc && stockRecordSchema.safeParse(recordInput(stockDoc));
        if (
          !stock ||
          !stock.success ||
          stock.data.status !== 'ACTIVE' ||
          !policy.stocks.some(
            (e) =>
              e.stockId === request.stockId &&
              e.fingerprint === stockReferenceFingerprint(stock.data),
          )
        )
          fail('STOCK_REFERENCE_UNAVAILABLE');
        const fingerprint = stockReferenceFingerprint(stock.data);
        const stockIdentity = {
          stockId: request.stockId,
          exchange: stock.data.exchange,
          symbol: stock.data.symbol,
          series: stock.data.series,
        };
        if (
          previous &&
          (previous.basis.stockReferenceVersion !== fingerprint ||
            !equal(previous.identity.stock, stockIdentity))
        )
          fail('REFERENCE_REVIEW_REQUIRED');
        // Legacy aliases are checked as identifiers only, never as foreign financial data.
        const duplicate = await collection('Trade').findOne(
          {
            ownerId: oid(actor.ownerId),
            executionRecordId: {
              $regex: `^${request.execution.executionRecordId}$`,
              $options: 'i',
            },
          },
          { session, projection: { _id: 1 }, maxTimeMS: 3000 },
        );
        if (duplicate) fail('DUPLICATE_EXECUTION');
        const positionId = stream.currentPositionId ?? newPositionId;
        const identity =
          previous?.identity ??
          declaredIdentitySchema.parse({
            ...actor,
            portfolioId: request.portfolioId,
            stockId: request.stockId,
            positionId,
            stock: stockIdentity,
          });
        const basis =
          previous?.basis ??
          manualRecordingBasisSchema.parse({
            currency: 'INR',
            executionPriceBasis: 'AS_EXECUTED',
            unitScopeId,
            compatibility: 'DECLARED_COMPATIBLE',
            stockReferenceVersion: fingerprint,
            independentlyVerifiedCorporateActionVersion: null,
            independentlyVerifiedQuoteUnitVersion: null,
            independentlyVerifiedCalendarVersion: null,
          });
        const command = {
          eventId,
          tradeId,
          request,
          recordedAt: at.toISOString(),
          financialCommandRevision: next(stream.financialCommandRevision),
        };
        if ((previous?.commands.length ?? 0) >= DECLARED_PURCHASE_LIMIT)
          fail('HISTORY_CAPACITY_EXCEEDED');
        const folded = declaredPurchases.foldPurchases({
          identity,
          basis,
          commands: [...(previous?.commands ?? []), command],
        });
        const projection = folded.position!;
        const updatedStream = allocationTargetRecordSchema.parse({
          ...stream,
          capitalPhase: 'SEQUENCE_OPEN',
          allocationRevision: next(stream.allocationRevision),
          streamRevision: next(stream.streamRevision),
          financialCommandRevision: command.financialCommandRevision,
          currentPositionId: positionId,
          sequenceNo: 1,
        });
        const updatedParent = { ...parent, mutationFence: next(parent.mutationFence) };
        const event = declaredPurchaseEventSchema.parse({
          ...actor,
          portfolioId: request.portfolioId,
          stockId: request.stockId,
          policyVersion: MANUAL_RECORDING_POLICY_VERSION,
          operation: DECLARED_PURCHASE_OPERATION,
          eventId,
          keyHash,
          intentHash,
          actorId: actor.ownerId,
          positionId,
          positionRevision: projection.positionRevision,
          targetRevision: projection.targetRevision,
          streamRevision: updatedStream.streamRevision,
          financialCommandRevision: updatedStream.financialCommandRevision,
          portfolioVersion: parent.version,
          mutationFence: updatedParent.mutationFence,
          identity,
          basis,
          command,
        });
        const position = declaredPositionRecordSchema.parse({
          ...projection,
          originalEvidenceHash: marketFingerprint([...(previous?.events ?? []), event]),
        });
        const trade = declaredTradeRecordSchema.parse({
          ...actor,
          portfolioId: request.portfolioId,
          stockId: request.stockId,
          positionId,
          tradeId,
          stock: stockIdentity,
          policyVersion: MANUAL_RECORDING_POLICY_VERSION,
          assurance: projection.assurance,
          basis,
          side: 'BUY',
          status: 'ACTIVE',
          revision: 1,
          chargeRevision: 1,
          executionRecordId: request.execution.executionRecordId,
          clientRequestId: key,
          quantity: request.execution.quantity,
          executionPrice: request.execution.executionPrice,
          originalPriceText: request.execution.executionPrice,
          executedAt: new Date(request.execution.executedAt).toISOString(),
          originalTimestampText: request.execution.executedAt,
          source: request.execution,
          linkage: 'UNLINKED_MANUAL_TRADE',
          originalEvidenceHash: marketFingerprint(request.execution),
          latestAuditEventId: auditId,
        });
        await p.replace(
          models.Portfolio,
          {
            ...p.scope(actor, parent.portfolioId),
            version: parent.version,
            mutationFence: parent.mutationFence,
          },
          updatedParent,
          session,
          at,
        );
        await p.replace(
          models.Allocation,
          {
            ...where,
            streamRevision: stream.streamRevision,
            financialCommandRevision: stream.financialCommandRevision,
            allocationRevision: stream.allocationRevision,
          },
          updatedStream,
          session,
          at,
        );
        if (previous)
          await p.replace(
            declared.Position,
            {
              ...where,
              positionId: oid(positionId),
              positionRevision: expected.positionRevision,
              targetRevision: expected.targetRevision,
            },
            position,
            session,
            at,
          );
        else await p.insert(declared.Position, position, session, undefined, at);
        await p.insert(declared.Trade, trade, session, tradeId, at);
        await p.insert(
          declared.TradeAudit,
          declaredTradeAuditSchema.parse({
            ...actor,
            portfolioId: request.portfolioId,
            stockId: request.stockId,
            policyVersion: MANUAL_RECORDING_POLICY_VERSION,
            tradeId,
            positionId,
            auditEventId: auditId,
            actorId: actor.ownerId,
            action: 'CREATED',
            reason: 'User-declared purchase',
            fromRevision: 0,
            toRevision: 1,
            before: null,
            after: trade,
            recordedAt: at.toISOString(),
          }),
          session,
          undefined,
          at,
        );
        await p.insert(declared.Event, event, session, undefined, at);
        const result = declaredPurchaseResultSchema.parse({
          operation: DECLARED_PURCHASE_OPERATION,
          eventId,
          portfolio: updatedParent,
          stream: updatedStream,
          trade,
          position,
        });
        await p.insert(
          declared.Receipt,
          declaredPurchaseReceiptSchema.parse({
            ...actor,
            portfolioId: request.portfolioId,
            stockId: request.stockId,
            policyVersion: MANUAL_RECORDING_POLICY_VERSION,
            keyHash,
            intentHash,
            operation: DECLARED_PURCHASE_OPERATION,
            resourceType: 'DECLARED_PURCHASE',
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
      const uncertain = transactionLabel(error, 'UnknownTransactionCommitResult');
      const duplicate =
        !!error && typeof error === 'object' && 'code' in error && error.code === 11000;
      if (uncertain || duplicate) {
        try {
          const found = await p.read(token, async (actor, session) => {
            await p.parent(actor, request.portfolioId, session);
            return receipt(actor, request.portfolioId, keyHash, intentHash, session);
          });
          if (found) {
            if (found.operation !== DECLARED_PURCHASE_OPERATION) fail('IDEMPOTENCY_CONFLICT');
            return found;
          }
        } catch (recovery) {
          if (
            recovery instanceof PortfolioError &&
            ['UNAUTHORIZED', 'NOT_FOUND', 'IDEMPOTENCY_CONFLICT'].includes(recovery.code)
          )
            throw recovery;
        }
        const keyConflict =
          error &&
          typeof error === 'object' &&
          'keyPattern' in error &&
          error.keyPattern &&
          typeof error.keyPattern === 'object' &&
          'keyHash' in error.keyPattern;
        fail(
          uncertain
            ? 'COMMAND_OUTCOME_UNCERTAIN'
            : keyConflict
              ? 'IDEMPOTENCY_CONFLICT'
              : 'DUPLICATE_EXECUTION',
        );
      }
      if (error instanceof PortfolioError) throw error;
      if (error instanceof declaredPurchases.DeclaredPurchaseError)
        throw new PortfolioError(error.code);
      fail('PORTFOLIO_STORAGE_UNAVAILABLE');
    }
  }
  return {
    recordPurchase,
    ...closureOperations(p, context),
    ...accountingOperations(p, context),
    ...capitalOperations(p, context),
    ...sequenceOperations(p, context),
    async trade(token: string, id: unknown) {
      const tradeId = marketObjectIdSchema.parse(id);
      return p.read(token, async (actor, session) => {
        const portfolioId = await parentForTrade(actor, tradeId, session);
        const raw = await collection('Trade').findOne(
          { ...p.scope(actor, portfolioId), tradeId: oid(tradeId) },
          { session },
        );
        if (!raw) fail('NOT_FOUND');
        return freezeAnalysis(await checkedTrade(actor, portfolioId, raw, session));
      });
    },
    async trades(
      token: string,
      portfolio: unknown,
      page: unknown = {},
      stock?: string,
      symbol?: string,
    ) {
      const portfolioId = marketObjectIdSchema.parse(portfolio),
        q = portfolioPageSchema.parse(page);
      if (stock) marketObjectIdSchema.parse(stock);
      return p.read(token, async (actor, session) => {
        await p.parent(actor, portfolioId, session);
        const rows = await collection('Trade')
          .find(
            {
              ...p.scope(actor, portfolioId),
              ...(stock ? { stockId: oid(stock) } : {}),
              ...(symbol ? { 'stock.symbol': symbol } : {}),
              ...(q.afterId ? { _id: { $gt: oid(q.afterId) } } : {}),
            },
            { session },
          )
          .sort({ _id: 1 })
          .limit(q.limit)
          .toArray();
        const result = [];
        // Request/transaction-local only: every row retains its own creation checks.
        const ledgers = new Map<string, TradeLedgerProof>();
        for (const row of rows)
          result.push({
            id: row._id.toHexString(),
            record: await checkedTrade(actor, portfolioId, row, session, ledgers),
          });
        return freezeAnalysis(result);
      });
    },
    async positions(token: string, portfolio: unknown, page: unknown = {}) {
      const portfolioId = marketObjectIdSchema.parse(portfolio),
        q = portfolioPageSchema.parse(page);
      return p.read(token, async (actor, session) => {
        await p.parent(actor, portfolioId, session);
        const rows = await collection('Position')
          .find(
            {
              ...p.scope(actor, portfolioId),
              ...(q.afterId ? { _id: { $gt: oid(q.afterId) } } : {}),
            },
            { session },
          )
          .sort({ _id: 1 })
          .limit(q.limit)
          .toArray();
        const result = [];
        const readLedger = context.snapshotLedger(actor, session);
        for (const row of rows) {
          const data = plain(row) as { positionId: string };
          result.push({
            id: row._id.toHexString(),
            record: (await readLedger(portfolioId, data.positionId)).position,
          });
        }
        return freezeAnalysis(result);
      });
    },
    async tradeAudit(token: string, id: unknown, page: unknown = {}) {
      const tradeId = marketObjectIdSchema.parse(id),
        q = portfolioPageSchema.parse(page);
      return p.read(token, async (actor, session) => {
        const portfolioId = await parentForTrade(actor, tradeId, session);
        const trade = await collection('Trade').findOne(
          { ...p.scope(actor, portfolioId), tradeId: oid(tradeId) },
          { session },
        );
        if (!trade) fail('NOT_FOUND');
        await checkedTrade(actor, portfolioId, trade, session);
        const rows = await collection('TradeAudit')
          .find(
            {
              ...p.scope(actor, portfolioId),
              tradeId: oid(tradeId),
              ...(q.afterId ? { _id: { $gt: oid(q.afterId) } } : {}),
            },
            { session },
          )
          .sort({ _id: 1 })
          .limit(q.limit)
          .toArray();
        return freezeAnalysis(
          rows.map((row) => ({
            id: row._id.toHexString(),
            record: auditRecord(row),
          })),
        );
      });
    },
  };
}
