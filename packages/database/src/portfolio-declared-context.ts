import {
  DECLARED_THIRD_SEQUENCE_ACCOUNTING_POLICY_VERSION,
  declaredThirdSequenceChargeAuditSchema,
} from '@darvas/contracts';
import {
  DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION,
  declaredThirdSequenceSaleSchema,
  declaredThirdSequenceSaleAuditSchema,
  declaredThirdSequenceClosureEventSchema,
  declaredThirdSequenceClosureReceiptSchema,
} from '@darvas/contracts';
import {
  DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION,
  declaredThirdSequenceEventSchema,
  declaredThirdSequenceTradeRecordSchema,
  declaredThirdSequenceAuditSchema,
  declaredThirdSequenceReceiptSchema,
  declaredThirdSequencePositionRecordSchema,
} from '@darvas/contracts';
import {
  readThirdSequenceLedger,
  type readThirdSequenceEvidence,
} from './portfolio-third-sequence-proof.js';
import { isDeepStrictEqual } from 'node:util';
import {
  DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION,
  declaredSuccessorChargeAuditSchema,
} from '@darvas/contracts';
import {
  DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION,
  declaredSuccessorClosureEventSchema,
  declaredSuccessorSaleSchema,
  declaredSuccessorSaleAuditSchema,
  declaredSuccessorClosureReceiptSchema,
} from '@darvas/contracts';
import {
  readDeclaredAccountingEvidence,
  attachDeclaredAccountingControl,
} from './portfolio-accounting.js';
import { readSuccessorLedger, type readSuccessorEvidence } from './portfolio-successor-proof.js';
import {
  DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION,
  declaredSuccessorPositionRecordSchema,
  declaredSuccessorTradeRecordSchema,
  declaredSuccessorAuditSchema,
  declaredSuccessorEventSchema,
  declaredSuccessorReceiptSchema,
} from '@darvas/contracts';
import { declaredChargeAuditSchema } from '@darvas/contracts';
import type { ClientSession, Connection } from 'mongoose';
import type { z } from 'zod';
import {
  declaredThirdSequencePurchases,
  declaredSuccessorPurchases,
  declaredPurchases,
  declaredClosures,
} from '@darvas/strategy-core';
import {
  declaredPositionRecordSchema,
  declaredTradeRecordSchema,
  declaredTradeAuditSchema,
  declaredPurchaseEventSchema,
  type declaredCloseInputSchema,
  declaredPurchaseReceiptSchema,
  declaredClosedPositionRecordSchema,
  declaredSaleTradeSchema,
  declaredSaleAuditSchema,
  declaredClosureEventSchema,
  declaredClosureReceiptSchema,
  DECLARED_CLOSURE_OPERATION,
  DECLARED_PURCHASE_OPERATION,
  DECLARED_PURCHASE_LIMIT,
  MANUAL_RECORDING_POLICY_VERSION,
  freezeAnalysis,
} from '@darvas/contracts';
import type { DeclaredEvent, DeclaredClosureEvent, DeclaredChargeView } from '@darvas/contracts';
import type { PortfolioRecord } from '@darvas/contracts';
import type { PortfolioModels, PortfolioModel } from './portfolio-models.js';
import {
  createDeclaredPortfolioModels,
  createDeclaredClosureModels,
} from './portfolio-record-schemas.js';
import { validationValue } from './models/market-options.js';
import { marketFingerprint } from './market-content.js';
import { PortfolioError } from './portfolio-repository.js';
export type Actor = { ownerId: string; familyId: string };
/** Compact verified projection, retained only during one owner-scoped read transaction. */
export type TradeLedgerProof = {
  status: 'OPEN' | 'CLOSED';
  saleTradeId: string | null;
  views: readonly DeclaredChargeView[];
  accountingRevision: number | null;
  amended: boolean;
};
export interface Ports {
  connection: Connection;
  clock: () => Date;
  models: PortfolioModels;
  ready(): Promise<void>;
  actorFor(hash: string, session: ClientSession): Promise<Actor>;
  parent(actor: Actor, id: string, session: ClientSession): Promise<PortfolioRecord>;
  scope(actor: Actor, id?: string): Record<string, unknown>;
  read<T>(token: string, work: (actor: Actor, session: ClientSession) => Promise<T>): Promise<T>;
  insert(
    model: PortfolioModel,
    value: unknown,
    session: ClientSession,
    id?: string,
    at?: Date,
  ): Promise<void>;
  replace(
    model: PortfolioModel,
    where: Record<string, unknown>,
    value: unknown,
    session: ClientSession,
    at: Date,
  ): Promise<void>;
}

