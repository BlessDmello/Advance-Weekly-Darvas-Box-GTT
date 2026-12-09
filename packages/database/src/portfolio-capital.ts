import { savedSuccessorOutcome } from './portfolio-successor-capital.js';
import { randomUUID } from 'node:crypto';
import type { ClientSession } from 'mongoose';
import { z } from 'zod';
import {
  declaredCapital,
  declaredSuccessorCapital,
  declaredPurchases,
} from '@darvas/strategy-core';
import {
  DECLARED_CAPITAL_OPERATION,
  DECLARED_SUCCESSOR_CAPITAL_POLICY_VERSION,
  declaredSuccessorCapitalRecordSchema,
  declaredSuccessorCapitalEventSchema,
  declaredSuccessorCapitalReceiptSchema,
  declaredSuccessorCapitalResultSchema,
  declaredCapitalRequestSchema,
  declaredCapitalRecordSchema,
  declaredCapitalEventSchema,
  declaredCapitalReceiptSchema,
  declaredCapitalResultSchema,
  allocationTargetRecordSchema,
  portfolioEventRecordSchema,
  portfolioCommandReceiptRecordSchema,
  marketReferencePolicySchema,
  stockRecordSchema,
  marketObjectIdSchema,
  PORTFOLIO_REVISION_LIMIT,
  freezeAnalysis,
} from '@darvas/contracts';
import type {
  DeclaredCapitalOutcome,
  MarketReferencePolicy,
  DeclaredChargeEvent,
  DeclaredChargeView,
  DeclaredAccountingAssessment,
} from '@darvas/contracts';
import type {
  declaredCloseInputSchema,
  declaredClosedPositionRecordSchema,
} from '@darvas/contracts';
import type { Actor, Ports, DeclaredContext } from './portfolio-declared-context.js';
import {
  createDeclaredCapitalModels,
  createDeclaredSuccessorCapitalModels,
} from './portfolio-record-schemas.js';
import { recordInput, validationValue } from './models/market-options.js';
import { marketFingerprint, stockReferenceFingerprint } from './market-content.js';
import { createMarketModels } from './market-models.js';
import { PortfolioError } from './portfolio-repository.js';
import { marketTransaction, transactionLabel } from './market-transaction.js';

function fail(code: string): never {
  throw new PortfolioError(code);
}
const equal = (a: unknown, b: unknown) => marketFingerprint(a) === marketFingerprint(b);
const next = (v: number) => (v < PORTFOLIO_REVISION_LIMIT ? v + 1 : fail('REVISION_CAPACITY'));
type History = {
  assessment: DeclaredAccountingAssessment;
  events: DeclaredChargeEvent[];
  views: readonly DeclaredChargeView[];
  financialCommandRevision: number;
};
type Base = z.infer<typeof declaredCloseInputSchema>;
type Position = z.infer<typeof declaredClosedPositionRecordSchema>;
type Control = ReturnType<typeof allocationTargetRecordSchema.parse>;
const oid = (p: Ports, id: string) => new p.connection.base.Types.ObjectId(id);

