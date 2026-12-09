import { DECLARED_THIRD_SEQUENCE_ACCOUNTING_POLICY_VERSION } from '@darvas/contracts';
import { readChargeHistory, chargePolicy } from './portfolio-charge-history.js';
import { randomUUID } from 'node:crypto';
import type { ClientSession } from 'mongoose';
import { z } from 'zod';
import { declaredPurchases } from '@darvas/strategy-core';
import {
  DECLARED_CHARGE_OPERATION,
  DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION,
  DECLARED_AMENDMENT_LIMIT,
  declaredChargeRequestSchema,
  declaredChargeEventSchema,
  allocationTargetRecordSchema,
  marketObjectIdSchema,
  accountingPageSchema,
  PORTFOLIO_REVISION_LIMIT,
  freezeAnalysis,
} from '@darvas/contracts';
import type { z as Zod } from 'zod';
import type {
  declaredCloseInputSchema,
  declaredClosedPositionRecordSchema,
} from '@darvas/contracts';
type DeclaredCloseInput = Zod.infer<typeof declaredCloseInputSchema>;
type DeclaredClosedPositionRecord = Zod.infer<typeof declaredClosedPositionRecordSchema>;
import type { Actor, Ports, DeclaredContext } from './portfolio-declared-context.js';
import { validationValue, recordInput } from './models/market-options.js';
import { marketFingerprint } from './market-content.js';
import { marketTransaction, transactionLabel } from './market-transaction.js';
import { PortfolioError } from './portfolio-repository.js';
import { verifyAppliedCapitalProof } from './portfolio-capital.js';
import { verifyDeclaredSequenceControl } from './portfolio-sequences.js';
import type { LegacyEvidenceReader } from './portfolio-declared-context.js';
function fail(code: string): never {
  throw new PortfolioError(code);
}
const equal = (a: unknown, b: unknown) => marketFingerprint(a) === marketFingerprint(b);
const next = (v: number) => (v < PORTFOLIO_REVISION_LIMIT ? v + 1 : fail('REVISION_CAPACITY'));
const afterVersions = (
  r: ReturnType<typeof declaredChargeRequestSchema.parse>['expectedRevisions'],
) => ({
  ...r,
  streamRevision: next(r.streamRevision),
  financialCommandRevision: next(r.financialCommandRevision),
  allocationRevision: next(r.allocationRevision),
});
/** Validate every compact command, audit and assessment. Original executions remain immutable. */
export async function readDeclaredAccountingEvidence(
  p: Ports,
  actor: Actor,
  base: DeclaredCloseInput,
  position: DeclaredClosedPositionRecord,
  session: ClientSession,
) {
  const history = await readChargeHistory(p, actor, base, position, session);
  const events = history.events.map((e) => declaredChargeEventSchema.parse(e));
  const appliedOutcome = await verifyAppliedCapitalProof(
    p,
    actor,
    base,
    position,
    { ...history, events },
    session,
  );
  return { ...history, events, appliedOutcome };
}
/** Attaches live control only after immutable history is validated; no predecessor recursion. */
export async function attachDeclaredAccountingControl(
  p: Ports,
  actor: Actor,
  history: Awaited<ReturnType<typeof readDeclaredAccountingEvidence>>,
  position: DeclaredClosedPositionRecord,
  session: ClientSession,
  reader: LegacyEvidenceReader,
) {
  const doc = await p.models.Allocation.findOne({
    ...p.scope(actor, position.portfolioId),
    stockId: new p.connection.base.Types.ObjectId(position.stockId),
  }).session(session);
  if (!doc) fail('POSITION_HISTORY_UNAVAILABLE');
  const control = allocationTargetRecordSchema.parse(recordInput(doc));
  if (history.appliedOutcome)
    await verifyDeclaredSequenceControl(
      p,
      actor,
      history.appliedOutcome,
      control,
      session,
      reader,
      position,
    );
  else if (
    control.currentPositionId !== position.positionId ||
    control.financialCommandRevision !== history.financialCommandRevision ||
    control.capitalPhase !== history.assessment.phase
  )
    fail('POSITION_HISTORY_UNAVAILABLE');
  return { ...history, control };
}
export function accountingOperations(p: Ports, c: DeclaredContext) {
  async function load(
    actor: Actor,
    portfolioId: string,
    positionId: string,
    session: ClientSession,
  ) {
    const parent = await p.parent(actor, portfolioId, session);
    // Minimal owned locator prevents revealing whether a foreign position exists.
    if (
      !(await c
        .collection('Position')
        .findOne(
          { ...p.scope(actor, portfolioId), positionId: c.oid(positionId) },
          { session, projection: { _id: 1 } },
        ))
    )
      fail('NOT_FOUND');
    const ledger = await c.ledger(actor, portfolioId, positionId, session);
    if (!ledger.base || !ledger.accounting || ledger.position.status !== 'CLOSED')
      fail('POSITION_NOT_CLOSED');
    const doc = await p.models.Allocation.findOne(
      c.stockScope(actor, portfolioId, ledger.position.stockId),
    ).session(session);
    if (!doc) fail('POSITION_HISTORY_UNAVAILABLE');
    const stream = allocationTargetRecordSchema.parse(recordInput(doc));
    if (
      !ledger.accounting.appliedOutcome &&
      (stream.currentPositionId !== positionId ||
        stream.financialCommandRevision !== ledger.accounting.financialCommandRevision ||
        stream.capitalPhase !== ledger.accounting.assessment.phase)
    )
      fail('POSITION_HISTORY_UNAVAILABLE');
    return {
      parent,
      ledger,
      stream,
      history: ledger.accounting,
      base: ledger.base,
      position: ledger.position,
    };
  }
  const versions = (v: Awaited<ReturnType<typeof load>>) => ({
    portfolioVersion: v.parent.version,
    streamRevision: v.stream.streamRevision,
    financialCommandRevision: v.stream.financialCommandRevision,
    allocationRevision: v.stream.allocationRevision,
    positionRevision: v.position.positionRevision,
    targetRevision: v.position.targetRevision,
  });
  async function receipt(
    actor: Actor,
    pid: string,
    keyHash: string,
    intentHash: string,
    session: ClientSession,
  ) {
    const raw = await c
      .collection('Receipt')
      .findOne({ ...p.scope(actor, pid), keyHash }, { session });
    if (!raw) return null;
    if (raw.intentHash !== intentHash || raw.operation !== DECLARED_CHARGE_OPERATION)
      fail('IDEMPOTENCY_CONFLICT');
    const adapter = chargePolicy(
      raw.policyVersion === DECLARED_THIRD_SEQUENCE_ACCOUNTING_POLICY_VERSION
        ? 3
        : raw.policyVersion === DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION
          ? 2
          : 1,
    );
    const saved = adapter.receipt.parse(validationValue(raw));
    const eRaw = await c
      .collection('Event')
      .findOne(
        { ...p.scope(actor, pid), eventId: saved.auditEventId, keyHash, intentHash },
        { session },
      );
    if (!eRaw) fail('RECEIPT_AUDIT_UNAVAILABLE');
    const e = adapter.event.parse(validationValue(eRaw));
    const aRaw = await c
      .collection('TradeAudit')
      .findOne({ ...p.scope(actor, pid), auditEventId: e.command.auditEventId }, { session });
    if (!aRaw) fail('RECEIPT_AUDIT_UNAVAILABLE');
    const a = adapter.audit.parse(validationValue(aRaw));
    if (
      e.intentHash !==
        marketFingerprint({
          operation: DECLARED_CHARGE_OPERATION,
          intent: { tradeId: e.tradeId, request: e.command.request },
        }) ||
      a.reason !== e.command.request.reason ||
      a.recordedAt !== e.command.recordedAt ||
      !equal(e.result, saved.result) ||
      !equal(a.after, saved.result.trade) ||
      a.eventId !== saved.auditEventId ||
      a.tradeId !== e.tradeId ||
      a.accountingRevision !== saved.result.accounting.accountingRevision
    )
      fail('RECEIPT_AUDIT_UNAVAILABLE');
    if (
      saved.policyVersion === DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION ||
      saved.policyVersion === DECLARED_THIRD_SEQUENCE_ACCOUNTING_POLICY_VERSION
    ) {
      const verified = await c.ledger(actor, pid, saved.result.accounting.positionId, session);
      const original = verified.accounting?.events.find((v) => v.eventId === saved.auditEventId);
      if (
        !original ||
        !('originHash' in saved) ||
        !('originHash' in e) ||
        !('originHash' in a) ||
        saved.originHash !== e.originHash ||
        saved.originHash !== a.originHash ||
        !('originalEvidenceHash' in saved) ||
        saved.originalEvidenceHash !== e.originalEvidenceHash ||
        !equal(original.result, saved.result)
      )
        fail('RECEIPT_AUDIT_UNAVAILABLE');
    }
    return freezeAnalysis(saved.result);
  }
  return {
    async amendCharges(token: string, rawId: unknown, rawKey: unknown, rawRequest: unknown) {
      const tradeId = marketObjectIdSchema.parse(rawId),
        key = z.uuid().parse(rawKey).toLowerCase(),
        request = declaredChargeRequestSchema.parse(rawRequest);
      const keyHash = marketFingerprint({ key }),
        intentHash = marketFingerprint({
          operation: DECLARED_CHARGE_OPERATION,
          intent: { tradeId, request },
        });
      const eventId = randomUUID(),
        auditEventId = randomUUID(),
        at = p.clock();
      await p.ready();
      let portfolioId: string | undefined;
      try {
        return await marketTransaction(p.connection, async (session) => {
          const actor = await p.actorFor(token, session);
          portfolioId = await c.parentForTrade(actor, tradeId, session);
          const old = await receipt(actor, portfolioId, keyHash, intentHash, session);
          if (old) return old;
          const locator = await c
            .collection('Trade')
            .findOne(
              { ...p.scope(actor, portfolioId), tradeId: c.oid(tradeId) },
              { session, projection: { positionId: 1 } },
            );
          if (!locator) fail('NOT_FOUND');
          const v = await load(actor, portfolioId, String(locator.positionId), session);
          if (v.parent.status !== 'ACTIVE') fail('PORTFOLIO_NOT_ACTIVE');
          if (
            (await p.models.CapitalLedger.exists({
              ...c.stockScope(actor, portfolioId, v.position.stockId),
              closedPositionId: c.oid(v.position.positionId),
            }).session(session)) ||
            (await p.models.Reconciliation.exists({
              ...c.stockScope(actor, portfolioId, v.position.stockId),
              active: true,
            }).session(session))
          )
            fail('RECONCILIATION_REQUIRED');
          const current = v.history.views.find((x) => x.tradeId === tradeId);
          if (!current) fail('NOT_FOUND');
          const actual = versions(v);
          if (
            !equal(actual, request.expectedRevisions) ||
            request.expectedTradeRevision !== current.revision ||
            request.expectedChargeRevision !== current.chargeRevision ||
            request.expectedAccountingRevision !== v.history.assessment.accountingRevision
          )
            throw new PortfolioError('VERSION_CONFLICT', {
              ...actual,
              tradeRevision: current.revision,
              chargeRevision: current.chargeRevision,
              accountingRevision: v.history.assessment.accountingRevision,
            });
          if (v.history.events.length >= DECLARED_AMENDMENT_LIMIT)
            fail('HISTORY_CAPACITY_EXCEEDED');
          const command = {
            eventId,
            auditEventId,
            tradeId,
            request,
            recordedAt: at.toISOString(),
            financialCommandRevision: next(v.stream.financialCommandRevision),
          };
          const adapter = chargePolicy(v.position.sequenceNo),
            models = adapter.models(p.connection);
          const folded = adapter.fold({
            base: v.base,
            amendments: [...v.history.events.map((e) => e.command), command],
          });
          const transition = folded.transitions.at(-1)!;
          const result = adapter.result.parse({
            operation: DECLARED_CHARGE_OPERATION,
            eventId,
            trade: transition.after,
            accounting: folded.assessment,
            revisions: afterVersions(actual),
          });
          const scope = {
            ...actor,
            portfolioId,
            stockId: v.position.stockId,
            positionId: v.position.positionId,
            policyVersion: adapter.policyVersion,
            ...(v.position.sequenceNo !== 1
              ? {
                  originHash: v.position.originHash,
                  originalEvidenceHash: v.position.originalEvidenceHash,
                }
              : {}),
          };
          const event = adapter.event.parse({
            ...scope,
            operation: DECLARED_CHARGE_OPERATION,
            eventId,
            actorId: actor.ownerId,
            keyHash,
            intentHash,
            tradeId,
            chargeRevision: transition.after.chargeRevision,
            accountingRevision: folded.assessment.accountingRevision,
            streamRevision: result.revisions.streamRevision,
            financialCommandRevision: command.financialCommandRevision,
            command,
            originalEvidenceHash: v.position.originalEvidenceHash,
            result,
          });
          await p.replace(
            p.models.Portfolio,
            {
              ...p.scope(actor, portfolioId),
              version: v.parent.version,
              mutationFence: v.parent.mutationFence,
            },
            { ...v.parent, mutationFence: next(v.parent.mutationFence) },
            session,
            at,
          );
          await p.replace(
            p.models.Allocation,
            {
              ...c.stockScope(actor, portfolioId, v.position.stockId),
              streamRevision: v.stream.streamRevision,
              financialCommandRevision: v.stream.financialCommandRevision,
              allocationRevision: v.stream.allocationRevision,
            },
            {
              ...v.stream,
              ...{
                streamRevision: result.revisions.streamRevision,
                financialCommandRevision: result.revisions.financialCommandRevision,
                allocationRevision: result.revisions.allocationRevision,
                capitalPhase: folded.assessment.phase,
              },
            },
            session,
            at,
          );
          await p.insert(
            models.TradeAudit,
            adapter.audit.parse({
              ...scope,
              tradeId,
              auditEventId,
              actorId: actor.ownerId,
              action: 'CHARGES_REVISED',
              reason: request.reason,
              fromRevision: transition.before.revision,
              toRevision: transition.after.revision,
              before: transition.before,
              after: transition.after,
              accountingRevision: folded.assessment.accountingRevision,
              eventId,
              originalEvidenceHash: v.position.originalEvidenceHash,
              recordedAt: at.toISOString(),
            }),
            session,
            undefined,
            at,
          );
          await p.insert(models.Event, event, session, undefined, at);
          await p.insert(
            models.Receipt,
            adapter.receipt.parse({
              ...scope,
              operation: DECLARED_CHARGE_OPERATION,
              keyHash,
              intentHash,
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
              const pid = await c.parentForTrade(actor, tradeId, session);
              await p.parent(actor, pid, session);
              return receipt(actor, pid, keyHash, intentHash, session);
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
    async accounting(token: string, rawPid: unknown, rawPosition: unknown) {
      const pid = marketObjectIdSchema.parse(rawPid),
        positionId = marketObjectIdSchema.parse(rawPosition);
      return p.read(token, async (actor, session) => {
        const v = await load(actor, pid, positionId, session);
        return freezeAnalysis({
          accounting: v.history.appliedOutcome
            ? {
                ...v.history.assessment,
                phase: 'CAPITAL_OUTCOME_APPLIED' as const,
                capitalApplied: true as const,
                outcomeId: v.history.appliedOutcome.outcomeId,
              }
            : v.history.assessment,
          charges: v.history.views,
          revisions: versions(v),
        });
      });
    },
    async accountingAudit(
      token: string,
      rawPid: unknown,
      rawPosition: unknown,
      rawPage: unknown = {},
    ) {
      const pid = marketObjectIdSchema.parse(rawPid),
        positionId = marketObjectIdSchema.parse(rawPosition),
        page = accountingPageSchema.parse(rawPage);
      return p.read(token, async (actor, session) => {
        const v = await load(actor, pid, positionId, session);
        return freezeAnalysis({
          initialAssessment: v.history.assessments[0]!,
          rows: v.history.events
            .map((e, i) => ({
              id: v.history.eventIds[i]!,
              accounting: e.result.accounting,
              trade: e.result.trade,
              reason: e.command.request.reason,
              recordedAt: e.command.recordedAt,
            }))
            .filter(
              (e) =>
                page.afterRevision === undefined ||
                e.accounting.accountingRevision > page.afterRevision,
            )
            .slice(0, page.limit),
        });
      });
    },
  };
}
