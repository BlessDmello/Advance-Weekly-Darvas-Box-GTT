import { readThirdSequenceAccountingEvidence } from './portfolio-third-sequence-accounting.js';
import { DECLARED_CHARGE_OPERATION } from '@darvas/contracts';
import { isDeepStrictEqual } from 'node:util';
import type { ClientSession } from 'mongoose';
import {
  declaredThirdSequencePurchases,
  declaredThirdSequenceClosures,
} from '@darvas/strategy-core';
import {
  DECLARED_PURCHASE_OPERATION,
  DECLARED_CLOSURE_OPERATION,
  DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION,
  declaredThirdSequenceClosedRecordSchema,
  declaredThirdSequenceClosureEventSchema,
  declaredThirdSequenceSaleSchema,
  declaredThirdSequenceSaleAuditSchema,
  declaredThirdSequenceClosureReceiptSchema,
  DECLARED_PURCHASE_LIMIT,
  declaredThirdSequenceOriginSchema,
  declaredThirdSequencePositionRecordSchema,
  declaredThirdSequenceTradeRecordSchema,
  declaredThirdSequenceEventSchema,
  declaredThirdSequenceAuditSchema,
  declaredSuccessorClosedRecordSchema,
  allocationTargetRecordSchema,
} from '@darvas/contracts';
import type { Actor, Ports, LegacyEvidenceReader } from './portfolio-declared-context.js';
import { readSuccessorEvidence } from './portfolio-successor-proof.js';
import { readSuccessorAdvancementProof } from './portfolio-successor-sequences.js';
import { validationValue, recordInput } from './models/market-options.js';
import { marketFingerprint } from './market-content.js';
import { PortfolioError } from './portfolio-repository.js';

type SecondEvidence = Awaited<ReturnType<typeof readSuccessorEvidence>>;
type SecondAdvancement = NonNullable<Awaited<ReturnType<typeof readSuccessorAdvancementProof>>>;
export type ThirdPredecessor = { evidence: SecondEvidence; advance: SecondAdvancement };
const equal = (a: unknown, b: unknown) =>
  isDeepStrictEqual(a, b) || marketFingerprint(a) === marketFingerprint(b);
function fail(code: string): never {
  throw new PortfolioError(code);
}

