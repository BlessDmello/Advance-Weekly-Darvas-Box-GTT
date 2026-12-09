import type { ClientSession } from 'mongoose';
import { declaredSuccessorCapital } from '@darvas/strategy-core';
import {
  DECLARED_CAPITAL_OPERATION,
  declaredSuccessorCapitalRecordSchema,
  declaredSuccessorCapitalEventSchema,
  declaredSuccessorCapitalReceiptSchema,
  allocationTargetRecordSchema,
  type declaredSuccessorCloseInputSchema,
  type declaredSuccessorClosedRecordSchema,
  type DeclaredSuccessorAccountingAssessment,
  type DeclaredSuccessorChargeEvent,
  type DeclaredChargeView,
} from '@darvas/contracts';
import type { Ports, Actor } from './portfolio-declared-context.js';
import { validationValue } from './models/market-options.js';
import { marketFingerprint } from './market-content.js';
import { PortfolioError } from './portfolio-repository.js';
function fail(code: string): never {
  throw new PortfolioError(code);
}
const equal = (a: unknown, b: unknown) => marketFingerprint(a) === marketFingerprint(b);
export async function savedSuccessorOutcome(
  p: Ports,
  actor: Actor,
  pid: string,
  positionId: string,
  session: ClientSession,
) {
  const raw = await p.models.CapitalLedger.collection.findOne(
    { ...p.scope(actor, pid), closedPositionId: new p.connection.base.Types.ObjectId(positionId) },
    { session },
  );
  if (!raw) return null;
  const parsed = declaredSuccessorCapitalRecordSchema.safeParse(validationValue(raw));
  if (!parsed.success) fail('RECONCILIATION_REQUIRED');
  if (String(raw._id) !== parsed.data.outcomeId) fail('POSITION_HISTORY_UNAVAILABLE');
  return parsed.data;
}
type History = {
  assessment: DeclaredSuccessorAccountingAssessment;
  events: DeclaredSuccessorChargeEvent[];
  views: readonly DeclaredChargeView[];
  financialCommandRevision: number;
};
/** Immutable-only proof. Caller already verifies the full predecessor/origin in this same snapshot.
 * Never calls a live-control or predecessor reader; therefore historical reads remain acyclic. */
export async function verifySuccessorCapitalProof(
  p: Ports,
  actor: Actor,
  base: ReturnType<typeof declaredSuccessorCloseInputSchema.parse>,
  position: ReturnType<typeof declaredSuccessorClosedRecordSchema.parse>,
  history: History,
  session: ClientSession,
) {
  const saved = await savedSuccessorOutcome(
    p,
    actor,
    position.portfolioId,
    position.positionId,
    session,
  );
  const scope = {
    ...p.scope(actor, position.portfolioId),
    positionId: new p.connection.base.Types.ObjectId(position.positionId),
  };
  const events = await p.models.Event.collection
    .find({ ...scope, operation: DECLARED_CAPITAL_OPERATION }, { session })
    .limit(2)
    .toArray();
  if (!saved) {
    if (events.length) fail('POSITION_HISTORY_UNAVAILABLE');
    return null;
  }
  if (events.length !== 1) fail('POSITION_HISTORY_UNAVAILABLE');
  const o = saved.outcome,
    event = declaredSuccessorCapitalEventSchema.parse(validationValue(events[0]));
  const raw = await p.models.Receipt.collection.findOne(
    { ...p.scope(actor, position.portfolioId), keyHash: saved.keyHash },
    { session },
  );
  if (!raw) fail('RECEIPT_AUDIT_UNAVAILABLE');
  const receipt = declaredSuccessorCapitalReceiptSchema.parse(validationValue(raw));
  const intent = marketFingerprint({
    operation: DECLARED_CAPITAL_OPERATION,
    intent: {
      portfolioId: position.portfolioId,
      positionId: position.positionId,
      request: event.request,
    },
  });
  if (
    saved.actorId !== actor.ownerId ||
    event.eventId !== saved.eventId ||
    event.keyHash !== saved.keyHash ||
    event.intentHash !== intent ||
    saved.intentHash !== intent ||
    receipt.intentHash !== intent ||
    receipt.auditEventId !== event.eventId ||
    receipt.stockId !== position.stockId ||
    receipt.positionId !== position.positionId ||
    event.stockId !== position.stockId ||
    !equal(event.result, receipt.result) ||
    !equal(o, event.result.outcome) ||
    o.originalEvidenceHash !== position.originalEvidenceHash ||
    o.originHash !== position.originHash ||
    !equal(o.origin, position.origin) ||
    !equal(o.sourceAccounting, history.assessment) ||
    !equal(o.chargeBindings, history.views) ||
    o.sourceRevisions.financialCommandRevision !== history.financialCommandRevision
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  const r = position.origin.originRevisions,
    n = base.purchases.commands.length + 1 + history.events.length;
  const source = allocationTargetRecordSchema.parse({
    ownerId: actor.ownerId,
    familyId: actor.familyId,
    portfolioId: position.portfolioId,
    stockId: position.stockId,
    capitalPhase: 'READY_TO_FINALIZE',
    sequenceNo: 2,
    currentPositionId: position.positionId,
    initialTargetPaise: position.origin.initialTargetPaise,
    currentTargetPaise: position.origin.currentTargetPaise,
    streamRevision: r.streamRevision + n,
    financialCommandRevision: r.financialCommandRevision + n,
    allocationRevision: r.allocationRevision + n,
  });
  const calculated = declaredSuccessorCapital.calculateOutcome({
    history: { base, amendments: history.events.map((e) => e.command) },
    source,
    originHash: position.originHash,
    originalEvidenceHash: position.originalEvidenceHash,
    outcomeId: o.outcomeId,
    recordedAt: o.appliedAt,
    request: event.request,
  });
  if (!equal(calculated, o)) fail('POSITION_HISTORY_UNAVAILABLE');
  return o;
}
