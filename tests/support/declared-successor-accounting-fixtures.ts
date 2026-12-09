// Artificial owner declarations in an owned disposable loopback database only.
import { randomUUID } from 'node:crypto';
import {
  declaredSuccessorResultSchema,
  declaredSuccessorClosureResultSchema,
} from '@darvas/contracts';
import { successorFixture } from './declared-successor-fixtures.js';
import { successorSaleInput } from './declared-successor-closure-fixtures.js';
import { purchasePolicy } from './declared-purchase-fixtures.js';
import type { startPortfolioFixture } from './portfolio-fixtures.js';
export async function successorAccountingFixture(
  f: Awaited<ReturnType<typeof startPortfolioFixture>>,
  actor = 0,
  final = false,
) {
  const x = await successorFixture(f, actor);
  x.input.execution.charges = final
    ? { completeness: 'FINAL', amount: '0', evidenceReference: 'Artificial actual zero' }
    : { completeness: 'INCOMPLETE', amount: null, evidenceReference: null };
  const buyKey = randomUUID(),
    buy = declaredSuccessorResultSchema.parse(
      await f.repository.recordPurchase(x.token, buyKey, x.input, purchasePolicy()),
    ),
    sale = successorSaleInput(buy);
  if (final)
    sale.execution.charges = {
      completeness: 'FINAL',
      amount: '0',
      evidenceReference: 'Artificial actual zero',
    };
  const saleKey = randomUUID(),
    closed = declaredSuccessorClosureResultSchema.parse(
      await f.repository.recordSale(x.token, saleKey, sale, purchasePolicy()),
    );
  return {
    ...x,
    predecessorClosed: x.closed,
    predecessorBuyKey: x.buyKey,
    predecessorBuy: x.buy,
    predecessorSaleKey: x.saleKey,
    predecessorSale: x.sale,
    buyKey,
    buy,
    saleKey,
    sale,
    closed,
  };
}

