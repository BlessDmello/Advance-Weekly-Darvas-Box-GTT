import { verifyThirdSequenceControl } from './portfolio-third-sequence-proof.js';
import { readSuccessorAdvancementProof } from './portfolio-successor-sequences.js';
import { isDeepStrictEqual } from 'node:util';
import { readSuccessorAccountingEvidence } from './portfolio-successor-accounting.js';
import { declaredSuccessorClosures } from '@darvas/strategy-core';
import {
  DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION,
  declaredSuccessorClosedRecordSchema,
  declaredSuccessorClosureEventSchema,
  declaredSuccessorSaleSchema,
  declaredSuccessorSaleAuditSchema,
} from '@darvas/contracts';
import type { ClientSession } from 'mongoose';
import { declaredSequences, declaredSuccessorPurchases } from '@darvas/strategy-core';
import {
  DECLARED_SEQUENCE_OPERATION,
  DECLARED_PURCHASE_OPERATION,
  DECLARED_CHARGE_OPERATION,
  DECLARED_CAPITAL_OPERATION,
  DECLARED_PURCHASE_LIMIT,
  declaredSequenceEventSchema,
  declaredSequenceReceiptSchema,
  declaredSuccessorOriginSchema,
  declaredSuccessorPositionRecordSchema,
  declaredSuccessorEventSchema,
  declaredSuccessorTradeRecordSchema,
  declaredSuccessorAuditSchema,
  declaredClosedPositionRecordSchema,
  allocationTargetRecordSchema,
} from '@darvas/contracts';
import type { DeclaredCapitalOutcome } from '@darvas/contracts';
import type { Actor, Ports, LegacyEvidenceReader } from './portfolio-declared-context.js';
import { PortfolioError } from './portfolio-repository.js';
import { validationValue, recordInput } from './models/market-options.js';
import { marketFingerprint } from './market-content.js';
function fail(code: string): never {
  throw new PortfolioError(code);
}
const equal = (a: unknown, b: unknown) =>
  isDeepStrictEqual(a, b) || marketFingerprint(a) === marketFingerprint(b);
const intent = (portfolioId: string, stockId: string, request: unknown) =>
  marketFingerprint({
    operation: DECLARED_SEQUENCE_OPERATION,
    intent: { portfolioId, stockId, request },
  });
