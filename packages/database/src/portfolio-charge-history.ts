import { declaredThirdSequenceAccounting } from '@darvas/strategy-core';
import {
  DECLARED_THIRD_SEQUENCE_ACCOUNTING_POLICY_VERSION,
  declaredThirdSequenceChargeEventSchema,
  declaredThirdSequenceChargeAuditSchema,
  declaredThirdSequenceChargeReceiptSchema,
  declaredThirdSequenceChargeResultSchema,
  type declaredThirdSequenceCloseInputSchema,
  type declaredThirdSequenceClosedRecordSchema,
} from '@darvas/contracts';
import { createDeclaredThirdSequenceAccountingModels } from './portfolio-record-schemas.js';
import type { ClientSession } from 'mongoose';
import { isDeepStrictEqual } from 'node:util';
import { declaredAccounting, declaredSuccessorAccounting } from '@darvas/strategy-core';
import {
  DECLARED_CHARGE_OPERATION,
  DECLARED_AMENDMENT_LIMIT,
  DECLARED_ACCOUNTING_POLICY_VERSION,
  DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION,
  declaredChargeEventSchema,
  declaredChargeAuditSchema,
  declaredChargeReceiptSchema,
  declaredChargeResultSchema,
  declaredSuccessorChargeEventSchema,
  declaredSuccessorChargeAuditSchema,
  declaredSuccessorChargeReceiptSchema,
  declaredSuccessorChargeResultSchema,
  type declaredCloseInputSchema,
  type declaredSuccessorCloseInputSchema,
  type declaredClosedPositionRecordSchema,
  type declaredSuccessorClosedRecordSchema,
} from '@darvas/contracts';
import {
  createDeclaredAccountingModels,
  createDeclaredSuccessorAccountingModels,
} from './portfolio-record-schemas.js';
import type { Ports, Actor } from './portfolio-declared-context.js';
import { PORTFOLIO_REVISION_LIMIT } from '@darvas/contracts';
import { validationValue } from './models/market-options.js';
import { marketFingerprint } from './market-content.js';
import { PortfolioError } from './portfolio-repository.js';
type Base =
  | ReturnType<typeof declaredCloseInputSchema.parse>
  | ReturnType<typeof declaredSuccessorCloseInputSchema.parse>
  | ReturnType<typeof declaredThirdSequenceCloseInputSchema.parse>;
type Position =
  | ReturnType<typeof declaredClosedPositionRecordSchema.parse>
  | ReturnType<typeof declaredSuccessorClosedRecordSchema.parse>
  | ReturnType<typeof declaredThirdSequenceClosedRecordSchema.parse>;
function fail(code: string): never {
  throw new PortfolioError(code);
}
// Positive exact matches avoid repeated canonical sorting/hashing of validated JSON.
// The original comparison remains the fallback, preserving its accepted equivalences.
const equal = (a: unknown, b: unknown) =>
  isDeepStrictEqual(a, b) || marketFingerprint(a) === marketFingerprint(b);