import { declaredSuccessorAccounting } from '@darvas/strategy-core';
import {
  declaredSuccessorEventSchema,
  declaredSuccessorClosureEventSchema,
  declaredSuccessorChargeEventSchema,
  declaredSuccessorChargeAuditSchema,
  declaredSuccessorChargeReceiptSchema,
  DECLARED_CHARGE_OPERATION,
  DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION,
  type DeclaredSuccessorChargeResult,
} from '@darvas/contracts';
import { marketFingerprint } from '@darvas/database';
import { createDeclaredSuccessorAccountingModels } from '../../packages/database/src/portfolio-record-schemas.js';
import { validationValue } from '../../packages/database/src/models/market-options.js';
import type { PortfolioModel } from '../../packages/database/src/portfolio-models.js';
import { marketTransaction } from '../../packages/database/src/market-transaction.js';
import { chargeRequest } from './declared-accounting-fixtures.js';
/** Excluded test-only native setup. Never imports app env or writes outside its owned loopback fixture. */
export async function seedSuccessorChargeHistory(
  f: Awaited<ReturnType<typeof startPortfolioFixture>>,
  input: unknown,
  count: number,
) {
  const closed = declaredSuccessorClosureResultSchema.parse(input);
  f.assertOwned();
  if (count < 1 || count > 1023) throw new Error('Invalid synthetic setup bound');
  const oid = (id: string) => new f.connection.base.Types.ObjectId(id),
    where = {
      ownerId: oid(closed.portfolio.ownerId),
      familyId: oid(closed.portfolio.familyId),
      portfolioId: oid(closed.portfolio.portfolioId),
      positionId: oid(closed.position.positionId),
    };
  const rows = await f.privateModels.Event.collection
    .find({ ...where, operation: 'RECORD_DECLARED_PURCHASE' })
    .sort({ positionRevision: 1 })
    .toArray();
  const buys = rows.map((v) => declaredSuccessorEventSchema.parse(validationValue(v)));
  const last = declaredSuccessorClosureEventSchema.parse(
    validationValue(
      await f.privateModels.Event.collection.findOne({
        ...where,
        operation: 'RECORD_DECLARED_FULL_SALE',
      }),
    ),
  );
  const base = {
    purchases: {
      identity: buys[0]!.identity,
      basis: buys[0]!.basis,
      commands: buys.map((e) => e.command),
      origin: buys[0]!.origin,
    },
    command: last.command,
  };
  const at = new Date(),
    tradeId = buys[0]!.command.tradeId;
  const commands = Array.from({ length: count }, (_, i) => ({
    eventId: randomUUID(),
    auditEventId: randomUUID(),
    tradeId,
    recordedAt: at.toISOString(),
    financialCommandRevision: closed.stream.financialCommandRevision + i + 1,
    request: {
      ...chargeRequest(closed, tradeId, '0', true, i + 1),
      expectedAccountingRevision: i,
      expectedRevisions: {
        ...chargeRequest(closed, tradeId).expectedRevisions,
        streamRevision: closed.stream.streamRevision + i,
        financialCommandRevision: closed.stream.financialCommandRevision + i,
        allocationRevision: closed.stream.allocationRevision + i,
      },
    },
  }));
  const folded = declaredSuccessorAccounting.foldAccounting({ base, amendments: commands }),
    models = createDeclaredSuccessorAccountingModels(f.connection);
  const events: Record<string, unknown>[] = [],
    audits: Record<string, unknown>[] = [],
    receipts: Record<string, unknown>[] = [];
  async function bson(model: PortfolioModel, value: unknown) {
    const doc = new model(value);
    await doc.validate();
    return { ...doc.toObject({ transform: false }), createdAt: at, updatedAt: at };
  }
  let result: DeclaredSuccessorChargeResult | undefined;
  for (const [i, command] of commands.entries()) {
    const scope = {
      ownerId: closed.portfolio.ownerId,
      familyId: closed.portfolio.familyId,
      portfolioId: closed.portfolio.portfolioId,
      stockId: closed.trade.stockId,
      positionId: closed.position.positionId,
      policyVersion: DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION,
      originHash: closed.position.originHash,
      originalEvidenceHash: closed.position.originalEvidenceHash,
    };
    const keyHash = marketFingerprint({ key: randomUUID() }),
      intentHash = marketFingerprint({
        operation: DECLARED_CHARGE_OPERATION,
        intent: { tradeId, request: command.request },
      }),
      transition = folded.transitions[i]!;
    const r = command.request.expectedRevisions;
    result = {
      operation: DECLARED_CHARGE_OPERATION,
      eventId: command.eventId,
      trade: transition.after,
      accounting: folded.assessments[i + 1]!,
      revisions: {
        ...r,
        streamRevision: r.streamRevision + 1,
        financialCommandRevision: r.financialCommandRevision + 1,
        allocationRevision: r.allocationRevision + 1,
      },
    };
    const event = declaredSuccessorChargeEventSchema.parse({
      ...scope,
      operation: DECLARED_CHARGE_OPERATION,
      eventId: command.eventId,
      actorId: scope.ownerId,
      keyHash,
      intentHash,
      tradeId,
      chargeRevision: transition.after.chargeRevision,
      accountingRevision: i + 1,
      streamRevision: result.revisions.streamRevision,
      financialCommandRevision: command.financialCommandRevision,
      command,
      originalEvidenceHash: closed.position.originalEvidenceHash,
      result,
    });
    events.push(await bson(models.Event, event));
    audits.push(
      await bson(
        models.TradeAudit,
        declaredSuccessorChargeAuditSchema.parse({
          ...scope,
          tradeId,
          auditEventId: command.auditEventId,
          actorId: scope.ownerId,
          action: 'CHARGES_REVISED',
          reason: command.request.reason,
          fromRevision: transition.before.revision,
          toRevision: transition.after.revision,
          before: transition.before,
          after: transition.after,
          accountingRevision: i + 1,
          eventId: command.eventId,
          originalEvidenceHash: closed.position.originalEvidenceHash,
          recordedAt: command.recordedAt,
        }),
      ),
    );
    receipts.push(
      await bson(
        models.Receipt,
        declaredSuccessorChargeReceiptSchema.parse({
          ...scope,
          operation: DECLARED_CHARGE_OPERATION,
          keyHash,
          intentHash,
          result,
          auditEventId: command.eventId,
          committedAt: command.recordedAt,
        }),
      ),
    );
  }
  // Fixture assembly is bounded; no application consumer observes its intermediate chunks.
  for (let i = 0; i < count; i += 64) {
    f.assertOwned();
    await marketTransaction(f.connection, async (session) => {
      await models.Event.collection.insertMany(events.slice(i, i + 64), { session });
      await models.TradeAudit.collection.insertMany(audits.slice(i, i + 64), { session });
      await models.Receipt.collection.insertMany(receipts.slice(i, i + 64), { session });
    });
  }
  f.assertOwned();
  await marketTransaction(f.connection, async (session) => {
    await f.privateModels.Allocation.collection.updateOne(
      { portfolioId: oid(closed.portfolio.portfolioId), stockId: oid(closed.trade.stockId) },
      {
        $set: {
          streamRevision: result!.revisions.streamRevision,
          financialCommandRevision: result!.revisions.financialCommandRevision,
          allocationRevision: result!.revisions.allocationRevision,
          capitalPhase: result!.accounting.phase,
        },
      },
      { session },
    );
    await f.privateModels.Portfolio.collection.updateOne(
      { _id: oid(closed.portfolio.portfolioId) },
      { $set: { mutationFence: closed.portfolio.mutationFence + count } },
      { session },
    );
  });
  return result!;
}
