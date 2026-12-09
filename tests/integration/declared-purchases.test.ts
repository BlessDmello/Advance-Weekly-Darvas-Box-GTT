import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { marketFingerprint } from '@darvas/database';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import { createDeclaredPortfolioModels } from '../../packages/database/src/portfolio-record-schemas.js';
import {
  initializePurchase,
  additionalInput,
  purchaseInput,
  purchasePolicy,
} from '../support/declared-purchase-fixtures.js';
let f: Awaited<ReturnType<typeof startPortfolioFixture>>;
beforeAll(async () => {
  f = await startPortfolioFixture();
});
beforeEach(async () => {
  await f.reset();
});
afterAll(async () => {
  vi.restoreAllMocks();
  await f?.close();
});
async function counts() {
  const entries = [];
  for (const [k, m] of Object.entries(f.privateModels))
    entries.push([k, await m.collection.countDocuments({})]);
  return Object.fromEntries(entries);
}
it('atomically records initial/additional declarations, exact positions, audits and original evidence', async () => {
  const { token, input, portfolioId } = await initializePurchase(f),
    before = await f.repository.getRecord(
      token,
      portfolioId,
      'Trigger',
      (await f.repository.listRecords(token, portfolioId, 'Trigger'))[0]!.id,
    );
  const first = await f.repository.recordPurchase(token, randomUUID(), input, purchasePolicy());
  const second = await f.repository.recordPurchase(
    token,
    randomUUID(),
    additionalInput(first),
    purchasePolicy(),
  );
  expect(second.position.averagePurchasePrice.value).toEqual({
    numerator: '301',
    denominator: '3',
  });
  expect(second.position.targetPrice.value).toEqual({ numerator: '15953', denominator: '150' });
  expect(second.stream.currentTargetPaise).toBe('10000');
  expect(second.stream.initialTargetPaise).toBe('10000');
  expect(second.position.assurance).toMatchObject({
    evidenceKind: 'USER_DECLARED',
    brokerVerification: 'UNVERIFIED',
    actionable: false,
  });
  expect((await f.repository.trade(token, first.trade.tradeId)).source.executionPrice).toBe(
    '100.00',
  );
  const native = await f.privateModels.Trade.collection.findOne({
    tradeId: new f.connection.base.Types.ObjectId(first.trade.tradeId),
  });
  expect(String(native!.executionPrice)).toBe('100.00');
  expect((native!.source as { executionPrice: string }).executionPrice).toBe('100.00');
  expect(typeof (native!.source as { executedAt: string }).executedAt).toBe('string');
  expect(native!.originalTimestampText).toBe('2026-01-05T10:00:00+05:30');
  expect(
    await f.repository.getRecord(
      token,
      portfolioId,
      'Trigger',
      (await f.repository.listRecords(token, portfolioId, 'Trigger'))[0]!.id,
    ),
  ).toEqual(before);
  expect(await f.repository.trades(token, portfolioId)).toHaveLength(2);
  expect(await f.repository.positions(token, portfolioId)).toHaveLength(1);
  expect(await f.repository.tradeAudit(token, first.trade.tradeId)).toHaveLength(1);
  expect(await f.privateModels.CapitalLedger.countDocuments({})).toBe(0);
  expect(await f.privateModels.Reconciliation.countDocuments({})).toBe(0);
});
it('returns the immutable original receipt before stale versions and rejects changed intent/case aliases', async () => {
  const { token, input } = await initializePurchase(f),
    key = randomUUID(),
    first = await f.repository.recordPurchase(token, key, input, purchasePolicy());
  await f.repository.recordPurchase(token, randomUUID(), additionalInput(first), purchasePolicy());
  const before = await counts();
  expect(
    await f.repository.recordPurchase(token, key.toUpperCase(), input, purchasePolicy()),
  ).toEqual(first);
  await expect(
    f.repository.recordPurchase(
      token,
      key,
      { ...input, execution: { ...input.execution, quantity: '3' } },
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  const alias = additionalInput(first);
  alias.expectedRevisions = {
    ...alias.expectedRevisions,
    streamRevision: 3,
    financialCommandRevision: 2,
    allocationRevision: 3,
    positionRevision: 2,
    targetRevision: 2,
  };
  alias.execution.executionRecordId = input.execution.executionRecordId.toUpperCase();
  await expect(
    f.repository.recordPurchase(token, randomUUID(), alias, purchasePolicy()),
  ).rejects.toMatchObject({ code: 'DUPLICATE_EXECUTION' });
  expect(await counts()).toEqual(before);
});
it.each(['units', 'future', 'linked', 'stale', 'same-time', 'unknown-reference'] as const)(
  'rolls back rejected %s purchase with zero partial writes',
  async (mode) => {
    const { token, input } = await initializePurchase(f);
    let command = input;
    if (mode === 'units') command.execution.unitDeclaration.compatibility = 'UNKNOWN';
    if (mode === 'future') command.execution.executedAt = '2099-01-01T10:00:00+05:30';
    if (mode === 'linked') command.triggerEventId = 'untrusted';
    if (mode === 'stale') command.expectedRevisions.streamRevision = 7;
    if (mode === 'same-time') {
      const first = await f.repository.recordPurchase(token, randomUUID(), input, purchasePolicy());
      command = additionalInput(first);
      command.execution.executedAt = input.execution.executedAt;
    }
    const before = await counts();
    await expect(
      f.repository.recordPurchase(
        token,
        randomUUID(),
        command,
        mode === 'unknown-reference'
          ? { stocks: [], calendars: [], priceSources: [] }
          : purchasePolicy(),
      ),
    ).rejects.toBeTruthy();
    expect(await counts()).toEqual(before);
  },
);
it('requires explicit allocation and does not infer cash solvency from an oversize purchase', async () => {
  const token = f.actors[0]!.tokenHash,
    p = await f.repository.createPortfolio(token, randomUUID(), {
      name: 'Uninitialized',
      type: 'SWING',
    });
  await expect(
    f.repository.recordPurchase(
      token,
      randomUUID(),
      purchaseInput(p.portfolio.portfolioId),
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'ALLOCATION_UNINITIALIZED' });
  const ready = await initializePurchase(f);
  ready.input.execution.quantity = '1000000';
  expect(
    (await f.repository.recordPurchase(ready.token, randomUUID(), ready.input, purchasePolicy()))
      .position.openQuantity,
  ).toBe('1000000');
});
it.each([1, 2])(
  'denies cross-owner/family actor %s including Admin without exposing revisions',
  async (actor) => {
    const { token, input, portfolioId } = await initializePurchase(f, 1),
      first = await f.repository.recordPurchase(token, randomUUID(), input, purchasePolicy());
    const foreign = f.actors[actor === 1 ? 0 : 2]!.tokenHash;
    for (const op of [
      () => f.repository.trade(foreign, first.trade.tradeId),
      () => f.repository.tradeAudit(foreign, first.trade.tradeId),
      () => f.repository.positions(foreign, portfolioId),
      () => f.repository.trades(foreign, portfolioId),
      () =>
        f.repository.recordPurchase(
          foreign,
          randomUUID(),
          additionalInput(first),
          purchasePolicy(),
        ),
    ])
      await expect(op()).rejects.toMatchObject({ code: 'NOT_FOUND' });
  },
);
it('serializes conflicting revisions and deduplicates concurrent identical commands', async () => {
  const { token, input } = await initializePurchase(f),
    key = randomUUID();
  const results = await Promise.all([
    f.repository.recordPurchase(token, key, input, purchasePolicy()),
    f.repository.recordPurchase(token, key, input, purchasePolicy()),
  ]);
  expect(results[0]).toEqual(results[1]);
  const next = additionalInput(results[0]!);
  const attempts = await Promise.allSettled([
    f.repository.recordPurchase(token, randomUUID(), next, purchasePolicy()),
    f.repository.recordPurchase(
      token,
      randomUUID(),
      { ...next, execution: { ...next.execution, executionRecordId: randomUUID() } },
      purchasePolicy(),
    ),
  ]);
  expect(attempts.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
  expect(await f.privateModels.Trade.countDocuments({})).toBe(2);
});
it('rolls back earlier projection writes when a later audit insertion fails', async () => {
  const { token, input } = await initializePurchase(f),
    before = await counts(),
    stream = (await f.repository.allocations(token, input.portfolioId)).records;
  const fault = vi
    .spyOn(f.privateModels.TradeAudit.collection, 'insertOne')
    .mockRejectedValueOnce(new Error('Artificial storage fault'));
  try {
    await expect(
      f.repository.recordPurchase(token, randomUUID(), input, purchasePolicy()),
    ).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
  } finally {
    fault.mockRestore();
  }
  expect(await counts()).toEqual(before);
  expect((await f.repository.allocations(token, input.portfolioId)).records).toEqual(stream);
});
it('recovers an unknown commit from durable scoped receipts without posting twice', async () => {
  const { token, input } = await initializePurchase(f),
    start = f.connection.startSession.bind(f.connection),
    key = randomUUID();
  const spy = vi.spyOn(f.connection, 'startSession').mockImplementationOnce(async (...args) => {
    const session = await start(...args),
      commit = session.commitTransaction.bind(session);
    let committed = false;
    vi.spyOn(session, 'commitTransaction').mockImplementation(async () => {
      if (!committed) {
        await commit();
        committed = true;
      }
      throw Object.assign(new Error('Artificial lost acknowledgement'), {
        hasErrorLabel: (label: string) => label === 'UnknownTransactionCommitResult',
      });
    });
    return session;
  });
  try {
    const value = await f.repository.recordPurchase(token, key, input, purchasePolicy());
    expect(value.trade.quantity).toBe('2');
  } finally {
    spy.mockRestore();
  }
  expect(await f.privateModels.Trade.countDocuments({})).toBe(1);
});
it('fails closed when the immutable event history or projection is inconsistent', async () => {
  const { token, input, portfolioId } = await initializePurchase(f),
    first = await f.repository.recordPurchase(token, randomUUID(), input, purchasePolicy());
  await f.privateModels.Position.collection.updateOne(
    { positionId: new f.connection.base.Types.ObjectId(first.position.positionId) },
    { $set: { originalEvidenceHash: marketFingerprint('artificial tamper') } },
  );
  await expect(f.repository.positions(token, portfolioId)).rejects.toMatchObject({
    code: 'POSITION_HISTORY_UNAVAILABLE',
  });
  await expect(
    f.repository.recordPurchase(token, randomUUID(), additionalInput(first), purchasePolicy()),
  ).rejects.toMatchObject({ code: 'POSITION_HISTORY_UNAVAILABLE' });
});
it.each(['expired', 'revoked', 'disabled', 'moved-family'])(
  'revalidates live %s membership even for receipt recovery',
  async (mode) => {
    const { token, input } = await initializePurchase(f),
      key = randomUUID();
    await f.repository.recordPurchase(token, key, input, purchasePolicy());
    const a = f.actors[0]!;
    if (mode === 'expired')
      await f.models.Session.updateOne(
        { sessionTokenHash: token },
        { $set: { expiresAt: new Date(0) } },
      );
    if (mode === 'revoked')
      await f.models.Session.updateOne(
        { sessionTokenHash: token },
        { $set: { revokedAt: new Date() } },
      );
    if (mode === 'disabled')
      await f.models.User.updateOne({ _id: a.ownerId }, { $set: { status: 'DISABLED' } });
    if (mode === 'moved-family')
      await f.models.User.collection.updateOne(
        { _id: new f.connection.base.Types.ObjectId(a.ownerId) },
        { $set: { familyId: new f.connection.base.Types.ObjectId(f.actors[2]!.familyId) } },
      );
    await expect(
      f.repository.recordPurchase(token, key, input, purchasePolicy()),
    ).rejects.toMatchObject({ code: mode === 'moved-family' ? 'NOT_FOUND' : 'UNAUTHORIZED' });
  },
);
it('keeps declared model saves/query/bulk mutation blocked and rejects native verification promotion', async () => {
  const { token, input } = await initializePurchase(f),
    first = await f.repository.recordPurchase(token, randomUUID(), input, purchasePolicy()),
    models = createDeclaredPortfolioModels(f.connection);
  await expect(models.Trade.updateOne({}, { $set: { quantity: '9' } })).rejects.toThrow();
  await expect(models.Trade.bulkWrite([{ deleteOne: { filter: {} } }])).rejects.toThrow();
  await expect(new models.Trade(first.trade).save()).rejects.toThrow();
  await expect(
    models.Trade.collection.updateOne(
      { tradeId: new f.connection.base.Types.ObjectId(first.trade.tradeId) },
      { $set: { 'assurance.brokerVerification': 'VERIFIED' } },
    ),
  ).rejects.toMatchObject({ code: 121 });
});
it('detects command-key reuse across operation kinds before stale state checks', async () => {
  const token = f.actors[0]!.tokenHash,
    key = randomUUID(),
    p = await f.repository.createPortfolio(token, key, { name: 'Key namespace', type: 'SWING' }),
    portfolioId = p.portfolio.portfolioId;
  await f.repository.initializeAllocation(
    token,
    randomUUID(),
    {
      portfolioId,
      stockId: purchaseInput().stockId,
      expectedPortfolioVersion: 1,
      initialTargetPaise: '10000',
      expectedStreamRevision: 0,
      expectedFinancialCommandRevision: 0,
      reason: 'Synthetic',
    },
    purchasePolicy(),
  );
  const input = purchaseInput(portfolioId);
  await expect(
    f.repository.recordPurchase(token, key, input, purchasePolicy()),
  ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  const buyKey = randomUUID();
  await f.repository.recordPurchase(token, buyKey, input, purchasePolicy());
  await expect(
    f.repository.renamePortfolio(token, buyKey, {
      portfolioId,
      name: 'Different operation',
      expectedPortfolioVersion: 1,
    }),
  ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
});
it('keeps uncertain, uncommitted outcomes explicit rather than fabricating success', async () => {
  const { token, input } = await initializePurchase(f),
    start = f.connection.startSession.bind(f.connection),
    before = await counts();
  const spy = vi.spyOn(f.connection, 'startSession').mockImplementationOnce(async (...args) => {
    const session = await start(...args);
    session.commitTransaction = async () => {
      throw Object.assign(new Error('Artificial unknown outcome'), {
        hasErrorLabel: (label: string) => label === 'UnknownTransactionCommitResult',
      });
    };
    return session;
  });
  try {
    await expect(
      f.repository.recordPurchase(token, randomUUID(), input, purchasePolicy()),
    ).rejects.toMatchObject({ code: 'COMMAND_OUTCOME_UNCERTAIN' });
  } finally {
    spy.mockRestore();
  }
  expect(await counts()).toEqual(before);
});
