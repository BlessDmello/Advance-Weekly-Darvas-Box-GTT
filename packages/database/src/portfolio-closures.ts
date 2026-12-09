import { postThirdSequenceSale } from './portfolio-third-sequence-closures.js';
import { postSuccessorSale } from './portfolio-successor-closures.js';
import { randomUUID } from 'node:crypto';
import { declaredClosures, declaredPurchases } from '@darvas/strategy-core';
import { z } from 'zod';
import {
  canonicalSale,
  DECLARED_CLOSURE_OPERATION,
  MANUAL_RECORDING_POLICY_VERSION,
  PORTFOLIO_REVISION_LIMIT,
  marketReferencePolicySchema,
  stockRecordSchema,
  allocationTargetRecordSchema,
  triggerStateRecordSchema,
  DARVAS_LIFECYCLE_POLICY_VERSION,
  declaredSaleTradeSchema,
  declaredSaleAuditSchema,
  declaredClosedPositionRecordSchema,
  declaredClosureEventSchema,
  declaredClosureResultSchema,
  declaredClosureReceiptSchema,
  freezeAnalysis,
} from '@darvas/contracts';
import type { MarketReferencePolicy } from '@darvas/contracts';
import type { Ports, DeclaredContext } from './portfolio-declared-context.js';
import { PortfolioError } from './portfolio-repository.js';
import { marketFingerprint, stockReferenceFingerprint } from './market-content.js';
import { marketTransaction, transactionLabel } from './market-transaction.js';
import { createMarketModels } from './market-models.js';
import { recordInput } from './models/market-options.js';