const next = (v: number) => (v < PORTFOLIO_REVISION_LIMIT ? v + 1 : fail('REVISION_CAPACITY'));
const afterVersions = (r: {
  portfolioVersion: number;
  streamRevision: number;
  financialCommandRevision: number;
  allocationRevision: number;
  positionRevision: number;
  targetRevision: number;
}) => ({
  ...r,
  streamRevision: next(r.streamRevision),
  financialCommandRevision: next(r.financialCommandRevision),
  allocationRevision: next(r.allocationRevision),
});
/** Internal policy choice derives from the validated position, never a client switch. */
export function chargePolicy(sequenceNo: 1 | 2 | 3) {
  if (sequenceNo === 3)
    return {
      policyVersion: DECLARED_THIRD_SEQUENCE_ACCOUNTING_POLICY_VERSION,
      event: declaredThirdSequenceChargeEventSchema,
      audit: declaredThirdSequenceChargeAuditSchema,
      receipt: declaredThirdSequenceChargeReceiptSchema,
      result: declaredThirdSequenceChargeResultSchema,
      fold: declaredThirdSequenceAccounting.foldAccounting,
      models: createDeclaredThirdSequenceAccountingModels,
    };
  return sequenceNo === 2
    ? {
        policyVersion: DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION,
        event: declaredSuccessorChargeEventSchema,
        audit: declaredSuccessorChargeAuditSchema,
        receipt: declaredSuccessorChargeReceiptSchema,
        result: declaredSuccessorChargeResultSchema,
        fold: declaredSuccessorAccounting.foldAccounting,
        models: createDeclaredSuccessorAccountingModels,
      }
    : {
        policyVersion: DECLARED_ACCOUNTING_POLICY_VERSION,
        event: declaredChargeEventSchema,
        audit: declaredChargeAuditSchema,
        receipt: declaredChargeReceiptSchema,
        result: declaredChargeResultSchema,
        fold: declaredAccounting.foldAccounting,
        models: createDeclaredAccountingModels,
      };
}
/** Complete immutable charge history only. No current-control or predecessor calls. */
type LegacyHistory = ReturnType<typeof declaredAccounting.foldAccounting> & {
  events: ReturnType<typeof declaredChargeEventSchema.parse>[];
  eventIds: string[];
};
type SuccessorHistory = ReturnType<typeof declaredSuccessorAccounting.foldAccounting> & {
  events: ReturnType<typeof declaredSuccessorChargeEventSchema.parse>[];
  eventIds: string[];
};
export function readChargeHistory(
  p: Ports,
  actor: Actor,
  base: ReturnType<typeof declaredCloseInputSchema.parse>,
  position: ReturnType<typeof declaredClosedPositionRecordSchema.parse>,
  session: ClientSession,
): Promise<LegacyHistory>;
export function readChargeHistory(
  p: Ports,
  actor: Actor,
  base: ReturnType<typeof declaredSuccessorCloseInputSchema.parse>,
  position: ReturnType<typeof declaredSuccessorClosedRecordSchema.parse>,
  session: ClientSession,
): Promise<SuccessorHistory>;
export function readChargeHistory(
  p: Ports,
  actor: Actor,
  base: ReturnType<typeof declaredThirdSequenceCloseInputSchema.parse>,
  position: ReturnType<typeof declaredThirdSequenceClosedRecordSchema.parse>,
  session: ClientSession,
): Promise<
  ReturnType<typeof declaredThirdSequenceAccounting.foldAccounting> & {
    events: ReturnType<typeof declaredThirdSequenceChargeEventSchema.parse>[];
    eventIds: string[];
  }
>;
export async function readChargeHistory(
  p: Ports,
  actor: Actor,
  base: Base,
  position: Position,
  session: ClientSession,
) {
  const where = {
    ...p.scope(actor, position.portfolioId),
    positionId: new p.connection.base.Types.ObjectId(position.positionId),
  };
  const raw = await p.models.Event.collection
    .find({ ...where, operation: DECLARED_CHARGE_OPERATION }, { session })
    .sort({ accountingRevision: 1 })
    .limit(DECLARED_AMENDMENT_LIMIT + 1)
    .toArray();
  if (raw.length > DECLARED_AMENDMENT_LIMIT) fail('HISTORY_CAPACITY_EXCEEDED');
  const adapter = chargePolicy(position.sequenceNo);
  const events = raw.map((v) => adapter.event.parse(validationValue(v)));
  const folded = adapter.fold({
    base,
    amendments: events.map((e) => e.command),
  });
  const audits = await p.models.TradeAudit.collection
    .find({ ...where, action: 'CHARGES_REVISED' }, { session })
    .limit(DECLARED_AMENDMENT_LIMIT + 1)
    .toArray();
  if (audits.length !== events.length) fail('POSITION_HISTORY_UNAVAILABLE');
  const auditMap = new Map(
    audits.map((v) => {
      const a = adapter.audit.parse(validationValue(v));
      return [a.auditEventId, a] as const;
    }),
  );
  for (const [i, e] of events.entries()) {
    const a = auditMap.get(e.command.auditEventId),
      transition = folded.transitions[i]!;
    if (
      !a ||
      (position.sequenceNo !== 1 &&
        (!('originHash' in e) ||
          !('originHash' in a) ||
          e.originHash !== position.originHash ||
          a.originHash !== position.originHash)) ||
      e.stockId !== position.stockId ||
      e.positionId !== position.positionId ||
      e.accountingRevision !== i + 1 ||
      e.originalEvidenceHash !== position.originalEvidenceHash ||
      a.originalEvidenceHash !== position.originalEvidenceHash ||
      a.stockId !== position.stockId ||
      a.eventId !== e.eventId ||
      a.tradeId !== e.tradeId ||
      a.accountingRevision !== e.accountingRevision ||
      a.reason !== e.command.request.reason ||
      a.recordedAt !== e.command.recordedAt ||
      !equal(a.before, transition.before) ||
      !equal(a.after, transition.after) ||
      !equal(e.result.trade, transition.after) ||
      !equal(e.result.accounting, folded.assessments[i + 1]) ||
      !equal(e.result.revisions, afterVersions(e.command.request.expectedRevisions)) ||
      e.intentHash !==
        marketFingerprint({
          operation: DECLARED_CHARGE_OPERATION,
          intent: { tradeId: e.tradeId, request: e.command.request },
        })
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
  }
  return { ...folded, events, eventIds: raw.map((v) => v._id.toHexString()) };
}