/** Authenticate the retained allocation origin; a mutable control amount is not financial proof. */
async function verifyInitialization(
  p: Ports,
  actor: Actor,
  source: Control,
  session: ClientSession,
) {
  const where = { ...p.scope(actor, source.portfolioId), stockId: oid(p, source.stockId) };
  const raw = await p.models.Event.collection
    .find({ ...where, operation: 'INITIALIZE_ALLOCATION' }, { session })
    .limit(2)
    .toArray();
  if (raw.length !== 1) fail('ALLOCATION_HISTORY_UNAVAILABLE');
  const e = portfolioEventRecordSchema.parse(validationValue(raw[0]));
  const saved = await p.models.Receipt.collection.findOne(
    { ...where, keyHash: e.keyHash },
    { session },
  );
  if (!saved) fail('ALLOCATION_HISTORY_UNAVAILABLE');
  const r = portfolioCommandReceiptRecordSchema.parse(validationValue(saved)),
    initial = r.result.stream;
  if (
    r.operation !== 'INITIALIZE_ALLOCATION' ||
    r.auditEventId !== e.eventId ||
    r.intentHash !== e.intentHash ||
    r.result.eventId !== e.eventId ||
    e.actorId !== actor.ownerId ||
    !initial ||
    initial.stockId !== source.stockId ||
    initial.initialTargetPaise !== source.initialTargetPaise ||
    initial.currentTargetPaise !== source.initialTargetPaise ||
    initial.allocationRevision !== 1 ||
    initial.financialCommandRevision !== 0 ||
    initial.currentPositionId !== null ||
    initial.sequenceNo !== 0 ||
    initial.capitalPhase !== 'ALLOCATION_INITIALIZED' ||
    e.streamRevision !== initial.streamRevision ||
    e.financialCommandRevision !== 0 ||
    e.portfolioVersion !== r.result.portfolio.version
  )
    fail('ALLOCATION_HISTORY_UNAVAILABLE');
  if (
    e.intentHash !==
    marketFingerprint({
      operation: 'INITIALIZE_ALLOCATION',
      intent: {
        portfolioId: source.portfolioId,
        stockId: source.stockId,
        expectedPortfolioVersion: r.expectedRevisions.portfolioVersion,
        initialTargetPaise: source.initialTargetPaise,
        reason: e.reason,
        expectedStreamRevision: r.expectedRevisions.streamRevision,
        expectedFinancialCommandRevision: r.expectedRevisions.financialCommandRevision,
      },
    })
  )
    fail('ALLOCATION_HISTORY_UNAVAILABLE');
}

async function savedOutcome(
  p: Ports,
  actor: Actor,
  portfolioId: string,
  positionId: string,
  session: ClientSession,
) {
  const raw = await p.models.CapitalLedger.collection.findOne(
    { ...p.scope(actor, portfolioId), closedPositionId: oid(p, positionId) },
    { session },
  );
  if (!raw) return null;
  // Legacy/foreign evidence can never silently become a declared applied result.
  const parsed = declaredCapitalRecordSchema.safeParse(validationValue(raw));
  if (!parsed.success) fail('RECONCILIATION_REQUIRED');
  if (String(raw._id) !== parsed.data.outcomeId) fail('POSITION_HISTORY_UNAVAILABLE');
  return parsed.data;
}

