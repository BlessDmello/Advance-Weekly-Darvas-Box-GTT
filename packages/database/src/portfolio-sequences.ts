import {
  readAdvancementProof as savedAdvance,
  readSuccessorLedger,
} from './portfolio-successor-proof.js';
import { randomUUID } from 'node:crypto';
import type { ClientSession } from 'mongoose';
import { z } from 'zod';
import {
  declaredSequences,
  declaredSuccessorSequences,
  declaredPurchases,
} from '@darvas/strategy-core';
import {
  DECLARED_SEQUENCE_OPERATION,
  DECLARED_SEQUENCE_POLICY_VERSION,
  DECLARED_SUCCESSOR_SEQUENCE_POLICY_VERSION,
  declaredSequenceCommandRequestSchema,
  declaredSuccessorSequenceEventSchema,
  declaredSuccessorSequenceReceiptSchema,
  declaredSequenceEventSchema,
  declaredSequenceReceiptSchema,
  allocationTargetRecordSchema,
  triggerStateRecordSchema,
  marketObjectIdSchema,
  marketReferencePolicySchema,
  stockRecordSchema,
  PORTFOLIO_REVISION_LIMIT,
  DARVAS_LIFECYCLE_POLICY_VERSION,
  freezeAnalysis,
} from '@darvas/contracts';
import type {
  DeclaredCapitalOutcome,
  MarketReferencePolicy,
  declaredClosedPositionRecordSchema,
} from '@darvas/contracts';
import type {
  LegacyEvidenceReader,
  Actor,
  Ports,
  DeclaredContext,
} from './portfolio-declared-context.js';
import {
  createDeclaredSequenceModels,
  createDeclaredSuccessorSequenceModels,
} from './portfolio-record-schemas.js';
import { PortfolioError } from './portfolio-repository.js';
import { recordInput, validationValue } from './models/market-options.js';
import { marketFingerprint, stockReferenceFingerprint } from './market-content.js';
import { createMarketModels } from './market-models.js';
import { marketTransaction, transactionLabel } from './market-transaction.js';

function fail(code: string): never {
  throw new PortfolioError(code);
}
const equal = (a: unknown, b: unknown) => marketFingerprint(a) === marketFingerprint(b);
const next = (v: number) => (v < PORTFOLIO_REVISION_LIMIT ? v + 1 : fail('REVISION_CAPACITY'));
const intent = (portfolioId: string, stockId: string, request: unknown) =>
  marketFingerprint({
    operation: DECLARED_SEQUENCE_OPERATION,
    intent: { portfolioId, stockId, request },
  });
type Control = ReturnType<typeof allocationTargetRecordSchema.parse>;