type LegacyCommon = {
  events: DeclaredEvent[];
  identity: DeclaredEvent['identity'];
  basis: DeclaredEvent['basis'];
  commands: DeclaredEvent['command'][];
};
export type LegacyEvidence = LegacyCommon &
  (
    | {
        position: ReturnType<typeof declaredPositionRecordSchema.parse>;
        base: null;
        accounting: null;
      }
    | {
        position: ReturnType<typeof declaredClosedPositionRecordSchema.parse>;
        base: z.infer<typeof declaredCloseInputSchema>;
        accounting: Awaited<ReturnType<typeof readDeclaredAccountingEvidence>>;
      }
  );
type ThirdEvidence = Awaited<ReturnType<typeof readThirdSequenceEvidence>>;
type SuccessorEvidence = Awaited<ReturnType<typeof readSuccessorEvidence>>;
export interface LegacyEvidenceReader {
  (
    actor: Actor,
    portfolioId: string,
    positionId: string,
    session: ClientSession,
  ): Promise<LegacyEvidence>;
  successorEvidence?(
    actor: Actor,
    portfolioId: string,
    positionId: string,
    session: ClientSession,
    load: () => Promise<SuccessorEvidence>,
  ): Promise<SuccessorEvidence>;
  thirdEvidence?(
    actor: Actor,
    portfolioId: string,
    positionId: string,
    session: ClientSession,
    load: () => Promise<ThirdEvidence>,
  ): Promise<ThirdEvidence>;
}
function fail(code: string): never {
  throw new PortfolioError(code);
}
const equal = (a: unknown, b: unknown) =>
  isDeepStrictEqual(a, b) || marketFingerprint(a) === marketFingerprint(b);