function fail(code: string): never {
  throw new PortfolioError(code);
}
const next = (v: number) => (v < PORTFOLIO_REVISION_LIMIT ? v + 1 : fail('REVISION_CAPACITY'));
const equal = (a: unknown, b: unknown) => marketFingerprint(a) === marketFingerprint(b);
/** The same owned context as purchases; no independent connection or authorization shortcut. */
export function closureOperations(p: Ports, c: DeclaredContext) {
  return {
    async recordSale(
      token: string,
      rawKey: unknown,
      rawInput: unknown,
      rawPolicy: MarketReferencePolicy,
    ) {
      const key = canonicalUuid(rawKey),
        request = canonicalSale(rawInput),
        policy = marketReferencePolicySchema.parse(rawPolicy);
      const keyHash = marketFingerprint({ key }),
        intentHash = marketFingerprint({ operation: DECLARED_CLOSURE_OPERATION, intent: request });
      const eventId = randomUUID(),
        auditId = randomUUID(),
        tradeId = new p.connection.base.Types.ObjectId().toHexString(),
        at = p.clock();
      await p.ready();
      try {
        return await marketTransaction(p.connection, async (session) => {
          const actor = await p.actorFor(token, session),
            parent = await p.parent(actor, request.portfolioId, session);
          const prior = await c.receipt(actor, request.portfolioId, keyHash, intentHash, session);
          if (prior) {
            if (prior.operation !== DECLARED_CLOSURE_OPERATION) fail('IDEMPOTENCY_CONFLICT');
            return prior;
          }
          if (parent.status !== 'ACTIVE') fail('PORTFOLIO_NOT_ACTIVE');
          if (request.execution.unitDeclaration.compatibility !== 'DECLARED_COMPATIBLE')
            fail('UNIT_COMPATIBILITY_UNKNOWN');
          const where = c.stockScope(actor, request.portfolioId, request.stockId);
          const streamDoc = await p.models.Allocation.findOne(where).session(session);
          if (!streamDoc) fail('ALLOCATION_UNINITIALIZED');
          const stream = allocationTargetRecordSchema.parse(recordInput(streamDoc));
          if (stream.initialTargetPaise === null || stream.currentTargetPaise === null)
            fail('ALLOCATION_UNINITIALIZED');
          if (await p.models.Reconciliation.exists({ ...where, active: true }).session(session))
            fail('RECONCILIATION_REQUIRED');
          const reference = await p.models.Trigger.findOne({
            ...where,
            ruleVersion: DARVAS_LIFECYCLE_POLICY_VERSION,
          }).session(session);
          if (!reference) fail('PORTFOLIO_STORAGE_UNAVAILABLE');
          triggerStateRecordSchema.parse(recordInput(reference));
          if (stream.sequenceNo === 2 || stream.sequenceNo === 3) {
            const locator = await c
              .collection('Position')
              .findOne(
                { ...p.scope(actor, request.portfolioId), positionId: c.oid(request.positionId) },
                { session, projection: { sequenceNo: 1, status: 1, stockId: 1 } },
              );
            if (!locator || String(locator.stockId) !== request.stockId) fail('NOT_FOUND');
            if (locator.status === 'CLOSED') fail('POSITION_CLOSED');
            if (locator.sequenceNo !== stream.sequenceNo) fail('POSITION_HISTORY_UNAVAILABLE');
            return (stream.sequenceNo === 3 ? postThirdSequenceSale : postSuccessorSale)(
              p,
              c,
              actor,
              parent,
              stream,
              request,
              policy,
              session,
              {
                eventId,
                auditId,
                tradeId,
                key,
                keyHash,
                intentHash,
                at,
              },
            );
          }
          const previous = await c.openLedger(
            actor,
            request.portfolioId,
            request.positionId,
            session,
          );
          if (previous.position.stockId !== request.stockId) fail('NOT_FOUND');
          await c.verifyExecutions(
            actor,
            request.portfolioId,
            request.positionId,
            request.stockId,
            previous.identity,
            previous.basis,
            previous.events,
            session,
          );
          const versions = {
            portfolioVersion: parent.version,
            streamRevision: stream.streamRevision,
            financialCommandRevision: stream.financialCommandRevision,
            allocationRevision: stream.allocationRevision,
            positionRevision: previous.position.positionRevision,
            targetRevision: previous.position.targetRevision,
          };
          if (
            !equal(versions, request.expectedRevisions) ||
            stream.currentPositionId !== request.positionId
          )
            throw new PortfolioError('VERSION_CONFLICT', versions);
          if (
            stream.capitalPhase !== 'SEQUENCE_OPEN' ||
            stream.sequenceNo !== 1 ||
            stream.financialCommandRevision !== previous.position.financialCommandRevision
          )
            fail('POSITION_HISTORY_UNAVAILABLE');
          const stockDoc = await createMarketModels(p.connection)
              .Stock.findById(request.stockId)
              .session(session),
            stock = stockDoc && stockRecordSchema.safeParse(recordInput(stockDoc));
          if (
            !stock ||
            !stock.success ||
            stock.data.status !== 'ACTIVE' ||
            !policy.stocks.some(
              (v) =>
                v.stockId === request.stockId &&
                v.fingerprint === stockReferenceFingerprint(stock.data),
            )
          )
            fail('STOCK_REFERENCE_UNAVAILABLE');
          if (
            previous.basis.stockReferenceVersion !== stockReferenceFingerprint(stock.data) ||
            !equal(previous.identity.stock, {
              stockId: request.stockId,
              exchange: stock.data.exchange,
              symbol: stock.data.symbol,
              series: stock.data.series,
            })
          )
            fail('REFERENCE_REVIEW_REQUIRED');
          const duplicate = await c.collection('Trade').findOne(
            {
              ownerId: c.oid(actor.ownerId),
              executionRecordId: {
                $regex: `^${request.execution.executionRecordId}$`,
                $options: 'i',
              },
            },
            { session, projection: { _id: 1 }, maxTimeMS: 3000 },
          );
          if (duplicate) fail('DUPLICATE_EXECUTION');
          const command = {
            eventId,
            tradeId,
            request,
            recordedAt: at.toISOString(),
            financialCommandRevision: next(stream.financialCommandRevision),
          };
          const closed = declaredClosures.closePosition({
            purchases: {
              identity: previous.identity,
              basis: previous.basis,
              commands: previous.commands,
            },
            command,
          });
          const updatedParent = { ...parent, mutationFence: next(parent.mutationFence) };
          const updatedStream = allocationTargetRecordSchema.parse({
            ...stream,
            capitalPhase: closed.position.accounting.phase,
            streamRevision: next(stream.streamRevision),
            financialCommandRevision: command.financialCommandRevision,
            allocationRevision: next(stream.allocationRevision),
          });
          const event = declaredClosureEventSchema.parse({
            ...actor,
            portfolioId: request.portfolioId,
            stockId: request.stockId,
            policyVersion: MANUAL_RECORDING_POLICY_VERSION,
            operation: DECLARED_CLOSURE_OPERATION,
            eventId,
            keyHash,
            intentHash,
            actorId: actor.ownerId,
            positionId: request.positionId,
            positionRevision: closed.position.positionRevision,
            targetRevision: closed.position.targetRevision,
            streamRevision: updatedStream.streamRevision,
            financialCommandRevision: command.financialCommandRevision,
            portfolioVersion: parent.version,
            mutationFence: updatedParent.mutationFence,
            identity: previous.identity,
            basis: previous.basis,
            command,
            basePurchaseEvidenceHash: previous.position.originalEvidenceHash,
          });
          const position = declaredClosedPositionRecordSchema.parse({
            ...closed.position,
            purchaseEvidenceHash: previous.position.originalEvidenceHash,
            originalEvidenceHash: marketFingerprint({ purchases: previous.events, closure: event }),
          });
          const trade = declaredSaleTradeSchema.parse({
            ...actor,
            portfolioId: request.portfolioId,
            stockId: request.stockId,
            positionId: request.positionId,
            tradeId,
            stock: previous.identity.stock,
            policyVersion: MANUAL_RECORDING_POLICY_VERSION,
            assurance: position.assurance,
            basis: previous.basis,
            side: 'SELL',
            status: 'ACTIVE',
            revision: 1,
            chargeRevision: 1,
            executionRecordId: request.execution.executionRecordId,
            clientRequestId: key,
            quantity: request.execution.quantity,
            executionPrice: request.execution.executionPrice,
            originalPriceText: request.execution.executionPrice,
            executedAt: position.closedAt,
            originalTimestampText: request.execution.executedAt,
            source: request.execution,
            linkage: 'UNLINKED_MANUAL_TRADE',
            originalEvidenceHash: marketFingerprint(request.execution),
            latestAuditEventId: auditId,
          });
          await p.replace(
            p.models.Portfolio,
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
            p.models.Allocation,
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
          await p.replace(
            c.closures.Position,
            {
              ...where,
              positionId: c.oid(request.positionId),
              positionRevision: request.expectedRevisions.positionRevision,
              targetRevision: request.expectedRevisions.targetRevision,
              status: 'OPEN',
            },
            position,
            session,
            at,
          );
          await p.insert(c.closures.Trade, trade, session, tradeId, at);
          await p.insert(
            c.closures.TradeAudit,
            declaredSaleAuditSchema.parse({
              ...actor,
              portfolioId: request.portfolioId,
              stockId: request.stockId,
              positionId: request.positionId,
              policyVersion: MANUAL_RECORDING_POLICY_VERSION,
              tradeId,
              auditEventId: auditId,
              actorId: actor.ownerId,
              action: 'CREATED',
              reason: 'User-declared full sale',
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
          await p.insert(c.closures.Event, event, session, undefined, at);
          const result = declaredClosureResultSchema.parse({
            operation: DECLARED_CLOSURE_OPERATION,
            eventId,
            portfolio: updatedParent,
            stream: updatedStream,
            trade,
            position,
          });
          await p.insert(
            c.closures.Receipt,
            declaredClosureReceiptSchema.parse({
              ...actor,
              portfolioId: request.portfolioId,
              stockId: request.stockId,
              policyVersion: MANUAL_RECORDING_POLICY_VERSION,
              keyHash,
              intentHash,
              operation: DECLARED_CLOSURE_OPERATION,
              resourceType: 'DECLARED_FULL_SALE',
              expectedRevisions: request.expectedRevisions,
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
        const uncertain = transactionLabel(error, 'UnknownTransactionCommitResult'),
          duplicate =
            !!error && typeof error === 'object' && 'code' in error && error.code === 11000;
        if (uncertain || duplicate) {
          try {
            const found = await p.read(token, async (actor, session) => {
              await p.parent(actor, request.portfolioId, session);
              return c.receipt(actor, request.portfolioId, keyHash, intentHash, session);
            });
            if (found) {
              if (found.operation !== DECLARED_CLOSURE_OPERATION) fail('IDEMPOTENCY_CONFLICT');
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
        if (error instanceof DeclaredPurchaseError) throw new PortfolioError(error.code);
        fail('PORTFOLIO_STORAGE_UNAVAILABLE');
      }
    },
  };
}
const { DeclaredPurchaseError } = declaredPurchases;
function canonicalUuid(value: unknown) {
  return z.uuid().parse(value).toLowerCase();
}