/** Verifies the retained transition, independently of mutable present-day stock/reference approvals. */
export async function readAdvancementProof(
  p: Ports,
  actor: Actor,
  o: DeclaredCapitalOutcome,
  session: ClientSession,
) {
  const rows = await p.models.Event.collection
    .find(
      {
        ...p.scope(actor, o.portfolioId),
        stockId: new p.connection.base.Types.ObjectId(o.stockId),
        positionId: new p.connection.base.Types.ObjectId(o.positionId),
        operation: DECLARED_SEQUENCE_OPERATION,
      },
      { session },
    )
    .limit(2)
    .toArray();
  if (!rows.length) return null;
  if (rows.length !== 1) fail('POSITION_HISTORY_UNAVAILABLE');
  const event = declaredSequenceEventSchema.parse(validationValue(rows[0]));
  const raw = await p.models.Receipt.collection.findOne(
    { ...p.scope(actor, o.portfolioId), keyHash: event.keyHash },
    { session },
  );
  if (!raw) fail('RECEIPT_AUDIT_UNAVAILABLE');
  const receipt = declaredSequenceReceiptSchema.parse(validationValue(raw));
  const calculated = declaredSequences.advanceSequence({
    source: event.source,
    outcome: o,
    request: event.request,
    eventId: event.eventId,
    recordedAt: event.result.transition.recordedAt,
  });
  if (
    event.outcomeId !== o.outcomeId ||
    receipt.outcomeId !== o.outcomeId ||
    receipt.positionId !== o.positionId ||
    receipt.stockId !== o.stockId ||
    receipt.keyHash !== event.keyHash ||
    receipt.intentHash !== event.intentHash ||
    event.intentHash !== intent(o.portfolioId, o.stockId, event.request) ||
    !equal(event.result, receipt.result) ||
    !equal(calculated, event.result)
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  return event;
}

export type TrustedPredecessor = {
  position: ReturnType<typeof declaredClosedPositionRecordSchema.parse>;
  outcome: DeclaredCapitalOutcome;
  advance: NonNullable<Awaited<ReturnType<typeof readAdvancementProof>>>;
};
/** Bounded immutable-only lookup. Never calls a live-control or successor verifier. */
export async function loadSuccessorOrigin(
  p: Ports,
  actor: Actor,
  portfolioId: string,
  stockId: string,
  session: ClientSession,
  reader: LegacyEvidenceReader,
  provided?: TrustedPredecessor,
) {
  let predecessor = provided;
  if (!predecessor) {
    const row = await p.models.Position.collection.findOne(
      {
        ...p.scope(actor, portfolioId),
        stockId: new p.connection.base.Types.ObjectId(stockId),
        sequenceNo: 1,
      },
      { session, projection: { positionId: 1 } },
    );
    if (!row) fail('PREVIOUS_ACCOUNTING_INCOMPLETE');
    const evidence = await reader(actor, portfolioId, String(row.positionId), session);
    if (
      !evidence.base ||
      !evidence.accounting?.appliedOutcome ||
      evidence.position.status !== 'CLOSED'
    )
      fail('PREVIOUS_ACCOUNTING_INCOMPLETE');
    const position = declaredClosedPositionRecordSchema.parse(evidence.position),
      outcome = evidence.accounting.appliedOutcome;
    const advance = await readAdvancementProof(p, actor, outcome, session);
    if (!advance) fail('PREVIOUS_ACCOUNTING_INCOMPLETE');
    predecessor = { position, outcome, advance };
  }
  const { position, outcome, advance } = predecessor;
  if (
    position.ownerId !== actor.ownerId ||
    position.familyId !== actor.familyId ||
    position.portfolioId !== portfolioId ||
    position.stockId !== stockId ||
    outcome.positionId !== position.positionId
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  const origin = declaredSuccessorOriginSchema.parse({
    portfolioId,
    stockId,
    priorPositionId: position.positionId,
    priorOutcomeId: outcome.outcomeId,
    advancementEventId: advance.eventId,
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
  return { origin, originHash: marketFingerprint(origin), predecessor };
}
/** Complete immutable sequence-2 history in the caller-owned snapshot; live controls are attached separately. */
export async function readSuccessorEvidence(
  p: Ports,
  actor: Actor,
  portfolioId: string,
  positionId: string,
  session: ClientSession,
  reader: LegacyEvidenceReader,
  provided?: TrustedPredecessor,
) {
  const scope = {
    ...p.scope(actor, portfolioId),
    positionId: new p.connection.base.Types.ObjectId(positionId),
  };
  const raw = await p.models.Position.collection.findOne(scope, { session });
  if (!raw) fail('POSITION_HISTORY_UNAVAILABLE');
  // Closed-only operation admission is followed by full charge/capital/advancement proof; names alone grant no authority.
  const unsupported = await p.models.Event.collection.findOne(
    {
      ...scope,
      operation: {
        $nin: [
          DECLARED_PURCHASE_OPERATION,
          'RECORD_DECLARED_FULL_SALE',
          ...(raw.status === 'CLOSED'
            ? [DECLARED_CHARGE_OPERATION, DECLARED_CAPITAL_OPERATION, DECLARED_SEQUENCE_OPERATION]
            : []),
        ],
      },
    },
    { session, projection: { _id: 1 } },
  );
  if (unsupported) fail('POSITION_HISTORY_UNAVAILABLE');
  const position =
    raw.policyVersion === DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION
      ? declaredSuccessorClosedRecordSchema.parse(validationValue(raw))
      : declaredSuccessorPositionRecordSchema.parse(validationValue(raw));
  if (
    position.status === 'OPEN' &&
    (await p.models.CapitalLedger.collection.findOne(
      {
        ...p.scope(actor, portfolioId),
        closedPositionId: new p.connection.base.Types.ObjectId(positionId),
      },
      { session, projection: { _id: 1 } },
    ))
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  const proof = await loadSuccessorOrigin(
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
  const events = rows.map((r) => declaredSuccessorEventSchema.parse(validationValue(r))),
    identity = events[0]!.identity,
    basis = events[0]!.basis;
  for (const [i, e] of events.entries()) {
    if (
      !equal(e.identity, identity) ||
      !equal(e.basis, basis) ||
      e.positionRevision !== i + 1 ||
      e.originHash !== proof.originHash ||
      e.advancementEventId !== proof.origin.advancementEventId ||
      (i === 0 && !equal(e.origin, proof.origin)) ||
      e.streamRevision !== proof.origin.originRevisions.streamRevision + i + 1 ||
      e.financialCommandRevision !==
        proof.origin.originRevisions.financialCommandRevision + i + 1 ||
      e.portfolioVersion !== e.command.request.expectedRevisions.portfolioVersion ||
      e.intentHash !==
        marketFingerprint({ operation: DECLARED_PURCHASE_OPERATION, intent: e.command.request })
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
  }
  const commands = events.map((e) => e.command);
  let folded: ReturnType<typeof declaredSuccessorPurchases.foldSuccessorPurchases>;
  const purchaseHash = marketFingerprint(events);
  let closure: ReturnType<typeof declaredSuccessorClosureEventSchema.parse> | null = null;
  const closures = await p.models.Event.collection
    .find({ ...scope, operation: 'RECORD_DECLARED_FULL_SALE' }, { session })
    .limit(2)
    .toArray();
  if (position.status === 'CLOSED') {
    if (closures.length !== 1) fail('POSITION_HISTORY_UNAVAILABLE');
    closure = declaredSuccessorClosureEventSchema.parse(validationValue(closures[0]));
    const n = commands.length,
      r = proof.origin.originRevisions,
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
          operation: 'RECORD_DECLARED_FULL_SALE',
          intent: closure.command.request,
        })
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
    const closed = declaredSuccessorClosures.closePosition({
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
    folded = declaredSuccessorPurchases.foldSuccessorPurchases({
      identity,
      basis,
      origin: proof.origin,
      commands,
    });
    const { originalEvidenceHash, originHash, ...projection } = position;
    if (
      closures.length ||
      !equal(projection, folded.position) ||
      originalEvidenceHash !== purchaseHash ||
      originHash !== proof.originHash
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
  }
  const trades = await p.models.Trade.collection
    .find(scope, { session })
    .limit(DECLARED_PURCHASE_LIMIT + 2)
    .toArray();
  const extraAudit = await p.models.TradeAudit.collection.findOne(
    {
      ...scope,
      action: { $nin: ['CREATED', ...(position.status === 'CLOSED' ? ['CHARGES_REVISED'] : [])] },
    },
    { session, projection: { _id: 1 } },
  );
  if (extraAudit) fail('POSITION_HISTORY_UNAVAILABLE');
  const audits = await p.models.TradeAudit.collection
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
    audits.map((r) => {
      const a =
        r.policyVersion === DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION
          ? declaredSuccessorSaleAuditSchema.parse(validationValue(r))
          : declaredSuccessorAuditSchema.parse(validationValue(r));
      return [a.auditEventId, a] as const;
    }),
  );
  const byEvent = new Map(events.map((e) => [e.command.tradeId, e]));
  for (const rawTrade of trades.filter((t) => t.side === 'BUY')) {
    const t = declaredSuccessorTradeRecordSchema.parse(validationValue(rawTrade)),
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
      e.keyHash !== marketFingerprint({ key: t.clientRequestId })
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
  }
  if (closure) {
    const rawSale = trades.filter((t) => t.side === 'SELL');
    if (rawSale.length !== 1) fail('POSITION_HISTORY_UNAVAILABLE');
    const t = declaredSuccessorSaleSchema.parse(validationValue(rawSale[0])),
      audit = byAudit.get(t.latestAuditEventId);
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
      closure.keyHash !== marketFingerprint({ key: t.clientRequestId })
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
  }
  const base =
    position.status === 'CLOSED' && closure
      ? {
          purchases: { identity, basis, origin: proof.origin, commands },
          command: closure.command,
        }
      : null;
  const accounting =
    base && position.status === 'CLOSED'
      ? await readSuccessorAccountingEvidence(p, actor, base, position, session)
      : null;
  const amendments = accounting?.events.length ?? 0;
  const applied = accounting?.appliedOutcome,
    extra = applied ? 1 : 0;
  const r = proof.origin.originRevisions;
  const expected = {
    ...proof.predecessor.advance.source,
    capitalPhase: applied
      ? 'CAPITAL_OUTCOME_APPLIED'
      : (accounting?.assessment.phase ?? 'SEQUENCE_OPEN'),
    currentTargetPaise: applied?.newTargetPaise ?? proof.origin.currentTargetPaise,
    sequenceNo: 2,
    currentPositionId: positionId,
    streamRevision: r.streamRevision + commands.length + (closure ? 1 : 0) + amendments + extra,
    financialCommandRevision:
      r.financialCommandRevision + commands.length + (closure ? 1 : 0) + amendments + extra,
    allocationRevision:
      r.allocationRevision + commands.length + (closure ? 1 : 0) + amendments + extra,
  };
  return {
    position,
    purchasePosition: folded.position,
    expectedControl: allocationTargetRecordSchema.parse(expected),
    closure,
    events,
    identity,
    basis,
    commands,
    origin: proof.origin,
    base,
    accounting,
    closureControl:
      position.status === 'CLOSED' && closure
        ? allocationTargetRecordSchema.parse({
            ...expected,
            capitalPhase: position.accounting.phase,
            currentTargetPaise: proof.origin.currentTargetPaise,
            streamRevision: r.streamRevision + commands.length + 1,
            financialCommandRevision: r.financialCommandRevision + commands.length + 1,
            allocationRevision: r.allocationRevision + commands.length + 1,
          })
        : null,
  };
}

/** Validates present controls separately, after the complete immutable successor chain. */
export async function attachSuccessorControl(
  p: Ports,
  actor: Actor,
  evidence: Awaited<ReturnType<typeof readSuccessorEvidence>>,
  session: ClientSession,
  reader: LegacyEvidenceReader,
) {
  const doc = await p.models.Allocation.findOne({
    ...p.scope(actor, evidence.position.portfolioId),
    stockId: new p.connection.base.Types.ObjectId(evidence.position.stockId),
  }).session(session);
  if (!doc) fail('POSITION_HISTORY_UNAVAILABLE');
  const control = allocationTargetRecordSchema.parse(recordInput(doc));
  const advanced = await readSuccessorAdvancementProof(
    p,
    actor,
    evidence.position,
    evidence.accounting?.appliedOutcome,
    session,
  );
  let expected = evidence.expectedControl;
  if (advanced) {
    if (!equal(advanced.source, expected)) fail('POSITION_HISTORY_UNAVAILABLE');
    const r = advanced.result.transition.appliedRevisions;
    expected = allocationTargetRecordSchema.parse({
      ...expected,
      capitalPhase: 'NEXT_SEQUENCE_AVAILABLE',
      sequenceNo: 3,
      currentPositionId: null,
      streamRevision: r.streamRevision,
      financialCommandRevision: r.financialCommandRevision,
      allocationRevision: r.allocationRevision,
    });
  }
  if (
    advanced &&
    control.sequenceNo === 3 &&
    ['SEQUENCE_OPEN', 'CLOSED_AWAITING_CHARGES', 'READY_TO_FINALIZE'].includes(
      control.capitalPhase,
    ) &&
    control.currentPositionId
  ) {
    await verifyThirdSequenceControl(p, actor, control, session, reader, {
      evidence,
      advance: advanced,
    });
    expected = control;
  } else if (
    advanced &&
    (await p.models.Position.collection.findOne(
      {
        ...p.scope(actor, evidence.position.portfolioId),
        stockId: new p.connection.base.Types.ObjectId(evidence.position.stockId),
        sequenceNo: 3,
      },
      { session, projection: { _id: 1 } },
    ))
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  if (!equal(control, expected)) fail('POSITION_HISTORY_UNAVAILABLE');
  return {
    ...evidence,
    control,
    advanced,
    accounting: evidence.accounting ? { ...evidence.accounting, control } : null,
  };
}
/** Full sequence-2 evidence plus exactly proven present control; never an evidence-off path. */
export async function readSuccessorLedger(
  p: Ports,
  actor: Actor,
  portfolioId: string,
  positionId: string,
  session: ClientSession,
  reader: LegacyEvidenceReader,
  provided?: TrustedPredecessor,
) {
  const load = () =>
    readSuccessorEvidence(p, actor, portfolioId, positionId, session, reader, provided);
  const evidence = reader.successorEvidence
    ? await reader.successorEvidence(actor, portfolioId, positionId, session, load)
    : await load();
  return attachSuccessorControl(p, actor, evidence, session, reader);
}