const plain = (v: unknown) => validationValue(v);
export function createDeclaredContext(p: Ports) {
  const { connection } = p,
    declared = createDeclaredPortfolioModels(connection),
    closures = createDeclaredClosureModels(connection);
  const oid = (v: string) => new connection.base.Types.ObjectId(v);
  const collection = (key: keyof typeof declared) => declared[key].collection;
  const stockScope = (actor: Actor, portfolioId: string, stockId: string) => ({
    ...p.scope(actor, portfolioId),
    stockId: oid(stockId),
  });
  const eventRecord = (raw: unknown) => {
    const v = plain(raw) as { operation: string; policyVersion: string };
    if (v.policyVersion === DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION)
      return declaredThirdSequenceClosureEventSchema.parse(v);
    if (v.policyVersion === DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION)
      return declaredThirdSequenceEventSchema.parse(v);
    if (v.policyVersion === DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION)
      return declaredSuccessorClosureEventSchema.parse(v);
    if (v.policyVersion === DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION)
      return declaredSuccessorEventSchema.parse(v);
    return v.operation === DECLARED_CLOSURE_OPERATION
      ? declaredClosureEventSchema.parse(v)
      : declaredPurchaseEventSchema.parse(v);
  };
  const tradeRecord = (raw: unknown) => {
    const v = plain(raw) as { side: string; policyVersion: string };
    if (v.policyVersion === DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION)
      return declaredThirdSequenceSaleSchema.parse(v);
    if (v.policyVersion === DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION)
      return declaredThirdSequenceTradeRecordSchema.parse(v);
    if (v.policyVersion === DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION)
      return declaredSuccessorSaleSchema.parse(v);
    if (v.policyVersion === DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION)
      return declaredSuccessorTradeRecordSchema.parse(v);
    return v.side === 'SELL'
      ? declaredSaleTradeSchema.parse(v)
      : declaredTradeRecordSchema.parse(v);
  };
  const auditRecord = (raw: unknown) => {
    const v = plain(raw) as { action: string; policyVersion: string; after: { side: string } };
    if (v.policyVersion === DECLARED_THIRD_SEQUENCE_ACCOUNTING_POLICY_VERSION)
      return declaredThirdSequenceChargeAuditSchema.parse(plain(raw));
    if (v.policyVersion === DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION)
      return declaredThirdSequenceSaleAuditSchema.parse(v);
    if (v.policyVersion === DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION)
      return declaredSuccessorChargeAuditSchema.parse(v);
    if (v.policyVersion === DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION)
      return declaredThirdSequenceAuditSchema.parse(v);
    if (v.policyVersion === DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION)
      return declaredSuccessorSaleAuditSchema.parse(v);
    if (v.policyVersion === DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION)
      return declaredSuccessorAuditSchema.parse(v);
    if (v.action === 'CHARGES_REVISED') return declaredChargeAuditSchema.parse(v);
    return v.after.side === 'SELL'
      ? declaredSaleAuditSchema.parse(v)
      : declaredTradeAuditSchema.parse(v);
  };
  async function receipt(
    actor: Actor,
    portfolioId: string,
    keyHash: string,
    intentHash: string,
    session: ClientSession,
  ) {
    const raw = await collection('Receipt').findOne(
      { ...p.scope(actor, portfolioId), keyHash },
      { session },
    );
    if (!raw) return null;
    if (raw.intentHash !== intentHash) fail('IDEMPOTENCY_CONFLICT');
    const saved =
      raw.policyVersion === DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION
        ? declaredThirdSequenceClosureReceiptSchema.parse(plain(raw))
        : raw.policyVersion === DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION
          ? declaredThirdSequenceReceiptSchema.parse(plain(raw))
          : raw.policyVersion === DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION
            ? declaredSuccessorClosureReceiptSchema.parse(plain(raw))
            : raw.policyVersion === DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION
              ? declaredSuccessorReceiptSchema.parse(plain(raw))
              : raw.operation === DECLARED_CLOSURE_OPERATION
                ? declaredClosureReceiptSchema.parse(plain(raw))
                : declaredPurchaseReceiptSchema.parse(plain(raw));
    await p.parent(actor, portfolioId, session);
    const eventRaw = await collection('Event').findOne(
      { ...p.scope(actor, portfolioId), eventId: saved.auditEventId, keyHash, intentHash },
      { session },
    );
    const auditRaw = await collection('TradeAudit').findOne(
      { ...p.scope(actor, portfolioId), auditEventId: saved.result.trade.latestAuditEventId },
      { session },
    );
    if (!eventRaw || !auditRaw) fail('RECEIPT_AUDIT_UNAVAILABLE');
    const event = eventRecord(eventRaw),
      audit = auditRecord(auditRaw);
    if (
      event.operation !== saved.operation ||
      event.command.tradeId !== saved.result.trade.tradeId ||
      !equal(audit.after, saved.result.trade) ||
      saved.result.position.lastFinancialEventId !== event.eventId
    )
      fail('RECEIPT_AUDIT_UNAVAILABLE');
    if (saved.policyVersion === DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION) {
      const verified = await readThirdSequenceLedger(
          p,
          actor,
          portfolioId,
          saved.result.position.positionId,
          session,
          legacyEvidence,
        ),
        e = verified.closure;
      if (
        !e ||
        !equal(saved.result.position, verified.position) ||
        !equal(saved.result.stream, verified.closureControl) ||
        !equal(saved.expectedRevisions, e.command.request.expectedRevisions) ||
        saved.result.portfolio.version !== e.portfolioVersion ||
        saved.result.portfolio.mutationFence !== e.mutationFence ||
        saved.intentHash !==
          marketFingerprint({ operation: DECLARED_CLOSURE_OPERATION, intent: e.command.request })
      )
        fail('RECEIPT_AUDIT_UNAVAILABLE');
    }
    if (saved.policyVersion === DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION) {
      const verified = await readSuccessorLedger(
          p,
          actor,
          portfolioId,
          saved.result.position.positionId,
          session,
          legacyEvidence,
        ),
        e = verified.closure;
      if (
        !e ||
        !equal(saved.result.position, verified.position) ||
        !equal(saved.result.stream, verified.closureControl) ||
        !equal(saved.expectedRevisions, e.command.request.expectedRevisions) ||
        saved.result.portfolio.version !== e.portfolioVersion ||
        saved.result.portfolio.mutationFence !== e.mutationFence ||
        saved.intentHash !==
          marketFingerprint({ operation: DECLARED_CLOSURE_OPERATION, intent: e.command.request })
      )
        fail('RECEIPT_AUDIT_UNAVAILABLE');
    }
    if (saved.policyVersion === DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION) {
      const verified = await readSuccessorLedger(
        p,
        actor,
        portfolioId,
        saved.result.position.positionId,
        session,
        legacyEvidence,
      );
      const sourceEvent = declaredSuccessorEventSchema.parse(plain(eventRaw));
      const prefix = verified.events.slice(0, sourceEvent.positionRevision);
      if (prefix.at(-1)?.eventId !== sourceEvent.eventId) fail('RECEIPT_AUDIT_UNAVAILABLE');
      const projection = declaredSuccessorPurchases.foldSuccessorPurchases({
        identity: verified.identity,
        basis: verified.basis,
        origin: verified.origin,
        commands: prefix.map((e) => e.command),
      }).position;
      const expectedPosition = declaredSuccessorPositionRecordSchema.parse({
        ...projection,
        originHash: verified.position.originHash,
        originalEvidenceHash: marketFingerprint(prefix),
      });
      const r = verified.origin.originRevisions,
        n = prefix.length;
      const expectedStream = {
        ownerId: actor.ownerId,
        familyId: actor.familyId,
        portfolioId,
        stockId: verified.position.stockId,
        initialTargetPaise: verified.origin.initialTargetPaise,
        currentTargetPaise: verified.origin.currentTargetPaise,
        capitalPhase: 'SEQUENCE_OPEN',
        sequenceNo: 2,
        currentPositionId: verified.position.positionId,
        streamRevision: r.streamRevision + n,
        financialCommandRevision: r.financialCommandRevision + n,
        allocationRevision: r.allocationRevision + n,
      };
      if (
        !equal(saved.result.position, expectedPosition) ||
        !equal(saved.result.stream, expectedStream) ||
        !equal(saved.expectedRevisions, sourceEvent.command.request.expectedRevisions) ||
        saved.result.portfolio.version !== sourceEvent.portfolioVersion ||
        saved.result.portfolio.mutationFence !== sourceEvent.mutationFence ||
        saved.intentHash !==
          marketFingerprint({
            operation: DECLARED_PURCHASE_OPERATION,
            intent: sourceEvent.command.request,
          })
      )
        fail('RECEIPT_AUDIT_UNAVAILABLE');
    }
    if (saved.policyVersion === DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION) {
      const verified = await readThirdSequenceLedger(
        p,
        actor,
        portfolioId,
        saved.result.position.positionId,
        session,
        legacyEvidence,
      );
      const sourceEvent = declaredThirdSequenceEventSchema.parse(plain(eventRaw));
      const prefix = verified.events.slice(0, sourceEvent.positionRevision);
      if (prefix.at(-1)?.eventId !== sourceEvent.eventId) fail('RECEIPT_AUDIT_UNAVAILABLE');
      const projection = declaredThirdSequencePurchases.foldThirdSequencePurchases({
        identity: verified.identity,
        basis: verified.basis,
        origin: verified.origin,
        commands: prefix.map((e) => e.command),
      }).position;
      const expectedPosition = declaredThirdSequencePositionRecordSchema.parse({
        ...projection,
        originHash: verified.position.originHash,
        originalEvidenceHash: marketFingerprint(prefix),
      });
      const r = verified.origin.originRevisions,
        n = prefix.length;
      const expectedStream = {
        ownerId: actor.ownerId,
        familyId: actor.familyId,
        portfolioId,
        stockId: verified.position.stockId,
        initialTargetPaise: verified.origin.initialTargetPaise,
        currentTargetPaise: verified.origin.currentTargetPaise,
        capitalPhase: 'SEQUENCE_OPEN',
        sequenceNo: 3,
        currentPositionId: verified.position.positionId,
        streamRevision: r.streamRevision + n,
        financialCommandRevision: r.financialCommandRevision + n,
        allocationRevision: r.allocationRevision + n,
      };
      if (
        !equal(saved.result.position, expectedPosition) ||
        !equal(saved.result.stream, expectedStream) ||
        !equal(saved.expectedRevisions, sourceEvent.command.request.expectedRevisions) ||
        saved.result.portfolio.version !== sourceEvent.portfolioVersion ||
        saved.result.portfolio.mutationFence !== sourceEvent.mutationFence ||
        saved.intentHash !==
          marketFingerprint({
            operation: DECLARED_PURCHASE_OPERATION,
            intent: sourceEvent.command.request,
          })
      )
        fail('RECEIPT_AUDIT_UNAVAILABLE');
    }
    return freezeAnalysis(saved.result);
  }
  async function legacyEvidence(
    actor: Actor,
    portfolioId: string,
    positionId: string,
    session: ClientSession,
  ): Promise<LegacyEvidence> {
    const raw = await collection('Position').findOne(
      { ...p.scope(actor, portfolioId), positionId: oid(positionId) },
      { session },
    );
    if (!raw) fail('POSITION_HISTORY_UNAVAILABLE');
    if (
      [
        DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION,
        DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION,
      ].includes(raw.policyVersion)
    )
      fail('SEQUENCE_NOT_SUPPORTED');
    if (raw.policyVersion !== MANUAL_RECORDING_POLICY_VERSION) fail('RECORD_POLICY_UNSUPPORTED');
    const position =
      raw.status === 'CLOSED'
        ? declaredClosedPositionRecordSchema.parse(plain(raw))
        : declaredPositionRecordSchema.parse(plain(raw));
    const rows = await collection('Event')
      .find(
        {
          ...stockScope(actor, portfolioId, position.stockId),
          positionId: oid(positionId),
          operation: DECLARED_PURCHASE_OPERATION,
        },
        { session },
      )
      .sort({ positionRevision: 1 })
      .limit(DECLARED_PURCHASE_LIMIT + 1)
      .toArray();
    if (rows.length > DECLARED_PURCHASE_LIMIT) fail('HISTORY_CAPACITY_EXCEEDED');
    const events = rows.map((r) => declaredPurchaseEventSchema.parse(plain(r)));
    if (!events.length) fail('POSITION_HISTORY_UNAVAILABLE');
    const identity = events[0]!.identity,
      basis = events[0]!.basis;
    for (let i = 0; i < events.length; i++) {
      const e = events[i]!;
      if (!equal(e.identity, identity) || !equal(e.basis, basis) || e.positionRevision !== i + 1)
        fail('POSITION_HISTORY_UNAVAILABLE');
    }
    const commands = events.map((e) => e.command),
      purchases = { identity, basis, commands },
      folded = declaredPurchases.foldPurchases(purchases);
    if (position.status === 'OPEN') {
      const { originalEvidenceHash, ...projection } = position;
      if (!equal(folded.position, projection) || originalEvidenceHash !== marketFingerprint(events))
        fail('POSITION_HISTORY_UNAVAILABLE');
      return { position, events, identity, basis, commands, base: null, accounting: null };
    }
    const closes = await collection('Event')
      .find(
        {
          ...stockScope(actor, portfolioId, position.stockId),
          positionId: oid(positionId),
          operation: DECLARED_CLOSURE_OPERATION,
        },
        { session },
      )
      .limit(2)
      .toArray();
    if (closes.length !== 1) fail('POSITION_HISTORY_UNAVAILABLE');
    const closing = declaredClosureEventSchema.parse(plain(closes[0]));
    if (
      !equal(closing.identity, identity) ||
      !equal(closing.basis, basis) ||
      closing.basePurchaseEvidenceHash !== marketFingerprint(events)
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
    const closed = declaredClosures.closePosition({ purchases, command: closing.command });
    const { originalEvidenceHash, purchaseEvidenceHash, ...projection } = position;
    if (
      !equal(closed.position, projection) ||
      purchaseEvidenceHash !== marketFingerprint(events) ||
      originalEvidenceHash !== marketFingerprint({ purchases: events, closure: closing })
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
    await verifyExecutions(
      actor,
      portfolioId,
      positionId,
      position.stockId,
      identity,
      basis,
      [...events, closing],
      session,
    );
    const base = { purchases, command: closing.command };
    const accounting = await readDeclaredAccountingEvidence(p, actor, base, position, session);
    return { position, events, identity, basis, commands, base, accounting };
  }
  async function verifyExecutions(
    actor: Actor,
    portfolioId: string,
    positionId: string,
    stockId: string,
    identity: DeclaredEvent['identity'],
    basis: DeclaredEvent['basis'],
    expected: readonly (DeclaredEvent | DeclaredClosureEvent)[],
    session: ClientSession,
  ) {
    // Batch-check every execution and creation audit before presenting closed accounting status.
    const expectedIds = new Map(expected.map((e) => [e.command.tradeId, e]));
    const trades = await collection('Trade')
      .find(
        { ...stockScope(actor, portfolioId, stockId), positionId: oid(positionId) },
        { session },
      )
      .limit(258)
      .toArray();
    const audits = await collection('TradeAudit')
      .find(
        {
          ...stockScope(actor, portfolioId, stockId),
          positionId: oid(positionId),
          action: 'CREATED',
        },
        { session },
      )
      .limit(258)
      .toArray();
    if (trades.length !== expected.length || audits.length !== expected.length)
      fail('POSITION_HISTORY_UNAVAILABLE');
    const byAudit = new Map(
      audits.map((v) => {
        const a =
          (plain(v) as { after: { side: string } }).after.side === 'SELL'
            ? declaredSaleAuditSchema.parse(plain(v))
            : declaredTradeAuditSchema.parse(plain(v));
        return [a.auditEventId, a] as const;
      }),
    );
    const seen = new Set<string>();
    for (const row of trades) {
      const t = tradeRecord(row),
        e = expectedIds.get(t.tradeId),
        a = byAudit.get(t.latestAuditEventId);
      if (
        !e ||
        !a ||
        seen.has(t.tradeId) ||
        !equal(t.source, e.command.request.execution) ||
        !equal(t.basis, basis) ||
        !equal(t.stock, identity.stock) ||
        !equal(a.after, t) ||
        t.originalEvidenceHash !== marketFingerprint(t.source) ||
        (t.side === 'SELL') !== (e.operation === DECLARED_CLOSURE_OPERATION)
      )
        fail('POSITION_HISTORY_UNAVAILABLE');
      seen.add(t.tradeId);
    }
  }
  async function legacyLedger(
    actor: Actor,
    portfolioId: string,
    positionId: string,
    session: ClientSession,
    reader: LegacyEvidenceReader = legacyEvidence,
  ) {
    const v = await reader(actor, portfolioId, positionId, session);
    if (!v.base || !v.accounting) return { ...v, base: null, accounting: null };
    const accounting = await attachDeclaredAccountingControl(
      p,
      actor,
      v.accounting,
      v.position,
      session,
      reader,
    );
    return { ...v, accounting };
  }
  async function ledger(
    actor: Actor,
    portfolioId: string,
    positionId: string,
    session: ClientSession,
    reader: LegacyEvidenceReader = legacyEvidence,
  ) {
    const raw = await collection('Position').findOne(
      { ...p.scope(actor, portfolioId), positionId: oid(positionId) },
      { session, projection: { policyVersion: 1 } },
    );
    if (!raw) fail('POSITION_HISTORY_UNAVAILABLE');
    if (
      [
        DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION,
        DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION,
      ].includes(raw.policyVersion)
    )
      return readThirdSequenceLedger(p, actor, portfolioId, positionId, session, reader);
    return [
      DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION,
      DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION,
    ].includes(raw.policyVersion)
      ? readSuccessorLedger(p, actor, portfolioId, positionId, session, reader)
      : legacyLedger(actor, portfolioId, positionId, session, reader);
  }
  /** Owned read-batch only. No writes, cross-request cache, or reused authority/session. */
  function snapshotLedger(actor: Actor, session: ClientSession) {
    type Proof =
      | { kind: 'LEGACY'; value: LegacyEvidence }
      | { kind: 'SUCCESSOR'; value: SuccessorEvidence }
      | { kind: 'THIRD'; value: ThirdEvidence };
    const proofs = new Map<string, Proof>();
    function bind(a: Actor, s: ClientSession) {
      if (s !== session || a.ownerId !== actor.ownerId || a.familyId !== actor.familyId)
        fail('POSITION_HISTORY_UNAVAILABLE');
    }
    function retain(key: string, value: Proof) {
      // Four complete immutable proofs total, scoped to this owner and transaction only.
      if (proofs.size >= 4) proofs.delete(proofs.keys().next().value!);
      proofs.set(key, value);
    }
    const reader: LegacyEvidenceReader = async (a, portfolioId, positionId, s) => {
      bind(a, s);
      const key = `legacy:${portfolioId}:${positionId}`,
        cached = proofs.get(key);
      if (cached?.kind === 'LEGACY') return cached.value;
      const value = await legacyEvidence(a, portfolioId, positionId, s);
      retain(key, { kind: 'LEGACY', value });
      return value;
    };
    reader.successorEvidence = async (a, portfolioId, positionId, s, load) => {
      bind(a, s);
      const key = `successor:${portfolioId}:${positionId}`,
        cached = proofs.get(key);
      if (cached?.kind === 'SUCCESSOR') return cached.value;
      const value = await load();
      retain(key, { kind: 'SUCCESSOR', value });
      return value;
    };
    reader.thirdEvidence = async (a, portfolioId, positionId, s, load) => {
      bind(a, s);
      const key = `third:${portfolioId}:${positionId}`,
        cached = proofs.get(key);
      if (cached?.kind === 'THIRD') return cached.value;
      const value = await load();
      retain(key, { kind: 'THIRD', value });
      return value;
    };
    return (portfolioId: string, positionId: string) =>
      ledger(actor, portfolioId, positionId, session, reader);
  }
  async function openLedger(
    actor: Actor,
    portfolioId: string,
    positionId: string,
    session: ClientSession,
  ) {
    const v = await legacyLedger(actor, portfolioId, positionId, session);
    if (v.position.status !== 'OPEN') fail('POSITION_CLOSED');
    return { ...v, position: v.position };
  }
  async function parentForTrade(actor: Actor, tradeId: string, session: ClientSession) {
    const locator = await collection('Trade').findOne(
      { ...p.scope(actor), tradeId: oid(tradeId) },
      { session, projection: { portfolioId: 1 } },
    );
    if (!locator) fail('NOT_FOUND');
    const portfolioId = String(locator.portfolioId);
    await p.parent(actor, portfolioId, session);
    return portfolioId;
  }
  async function checkedTrade(
    actor: Actor,
    portfolioId: string,
    raw: unknown,
    session: ClientSession,
    ledgers?: Map<string, TradeLedgerProof>,
  ) {
    const trade = tradeRecord(raw);
    const eventRaw = await collection('Event').findOne(
      {
        ...p.scope(actor, portfolioId),
        'command.tradeId': oid(trade.tradeId),
        operation: trade.side === 'SELL' ? DECLARED_CLOSURE_OPERATION : DECLARED_PURCHASE_OPERATION,
      },
      { session },
    );
    const auditRaw = await collection('TradeAudit').findOne(
      {
        ...p.scope(actor, portfolioId),
        tradeId: oid(trade.tradeId),
        auditEventId: trade.latestAuditEventId,
      },
      { session },
    );
    if (!eventRaw || !auditRaw) fail('POSITION_HISTORY_UNAVAILABLE');
    const event = eventRecord(eventRaw),
      audit = auditRecord(auditRaw);
    if (
      !equal(event.command.request.execution, trade.source) ||
      !equal(audit.after, trade) ||
      trade.originalEvidenceHash !== marketFingerprint(trade.source)
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
    let proof = ledgers?.get(trade.positionId);
    if (!proof) {
      const loaded = await ledger(actor, portfolioId, trade.positionId, session);
      proof = {
        status: loaded.position.status,
        saleTradeId: loaded.position.status === 'CLOSED' ? loaded.position.saleTradeId : null,
        views: loaded.accounting?.views ?? [],
        accountingRevision: loaded.accounting?.assessment.accountingRevision ?? null,
        amended: !!loaded.accounting?.events.length,
      };
      ledgers?.set(trade.positionId, proof);
    }
    if (trade.side === 'SELL' && (proof.status !== 'CLOSED' || proof.saleTradeId !== trade.tradeId))
      fail('POSITION_HISTORY_UNAVAILABLE');
    if (proof.amended) {
      const view = proof.views.find((v) => v.tradeId === trade.tradeId);
      if (!view) fail('POSITION_HISTORY_UNAVAILABLE');
      return { ...trade, ...view, accountingRevision: proof.accountingRevision! };
    }
    return trade;
  }

  return {
    declared,
    closures,
    oid,
    collection,
    stockScope,
    receipt,
    ledger,
    legacyEvidence,
    snapshotLedger,
    openLedger,
    verifyExecutions,
    parentForTrade,
    checkedTrade,
    auditRecord,
  };
}
export type DeclaredContext = ReturnType<typeof createDeclaredContext>;
