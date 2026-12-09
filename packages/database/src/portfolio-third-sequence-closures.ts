import type { ClientSession } from 'mongoose';
import { declaredThirdSequenceClosures } from '@darvas/strategy-core';
import {
  DECLARED_CLOSURE_OPERATION,
  DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION,
  declaredThirdSequenceClosureEventSchema,
  declaredThirdSequenceClosedRecordSchema,
  declaredThirdSequenceSaleSchema,
  declaredThirdSequenceSaleAuditSchema,
  declaredThirdSequenceClosureResultSchema,
  declaredThirdSequenceClosureReceiptSchema,
  allocationTargetRecordSchema,
  stockRecordSchema,
  PORTFOLIO_REVISION_LIMIT,
  freezeAnalysis,
} from '@darvas/contracts';
import type { MarketReferencePolicy, PortfolioRecord, canonicalSale } from '@darvas/contracts';
import type { Ports, DeclaredContext, Actor } from './portfolio-declared-context.js';
import { createDeclaredThirdSequenceClosureModels } from './portfolio-record-schemas.js';
import { readThirdSequenceLedger } from './portfolio-third-sequence-proof.js';
import { createMarketModels } from './market-models.js';
import { recordInput } from './models/market-options.js';
import { marketFingerprint, stockReferenceFingerprint } from './market-content.js';
import { PortfolioError } from './portfolio-repository.js';
function fail(code: string): never {
  throw new PortfolioError(code);
}
const equal = (a: unknown, b: unknown) => marketFingerprint(a) === marketFingerprint(b);
const next = (v: number) => (v < PORTFOLIO_REVISION_LIMIT ? v + 1 : fail('REVISION_CAPACITY'));
/** One existing caller-owned transaction; origin is independently reconstructed, never client supplied. */
export async function postThirdSequenceSale(
  p: Ports,
  c: DeclaredContext,
  actor: Actor,
  parent: PortfolioRecord,
  stream: ReturnType<typeof allocationTargetRecordSchema.parse>,
  request: ReturnType<typeof canonicalSale>,
  policy: MarketReferencePolicy,
  session: ClientSession,
  ids: {
    eventId: string;
    auditId: string;
    tradeId: string;
    key: string;
    keyHash: string;
    intentHash: string;
    at: Date;
  },
) {
  const { eventId, auditId, tradeId, key, keyHash, intentHash, at } = ids,
    where = c.stockScope(actor, request.portfolioId, request.stockId),
    models = createDeclaredThirdSequenceClosureModels(p.connection);
  const previous = await readThirdSequenceLedger(
    p,
    actor,
    request.portfolioId,
    request.positionId,
    session,
    c.legacyEvidence,
  );
  if (previous.position.status !== 'OPEN') fail('POSITION_CLOSED');
  if (previous.position.stockId !== request.stockId) fail('NOT_FOUND');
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
    stream.sequenceNo !== 3 ||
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
        v.stockId === request.stockId && v.fingerprint === stockReferenceFingerprint(stock.data),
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
  const closed = declaredThirdSequenceClosures.closePosition({
    purchases: {
      identity: previous.identity,
      basis: previous.basis,
      commands: previous.commands,
      origin: previous.origin,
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
  const event = declaredThirdSequenceClosureEventSchema.parse({
    ...actor,
    portfolioId: request.portfolioId,
    stockId: request.stockId,
    policyVersion: DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION,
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
    origin: previous.origin,
    originHash: previous.position.originHash,
  });
  const position = declaredThirdSequenceClosedRecordSchema.parse({
    ...closed.position,
    originHash: previous.position.originHash,
    purchaseEvidenceHash: previous.position.originalEvidenceHash,
    originalEvidenceHash: marketFingerprint({ purchases: previous.events, closure: event }),
  });
  const trade = declaredThirdSequenceSaleSchema.parse({
    ...actor,
    portfolioId: request.portfolioId,
    stockId: request.stockId,
    positionId: request.positionId,
    tradeId,
    stock: previous.identity.stock,
    policyVersion: DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION,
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
    originHash: previous.position.originHash,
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
    models.Position,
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
  await p.insert(models.Trade, trade, session, tradeId, at);
  await p.insert(
    models.TradeAudit,
    declaredThirdSequenceSaleAuditSchema.parse({
      ...actor,
      portfolioId: request.portfolioId,
      stockId: request.stockId,
      positionId: request.positionId,
      policyVersion: DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION,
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
  await p.insert(models.Event, event, session, undefined, at);
  const result = declaredThirdSequenceClosureResultSchema.parse({
    operation: DECLARED_CLOSURE_OPERATION,
    eventId,
    portfolio: updatedParent,
    stream: updatedStream,
    trade,
    position,
  });
  await p.insert(
    models.Receipt,
    declaredThirdSequenceClosureReceiptSchema.parse({
      ...actor,
      portfolioId: request.portfolioId,
      stockId: request.stockId,
      policyVersion: DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION,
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
}
