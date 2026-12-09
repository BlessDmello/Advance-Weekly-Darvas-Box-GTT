import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../apps/api/src/app.js';
import { parseEnvironment } from '../../apps/api/src/config/env.js';
import { hashToken } from '../../apps/api/src/modules/auth/tokens.js';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import { privateIds } from '../../packages/contracts/tests/portfolio-fixtures.js';
import { syntheticStock } from '../support/market-records.js';
import {
  stockReferenceFingerprint,
  createMarketModels,
  preparePortfolioStorage,
  inspectPortfolioStorage,
} from '@darvas/database';
import { portfolioValidator } from '../../packages/database/src/portfolio-models.js';

const origin = 'http://127.0.0.1:3000';
let f: Awaited<ReturnType<typeof startPortfolioFixture>>;
let app: ReturnType<typeof createApp>;
let stockPolicy: { stockId: string; fingerprint: string }[];
let beforeRepository: (() => Promise<void>) | undefined;
beforeAll(async () => {
  f = await startPortfolioFixture();
});
beforeEach(async () => {
  await f.reset();
  beforeRepository = undefined;
  stockPolicy = [
    { stockId: privateIds.stockId, fingerprint: stockReferenceFingerprint(syntheticStock()) },
  ];
  app = createApp(
    parseEnvironment({
      NODE_ENV: 'test',
      LOG_LEVEL: 'silent',
      WEB_ORIGIN: origin,
      CSRF_SECRET: 'a'.repeat(64),
    }),
    f.runtime,
    undefined,
    undefined,
    {
      repository: async () => {
        await beforeRepository?.();
        return f.repository;
      },
      policy: () => ({ stocks: stockPolicy, calendars: [], priceSources: [] }),
    },
  );
});
afterAll(async () => {
  await f?.close();
});
async function client(actor = 0) {
  f.assertOwned();
  const raw = randomBytes(32).toString('base64url');
  const tokenHash = hashToken(raw);
  await f.models.Session.create({
    userId: f.actors[actor]!.ownerId,
    sessionTokenHash: tokenHash,
    expiresAt: new Date(Date.now() + 3600_000),
  });
  const agent = request.agent(app),
    cookie = `adb_session=${raw}`;
  const csrf = (await agent.get('/api/v1/auth/csrf').set('Cookie', cookie).expect(200)).body.data
    .csrfToken as string;
  const mutate = (
    method: 'post' | 'patch' | 'put',
    path: string,
    body: object,
    key: string = randomUUID(),
    version = 1,
  ) =>
    agent[method](path)
      .set('Cookie', cookie)
      .set('Origin', origin)
      .set('X-CSRF-Token', csrf)
      .set('Idempotency-Key', key)
      .set('If-Match', `"${version}"`)
      .send(body);
  const get = (path: string) => agent.get(path).set('Cookie', cookie);
  return { agent, cookie, csrf, tokenHash, mutate, get };
}
type Client = Awaited<ReturnType<typeof client>>;
async function create(c: Client, name = 'Synthetic planning portfolio', key = randomUUID()) {
  const r = await c.mutate('post', '/api/v1/portfolios', { name, type: 'SWING' }, key).expect(201);
  return r.body.data as { id: string; version: number; ownerId: string };
}
const allocation = (initialTarget = '123.45') => ({
  initialTarget,
  reason: 'Synthetic initial plan',
  expectedStreamRevision: 0,
  expectedFinancialCommandRevision: 0,
});
const pathFor = (id: string) => `/api/v1/portfolios/${id}/allocations/${privateIds.stockId}`;
it.each([0, 1])(
  'supports create/list/detail/rename for active actor %s without private internals',
  async (actor) => {
    const c = await client(actor),
      p = await create(c);
    expect(p.ownerId).toBe(f.actors[actor]!.ownerId);
    const r = await c.get(`/api/v1/portfolios/${p.id}`).expect(200);
    expect(r.headers.etag).toBe('"1"');
    expect(r.headers['cache-control']).toBe('no-store');
    expect(Object.keys(r.body.data).sort()).toEqual([
      'id',
      'name',
      'ownerId',
      'status',
      'type',
      'version',
    ]);
    expect((await c.get('/api/v1/portfolios').expect(200)).body.data).toHaveLength(1);
    const changed = await c
      .mutate('patch', `/api/v1/portfolios/${p.id}`, { name: 'Renamed' })
      .expect(200);
    expect(changed.body.data.version).toBe(2);
  },
);
it('keeps portfolio names unique per owner and supports stable bounded cursor pages', async () => {
  const c = await client(),
    other = await client(1);
  await create(c, 'Same');
  await create(c, 'Second');
  await create(other, 'Same');
  await c.mutate('post', '/api/v1/portfolios', { name: ' Same ', type: 'SWING' }).expect(409);
  const first = await c.get('/api/v1/portfolios?limit=1').expect(200);
  const second = await c
    .get(`/api/v1/portfolios?limit=1&cursor=${first.body.meta.nextCursor}`)
    .expect(200);
  expect(first.body.data[0].id).not.toBe(second.body.data[0].id);
  const last = await c
    .get(`/api/v1/portfolios?limit=1&cursor=${second.body.meta.nextCursor}`)
    .expect(200);
  expect(last.body).toEqual({ data: [], meta: { nextCursor: null } });
  expect((await other.get('/api/v1/portfolios').expect(200)).body.data).toHaveLength(1);
});
it('initializes exact owner-defined allocation without screening, positions, trades or accepted references', async () => {
  const c = await client(1),
    p = await create(c);
  const result = await c
    .mutate('put', pathFor(p.id), allocation('9007199254740993.01'))
    .expect(200);
  expect(result.body.data).toMatchObject({
    initialTargetPaise: '900719925474099301',
    currentTarget: '9007199254740993.01',
    allocationRevision: 1,
    streamRevision: 1,
    financialCommandRevision: 0,
    status: 'ALLOCATION_INITIALIZED',
    screeningReady: false,
    planningOnly: true,
  });
  expect((await c.get(pathFor(p.id)).expect(200)).body).toEqual(result.body);
  expect((await c.get(`/api/v1/portfolios/${p.id}/allocations`).expect(200)).body.data).toEqual([
    result.body.data,
  ]);
  for (const key of ['Trade', 'Position', 'CapitalLedger', 'TradeAudit', 'Reconciliation'] as const)
    expect(await f.privateModels[key].countDocuments({})).toBe(0);
  expect((await f.privateModels.Trigger.findOne({}))!.referenceState).toBe('UNKNOWN');
  expect(
    (await createMarketModels(f.connection).Stock.findById(privateIds.stockId))!.publication
      .derivedStatus,
  ).toBe('DEFERRED');
  const event = await f.privateModels.Event.findOne({ operation: 'INITIALIZE_ALLOCATION' });
  expect(event!.reason).toBe('Synthetic initial plan');
});
it('supports the forty-digit paise boundary exactly and explicit one-paise targets', async () => {
  const c = await client(),
    p = await create(c),
    other = await create(c, 'Other');
  expect(
    (await c.mutate('put', pathFor(p.id), allocation(`${'9'.repeat(38)}.99`)).expect(200)).body.data
      .currentTargetPaise,
  ).toBe('9'.repeat(40));
  expect(
    (await c.mutate('put', pathFor(other.id), allocation('0.01')).expect(200)).body.data
      .currentTargetPaise,
  ).toBe('1');
});
it('returns original create/update/allocation outcomes on exact retries before stale revisions', async () => {
  const c = await client(),
    createKey = randomUUID(),
    p = await create(c, 'Original', createKey);
  const updateKey = randomUUID(),
    update = { name: 'First rename' };
  const original = await c
    .mutate('patch', `/api/v1/portfolios/${p.id}`, update, updateKey)
    .expect(200);
  await c
    .mutate('patch', `/api/v1/portfolios/${p.id}`, { name: 'Later rename' }, randomUUID(), 2)
    .expect(200);
  expect(
    (await c.mutate('patch', `/api/v1/portfolios/${p.id}`, update, updateKey).expect(200)).body,
  ).toEqual(original.body);
  expect(await create(c, 'Original', createKey)).toEqual(p);
  const key = randomUUID();
  const a = await c.mutate('put', pathFor(p.id), allocation(), key, 3).expect(200);
  await c
    .mutate('patch', `/api/v1/portfolios/${p.id}`, { name: 'After planning' }, randomUUID(), 3)
    .expect(200);
  expect((await c.mutate('put', pathFor(p.id), allocation(), key, 3).expect(200)).body).toEqual(
    a.body,
  );
  expect(await f.privateModels.Allocation.countDocuments({})).toBe(1);
});
it('rejects changed idempotent payloads, new stale updates and allocation rebasing', async () => {
  const c = await client(),
    key = randomUUID(),
    p = await create(c, 'Original', key);
  expect(
    (
      await c
        .mutate('post', '/api/v1/portfolios', { name: 'Different', type: 'SWING' }, key)
        .expect(409)
    ).body.error.code,
  ).toBe('IDEMPOTENCY_CONFLICT');
  await c.mutate('patch', `/api/v1/portfolios/${p.id}`, { name: 'New' }).expect(200);
  expect(
    (await c.mutate('patch', `/api/v1/portfolios/${p.id}`, { name: 'Stale' }).expect(409)).body
      .error.code,
  ).toBe('VERSION_CONFLICT');
  await c.mutate('put', pathFor(p.id), allocation(), randomUUID(), 2).expect(200);
  expect(
    (
      await c
        .mutate(
          'put',
          pathFor(p.id),
          { ...allocation(), expectedStreamRevision: 1 },
          randomUUID(),
          2,
        )
        .expect(409)
    ).body.error.code,
  ).toBe('ALREADY_INITIALIZED');
});
it('serializes concurrent rename and initial-allocation commands', async () => {
  const c = await client(),
    p = await create(c);
  const renames = await Promise.all([
    c.mutate('patch', `/api/v1/portfolios/${p.id}`, { name: 'A' }),
    c.mutate('patch', `/api/v1/portfolios/${p.id}`, { name: 'B' }),
  ]);
  expect(renames.map((r) => r.status).sort()).toEqual([200, 409]);
  const jobs = await Promise.all([
    c.mutate('put', pathFor(p.id), allocation(), randomUUID(), 2),
    c.mutate('put', pathFor(p.id), allocation('200.01'), randomUUID(), 2),
  ]);
  expect(jobs.map((r) => r.status).sort()).toEqual([200, 409]);
  expect(await f.privateModels.Allocation.countDocuments({})).toBe(1);
});
it.each([0, 2])(
  'denies Admin actor %s all foreign parent reads and writes without versions',
  async (actor) => {
    const owner = await client(1),
      foreign = await client(actor),
      p = await create(owner);
    await owner.mutate('put', pathFor(p.id), allocation()).expect(200);
    for (const path of [
      `/api/v1/portfolios/${p.id}`,
      `/api/v1/portfolios/${p.id}/allocations`,
      pathFor(p.id),
    ]) {
      const r = await foreign.get(path).expect(404);
      expect(r.body.error).not.toHaveProperty('details');
    }
    await foreign.mutate('patch', `/api/v1/portfolios/${p.id}`, { name: 'Stolen' }).expect(404);
    await foreign.mutate('put', pathFor(p.id), allocation()).expect(404);
    expect((await foreign.get('/api/v1/portfolios').expect(200)).body.data).toEqual([]);
  },
);
it.each(['expired', 'revoked', 'disabled-user', 'disabled-family'] as const)(
  'rejects %s sessions on reads, writes and exact recovery',
  async (kind) => {
    const c = await client(),
      key = randomUUID(),
      p = await create(c, 'Before invalidation', key);
    if (kind === 'expired')
      await f.models.Session.updateOne(
        { sessionTokenHash: c.tokenHash },
        { $set: { expiresAt: new Date(0) } },
      );
    if (kind === 'revoked')
      await f.models.Session.updateOne(
        { sessionTokenHash: c.tokenHash },
        { $set: { revokedAt: new Date() } },
      );
    if (kind === 'disabled-user')
      await f.models.User.updateOne(
        { _id: f.actors[0]!.ownerId },
        { $set: { status: 'DISABLED' } },
      );
    if (kind === 'disabled-family')
      await f.models.Family.updateOne(
        { _id: f.actors[0]!.familyId },
        { $set: { status: 'DISABLED' } },
      );
    await c.get(`/api/v1/portfolios/${p.id}`).expect(401);
    await c
      .mutate('post', '/api/v1/portfolios', { name: 'Before invalidation', type: 'SWING' }, key)
      .expect(401);
  },
);
it('requires same-origin session-bound CSRF and UUID keys on every mutation', async () => {
  const c = await client(),
    p = await create(c);
  const commands: [string, string, object][] = [
    ['post', '/api/v1/portfolios', { name: 'Invalid', type: 'SWING' }],
    ['patch', `/api/v1/portfolios/${p.id}`, { name: 'Invalid' }],
    ['put', pathFor(p.id), allocation()],
  ];
  for (const [method, path, body] of commands) {
    for (const headers of [
      { Origin: origin },
      { Origin: 'https://foreign.invalid', 'X-CSRF-Token': c.csrf },
    ]) {
      await c.agent[method as 'post'](path)
        .set('Cookie', c.cookie)
        .set(headers)
        .send(body)
        .expect(403);
    }
    await c.agent[method as 'post'](path)
      .set('Cookie', c.cookie)
      .set('Origin', origin)
      .set('X-CSRF-Token', c.csrf)
      .set('If-Match', '"1"')
      .send(body)
      .expect(422);
  }
  await request(app).get('/api/v1/portfolios').expect(401);
  await request(app).put(pathFor(p.id)).send(allocation()).expect(401);
  await c.get('/api/v1/portfolios').set('Origin', 'https://foreign.invalid').expect(403);
});
it.each(['ownerId', 'familyId', 'role', 'verified', 'status', 'type'])(
  'rejects unauthorized update field %s',
  async (field) => {
    const c = await client(),
      p = await create(c);
    await c
      .mutate('patch', `/api/v1/portfolios/${p.id}`, { name: 'Untrusted', [field]: 'spoof' })
      .expect(422);
  },
);
it.each(['0', '-1', '1.001', '01', '1e2', 1])(
  'rejects invalid allocation capital %j without writes',
  async (initialTarget) => {
    const c = await client(),
      p = await create(c);
    await c.mutate('put', pathFor(p.id), { ...allocation(), initialTarget }).expect(422);
    expect(await f.privateModels.Allocation.countDocuments({})).toBe(0);
  },
);
it('rejects invalid pagination, IDs, versions, types, keys, oversized and malformed JSON', async () => {
  const c = await client(),
    p = await create(c);
  for (const query of [
    'limit=101',
    'limit=-1',
    'limit=1&limit=2',
    'cursor=untrusted',
    'ownerId=spoof',
  ])
    await c.get(`/api/v1/portfolios?${query}`).expect(422);
  await c.get('/api/v1/portfolios/invalid').expect(422);
  await c.mutate('post', '/api/v1/portfolios', { name: '', type: 'ADMIN' }).expect(422);
  await c
    .mutate('patch', `/api/v1/portfolios/${p.id}`, { name: 'No version' })
    .unset('If-Match')
    .expect(422);
  await c
    .mutate('post', '/api/v1/portfolios', { name: 'Bad key', type: 'SWING' }, 'not-uuid')
    .expect(422);
  await c.mutate('put', pathFor(p.id), { ...allocation(), verified: true }).expect(422);
  await c
    .mutate('post', '/api/v1/portfolios', { name: 'x'.repeat(40_000), type: 'SWING' })
    .expect(413);
  await c.agent
    .post('/api/v1/portfolios')
    .set('Content-Type', 'application/json')
    .send('{')
    .expect(400);
});
it('fails closed on missing, changed or inactive stock approvals without seeding references', async () => {
  const c = await client(),
    p = await create(c);
  stockPolicy = [];
  await c.mutate('put', pathFor(p.id), allocation()).expect(503);
  stockPolicy = [{ stockId: privateIds.stockId, fingerprint: 'f'.repeat(64) }];
  await c.mutate('put', pathFor(p.id), allocation()).expect(503);
  stockPolicy = [
    {
      stockId: privateIds.stockId,
      fingerprint: stockReferenceFingerprint({ ...syntheticStock(), status: 'INACTIVE' }),
    },
  ];
  const stock = createMarketModels(f.connection).Stock;
  await stock.collection.updateOne(
    { _id: new f.connection.base.Types.ObjectId(privateIds.stockId) },
    { $set: { status: 'INACTIVE' } },
  );
  try {
    await c.mutate('put', pathFor(p.id), allocation()).expect(503);
  } finally {
    await stock.collection.updateOne(
      { _id: new f.connection.base.Types.ObjectId(privateIds.stockId) },
      { $set: { status: 'ACTIVE' } },
    );
  }
  expect(await f.privateModels.Allocation.countDocuments({})).toBe(0);
});
it('rolls back allocation, trigger and parent fence when durable receipt insertion fails', async () => {
  const c = await client(),
    p = await create(c);
  const spy = vi
    .spyOn(f.privateModels.Receipt.collection, 'insertOne')
    .mockRejectedValueOnce(new Error('Synthetic failure'));
  try {
    await c.mutate('put', pathFor(p.id), allocation()).expect(503);
  } finally {
    spy.mockRestore();
  }
  expect(await f.privateModels.Allocation.countDocuments({})).toBe(0);
  expect(await f.privateModels.Trigger.countDocuments({})).toBe(0);
  expect((await f.repository.getPortfolio(c.tokenHash, p.id)).mutationFence).toBe(0);
});
it('recovers committed allocation after lost acknowledgements without duplicate state or audit', async () => {
  const c = await client(),
    p = await create(c),
    start = f.connection.startSession.bind(f.connection);
  const spy = vi.spyOn(f.connection, 'startSession').mockImplementationOnce(async (...args) => {
    const session = await start(...args),
      commit = session.commitTransaction.bind(session);
    let committed = false;
    session.commitTransaction = async () => {
      if (!committed) {
        await commit();
        committed = true;
      }
      throw Object.assign(new Error('Synthetic lost ack'), {
        hasErrorLabel: (label: string) => label === 'UnknownTransactionCommitResult',
      });
    };
    return session;
  });
  try {
    await c.mutate('put', pathFor(p.id), allocation()).expect(200);
  } finally {
    spy.mockRestore();
  }
  expect(await f.privateModels.Allocation.countDocuments({})).toBe(1);
  expect(await f.privateModels.Event.countDocuments({ operation: 'INITIALIZE_ALLOCATION' })).toBe(
    1,
  );
});
it('returns unavailable for missing/incompatible storage while login health remain independent', async () => {
  const c = await client();
  f.assertOwned();
  await f.privateModels.Allocation.collection.drop();
  try {
    await c.get('/api/v1/portfolios').expect(503);
    await c.get('/api/v1/auth/me').expect(200);
    expect(await f.connection.db!.listCollections({ name: 'allocationTargets' }).hasNext()).toBe(
      false,
    );
  } finally {
    await preparePortfolioStorage(f.connection, true);
  }
  await f.privateModels.Portfolio.collection.dropIndex('private_portfolio_name');
  try {
    expect((await c.get('/api/v1/portfolios').expect(503)).body.error.code).toBe(
      'PORTFOLIO_STORAGE_UNAVAILABLE',
    );
    expect(
      (await f.privateModels.Portfolio.listIndexes()).some(
        (i) => i.name === 'private_portfolio_name',
      ),
    ).toBe(false);
    await c.get('/api/v1/auth/me').expect(200);
    await c.get('/api/v1/health').expect(200);
  } finally {
    await preparePortfolioStorage(f.connection, true);
  }
  await f.connection.db!.command({
    collMod: 'portfolios',
    validator: { $jsonSchema: { bsonType: 'object', required: ['unrecognized'] } },
  });
  try {
    await c.get('/api/v1/portfolios').expect(503);
  } finally {
    await f.connection.db!.command({
      collMod: 'portfolios',
      validator: portfolioValidator('Portfolio'),
    });
  }
});
it('requires explicit recognized v1 audit-validator upgrade; reads never mutate it', async () => {
  const c = await client();
  for (const key of ['Event', 'Receipt'] as const)
    await f.connection.db!.command({
      collMod: f.privateModels[key].collection.collectionName,
      validator: portfolioValidator(key, true),
    });
  try {
    const dry = await preparePortfolioStorage(f.connection);
    expect(dry.upgrades.sort()).toEqual(['portfolioCommandReceipts', 'portfolioEvents']);
    await c.get('/api/v1/portfolios').expect(503);
    expect((await inspectPortfolioStorage(f.connection)).upgrades).toHaveLength(2);
  } finally {
    await preparePortfolioStorage(f.connection, true);
  }
  await c.get('/api/v1/portfolios').expect(200);
});
it('initializes an existing empty stream while preserving its separate reference and rejecting missing control', async () => {
  const c = await client(),
    p = await create(c);
  await f.repository.createStockStream(c.tokenHash, randomUUID(), {
    portfolioId: p.id,
    stockId: privateIds.stockId,
    expectedPortfolioVersion: 1,
  });
  await f.repository.fenceStockStream(c.tokenHash, randomUUID(), {
    portfolioId: p.id,
    stockId: privateIds.stockId,
    expectedPortfolioVersion: 1,
    expectedStreamRevision: 0,
    expectedFinancialCommandRevision: 0,
  });
  const reference = await f.privateModels.Trigger.findOne({});
  const input = { ...allocation(), expectedStreamRevision: 1 };
  await f.privateModels.Trigger.collection.deleteOne({ _id: reference!._id });
  await c.mutate('put', pathFor(p.id), input).expect(503);
  expect((await f.privateModels.Allocation.findOne({}))!.initialTargetPaise).toBeNull();
  await f.privateModels.Trigger.collection.insertOne(reference!.toObject({ transform: false }));
  const result = await c.mutate('put', pathFor(p.id), input).expect(200);
  expect(result.body.data).toMatchObject({
    streamRevision: 2,
    allocationRevision: 1,
    financialCommandRevision: 0,
  });
  expect((await f.privateModels.Trigger.findOne({}))!.toObject()).toEqual(reference!.toObject());
});
it('bounds allocation pagination under the authorized parent snapshot', async () => {
  const c = await client(),
    p = await create(c),
    stock = createMarketModels(f.connection).Stock;
  const extraId = '9'.repeat(24),
    metadata = { ...syntheticStock(), symbol: 'SYNTHPLAN' };
  await stock.create({ _id: extraId, ...metadata });
  stockPolicy.push({ stockId: extraId, fingerprint: stockReferenceFingerprint(metadata) });
  try {
    await c.mutate('put', pathFor(p.id), allocation()).expect(200);
    await c
      .mutate('put', `/api/v1/portfolios/${p.id}/allocations/${extraId}`, allocation('1.01'))
      .expect(200);
    const base = `/api/v1/portfolios/${p.id}/allocations?limit=1`;
    const first = await c.get(base).expect(200),
      second = await c.get(`${base}&cursor=${first.body.meta.nextCursor}`).expect(200);
    expect(first.body.data).toHaveLength(1);
    expect(second.body.data).toHaveLength(1);
    expect(first.body.data[0].stockId).not.toBe(second.body.data[0].stockId);
  } finally {
    f.assertOwned();
    await stock.collection.deleteOne({ _id: new f.connection.base.Types.ObjectId(extraId) });
  }
});
it('rechecks authority after HTTP authentication and prevents mutation after session revocation', async () => {
  const c = await client(),
    p = await create(c);
  beforeRepository = async () => {
    await f.models.Session.updateOne(
      { sessionTokenHash: c.tokenHash },
      { $set: { revokedAt: new Date() } },
    );
  };
  // Same signed CSRF context; the second live repository check is the security boundary.
  await c.mutate('put', pathFor(p.id), allocation()).expect(401);
  expect(await f.privateModels.Allocation.countDocuments({})).toBe(0);
});
it('retains an uncertain allocation command and recovers it with the same UUID', async () => {
  const c = await client(),
    p = await create(c),
    start = f.connection.startSession.bind(f.connection),
    key = randomUUID();
  const spy = vi
    .spyOn(f.connection, 'startSession')
    .mockImplementationOnce(async (...args) => {
      const session = await start(...args),
        commit = session.commitTransaction.bind(session);
      let committed = false;
      session.commitTransaction = async () => {
        if (!committed) {
          await commit();
          committed = true;
        }
        throw Object.assign(new Error('Synthetic uncertainty'), {
          hasErrorLabel: (label: string) => label === 'UnknownTransactionCommitResult',
        });
      };
      return session;
    })
    .mockRejectedValueOnce(new Error('Synthetic recovery outage'));
  try {
    expect(
      (await c.mutate('put', pathFor(p.id), allocation(), key).expect(503)).body.error.code,
    ).toBe('COMMAND_OUTCOME_UNCERTAIN');
  } finally {
    spy.mockRestore();
  }
  const result = await c.mutate('put', pathFor(p.id), allocation(), key).expect(200);
  expect(result.body.data.currentTargetPaise).toBe('12345');
  expect(await f.privateModels.Event.countDocuments({ operation: 'INITIALIZE_ALLOCATION' })).toBe(
    1,
  );
});
it('logout prevents future portfolio access and unsupported lifecycle routes remain unmounted', async () => {
  const c = await client(),
    p = await create(c);
  await c.agent.delete(`/api/v1/portfolios/${p.id}`).set('Cookie', c.cookie).expect(404);
  await c.agent.post(`/api/v1/portfolios/${p.id}/archive`).set('Cookie', c.cookie).expect(404);
  await c.agent
    .post('/api/v1/auth/logout')
    .set('Cookie', c.cookie)
    .set('Origin', origin)
    .set('X-CSRF-Token', c.csrf)
    .send({})
    .expect(204);
  await c.get(`/api/v1/portfolios/${p.id}`).expect(401);
});
it('throttles per-owner mutations and keeps later financial routes unavailable', async () => {
  const c = await client();
  for (let n = 0; n < 30; n++)
    await c.mutate('post', '/api/v1/portfolios', { name: '', type: 'SWING' }).expect(422);
  await c.mutate('post', '/api/v1/portfolios', { name: 'Throttled', type: 'SWING' }).expect(429);
  for (const path of ['/api/v1/portfolios/example/triggers/seed'])
    await c.agent.post(path).set('Cookie', c.cookie).send({}).expect(404);
  await c.get('/api/v1/health').expect(200);
});