/** Immutable-only predecessor proof. Never invokes predecessor current-control readers. */
export async function loadThirdSequenceOrigin(
  p: Ports,
  actor: Actor,
  portfolioId: string,
  stockId: string,
  session: ClientSession,
  reader: LegacyEvidenceReader,
  provided?: ThirdPredecessor,
) {
  let evidence = provided?.evidence;
  if (!evidence) {
    const rows = await p.models.Position.collection
      .find(
        {
          ...p.scope(actor, portfolioId),
          stockId: new p.connection.base.Types.ObjectId(stockId),
          sequenceNo: 2,
        },
        { session, projection: { positionId: 1 } },
      )
      .limit(2)
      .toArray();
    if (rows.length !== 1) fail('PREVIOUS_ACCOUNTING_INCOMPLETE');
    const load = () =>
      readSuccessorEvidence(p, actor, portfolioId, String(rows[0]!.positionId), session, reader);
    evidence = reader.successorEvidence
      ? await reader.successorEvidence(
          actor,
          portfolioId,
          String(rows[0]!.positionId),
          session,
          load,
        )
      : await load();
  }
  if (evidence.position.status !== 'CLOSED' || !evidence.accounting?.appliedOutcome)
    fail('PREVIOUS_ACCOUNTING_INCOMPLETE');
  const position = declaredSuccessorClosedRecordSchema.parse(evidence.position),
    outcome = evidence.accounting.appliedOutcome;
  if (
    position.ownerId !== actor.ownerId ||
    position.familyId !== actor.familyId ||
    position.portfolioId !== portfolioId ||
    position.stockId !== stockId ||
    outcome.sequenceNo !== 2
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  const advance =
    provided?.advance ??
    (await readSuccessorAdvancementProof(p, actor, position, outcome, session));
  if (!advance || !equal(advance.source, evidence.expectedControl))
    fail('PREVIOUS_ACCOUNTING_INCOMPLETE');
  const origin = declaredThirdSequenceOriginSchema.parse({
    portfolioId,
    stockId,
    priorPositionId: position.positionId,
    priorOutcomeId: outcome.outcomeId,
    advancementEventId: advance.eventId,
    predecessorOriginHash: position.originHash,
    priorEvidenceHash: position.originalEvidenceHash,
    priorOutcomeHash: marketFingerprint(outcome),
    advancementProofHash: marketFingerprint(advance),
    priorSaleAt: position.closedAt,
    advancementRecordedAt: advance.result.transition.recordedAt,
    originRevisions: advance.result.transition.appliedRevisions,
    initialTargetPaise: outcome.initialTargetPaise,
    currentTargetPaise: outcome.newTargetPaise,
    stockReferenceVersion: outcome.stockReferenceVersion,
    unitScopeId: position.basis.unitScopeId,
  });
  return {
    origin,
    originHash: marketFingerprint(origin),
    predecessor: { position, outcome, advance },
  };
}

/** Complete OPEN or CLOSED third history, with the complete two closed predecessors in the same snapshot. */
export async function readThirdSequenceEvidence(
  p: Ports,
  actor: Actor,
  portfolioId: string,
  positionId: string,
  session: ClientSession,
  reader: LegacyEvidenceReader,
  provided?: ThirdPredecessor,
) {
  const scope = {
    ...p.scope(actor, portfolioId),
    positionId: new p.connection.base.Types.ObjectId(positionId),
  };
  const raw = await p.models.Position.collection.findOne(scope, { session });
  if (!raw) fail('POSITION_HISTORY_UNAVAILABLE');
  const position =
    raw.policyVersion === DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION
      ? declaredThirdSequenceClosedRecordSchema.parse(validationValue(raw))
      : declaredThirdSequencePositionRecordSchema.parse(validationValue(raw));
  if (
    (await p.models.Event.collection.findOne(
      {
        ...scope,
        operation: {
          $nin: [
            DECLARED_PURCHASE_OPERATION,
            DECLARED_CLOSURE_OPERATION,
            ...(position.status === 'CLOSED' ? [DECLARED_CHARGE_OPERATION] : []),
          ],
        },
      },
      { session, projection: { _id: 1 } },
    )) ||
    (await p.models.TradeAudit.collection.findOne(
      {
        ...scope,
        action: { $nin: ['CREATED', ...(position.status === 'CLOSED' ? ['CHARGES_REVISED'] : [])] },
      },
      { session, projection: { _id: 1 } },
    )) ||
    (await p.models.CapitalLedger.collection.findOne(
      {
        ...p.scope(actor, portfolioId),
        closedPositionId: new p.connection.base.Types.ObjectId(positionId),
      },
      { session, projection: { _id: 1 } },
    ))
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  const proof = await loadThirdSequenceOrigin(
    p,
    actor,
    portfolioId,
    position.stockId,
    session,
    reader,
    provided,
  );
  if (
    !equal(position.origin, proof.origin) ||
    position.originHash !== proof.originHash ||
    !equal(position.basis, proof.predecessor.position.basis) ||
    !equal(position.stock, proof.predecessor.outcome.stock)
  )
    fail('REFERENCE_REVIEW_REQUIRED');
  const rows = await p.models.Event.collection
    .find({ ...scope, operation: DECLARED_PURCHASE_OPERATION }, { session })
    .sort({ positionRevision: 1 })
    .limit(DECLARED_PURCHASE_LIMIT + 1)
    .toArray();
  if (!rows.length) fail('POSITION_HISTORY_UNAVAILABLE');
  if (rows.length > DECLARED_PURCHASE_LIMIT) fail('HISTORY_CAPACITY_EXCEEDED');
  const events = rows.map((v) => declaredThirdSequenceEventSchema.parse(validationValue(v))),
    identity = events[0]!.identity,
    basis = events[0]!.basis,
    r = proof.origin.originRevisions;
  for (const [i, e] of events.entries()) {
    if (
      !equal(e.identity, identity) ||
      !equal(e.basis, basis) ||
      e.positionRevision !== i + 1 ||
      e.originHash !== proof.originHash ||
      e.advancementEventId !== proof.origin.advancementEventId ||
      (i === 0 && !equal(e.origin, proof.origin)) ||
      e.streamRevision !== r.streamRevision + i + 1 ||
      e.financialCommandRevision !== r.financialCommandRevision + i + 1 ||
      e.portfolioVersion !== e.command.request.expectedRevisions.portfolioVersion ||
      (i > 0 &&
        (e.mutationFence <= events[i - 1]!.mutationFence ||
          e.portfolioVersion < events[i - 1]!.portfolioVersion)) ||
      e.intentHash !==
        marketFingerprint({ operation: DECLARED_PURCHASE_OPERATION, intent: e.command.request })
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
  }
  const commands = events.map((e) => e.command);
  const purchaseHash = marketFingerprint(events);
  const closures = await p.models.Event.collection
    .find({ ...scope, operation: DECLARED_CLOSURE_OPERATION }, { session })
    .limit(2)
    .toArray();
  let closure: ReturnType<typeof declaredThirdSequenceClosureEventSchema.parse> | null = null;
  let folded: ReturnType<typeof declaredThirdSequencePurchases.foldThirdSequencePurchases>;
  if (position.status === 'CLOSED') {
    if (closures.length !== 1) fail('POSITION_HISTORY_UNAVAILABLE');
    closure = declaredThirdSequenceClosureEventSchema.parse(validationValue(closures[0]));
    const n = commands.length,
      expected = closure.command.request.expectedRevisions;
    if (
      !equal(closure.identity, identity) ||
      !equal(closure.basis, basis) ||
      !equal(closure.origin, proof.origin) ||
      closure.originHash !== proof.originHash ||
      closure.basePurchaseEvidenceHash !== purchaseHash ||
      closure.positionRevision !== n + 1 ||
      closure.targetRevision !== n ||
      closure.mutationFence <= events.at(-1)!.mutationFence ||
      closure.portfolioVersion < events.at(-1)!.portfolioVersion ||
      closure.streamRevision !== r.streamRevision + n + 1 ||
      closure.financialCommandRevision !== r.financialCommandRevision + n + 1 ||
      closure.portfolioVersion !== expected.portfolioVersion ||
      expected.streamRevision !== r.streamRevision + n ||
      expected.allocationRevision !== r.allocationRevision + n ||
      closure.intentHash !==
        marketFingerprint({
          operation: DECLARED_CLOSURE_OPERATION,
          intent: closure.command.request,
        })
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
    const closed = declaredThirdSequenceClosures.closePosition({
      purchases: { identity, basis, origin: proof.origin, commands },
      command: closure.command,
    });
    folded = closed.purchases;
    const { originalEvidenceHash, purchaseEvidenceHash, originHash, ...projection } = position;
    if (
      !equal(projection, closed.position) ||
      purchaseEvidenceHash !== purchaseHash ||
      originHash !== proof.originHash ||
      originalEvidenceHash !== marketFingerprint({ purchases: events, closure })
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
  } else {
    if (closures.length) fail('POSITION_HISTORY_UNAVAILABLE');
    folded = declaredThirdSequencePurchases.foldThirdSequencePurchases({
      identity,
      basis,
      origin: proof.origin,
      commands,
    });
    const { originalEvidenceHash, originHash, ...projection } = position;
    if (
      !equal(projection, folded.position) ||
      originalEvidenceHash !== purchaseHash ||
      originHash !== proof.originHash
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
  }
  const trades = await p.models.Trade.collection
      .find(scope, { session })
      .limit(DECLARED_PURCHASE_LIMIT + 2)
      .toArray(),
    audits = await p.models.TradeAudit.collection
      .find({ ...scope, action: 'CREATED' }, { session })
      .limit(DECLARED_PURCHASE_LIMIT + 2)
      .toArray();
  if (
    trades.filter((t) => t.side === 'BUY').length !== events.length ||
    trades.filter((t) => t.side === 'SELL').length !== (closure ? 1 : 0) ||
    trades.length !== events.length + (closure ? 1 : 0) ||
    audits.length !== events.length + (closure ? 1 : 0)
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  const byAudit = new Map(
      audits.map((v) => {
        const a =
          v.policyVersion === DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION
            ? declaredThirdSequenceSaleAuditSchema.parse(validationValue(v))
            : declaredThirdSequenceAuditSchema.parse(validationValue(v));
        return [a.auditEventId, a] as const;
      }),
    ),
    byEvent = new Map(events.map((e) => [e.command.tradeId, e]));
  for (const rawTrade of trades.filter((t) => t.side === 'BUY')) {
    const t = declaredThirdSequenceTradeRecordSchema.parse(validationValue(rawTrade)),
      e = byEvent.get(t.tradeId),
      a = byAudit.get(t.latestAuditEventId);
    if (
      !e ||
      !a ||
      !equal(a.after, t) ||
      !equal(t.source, e.command.request.execution) ||
      !equal(t.basis, basis) ||
      !equal(t.stock, identity.stock) ||
      t.originHash !== proof.originHash ||
      t.originalEvidenceHash !== marketFingerprint(t.source) ||
      e.keyHash !== marketFingerprint({ key: t.clientRequestId }) ||
      a.recordedAt !== e.command.recordedAt
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
  }
  if (closure) {
    const t = declaredThirdSequenceSaleSchema.parse(
      validationValue(trades.find((t) => t.side === 'SELL')),
    );
    const audit = byAudit.get(t.latestAuditEventId);
    if (
      !audit ||
      !equal(audit.after, t) ||
      !equal(t.basis, basis) ||
      !equal(t.stock, identity.stock) ||
      !equal(t.source, closure.command.request.execution) ||
      t.tradeId !== closure.command.tradeId ||
      t.tradeId !== (position.status === 'CLOSED' ? position.saleTradeId : null) ||
      t.originalEvidenceHash !== marketFingerprint(t.source) ||
      t.originHash !== proof.originHash ||
      closure.keyHash !== marketFingerprint({ key: t.clientRequestId }) ||
      audit.recordedAt !== closure.command.recordedAt
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
  }
  const n = commands.length + (closure ? 1 : 0);
  const expectedControl = allocationTargetRecordSchema.parse({
    ...proof.predecessor.advance.source,
    capitalPhase: position.status === 'CLOSED' ? position.accounting.phase : 'SEQUENCE_OPEN',
    sequenceNo: 3,
    currentPositionId: positionId,
    streamRevision: r.streamRevision + n,
    financialCommandRevision: r.financialCommandRevision + n,
    allocationRevision: r.allocationRevision + n,
  });
  if (closure) {
    const receipts = await p.models.Receipt.collection
      .find(
        {
          ...p.scope(actor, portfolioId),
          operation: DECLARED_CLOSURE_OPERATION,
          'result.position.positionId': new p.connection.base.Types.ObjectId(positionId),
        },
        { session },
      )
      .limit(2)
      .toArray();
    if (receipts.length !== 1) fail('RECEIPT_AUDIT_UNAVAILABLE');
    const saved = declaredThirdSequenceClosureReceiptSchema.parse(validationValue(receipts[0]));
    const sale = trades.find((t) => t.side === 'SELL');
    if (
      saved.keyHash !== closure.keyHash ||
      saved.intentHash !== closure.intentHash ||
      saved.auditEventId !== closure.eventId ||
      !equal(saved.result.position, position) ||
      !equal(saved.result.stream, expectedControl) ||
      !equal(saved.result.trade, validationValue(sale)) ||
      saved.result.portfolio.version !== closure.portfolioVersion ||
      saved.result.portfolio.mutationFence !== closure.mutationFence ||
      !equal(saved.expectedRevisions, closure.command.request.expectedRevisions) ||
      saved.committedAt !== closure.command.recordedAt
    )
      fail('RECEIPT_AUDIT_UNAVAILABLE');
  } else if (
    await p.models.Receipt.collection.findOne(
      {
        ...p.scope(actor, portfolioId),
        operation: DECLARED_CLOSURE_OPERATION,
        'result.position.positionId': new p.connection.base.Types.ObjectId(positionId),
      },
      { session, projection: { _id: 1 } },
    )
  )
    fail('RECEIPT_AUDIT_UNAVAILABLE');
  const base =
    closure && position.status === 'CLOSED'
      ? {
          purchases: { identity, basis, origin: proof.origin, commands },
          command: closure.command,
        }
      : null;
  const accounting =
    base && position.status === 'CLOSED'
      ? await readThirdSequenceAccountingEvidence(p, actor, base, position, session)
      : null;
  const amendments = accounting?.events.length ?? 0;
  const currentControl = allocationTargetRecordSchema.parse({
    ...expectedControl,
    capitalPhase: accounting?.assessment.phase ?? expectedControl.capitalPhase,
    streamRevision: expectedControl.streamRevision + amendments,
    financialCommandRevision: expectedControl.financialCommandRevision + amendments,
    allocationRevision: expectedControl.allocationRevision + amendments,
  });
  return {
    position,
    closure,
    closureControl: closure ? expectedControl : null,
    events,
    identity,
    basis,
    commands,
    origin: proof.origin,
    expectedControl: currentControl,
    base,
    accounting,
  };
}

/** Attaches current control after immutable proof; supplied predecessor evidence never calls back into controls. */
export async function verifyThirdSequenceControl(
  p: Ports,
  actor: Actor,
  control: ReturnType<typeof allocationTargetRecordSchema.parse>,
  session: ClientSession,
  reader: LegacyEvidenceReader,
  provided?: ThirdPredecessor,
): Promise<void> {
  if (
    control.sequenceNo !== 3 ||
    !['SEQUENCE_OPEN', 'CLOSED_AWAITING_CHARGES', 'READY_TO_FINALIZE'].includes(
      control.capitalPhase,
    ) ||
    !control.currentPositionId
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  const load = () =>
    readThirdSequenceEvidence(
      p,
      actor,
      control.portfolioId,
      control.currentPositionId!,
      session,
      reader,
      provided,
    );
  const evidence = reader.thirdEvidence
    ? await reader.thirdEvidence(
        actor,
        control.portfolioId,
        control.currentPositionId,
        session,
        load,
      )
    : await load();
  if (!equal(control, evidence.expectedControl)) fail('POSITION_HISTORY_UNAVAILABLE');
}
export async function readThirdSequenceLedger(
  p: Ports,
  actor: Actor,
  portfolioId: string,
  positionId: string,
  session: ClientSession,
  reader: LegacyEvidenceReader,
) {
  const load = () => readThirdSequenceEvidence(p, actor, portfolioId, positionId, session, reader);
  const evidence = reader.thirdEvidence
    ? await reader.thirdEvidence(actor, portfolioId, positionId, session, load)
    : await load();
  const doc = await p.models.Allocation.findOne({
    ...p.scope(actor, portfolioId),
    stockId: new p.connection.base.Types.ObjectId(evidence.position.stockId),
  }).session(session);
  if (!doc) fail('POSITION_HISTORY_UNAVAILABLE');
  const control = allocationTargetRecordSchema.parse(recordInput(doc));
  if (!equal(control, evidence.expectedControl)) fail('POSITION_HISTORY_UNAVAILABLE');
  return {
    ...evidence,
    control,
    accounting: evidence.accounting ? { ...evidence.accounting, control } : null,
  };
}
