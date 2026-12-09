import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import {
  createPortfolioModels,
  preparePortfolioStorage,
  inspectPortfolioStorage,
  verifyPortfolioStorage,
  createPortfolioRepository,
} from '@darvas/database';
import { startAuthFixture } from '../support/mongo.js';
import { scopedPrivateRecords } from '../support/portfolio-fixtures.js';
import { portfolioValidator } from '../../packages/database/src/portfolio-models.js';
import { privateIds, privateUuid } from '../../packages/contracts/tests/portfolio-fixtures.js';

let f: Awaited<ReturnType<typeof startAuthFixture>>;
let models: ReturnType<typeof createPortfolioModels>;
let records: ReturnType<typeof scopedPrivateRecords>;
beforeAll(async () => {
  f = await startAuthFixture();
  models = createPortfolioModels(f.connection);
  const user = (await f.models.User.findOne({}))!;
  records = scopedPrivateRecords({
    ownerId: user._id.toHexString(),
    familyId: user.familyId.toHexString(),
    portfolioId: privateIds.portfolioId,
  });
  await preparePortfolioStorage(f.connection, true);
});
beforeEach(async () => {
  f.assertOwned();
  for (const model of Object.values(models)) await model.collection.deleteMany({});
});
afterAll(async () => {
  await f?.close();
});
async function insert(key: keyof typeof models, value = records[key]) {
  f.assertOwned();
  const document = new models[key]({
    ...value,
    ...(key === 'Portfolio' ? { _id: value.portfolioId } : {}),
  });
  await document.validate();
  const stored = {
    ...document.toObject({ transform: false }),
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  await models[key].collection.insertOne(stored);
  return stored;
}
it('dry-run and verification leave empty missing storage unchanged', async () => {
  f.assertOwned();
  for (const model of Object.values(models)) await model.collection.drop();
  const before = await f.connection.db!.listCollections({}, { nameOnly: true }).toArray();
  const report = await preparePortfolioStorage(f.connection);
  expect(report.apply).toBe(false);
  expect(report.ready).toBe(false);
  expect(report.missing).toHaveLength(10);
  await expect(verifyPortfolioStorage(f.connection)).rejects.toThrow(
    'PORTFOLIO_STORAGE_UNAVAILABLE',
  );
  expect(await f.connection.db!.listCollections({}, { nameOnly: true }).toArray()).toEqual(before);
  await preparePortfolioStorage(f.connection, true);
});
it('explicit preparation installs exactly the required definitions with zero records and no TTL', async () => {
  expect((await preparePortfolioStorage(f.connection, true)).ready).toBe(true);
  for (const model of Object.values(models)) {
    expect(await model.countDocuments({})).toBe(0);
    expect((await model.listIndexes()).every((i) => i.expireAfterSeconds === undefined)).toBe(true);
  }
});
it.each([
  'Portfolio',
  'Allocation',
  'Trigger',
  'Position',
  'Trade',
  'TradeAudit',
  'CapitalLedger',
  'Event',
  'Receipt',
  'Reconciliation',
] as const)('stores a validated synthetic %s record under its native validator', async (key) => {
  await insert(key);
  expect(await models[key].countDocuments({})).toBe(1);
});
it('preserves exact Decimal128 execution text, large quantities and recurring rational evidence', async () => {
  const trade = {
    ...records.Trade,
    quantity: '9007199254740993',
    executionPrice: '12345678901234567890.12345678901234',
    originalPriceText: '12345678901234567890.12345678901234',
  };
  await insert('Trade', trade);
  const stored = await models.Trade.collection.findOne({});
  expect(String(stored!.executionPrice)).toBe(trade.executionPrice);
  expect(stored!.quantity).toBe('9007199254740993');
  const position = {
    ...records.Position,
    averagePurchasePrice: { value: { numerator: '1', denominator: '3' }, exactDecimal: null },
  };
  await insert('Position', position);
  expect((await models.Position.collection.findOne({}))!.averagePurchasePrice).toEqual(
    position.averagePurchasePrice,
  );
});
it('prevents duplicate sequence numbers and simultaneous open sequences but preserves closed history', async () => {
  await insert('Position');
  await expect(
    insert('Position', { ...records.Position, positionId: '9'.repeat(24) }),
  ).rejects.toMatchObject({ code: 11000 });
  await expect(
    insert('Position', { ...records.Position, positionId: '9'.repeat(24), sequenceNo: 2 }),
  ).rejects.toMatchObject({ code: 11000 });
  await models.Position.collection.updateOne(
    {},
    { $set: { status: 'CLOSED', openQuantity: '0', closedAt: new Date('2026-01-06T10:00:00Z') } },
  );
  await insert('Position', { ...records.Position, positionId: '9'.repeat(24), sequenceNo: 2 });
  expect(await models.Position.countDocuments({})).toBe(2);
});
it.each(['clientRequestId', 'executionRecordId', 'tradeId'] as const)(
  'enforces immutable trade identity uniqueness for %s',
  async (field) => {
    await insert('Trade');
    const next = {
      ...records.Trade,
      tradeId: '9'.repeat(24),
      clientRequestId: privateUuid(30),
      executionRecordId: privateUuid(31),
      [field]: records.Trade[field],
    };
    await expect(insert('Trade', next)).rejects.toMatchObject({ code: 11000 });
  },
);
it.each(['TradeAudit', 'CapitalLedger', 'Event', 'Receipt'] as const)(
  'blocks ordinary %s save/query/bulk/delete mutations',
  async (key) => {
    await expect(new models[key](records[key]).save()).rejects.toThrow('audited');
    await expect(models[key].updateOne({}, { $set: { ownerId: 'f'.repeat(24) } })).rejects.toThrow(
      'audited',
    );
    await expect(models[key].deleteMany({})).rejects.toThrow('audited');
    await expect(models[key].insertMany([records[key]])).rejects.toThrow(
      'Use validated market document creation.',
    );
    await expect(models[key].bulkWrite([{ deleteOne: { filter: {} } }])).rejects.toThrow('audited');
    expect(await models[key].countDocuments({})).toBe(0);
  },
);
it('rejects native owner strings, numeric financial values, invalid closed states and foreign audit actors', async () => {
  const doc = await insert('Trade');
  await expect(
    models.Trade.collection.insertOne({
      ...doc,
      _id: new f.connection.base.Types.ObjectId(),
      ownerId: records.Trade.ownerId,
    } as never),
  ).rejects.toMatchObject({ code: 121 });
  await expect(
    models.Trade.collection.insertOne({
      ...doc,
      _id: new f.connection.base.Types.ObjectId(),
      executionPrice: 10.23,
    } as never),
  ).rejects.toMatchObject({ code: 121 });
  await expect(
    models.Trade.collection.updateOne(
      { _id: doc._id },
      { $set: { executionPrice: new f.connection.base.Types.Decimal128('Infinity') } },
    ),
  ).rejects.toMatchObject({ code: 121 });
  const pos = await insert('Position');
  await expect(
    models.Position.collection.updateOne({ _id: pos._id }, { $set: { status: 'CLOSED' } }),
  ).rejects.toMatchObject({ code: 121 });
  const audit = new models.TradeAudit(records.TradeAudit).toObject({ transform: false });
  await expect(
    models.TradeAudit.collection.insertOne({
      ...audit,
      actorId: new f.connection.base.Types.ObjectId(),
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
  ).rejects.toMatchObject({ code: 121 });
});
it('read paths do not repair a missing index', async () => {
  await models.Portfolio.collection.dropIndex('private_portfolio_name');
  try {
    await expect(
      createPortfolioRepository(f.connection).listPortfolios('0'.repeat(64)),
    ).rejects.toThrow('PORTFOLIO_STORAGE_UNAVAILABLE');
    expect(
      (await models.Portfolio.listIndexes()).some((i) => i.name === 'private_portfolio_name'),
    ).toBe(false);
  } finally {
    await preparePortfolioStorage(f.connection, true);
  }
});
it('detects ordered-key drift and refuses to repair conflicting indexes', async () => {
  await models.Portfolio.collection.dropIndex('private_owner_parent');
  await models.Portfolio.collection.createIndex(
    { familyId: 1, ownerId: 1, portfolioId: 1, _id: 1 },
    { name: 'private_owner_parent' },
  );
  try {
    expect((await inspectPortfolioStorage(f.connection)).conflicts).toContain(
      'portfolios:private_owner_parent',
    );
    await expect(preparePortfolioStorage(f.connection, true)).rejects.toThrow(
      'PORTFOLIO_STORAGE_CONFLICT',
    );
  } finally {
    await models.Portfolio.collection.dropIndex('private_owner_parent');
    await models.Portfolio.createIndexes();
  }
});
it('refuses unexpected TTL constraints without dropping them', async () => {
  await models.Event.collection.createIndex(
    { recordedAt: 1 },
    { name: 'forbidden_test_ttl', expireAfterSeconds: 0 },
  );
  try {
    expect((await inspectPortfolioStorage(f.connection)).conflicts).toContain(
      'portfolioEvents:unexpected-constraint',
    );
    await expect(preparePortfolioStorage(f.connection, true)).rejects.toThrow(
      'PORTFOLIO_STORAGE_CONFLICT',
    );
    expect((await models.Event.listIndexes()).some((i) => i.name === 'forbidden_test_ttl')).toBe(
      true,
    );
  } finally {
    await models.Event.collection.dropIndex('forbidden_test_ttl');
  }
});
it('refuses unknown validators without automatic replacement', async () => {
  const original = await f.connection
    .db!.listCollections({ name: 'portfolios' }, { nameOnly: false })
    .next();
  const originalValidator = original?.options?.validator;
  if (!originalValidator) throw new Error('Missing test-owned validator.');
  const validator = { $jsonSchema: { bsonType: 'object', required: ['unrecognized'] } };
  await f.connection.db!.command({ collMod: 'portfolios', validator });
  try {
    await expect(preparePortfolioStorage(f.connection, true)).rejects.toThrow(
      'PORTFOLIO_STORAGE_CONFLICT',
    );
    expect(
      (await f.connection.db!.listCollections({ name: 'portfolios' }, { nameOnly: false }).next())
        ?.options?.validator,
    ).toEqual(validator);
  } finally {
    await f.connection.db!.command({ collMod: 'portfolios', validator: originalValidator });
  }
});
it.each([
  { name: 'production', host: '127.0.0.1' },
  { name: 'advanced_darvas_test_invalid', host: '127.0.0.1' },
  { name: `advanced_darvas_test_${'a'.repeat(32)}`, host: 'remote.invalid' },
])('refuses unintended database target %# before any operation', async (target) => {
  await expect(inspectPortfolioStorage({ ...target, db: {} } as never)).rejects.toThrow(
    'UNINTENDED_DATABASE',
  );
});

it.each([true, 'planning-v2'] as const)(
  'requires explicit recognized %s-to-v3 preparation with unchanged records',
  async (profile) => {
    f.assertOwned();
    await insert('Trade');
    const before = await models.Trade.collection.find({}).toArray();
    const keys = ['Position', 'Trade', 'TradeAudit', 'Event', 'Receipt'] as const;
    for (const key of keys)
      await f.connection.db!.command({
        collMod: models[key].collection.collectionName,
        validator: portfolioValidator(key, profile),
      });
    try {
      const dry = await preparePortfolioStorage(f.connection);
      expect(dry.apply).toBe(false);
      expect(dry.upgrades).toHaveLength(5);
      await expect(verifyPortfolioStorage(f.connection)).rejects.toThrow(
        'PORTFOLIO_STORAGE_UNAVAILABLE',
      );
      expect((await inspectPortfolioStorage(f.connection)).upgrades).toHaveLength(5);
      await preparePortfolioStorage(f.connection, true);
      expect((await inspectPortfolioStorage(f.connection)).ready).toBe(true);
      expect(await models.Trade.collection.find({}).toArray()).toEqual(before);
    } finally {
      await preparePortfolioStorage(f.connection, true);
    }
  },
);