/** An old position need not remain current; every successor control must have an immutable proof. */
export async function verifyDeclaredSequenceControl(
  p: Ports,
  actor: Actor,
  o: DeclaredCapitalOutcome,
  control: Control,
  session: ClientSession,
  reader: LegacyEvidenceReader,
  position: ReturnType<typeof declaredClosedPositionRecordSchema.parse>,
) {
  const advanced = await savedAdvance(p, actor, o, session);
  if (!advanced) {
    if (
      control.capitalPhase !== 'CAPITAL_OUTCOME_APPLIED' ||
      control.sequenceNo !== 1 ||
      control.currentPositionId !== o.positionId ||
      control.currentTargetPaise !== o.newTargetPaise ||
      control.initialTargetPaise !== o.initialTargetPaise ||
      control.streamRevision !== o.appliedRevisions.streamRevision ||
      control.allocationRevision !== o.appliedRevisions.allocationRevision ||
      control.financialCommandRevision !== o.appliedRevisions.financialCommandRevision
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
    return;
  }
  const r = advanced.result.transition.appliedRevisions;
  const expected = {
    ...advanced.source,
    capitalPhase: 'NEXT_SEQUENCE_AVAILABLE',
    sequenceNo: 2,
    currentPositionId: null,
    streamRevision: r.streamRevision,
    allocationRevision: r.allocationRevision,
    financialCommandRevision: r.financialCommandRevision,
  };
  if (equal(control, expected)) return;
  if (
    control.sequenceNo === 2 &&
    [
      'SEQUENCE_OPEN',
      'CLOSED_AWAITING_CHARGES',
      'READY_TO_FINALIZE',
      'CAPITAL_OUTCOME_APPLIED',
    ].includes(control.capitalPhase) &&
    control.currentPositionId
  ) {
    await readSuccessorLedger(p, actor, o.portfolioId, control.currentPositionId, session, reader, {
      position,
      outcome: o,
      advance: advanced,
    });
    return;
  }
  if (
    control.sequenceNo === 3 &&
    ((control.capitalPhase === 'NEXT_SEQUENCE_AVAILABLE' && control.currentPositionId === null) ||
      (['SEQUENCE_OPEN', 'CLOSED_AWAITING_CHARGES', 'READY_TO_FINALIZE'].includes(
        control.capitalPhase,
      ) &&
        control.currentPositionId !== null))
  ) {
    const rows = await p.models.Position.collection
      .find(
        {
          ...p.scope(actor, o.portfolioId),
          stockId: new p.connection.base.Types.ObjectId(o.stockId),
          sequenceNo: 2,
        },
        { session, projection: { positionId: 1 } },
      )
      .limit(2)
      .toArray();
    if (rows.length !== 1) fail('POSITION_HISTORY_UNAVAILABLE');
    const successor = await readSuccessorLedger(
      p,
      actor,
      o.portfolioId,
      String(rows[0]!.positionId),
      session,
      reader,
      { position, outcome: o, advance: advanced },
    );
    if (!successor.advanced) fail('POSITION_HISTORY_UNAVAILABLE');
    return;
  }
  fail('POSITION_HISTORY_UNAVAILABLE');
}

function sequencePolicy(sequence: 1 | 2) {
  return sequence === 2
    ? {
        version: DECLARED_SUCCESSOR_SEQUENCE_POLICY_VERSION,
        event: declaredSuccessorSequenceEventSchema,
        receipt: declaredSuccessorSequenceReceiptSchema,
        calculate: declaredSuccessorSequences.advanceSequence,
        models: createDeclaredSuccessorSequenceModels,
      }
    : {
        version: DECLARED_SEQUENCE_POLICY_VERSION,
        event: declaredSequenceEventSchema,
        receipt: declaredSequenceReceiptSchema,
        calculate: declaredSequences.advanceSequence,
        models: createDeclaredSequenceModels,
      };
}
export function sequenceOperations(p: Ports, c: DeclaredContext) {
  async function receipt(
    actor: Actor,
    pid: string,
    stockId: string,
    keyHash: string,
    intentHash: string,
    session: ClientSession,
  ) {
    const raw = await p.models.Receipt.collection.findOne(
      { ...p.scope(actor, pid), keyHash },
      { session },
    );
    if (!raw) return null;
    if (raw.operation !== DECLARED_SEQUENCE_OPERATION || raw.intentHash !== intentHash)
      fail('IDEMPOTENCY_CONFLICT');
    const adapter = sequencePolicy(
      raw.policyVersion === DECLARED_SUCCESSOR_SEQUENCE_POLICY_VERSION ? 2 : 1,
    );
    const r = adapter.receipt.parse(validationValue(raw));
    if (r.stockId !== stockId) fail('IDEMPOTENCY_CONFLICT');
    const ledger = await c.ledger(actor, pid, r.positionId, session);
    const outcome = ledger.accounting?.appliedOutcome;
    if (!outcome) fail('RECEIPT_AUDIT_UNAVAILABLE');
    const successor = r.policyVersion === DECLARED_SUCCESSOR_SEQUENCE_POLICY_VERSION;
    if (outcome.sequenceNo !== (successor ? 2 : 1)) fail('RECEIPT_AUDIT_UNAVAILABLE');
    const event =
      outcome.sequenceNo === 2
        ? 'advanced' in ledger
          ? ledger.advanced
          : null
        : await savedAdvance(p, actor, outcome, session);
    if (
      !event ||
      event.keyHash !== keyHash ||
      event.intentHash !== intentHash ||
      !equal(event.result, r.result)
    )
      fail('RECEIPT_AUDIT_UNAVAILABLE');
    return freezeAnalysis(r.result);
  }
  return {
    async advanceSequence(
      token: string,
      rawPid: unknown,
      rawStock: unknown,
      rawKey: unknown,
      rawRequest: unknown,
      rawPolicy: MarketReferencePolicy,
    ) {
      const pid = marketObjectIdSchema.parse(rawPid),
        stockId = marketObjectIdSchema.parse(rawStock),
        key = z.uuid().parse(rawKey).toLowerCase(),
        request = declaredSequenceCommandRequestSchema.parse(rawRequest),
        policy = marketReferencePolicySchema.parse(rawPolicy),
        keyHash = marketFingerprint({ key }),
        intentHash = intent(pid, stockId, request),
        eventId = randomUUID(),
        at = p.clock();
      await p.ready();
      try {
        return await marketTransaction(p.connection, async (session) => {
          const actor = await p.actorFor(token, session),
            parent = await p.parent(actor, pid, session);
          const old = await receipt(actor, pid, stockId, keyHash, intentHash, session);
          if (old) return old;
          if (parent.status !== 'ACTIVE') fail('PORTFOLIO_NOT_ACTIVE');
          const where = { ...p.scope(actor, pid), stockId: c.oid(stockId) };
          const doc = await p.models.Allocation.findOne(where).session(session);
          if (!doc) fail('NOT_FOUND');
          const source = allocationTargetRecordSchema.parse(recordInput(doc));
          if (await p.models.Reconciliation.exists({ ...where, active: true }).session(session))
            fail('RECONCILIATION_REQUIRED');
          const locator = await c
            .collection('Position')
            .findOne(
              { ...where, positionId: c.oid(request.priorPositionId) },
              { session, projection: { _id: 1 } },
            );
          if (!locator) fail('NOT_FOUND');
          const ledger = await c.ledger(actor, pid, request.priorPositionId, session);
          if (!ledger.accounting?.appliedOutcome) fail('OUTCOME_NOT_APPLIED');
          if (
            source.sequenceNo > 2 ||
            source.capitalPhase === 'NEXT_SEQUENCE_AVAILABLE' ||
            (source.sequenceNo === 2 && request.expectedSequenceNo === 1)
          )
            fail('SEQUENCE_ALREADY_ADVANCED');
          const o = ledger.accounting.appliedOutcome;
          if (o.sequenceNo !== request.expectedSequenceNo || source.sequenceNo !== o.sequenceNo)
            fail('SEQUENCE_NOT_SUPPORTED');
          const adapter = sequencePolicy(o.sequenceNo),
            models = adapter.models(p.connection);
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
            request.expectedAccountingRevision !== o.sourceAccounting.accountingRevision
          )
            throw new PortfolioError('VERSION_CONFLICT', {
              ...versions,
              accountingRevision: o.sourceAccounting.accountingRevision,
            });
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
            o.stockReferenceVersion !== stockReferenceFingerprint(stock.data) ||
            !equal(o.stock, {
              stockId,
              exchange: stock.data.exchange,
              symbol: stock.data.symbol,
              series: stock.data.series,
            })
          )
            fail('REFERENCE_REVIEW_REQUIRED');
          const triggerDoc = await p.models.Trigger.findOne({
            ...where,
            ruleVersion: DARVAS_LIFECYCLE_POLICY_VERSION,
          }).session(session);
          if (!triggerDoc) fail('PORTFOLIO_STORAGE_UNAVAILABLE');
          const preservedTrigger = triggerStateRecordSchema.parse(recordInput(triggerDoc));
          const result = adapter.calculate({
            source,
            outcome: o,
            request,
            eventId,
            recordedAt: at.toISOString(),
          });
          const r = result.transition.appliedRevisions;
          const binding = {
            ...actor,
            portfolioId: pid,
            stockId,
            positionId: o.positionId,
            outcomeId: o.outcomeId,
            policyVersion: adapter.version,
            operation: DECLARED_SEQUENCE_OPERATION,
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
              ...where,
              streamRevision: source.streamRevision,
              financialCommandRevision: source.financialCommandRevision,
              allocationRevision: source.allocationRevision,
            },
            {
              ...source,
              capitalPhase: 'NEXT_SEQUENCE_AVAILABLE',
              sequenceNo: result.transition.toSequenceNo,
              currentPositionId: null,
              streamRevision: r.streamRevision,
              financialCommandRevision: r.financialCommandRevision,
              allocationRevision: r.allocationRevision,
            },
            session,
            at,
          );
          await p.insert(
            models.Event,
            adapter.event.parse({
              ...binding,
              actorId: actor.ownerId,
              eventId,
              streamRevision: r.streamRevision,
              financialCommandRevision: r.financialCommandRevision,
              source,
              preservedTrigger,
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
              auditEventId: eventId,
              committedAt: at.toISOString(),
              result,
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
              return receipt(actor, pid, stockId, keyHash, intentHash, session);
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
  };
}
