import type { ClientSession } from 'mongoose';
import { declaredThirdSequencePurchases } from '@darvas/strategy-core';
import {
  DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION,
  DECLARED_PURCHASE_OPERATION,
  DECLARED_PURCHASE_LIMIT,
  declaredThirdSequencePositionRecordSchema,
  declaredThirdSequenceTradeRecordSchema,
  declaredThirdSequenceAuditSchema,
  declaredThirdSequenceEventSchema,
  declaredThirdSequenceReceiptSchema,
  declaredThirdSequenceResultSchema,
  allocationTargetRecordSchema,
  declaredIdentitySchema,
  type canonicalPurchase,
  stockRecordSchema,
  PORTFOLIO_REVISION_LIMIT,
  freezeAnalysis,
} from '@darvas/contracts';
import type { MarketReferencePolicy, PortfolioRecord } from '@darvas/contracts';
import type { Actor, Ports, DeclaredContext } from './portfolio-declared-context.js';
import {
  loadThirdSequenceOrigin,
  readThirdSequenceLedger,
} from './portfolio-third-sequence-proof.js';
import { createDeclaredThirdSequenceModels } from './portfolio-record-schemas.js';
import { createMarketModels } from './market-models.js';
import { marketFingerprint, stockReferenceFingerprint } from './market-content.js';
import { recordInput } from './models/market-options.js';
import { PortfolioError } from './portfolio-repository.js';
function fail(code: string): never {
  throw new PortfolioError(code);
}
const equal = (a: unknown, b: unknown) => marketFingerprint(a) === marketFingerprint(b);
const next = (v: number) => (v < PORTFOLIO_REVISION_LIMIT ? v + 1 : fail('REVISION_CAPACITY'));
/** Uses the existing purchase transaction/session and its live owner/parent, never a nested transaction. */
export async function postThirdSequencePurchase(
  p: Ports,
  c: DeclaredContext,
  actor: Actor,
  parent: PortfolioRecord,
  source: ReturnType<typeof allocationTargetRecordSchema.parse>,
  request: ReturnType<typeof canonicalPurchase>,
  policy: MarketReferencePolicy,
  session: ClientSession,
  ids: {
    eventId: string;
    auditId: string;
    tradeId: string;
    newPositionId: string;
    key: string;
    keyHash: string;
    intentHash: string;
    at: Date;
  },
) {
  const where = c.stockScope(actor, request.portfolioId, request.stockId),
    models = createDeclaredThirdSequenceModels(p.connection);
  let previous: Awaited<ReturnType<typeof readThirdSequenceLedger>> | null = null;
  if (source.sequenceNo !== 3) fail('SEQUENCE_NOT_SUPPORTED');
  if (source.capitalPhase === 'SEQUENCE_OPEN' && source.currentPositionId)
    previous = await readThirdSequenceLedger(
      p,
      actor,
      request.portfolioId,
      source.currentPositionId,
      session,
      c.legacyEvidence,
    );
  else if (source.capitalPhase !== 'NEXT_SEQUENCE_AVAILABLE' || source.currentPositionId !== null)
    fail('PREVIOUS_ACCOUNTING_INCOMPLETE');
  const proof = previous
    ? null
    : await loadThirdSequenceOrigin(
        p,
        actor,
        request.portfolioId,
        request.stockId,
        session,
        c.legacyEvidence,
      );
  const origin = previous?.origin ?? proof!.origin,
    originHash = marketFingerprint(origin),
    basis = previous?.basis ?? proof!.predecessor.position.basis,
    stockIdentity = previous?.identity.stock ?? proof!.predecessor.outcome.stock;
  if (proof) {
    const r = origin.originRevisions;
    const expected = {
      ...proof.predecessor.advance.source,
      capitalPhase: 'NEXT_SEQUENCE_AVAILABLE',
      sequenceNo: 3,
      currentPositionId: null,
      streamRevision: r.streamRevision,
      financialCommandRevision: r.financialCommandRevision,
      allocationRevision: r.allocationRevision,
    };
    if (!equal(source, expected)) fail('POSITION_HISTORY_UNAVAILABLE');
  }
  const versions = {
    portfolioVersion: parent.version,
    streamRevision: source.streamRevision,
    financialCommandRevision: source.financialCommandRevision,
    allocationRevision: source.allocationRevision,
    positionRevision: previous?.position.positionRevision ?? 0,
    targetRevision: previous?.position.targetRevision ?? 0,
  };
  if (
    !equal(versions, request.expectedRevisions) ||
    request.positionId !== source.currentPositionId
  )
    throw new PortfolioError('VERSION_CONFLICT', versions);
  const stockDoc = await createMarketModels(p.connection)
    .Stock.findById(request.stockId)
    .session(session);
  const stock = stockDoc && stockRecordSchema.safeParse(recordInput(stockDoc));
  if (
    !stock ||
    !stock.success ||
    stock.data.status !== 'ACTIVE' ||
    !policy.stocks.some(
      (e) =>
        e.stockId === request.stockId && e.fingerprint === stockReferenceFingerprint(stock.data),
    )
  )
    fail('STOCK_REFERENCE_UNAVAILABLE');
  if (
    origin.stockReferenceVersion !== stockReferenceFingerprint(stock.data) ||
    !equal(stockIdentity, {
      stockId: request.stockId,
      exchange: stock.data.exchange,
      symbol: stock.data.symbol,
      series: stock.data.series,
    })
  )
    fail('REFERENCE_REVIEW_REQUIRED');
  const duplicate = await p.models.Trade.collection.findOne(
    {
      ownerId: c.oid(actor.ownerId),
      executionRecordId: { $regex: `^${request.execution.executionRecordId}$`, $options: 'i' },
    },
    { session, projection: { _id: 1 }, maxTimeMS: 3000 },
  );
  if (duplicate) fail('DUPLICATE_EXECUTION');
  if ((previous?.commands.length ?? 0) >= DECLARED_PURCHASE_LIMIT)
    fail('HISTORY_CAPACITY_EXCEEDED');
  const positionId = source.currentPositionId ?? ids.newPositionId,
    identity =
      previous?.identity ??
      declaredIdentitySchema.parse({
        ...actor,
        portfolioId: request.portfolioId,
        stockId: request.stockId,
        positionId,
        stock: stockIdentity,
      }),
    command = {
      eventId: ids.eventId,
      tradeId: ids.tradeId,
      request,
      recordedAt: ids.at.toISOString(),
      financialCommandRevision: next(source.financialCommandRevision),
    },
    commands = [...(previous?.commands ?? []), command];
  const projection = declaredThirdSequencePurchases.foldThirdSequencePurchases({
    identity,
    basis,
    origin,
    commands,
  }).position;
  const updatedStream = allocationTargetRecordSchema.parse({
    ...source,
    capitalPhase: 'SEQUENCE_OPEN',
    sequenceNo: 3,
    currentPositionId: positionId,
    streamRevision: next(source.streamRevision),
    financialCommandRevision: command.financialCommandRevision,
    allocationRevision: next(source.allocationRevision),
  });
  const updatedParent = { ...parent, mutationFence: next(parent.mutationFence) };
  const binding = {
    ...actor,
    portfolioId: request.portfolioId,
    stockId: request.stockId,
    positionId,
    policyVersion: DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION,
  };
  const event = declaredThirdSequenceEventSchema.parse({
    ...binding,
    operation: DECLARED_PURCHASE_OPERATION,
    eventId: ids.eventId,
    keyHash: ids.keyHash,
    intentHash: ids.intentHash,
    actorId: actor.ownerId,
    positionRevision: projection.positionRevision,
    targetRevision: projection.targetRevision,
    streamRevision: updatedStream.streamRevision,
    financialCommandRevision: updatedStream.financialCommandRevision,
    portfolioVersion: parent.version,
    mutationFence: updatedParent.mutationFence,
    identity,
    basis,
    command,
    originHash,
    advancementEventId: origin.advancementEventId,
    origin: previous ? null : origin,
  });
  const position = declaredThirdSequencePositionRecordSchema.parse({
    ...projection,
    originHash,
    originalEvidenceHash: marketFingerprint([...(previous?.events ?? []), event]),
  });
  const trade = declaredThirdSequenceTradeRecordSchema.parse({
    ...binding,
    tradeId: ids.tradeId,
    stock: stockIdentity,
    assurance: projection.assurance,
    basis,
    side: 'BUY',
    status: 'ACTIVE',
    revision: 1,
    chargeRevision: 1,
    executionRecordId: request.execution.executionRecordId,
    clientRequestId: ids.key,
    quantity: request.execution.quantity,
    executionPrice: request.execution.executionPrice,
    originalPriceText: request.execution.executionPrice,
    executedAt: new Date(request.execution.executedAt).toISOString(),
    originalTimestampText: request.execution.executedAt,
    source: request.execution,
    linkage: 'UNLINKED_MANUAL_TRADE',
    originHash,
    originalEvidenceHash: marketFingerprint(request.execution),
    latestAuditEventId: ids.auditId,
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
    ids.at,
  );
  await p.replace(
    p.models.Allocation,
    {
      ...where,
      streamRevision: source.streamRevision,
      financialCommandRevision: source.financialCommandRevision,
      allocationRevision: source.allocationRevision,
    },
    updatedStream,
    session,
    ids.at,
  );
  if (previous)
    await p.replace(
      models.Position,
      {
        ...where,
        positionId: c.oid(positionId),
        positionRevision: request.expectedRevisions.positionRevision,
        targetRevision: request.expectedRevisions.targetRevision,
      },
      position,
      session,
      ids.at,
    );
  else await p.insert(models.Position, position, session, undefined, ids.at);
  await p.insert(models.Trade, trade, session, ids.tradeId, ids.at);
  await p.insert(
    models.TradeAudit,
    declaredThirdSequenceAuditSchema.parse({
      ...binding,
      tradeId: ids.tradeId,
      auditEventId: ids.auditId,
      actorId: actor.ownerId,
      action: 'CREATED',
      reason: 'User-declared purchase',
      fromRevision: 0,
      toRevision: 1,
      before: null,
      after: trade,
      recordedAt: ids.at.toISOString(),
    }),
    session,
    undefined,
    ids.at,
  );
  await p.insert(models.Event, event, session, undefined, ids.at);
  const result = declaredThirdSequenceResultSchema.parse({
    operation: DECLARED_PURCHASE_OPERATION,
    eventId: ids.eventId,
    portfolio: updatedParent,
    stream: updatedStream,
    trade,
    position,
  });
  await p.insert(
    models.Receipt,
    declaredThirdSequenceReceiptSchema.parse({
      ...actor,
      portfolioId: request.portfolioId,
      stockId: request.stockId,
      policyVersion: DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION,
      keyHash: ids.keyHash,
      intentHash: ids.intentHash,
      operation: DECLARED_PURCHASE_OPERATION,
      resourceType: 'DECLARED_PURCHASE',
      expectedRevisions: request.expectedRevisions,
      status: 'COMMITTED',
      result,
      auditEventId: ids.eventId,
      committedAt: ids.at.toISOString(),
    }),
    session,
    undefined,
    ids.at,
  );
  return freezeAnalysis(result);
}
