import type { ClientSession } from 'mongoose';
import type {
  declaredThirdSequenceCloseInputSchema,
  declaredThirdSequenceClosedRecordSchema,
} from '@darvas/contracts';
import type { Ports, Actor } from './portfolio-declared-context.js';
import { readChargeHistory } from './portfolio-charge-history.js';
import { isDeepStrictEqual } from 'node:util';
import {
  DECLARED_CHARGE_OPERATION,
  DECLARED_AMENDMENT_LIMIT,
  declaredThirdSequenceChargeReceiptSchema,
} from '@darvas/contracts';
import { validationValue } from './models/market-options.js';
import { marketFingerprint } from './market-content.js';
import { PortfolioError } from './portfolio-repository.js';
/** Immutable-only third charge proof. No capital provider or current-control recursion. */
export async function readThirdSequenceAccountingEvidence(
  p: Ports,
  actor: Actor,
  base: ReturnType<typeof declaredThirdSequenceCloseInputSchema.parse>,
  position: ReturnType<typeof declaredThirdSequenceClosedRecordSchema.parse>,
  session: ClientSession,
) {
  const history = await readChargeHistory(p, actor, base, position, session);
  const receipts = await p.models.Receipt.collection
    .find(
      {
        ...p.scope(actor, position.portfolioId),
        positionId: new p.connection.base.Types.ObjectId(position.positionId),
        operation: DECLARED_CHARGE_OPERATION,
      },
      { session },
    )
    .limit(DECLARED_AMENDMENT_LIMIT + 1)
    .toArray();
  if (receipts.length !== history.events.length)
    throw new PortfolioError('RECEIPT_AUDIT_UNAVAILABLE');
  const byEvent = new Map(
    receipts.map((raw) => {
      const r = declaredThirdSequenceChargeReceiptSchema.parse(validationValue(raw));
      return [r.auditEventId, r] as const;
    }),
  );
  if (byEvent.size !== receipts.length) throw new PortfolioError('RECEIPT_AUDIT_UNAVAILABLE');
  for (const event of history.events) {
    const r = byEvent.get(event.eventId);
    if (
      !r ||
      r.originHash !== position.originHash ||
      r.originalEvidenceHash !== position.originalEvidenceHash ||
      r.keyHash !== event.keyHash ||
      r.intentHash !== event.intentHash ||
      r.committedAt !== event.command.recordedAt ||
      r.stockId !== position.stockId ||
      !(
        isDeepStrictEqual(r.result, event.result) ||
        marketFingerprint(r.result) === marketFingerprint(event.result)
      )
    )
      throw new PortfolioError('RECEIPT_AUDIT_UNAVAILABLE');
  }
  return { ...history, appliedOutcome: null };
}
