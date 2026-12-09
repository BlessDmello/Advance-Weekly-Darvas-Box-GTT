import type { ClientSession } from 'mongoose';
import { declaredSuccessorSequences } from '@darvas/strategy-core';
import {
  DECLARED_SEQUENCE_OPERATION,
  declaredSuccessorSequenceEventSchema,
  declaredSuccessorSequenceReceiptSchema,
  type DeclaredSuccessorCapitalOutcome,
} from '@darvas/contracts';
import type { Ports, Actor } from './portfolio-declared-context.js';
import { validationValue } from './models/market-options.js';
import { marketFingerprint } from './market-content.js';
import { PortfolioError } from './portfolio-repository.js';
const equal = (a: unknown, b: unknown) => marketFingerprint(a) === marketFingerprint(b);
function fail(code: string): never {
  throw new PortfolioError(code);
}
/** Immutable-only transition proof. Caller reconstructs both complete histories in the same snapshot.
 * Never calls a current-control, predecessor, successor-ledger or command receipt reader. */
export async function readSuccessorAdvancementProof(
  p: Ports,
  actor: Actor,
  position: { portfolioId: string; stockId: string; positionId: string },
  outcome: DeclaredSuccessorCapitalOutcome | null | undefined,
  session: ClientSession,
) {
  const rows = await p.models.Event.collection
    .find(
      {
        ...p.scope(actor, position.portfolioId),
        stockId: new p.connection.base.Types.ObjectId(position.stockId),
        positionId: new p.connection.base.Types.ObjectId(position.positionId),
        operation: DECLARED_SEQUENCE_OPERATION,
      },
      { session },
    )
    .limit(2)
    .toArray();
  if (!rows.length) return null;
  if (rows.length !== 1 || !outcome) fail('POSITION_HISTORY_UNAVAILABLE');
  const event = declaredSuccessorSequenceEventSchema.parse(validationValue(rows[0]));
  const raw = await p.models.Receipt.collection.findOne(
    { ...p.scope(actor, position.portfolioId), keyHash: event.keyHash },
    { session },
  );
  if (!raw) fail('RECEIPT_AUDIT_UNAVAILABLE');
  const receipt = declaredSuccessorSequenceReceiptSchema.parse(validationValue(raw));
  const calculated = declaredSuccessorSequences.advanceSequence({
    source: event.source,
    outcome,
    request: event.request,
    eventId: event.eventId,
    recordedAt: event.result.transition.recordedAt,
  });
  const intent = marketFingerprint({
    operation: DECLARED_SEQUENCE_OPERATION,
    intent: {
      portfolioId: position.portfolioId,
      stockId: position.stockId,
      request: event.request,
    },
  });
  if (
    outcome.positionId !== position.positionId ||
    outcome.stockId !== position.stockId ||
    outcome.portfolioId !== position.portfolioId ||
    event.actorId !== actor.ownerId ||
    event.outcomeId !== outcome.outcomeId ||
    receipt.outcomeId !== outcome.outcomeId ||
    event.positionId !== position.positionId ||
    receipt.positionId !== position.positionId ||
    event.stockId !== position.stockId ||
    receipt.stockId !== position.stockId ||
    event.portfolioId !== position.portfolioId ||
    receipt.portfolioId !== position.portfolioId ||
    event.ownerId !== actor.ownerId ||
    receipt.ownerId !== actor.ownerId ||
    event.familyId !== actor.familyId ||
    receipt.familyId !== actor.familyId ||
    receipt.keyHash !== event.keyHash ||
    receipt.intentHash !== event.intentHash ||
    event.intentHash !== intent ||
    !equal(event.result, receipt.result) ||
    !equal(calculated, event.result)
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  return event;
}