/** Read-only verification. It does not grant permission to amend an applied history. */
export async function verifyAppliedCapitalProof(
  p: Ports,
  actor: Actor,
  base: Base,
  position: Position,
  history: History,
  session: ClientSession,
): Promise<DeclaredCapitalOutcome | null> {
  const saved = await savedOutcome(p, actor, position.portfolioId, position.positionId, session);
  if (!saved) return null;
  const o = saved.outcome;
  const eRaw = await p.models.Event.collection.findOne(
    {
      ...p.scope(actor, position.portfolioId),
      eventId: saved.eventId,
      operation: DECLARED_CAPITAL_OPERATION,
      keyHash: saved.keyHash,
      intentHash: saved.intentHash,
    },
    { session },
  );
  const rRaw = await p.models.Receipt.collection.findOne(
    { ...p.scope(actor, position.portfolioId), keyHash: saved.keyHash },
    { session },
  );
  if (!eRaw || !rRaw) fail('POSITION_HISTORY_UNAVAILABLE');
  const event = declaredCapitalEventSchema.parse(validationValue(eRaw)),
    receipt = declaredCapitalReceiptSchema.parse(validationValue(rRaw));
  const intentHash = marketFingerprint({
    operation: DECLARED_CAPITAL_OPERATION,
    intent: {
      portfolioId: position.portfolioId,
      positionId: position.positionId,
      request: event.request,
    },
  });
  if (
    saved.actorId !== actor.ownerId ||
    event.stockId !== position.stockId ||
    receipt.stockId !== position.stockId ||
    event.positionId !== position.positionId ||
    receipt.positionId !== position.positionId ||
    saved.intentHash !== intentHash ||
    receipt.intentHash !== intentHash ||
    receipt.auditEventId !== event.eventId ||
    !equal(event.result, receipt.result) ||
    !equal(o, event.result.outcome) ||
    o.originalEvidenceHash !== position.originalEvidenceHash ||
    !equal(o.sourceAccounting, history.assessment) ||
    !equal(o.chargeBindings, history.views) ||
    o.sourceRevisions.financialCommandRevision !== history.financialCommandRevision
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  const source = allocationTargetRecordSchema.parse({
    ownerId: position.ownerId,
    familyId: position.familyId,
    portfolioId: position.portfolioId,
    stockId: position.stockId,
    capitalPhase: 'READY_TO_FINALIZE',
    sequenceNo: o.sequenceNo,
    currentPositionId: o.positionId,
    currentTargetPaise: o.previousTargetPaise,
    initialTargetPaise: o.initialTargetPaise,
    ...{
      allocationRevision: o.sourceRevisions.allocationRevision,
      streamRevision: o.sourceRevisions.streamRevision,
      financialCommandRevision: o.sourceRevisions.financialCommandRevision,
    },
  });
  await verifyInitialization(p, actor, source, session);
  const calculated = declaredCapital.calculateOutcome({
    history: { base, amendments: history.events.map((e) => e.command) },
    source,
    originalEvidenceHash: position.originalEvidenceHash,
    outcomeId: o.outcomeId,
    recordedAt: o.appliedAt,
    request: event.request,
  });
  if (!equal(calculated, o)) fail('POSITION_HISTORY_UNAVAILABLE');
  return o;
}

function capitalPolicy(sequenceNo: 1 | 2) {
  return sequenceNo === 2
    ? {
        record: declaredSuccessorCapitalRecordSchema,
        event: declaredSuccessorCapitalEventSchema,
        receipt: declaredSuccessorCapitalReceiptSchema,
        result: declaredSuccessorCapitalResultSchema,
        calculate: declaredSuccessorCapital.calculateOutcome,
        models: createDeclaredSuccessorCapitalModels,
      }
    : {
        record: declaredCapitalRecordSchema,
        event: declaredCapitalEventSchema,
        receipt: declaredCapitalReceiptSchema,
        result: declaredCapitalResultSchema,
        calculate: declaredCapital.calculateOutcome,
        models: createDeclaredCapitalModels,
      };
}
export function capitalOperations(p: Ports, c: DeclaredContext) {
  const where = (actor: Actor, pid: string, stockId: string) => ({
    ...p.scope(actor, pid),
    stockId: c.oid(stockId),
  });
  async function receipt(
    actor: Actor,
    pid: string,
    positionId: string,
    keyHash: string,
    intentHash: string,
    session: ClientSession,
  ) {
    const raw = await p.models.Receipt.collection.findOne(
      { ...p.scope(actor, pid), keyHash },
      { session },
    );
    if (!raw) return null;
    if (raw.intentHash !== intentHash || raw.operation !== DECLARED_CAPITAL_OPERATION)
      fail('IDEMPOTENCY_CONFLICT');
    const adapter = capitalPolicy(
      raw.policyVersion === DECLARED_SUCCESSOR_CAPITAL_POLICY_VERSION ? 2 : 1,
    );
    const r = adapter.receipt.parse(validationValue(raw));
    if (r.positionId !== positionId) fail('IDEMPOTENCY_CONFLICT');
    const eventRaw = await p.models.Event.collection.findOne(
      { ...p.scope(actor, pid), eventId: r.auditEventId, keyHash, intentHash },
      { session },
    );
    const record =
      r.policyVersion === DECLARED_SUCCESSOR_CAPITAL_POLICY_VERSION
        ? await savedSuccessorOutcome(p, actor, pid, positionId, session)
        : await savedOutcome(p, actor, pid, positionId, session);
    if (!eventRaw || !record) fail('RECEIPT_AUDIT_UNAVAILABLE');
    const event = adapter.event.parse(validationValue(eventRaw));
    if (
      !equal(event.result, r.result) ||
      !equal(record.outcome, r.result.outcome) ||
      record.eventId !== event.eventId ||
      record.keyHash !== keyHash ||
      record.intentHash !== intentHash ||
      event.intentHash !==
        marketFingerprint({
          operation: DECLARED_CAPITAL_OPERATION,
          intent: { portfolioId: pid, positionId, request: event.request },
        })
    )
      fail('RECEIPT_AUDIT_UNAVAILABLE');
    if (r.policyVersion === DECLARED_SUCCESSOR_CAPITAL_POLICY_VERSION) {
      const ledger = await c.ledger(actor, pid, positionId, session);
      if (!equal(ledger.accounting?.appliedOutcome, r.result.outcome))
        fail('RECEIPT_AUDIT_UNAVAILABLE');
    }
    return freezeAnalysis(r.result);
  }
  return {
    async applyCapitalOutcome(
      token: string,
      rawPid: unknown,
      rawPosition: unknown,
      rawKey: unknown,
      rawInput: unknown,
      rawPolicy: MarketReferencePolicy,
    ) {
      const pid = marketObjectIdSchema.parse(rawPid),
        positionId = marketObjectIdSchema.parse(rawPosition),
        key = z.uuid().parse(rawKey).toLowerCase(),
        request = declaredCapitalRequestSchema.parse(rawInput),
        policy = marketReferencePolicySchema.parse(rawPolicy);
      const keyHash = marketFingerprint({ key }),
        intentHash = marketFingerprint({
          operation: DECLARED_CAPITAL_OPERATION,
          intent: { portfolioId: pid, positionId, request },
        });
      const eventId = randomUUID(),
        outcomeId = new p.connection.base.Types.ObjectId().toHexString(),
        at = p.clock();
      await p.ready();
      try {
        return await marketTransaction(p.connection, async (session) => {
          const actor = await p.actorFor(token, session),
            parent = await p.parent(actor, pid, session);
          const old = await receipt(actor, pid, positionId, keyHash, intentHash, session);
          if (old) return old;
          if (parent.status !== 'ACTIVE') fail('PORTFOLIO_NOT_ACTIVE');
          const locator = await c
            .collection('Position')
            .findOne(
              { ...p.scope(actor, pid), positionId: c.oid(positionId) },
              { session, projection: { stockId: 1, sequenceNo: 1 } },
            );
          if (!locator) fail('NOT_FOUND');
          const stockId = String(locator.stockId),
            scope = where(actor, pid, stockId);
          if (
            await p.models.CapitalLedger.collection.findOne(
              { ...scope, closedPositionId: c.oid(positionId) },
              { session },
            )
          ) {
            const existing = await c.ledger(actor, pid, positionId, session);
            if (!existing.accounting?.appliedOutcome) fail('RECONCILIATION_REQUIRED');
            fail('SEQUENCE_ALREADY_APPLIED');
          }
          if (await p.models.Reconciliation.exists({ ...scope, active: true }).session(session))
            fail('RECONCILIATION_REQUIRED');
          const ledger = await c.ledger(actor, pid, positionId, session);
          if (!ledger.base || !ledger.accounting || ledger.position.status !== 'CLOSED')
            fail('POSITION_NOT_CLOSED');
          if (ledger.position.sequenceNo === 3) fail('SEQUENCE_NOT_SUPPORTED');
          const history = ledger.accounting,
            source = history.control;
          const versions = {
            portfolioVersion: parent.version,
            streamRevision: source.streamRevision,
            financialCommandRevision: source.financialCommandRevision,
            allocationRevision: source.allocationRevision,
            positionRevision: ledger.position.positionRevision,
            targetRevision: ledger.position.targetRevision,
          };
          if (
            !equal(versions, request.expectedRevisions) ||
            request.expectedAccountingRevision !== history.assessment.accountingRevision
          )
            throw new PortfolioError('VERSION_CONFLICT', {
              ...versions,
              accountingRevision: history.assessment.accountingRevision,
            });
          await verifyInitialization(p, actor, source, session);
          const stockDoc = await createMarketModels(p.connection)
            .Stock.findById(stockId)
            .session(session);
          const stock = stockDoc && stockRecordSchema.safeParse(recordInput(stockDoc));
          if (
            !stock ||
            !stock.success ||
            stock.data.status !== 'ACTIVE' ||
            !policy.stocks.some(
              (v) =>
                v.stockId === stockId && v.fingerprint === stockReferenceFingerprint(stock.data),
            )
          )
            fail('STOCK_REFERENCE_UNAVAILABLE');
          if (
            ledger.basis.stockReferenceVersion !== stockReferenceFingerprint(stock.data) ||
            !equal(ledger.identity.stock, {
              stockId,
              exchange: stock.data.exchange,
              symbol: stock.data.symbol,
              series: stock.data.series,
            })
          )
            fail('REFERENCE_REVIEW_REQUIRED');
          const adapter = capitalPolicy(ledger.position.sequenceNo),
            models = adapter.models(p.connection);
          const outcome = adapter.calculate({
            history: { base: ledger.base, amendments: history.events.map((e) => e.command) },
            source,
            originalEvidenceHash: ledger.position.originalEvidenceHash,
            ...(ledger.position.sequenceNo === 2 ? { originHash: ledger.position.originHash } : {}),
            outcomeId,
            recordedAt: at.toISOString(),
            request,
          });
          const result = adapter.result.parse({
            operation: DECLARED_CAPITAL_OPERATION,
            eventId,
            outcome,
            revisions: outcome.appliedRevisions,
          });
          const binding = {
            ...actor,
            portfolioId: pid,
            stockId,
            positionId,
            policyVersion: outcome.policyVersion,
            keyHash,
            intentHash,
          };
          await p.replace(
            p.models.Portfolio,
            {
              ...p.scope(actor, pid),
              version: parent.version,
              mutationFence: parent.mutationFence,
            },
            { ...parent, mutationFence: next(parent.mutationFence) },
            session,
            at,
          );
          await p.replace(
            p.models.Allocation,
            {
              ...scope,
              streamRevision: source.streamRevision,
              financialCommandRevision: source.financialCommandRevision,
              allocationRevision: source.allocationRevision,
            },
            {
              ...source,
              capitalPhase: 'CAPITAL_OUTCOME_APPLIED',
              currentTargetPaise: outcome.newTargetPaise,
              allocationRevision: result.revisions.allocationRevision,
              streamRevision: result.revisions.streamRevision,
              financialCommandRevision: result.revisions.financialCommandRevision,
            },
            session,
            at,
          );
          await p.insert(
            models.CapitalLedger,
            adapter.record.parse({
              ...binding,
              actorId: actor.ownerId,
              closedPositionId: positionId,
              outcomeId,
              eventId,
              outcome,
            }),
            session,
            outcomeId,
            at,
          );
          await p.insert(
            models.Event,
            adapter.event.parse({
              ...binding,
              operation: DECLARED_CAPITAL_OPERATION,
              eventId,
              actorId: actor.ownerId,
              streamRevision: result.revisions.streamRevision,
              financialCommandRevision: result.revisions.financialCommandRevision,
              request,
              result,
            }),
            session,
            undefined,
            at,
          );
          await p.insert(
            models.Receipt,
            adapter.receipt.parse({
              ...binding,
              operation: DECLARED_CAPITAL_OPERATION,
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
              await p.parent(actor, pid, session);
              return receipt(actor, pid, positionId, keyHash, intentHash, session);
            });
            if (found) return found;
          } catch (recovery) {
            if (
              recovery instanceof PortfolioError &&
              ['UNAUTHORIZED', 'NOT_FOUND', 'IDEMPOTENCY_CONFLICT'].includes(recovery.code)
            )
              throw recovery;
          }
          fail(uncertain ? 'COMMAND_OUTCOME_UNCERTAIN' : 'IDEMPOTENCY_CONFLICT');
        }
        if (error instanceof PortfolioError) throw error;
        if (error instanceof declaredPurchases.DeclaredPurchaseError)
          throw new PortfolioError(error.code);
        fail('PORTFOLIO_STORAGE_UNAVAILABLE');
      }
    },
    async capitalOutcome(token: string, rawPid: unknown, rawPosition: unknown) {
      const pid = marketObjectIdSchema.parse(rawPid),
        positionId = marketObjectIdSchema.parse(rawPosition);
      return p.read(token, async (actor, session) => {
        await p.parent(actor, pid, session);
        const locator = await c
          .collection('Position')
          .findOne(
            { ...p.scope(actor, pid), positionId: c.oid(positionId) },
            { session, projection: { _id: 1 } },
          );
        if (!locator) fail('NOT_FOUND');
        const ledger = await c.ledger(actor, pid, positionId, session);
        if (!ledger.accounting?.appliedOutcome) fail('NOT_FOUND');
        const outcome = ledger.accounting.appliedOutcome;
        return freezeAnalysis({ outcome, revisions: outcome.appliedRevisions });
      });
    },
  };
}
