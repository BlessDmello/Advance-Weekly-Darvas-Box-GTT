import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  createMarketModels,
  marketFingerprint,
  preparePortfolioStorage,
  inspectPortfolioStorage,
  verifyPortfolioStorage,
} from '@darvas/database';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import {
  initializePurchase,
  purchasePolicy,
  saleInput,
  additionalInput,
} from '../support/declared-purchase-fixtures.js';
import { portfolioValidator } from '../../packages/database/src/portfolio-models.js';
import { createDeclaredClosureModels } from '../../packages/database/src/portfolio-record-schemas.js';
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
async function open(actor = 0, final = false) {
  const setup = await initializePurchase(f, actor);
  if (final)
    setup.input.execution.charges = {
      completeness: 'FINAL',
      amount: '0',
      evidenceReference: 'Artificial zero fees',
    };
  const key = randomUUID(),
    buy = await f.repository.recordPurchase(setup.token, key, setup.input, purchasePolicy());
  return { ...setup, buy, buyKey: key };
}
async function state() {
  const records = [];
  for (const [key, m] of Object.entries(f.privateModels))
    records.push([key, await m.collection.find({}).sort({ _id: 1 }).toArray()]);
  return marketFingerprint(records);
}
it('atomically closes a full position and exposes private trade/audit/accounting reads without capital posting', async () => {
  const { token, buy, portfolioId, buyKey, input } = await open();
  const reference = await f.repository.listRecords(token, portfolioId, 'Trigger'),
    sale = saleInput(buy);
  sale.execution.executionPrice = '106.00';
  const result = await f.repository.recordSale(token, randomUUID(), sale, purchasePolicy());
  expect(result.position).toMatchObject({
    status: 'CLOSED',
    openQuantity: '0',
    purchasedQuantity: '2',
    positionRevision: 2,
    targetRevision: 1,
    activeTargetTouchId: null,
    accounting: {
      phase: 'CLOSED_AWAITING_CHARGES',
      capitalApplied: false,
      incompleteChargeCount: 2,
      netGainAvailability: 'NOT_CALCULATED',
    },
  });
  expect(result.position.targetPrice).toEqual(buy.position.targetPrice);
  expect(result.stream.currentTargetPaise).toBe('10000');
  expect(result.stream.currentPositionId).toBe(buy.position.positionId);
  expect(result.stream.sequenceNo).toBe(1);
  expect(result.portfolio.version).toBe(1);
  expect(result.stream).toMatchObject({
    financialCommandRevision: 2,
    streamRevision: 3,
    allocationRevision: 3,
  });
  expect(result.trade.assurance).toMatchObject({
    evidenceKind: 'USER_DECLARED',
    brokerVerification: 'UNVERIFIED',
    strategyCompliance: 'UNASSESSED',
    screeningReady: false,
    actionable: false,
  });
  expect(await f.repository.trade(token, result.trade.tradeId)).toEqual(result.trade);
  expect((await f.repository.tradeAudit(token, result.trade.tradeId))[0]!.record).toMatchObject({
    reason: 'User-declared full sale',
    after: { side: 'SELL' },
  });
  expect((await f.repository.positions(token, portfolioId))[0]!.record).toEqual(result.position);
  expect(await f.repository.trades(token, portfolioId)).toHaveLength(2);
  expect(await f.repository.listRecords(token, portfolioId, 'Trigger')).toEqual(reference);
  expect(await f.privateModels.CapitalLedger.countDocuments({})).toBe(0);
  expect(await f.privateModels.Reconciliation.countDocuments({})).toBe(0);
  const native = await f.privateModels.Trade.collection.findOne({
    tradeId: new f.connection.base.Types.ObjectId(result.trade.tradeId),
  });
  expect(String(native!.executionPrice)).toBe('106.00');
  expect(native!.originalTimestampText).toBe(sale.execution.executedAt);
  expect((native!.source as { executionPrice: string }).executionPrice).toBe('106.00');
  expect(await f.repository.recordPurchase(token, buyKey, input, purchasePolicy())).toEqual(buy);
  await expect(
    f.repository.recordPurchase(token, randomUUID(), additionalInput(buy), purchasePolicy()),
  ).rejects.toMatchObject({ code: 'POSITION_CLOSED' });
});
it('can report complete final zero charges but never applies or claims net accounting', async () => {
  const { token, buy } = await open(0, true),
    sale = saleInput(buy);
  sale.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Artificial final zero fees',
  };
  const result = await f.repository.recordSale(token, randomUUID(), sale, purchasePolicy());
  expect(result.position.accounting).toMatchObject({
    phase: 'READY_TO_FINALIZE',
    capitalApplied: false,
    finalChargeCount: 2,
    incompleteChargeCount: 0,
    netGainAvailability: 'NOT_CALCULATED',
  });
  expect(result.stream.currentTargetPaise).toBe('10000');
  expect(await f.privateModels.CapitalLedger.countDocuments({})).toBe(0);
});
it('closes recurring targets using exact comparison after an additional purchase', async () => {
  const { token, buy } = await open(),
    second = await f.repository.recordPurchase(
      token,
      randomUUID(),
      additionalInput(buy),
      purchasePolicy(),
    );
  const sale = saleInput(second);
  sale.execution.executionPrice = '106.35';
  await expect(
    f.repository.recordSale(token, randomUUID(), sale, purchasePolicy()),
  ).rejects.toMatchObject({ code: 'SALE_BELOW_TARGET' });
  sale.execution.executionPrice = '106.36';
  const result = await f.repository.recordSale(token, randomUUID(), sale, purchasePolicy());
  expect(result.position.targetPrice.value).toEqual({ numerator: '15953', denominator: '150' });
  expect(result.position).toMatchObject({
    positionRevision: 3,
    targetRevision: 2,
    accounting: { executionCount: 3 },
  });
});
it.each([
  'partial',
  'oversize',
  'below',
  'units',
  'future',
  'equal',
  'earlier',
  'position',
  'target',
  'allocation',
  'stream',
  'financial',
  'reference',
] as const)('rejects %s sale with no partial writes', async (mode) => {
  const { token, buy } = await open(),
    sale = saleInput(buy);
  let policy = purchasePolicy();
  if (mode === 'partial') sale.execution.quantity = '1';
  if (mode === 'oversize') sale.execution.quantity = '3';
  if (mode === 'below') sale.execution.executionPrice = '105.999999999999999999';
  if (mode === 'units') sale.execution.unitDeclaration.compatibility = 'UNKNOWN';
  if (mode === 'future') sale.execution.executedAt = '2099-01-01T10:00:00+05:30';
  if (mode === 'equal') sale.execution.executedAt = buy.trade.source.executedAt;
  if (mode === 'earlier') sale.execution.executedAt = '2026-01-04T10:00:00+05:30';
  const fields = {
    position: 'positionRevision',
    target: 'targetRevision',
    allocation: 'allocationRevision',
    stream: 'streamRevision',
    financial: 'financialCommandRevision',
  } as const;
  if (mode in fields) sale.expectedRevisions[fields[mode as keyof typeof fields]] = 99;
  if (mode === 'reference') policy = { stocks: [], calendars: [], priceSources: [] };
  const before = await state();
  await expect(f.repository.recordSale(token, randomUUID(), sale, policy)).rejects.toBeTruthy();
  expect(await state()).toBe(before);
});
it('returns original sale receipts after closure/rename and rejects changed intent or a fresh closure', async () => {
  const { token, buy } = await open(),
    input = saleInput(buy),
    key = randomUUID(),
    closed = await f.repository.recordSale(token, key, input, purchasePolicy());
  await f.repository.renamePortfolio(token, randomUUID(), {
    portfolioId: buy.portfolio.portfolioId,
    name: 'Renamed after close',
    expectedPortfolioVersion: 1,
  });
  const before = await state();
  expect(await f.repository.recordSale(token, key.toUpperCase(), input, purchasePolicy())).toEqual(
    closed,
  );
  await expect(
    f.repository.recordSale(
      token,
      key,
      { ...input, execution: { ...input.execution, executionPrice: '108.00' } },
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  await expect(
    f.repository.recordSale(token, randomUUID(), input, purchasePolicy()),
  ).rejects.toMatchObject({ code: 'POSITION_CLOSED' });
  expect(await state()).toBe(before);
});
it('shares key namespaces across operations and rejects UUID case aliases to prior executions', async () => {
  const { token, buy, buyKey } = await open(),
    input = saleInput(buy);
  await expect(
    f.repository.recordSale(token, buyKey, input, purchasePolicy()),
  ).rejects.toMatchObject({ code: 'IDEMPOTENCY_CONFLICT' });
  input.execution.executionRecordId = buy.trade.executionRecordId.toUpperCase();
  await expect(
    f.repository.recordSale(token, randomUUID(), input, purchasePolicy()),
  ).rejects.toMatchObject({ code: 'DUPLICATE_EXECUTION' });
});
it.each([0, 2])(
  'denies foreign Admin actor %s without disclosing position versions',
  async (actor) => {
    const { token, buy } = await open(1),
      input = saleInput(buy),
      foreign = f.actors[actor]!.tokenHash;
    await expect(
      f.repository.recordSale(foreign, randomUUID(), input, purchasePolicy()),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const closed = await f.repository.recordSale(token, randomUUID(), input, purchasePolicy());
    for (const operation of [
      () => f.repository.trade(foreign, closed.trade.tradeId),
      () => f.repository.tradeAudit(foreign, closed.trade.tradeId),
      () => f.repository.positions(foreign, buy.portfolio.portfolioId),
    ])
      await expect(operation()).rejects.toMatchObject({ code: 'NOT_FOUND' });
  },
);
it('deduplicates concurrent identical sale commands and fences different closures', async () => {
  const { token, buy } = await open(),
    input = saleInput(buy),
    key = randomUUID();
  const values = await Promise.all([
    f.repository.recordSale(token, key, input, purchasePolicy()),
    f.repository.recordSale(token, key, input, purchasePolicy()),
  ]);
  expect(values[0]).toEqual(values[1]);
  expect(await f.privateModels.Trade.countDocuments({ side: 'SELL' })).toBe(1);
});
it('serializes additional purchase against sale using the same position and stock fences', async () => {
  const { token, buy } = await open();
  const attempts = await Promise.allSettled([
    f.repository.recordSale(token, randomUUID(), saleInput(buy), purchasePolicy()),
    f.repository.recordPurchase(token, randomUUID(), additionalInput(buy), purchasePolicy()),
  ]);
  expect(attempts.filter((v) => v.status === 'fulfilled')).toHaveLength(1);
  expect(await f.privateModels.Trade.countDocuments({})).toBe(2);
  expect(await f.privateModels.CapitalLedger.countDocuments({})).toBe(0);
});
it('rolls back the position and stream if a late sale audit write fails', async () => {
  const { token, buy } = await open(),
    before = await state();
  const fault = vi
    .spyOn(f.privateModels.TradeAudit.collection, 'insertOne')
    .mockRejectedValueOnce(new Error('Artificial late failure'));
  try {
    await expect(
      f.repository.recordSale(token, randomUUID(), saleInput(buy), purchasePolicy()),
    ).rejects.toMatchObject({ code: 'PORTFOLIO_STORAGE_UNAVAILABLE' });
  } finally {
    fault.mockRestore();
  }
  expect(await state()).toBe(before);
});
it.each([true, false])(
  'handles unknown commit with committed=%s using durable scoped recovery',
  async (committed) => {
    const { token, buy } = await open(),
      start = f.connection.startSession.bind(f.connection),
      before = await state();
    const spy = vi.spyOn(f.connection, 'startSession').mockImplementationOnce(async (...args) => {
      const session = await start(...args),
        commit = session.commitTransaction.bind(session);
      let done = false;
      session.commitTransaction = async () => {
        if (committed && !done) {
          await commit();
          done = true;
        }
        throw Object.assign(new Error('Artificial lost ack'), {
          hasErrorLabel: (label: string) => label === 'UnknownTransactionCommitResult',
        });
      };
      return session;
    });
    try {
      const result = f.repository.recordSale(token, randomUUID(), saleInput(buy), purchasePolicy());
      if (committed) {
        expect((await result).position.status).toBe('CLOSED');
        expect(await f.privateModels.Trade.countDocuments({ side: 'SELL' })).toBe(1);
      } else {
        await expect(result).rejects.toMatchObject({ code: 'COMMAND_OUTCOME_UNCERTAIN' });
        expect(await state()).toBe(before);
      }
    } finally {
      spy.mockRestore();
    }
  },
);
it.each(['expired', 'revoked', 'disabled-user', 'disabled-family'] as const)(
  'revalidates %s authority before receipt recovery',
  async (mode) => {
    const { token, buy } = await open(),
      input = saleInput(buy),
      key = randomUUID();
    await f.repository.recordSale(token, key, input, purchasePolicy());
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
    if (mode === 'disabled-user')
      await f.models.User.updateOne(
        { _id: f.actors[0]!.ownerId },
        { $set: { status: 'DISABLED' } },
      );
    if (mode === 'disabled-family')
      await f.models.Family.updateOne(
        { _id: f.actors[0]!.familyId },
        { $set: { status: 'DISABLED' } },
      );
    await expect(
      f.repository.recordSale(token, key, input, purchasePolicy()),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  },
);
it('refuses changed reference identity without rewriting declared execution units', async () => {
  const { token, buy } = await open(),
    model = createMarketModels(f.connection).Stock,
    original = (await model.findById(buy.trade.stockId))!.get('companyName');
  try {
    await model.collection.updateOne(
      { _id: new f.connection.base.Types.ObjectId(buy.trade.stockId) },
      { $set: { companyName: 'Artificial changed reference' } },
    );
    await expect(
      f.repository.recordSale(token, randomUUID(), saleInput(buy), purchasePolicy()),
    ).rejects.toMatchObject({ code: 'STOCK_REFERENCE_UNAVAILABLE' });
  } finally {
    await model.collection.updateOne(
      { _id: new f.connection.base.Types.ObjectId(buy.trade.stockId) },
      { $set: { companyName: original } },
    );
  }
});
it('fails closed for missing execution/audit evidence when reading closed accounting', async () => {
  const { token, buy } = await open(),
    closed = await f.repository.recordSale(token, randomUUID(), saleInput(buy), purchasePolicy());
  await f.privateModels.TradeAudit.collection.deleteOne({
    tradeId: new f.connection.base.Types.ObjectId(buy.trade.tradeId),
  });
  await expect(f.repository.positions(token, buy.portfolio.portfolioId)).rejects.toMatchObject({
    code: 'POSITION_HISTORY_UNAVAILABLE',
  });
  await expect(f.repository.trade(token, closed.trade.tradeId)).rejects.toMatchObject({
    code: 'POSITION_HISTORY_UNAVAILABLE',
  });
});
it('keeps native closure guards, single-sale uniqueness and model write prohibitions', async () => {
  const { token, buy } = await open(),
    closed = await f.repository.recordSale(token, randomUUID(), saleInput(buy), purchasePolicy()),
    models = createDeclaredClosureModels(f.connection);
  await expect(models.Position.updateOne({}, { $set: { openQuantity: '1' } })).rejects.toThrow();
  await expect(new models.Trade(closed.trade).save()).rejects.toThrow();
  const native = await models.Trade.collection.findOne({ side: 'SELL' });
  await expect(
    models.Trade.collection.insertOne({
      ...native!,
      _id: new f.connection.base.Types.ObjectId(),
      tradeId: new f.connection.base.Types.ObjectId(),
      executionRecordId: randomUUID(),
      clientRequestId: randomUUID(),
    }),
  ).rejects.toMatchObject({ code: 11000 });
  await expect(
    models.Position.collection.updateOne(
      { positionId: new f.connection.base.Types.ObjectId(closed.position.positionId) },
      { $set: { 'assurance.brokerVerification': 'VERIFIED' } },
    ),
  ).rejects.toMatchObject({ code: 121 });
});
it('requires explicit exact v3 preparation with no record rewrites or read-side repair', async () => {
  const { token, buy } = await open();
  const before = await state();
  for (const key of ['Position', 'Trade', 'TradeAudit', 'Event', 'Receipt'] as const)
    await f.connection.db!.command({
      collMod: f.privateModels[key].collection.collectionName,
      validator: portfolioValidator(key, 'declared-v3'),
    });
  try {
    const dry = await preparePortfolioStorage(f.connection);
    expect(dry.apply).toBe(false);
    expect(dry.upgrades).toHaveLength(5);
    await expect(verifyPortfolioStorage(f.connection)).rejects.toThrow(
      'PORTFOLIO_STORAGE_UNAVAILABLE',
    );
    await expect(f.repository.positions(token, buy.portfolio.portfolioId)).rejects.toMatchObject({
      code: 'PORTFOLIO_STORAGE_UNAVAILABLE',
    });
    expect((await inspectPortfolioStorage(f.connection)).upgrades).toHaveLength(5);
    expect(await state()).toBe(before);
  } finally {
    await preparePortfolioStorage(f.connection, true);
  }
  expect(await state()).toBe(before);
  expect(
    (await f.repository.recordSale(token, randomUUID(), saleInput(buy), purchasePolicy())).position
      .status,
  ).toBe('CLOSED');
});

it.each(['Trade', 'TradeAudit'] as const)(
  'rejects missing %s evidence before posting any sale',
  async (key) => {
    const { token, buy } = await open();
    await f.privateModels[key].collection.deleteOne({
      tradeId: new f.connection.base.Types.ObjectId(buy.trade.tradeId),
    });
    const before = await state();
    await expect(
      f.repository.recordSale(token, randomUUID(), saleInput(buy), purchasePolicy()),
    ).rejects.toMatchObject({ code: 'POSITION_HISTORY_UNAVAILABLE' });
    expect(await state()).toBe(before);
    expect(await f.privateModels.Trade.countDocuments({ side: 'SELL' })).toBe(0);
  },
);
