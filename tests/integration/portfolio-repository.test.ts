import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { parseEnvironment } from '../../apps/api/src/config/env.js';
import request from 'supertest';
import { startPortfolioFixture, scopedPrivateRecords } from '../support/portfolio-fixtures.js';
import { privateIds } from '../../packages/contracts/tests/portfolio-fixtures.js';

let f: Awaited<ReturnType<typeof startPortfolioFixture>>;
beforeAll(async () => {
  f = await startPortfolioFixture();
});
beforeEach(async () => {
  await f.reset();
});
afterAll(async () => {
  await f?.close();
});
const create = (actor = 0, name = 'Synthetic portfolio') =>
  f.repository.createPortfolio(f.actors[actor]!.tokenHash, randomUUID(), { name, type: 'SWING' });
async function stream(actor = 0) {
  const result = await create(actor);
  return f.repository.createStockStream(f.actors[actor]!.tokenHash, randomUUID(), {
    portfolioId: result.portfolio.portfolioId,
    stockId: privateIds.stockId,
    expectedPortfolioVersion: 1,
  });
}
it.each([0, 1])(
  'lets an active %s actor create and manage only their own portfolio metadata',
  async (actor) => {
    const result = await create(actor);
    expect(result.portfolio).toMatchObject({
      ownerId: f.actors[actor]!.ownerId,
      familyId: f.actors[actor]!.familyId,
      version: 1,
      mutationFence: 0,
    });
    const renamed = await f.repository.renamePortfolio(f.actors[actor]!.tokenHash, randomUUID(), {
      portfolioId: result.portfolio.portfolioId,
      name: 'Renamed artificial portfolio',
      expectedPortfolioVersion: 1,
    });
    expect(renamed.portfolio).toMatchObject({ version: 2, mutationFence: 1 });
    expect(
      await f.repository.getPortfolio(f.actors[actor]!.tokenHash, result.portfolio.portfolioId),
    ).toEqual(renamed.portfolio);
  },
);
it('supports multiple portfolios, stable pagination and owner-scoped names', async () => {
  await create(0, 'Same name');
  await create(0, 'Another name');
  await create(1, 'Same name');
  await expect(create(0, 'Same name')).rejects.toThrow('ALREADY_EXISTS');
  await expect(create(0, ' Same name ')).rejects.toThrow('ALREADY_EXISTS');
  const first = await f.repository.listPortfolios(f.actors[0]!.tokenHash, { limit: 1 });
  const second = await f.repository.listPortfolios(f.actors[0]!.tokenHash, {
    limit: 1,
    afterId: first[0]!.portfolioId,
  });
  expect(first).toHaveLength(1);
  expect(second).toHaveLength(1);
  expect(first[0]!.portfolioId).not.toBe(second[0]!.portfolioId);
  expect(await f.repository.listPortfolios(f.actors[1]!.tokenHash)).toHaveLength(1);
});
it.each([0, 2])(
  'denies Admin %s read/update/list access to another owner without disclosing versions',
  async (actor) => {
    const result = await create(1);
    await expect(
      f.repository.getPortfolio(f.actors[actor]!.tokenHash, result.portfolio.portfolioId),
    ).rejects.toThrow(/^NOT_FOUND$/);
    await expect(
      f.repository.renamePortfolio(f.actors[actor]!.tokenHash, randomUUID(), {
        portfolioId: result.portfolio.portfolioId,
        name: 'Unauthorized',
        expectedPortfolioVersion: 1,
      }),
    ).rejects.toThrow(/^NOT_FOUND$/);
    await expect(
      f.repository.listRecords(f.actors[actor]!.tokenHash, result.portfolio.portfolioId, 'Event'),
    ).rejects.toThrow(/^NOT_FOUND$/);
    expect(await f.repository.listPortfolios(f.actors[actor]!.tokenHash)).toHaveLength(0);
  },
);
it.each(['ownerId', 'familyId', 'role', 'verified', 'initialTargetPaise'])(
  'rejects client authority/financial field %s',
  async (field) => {
    await expect(
      f.repository.createPortfolio(f.actors[0]!.tokenHash, randomUUID(), {
        name: 'Invalid input',
        type: 'SWING',
        [field]: 'invented',
      }),
    ).rejects.toThrow('PORTFOLIO_VALIDATION_FAILED');
    expect(await f.privateModels.Portfolio.countDocuments({})).toBe(0);
  },
);
it('returns the original receipt before a now-stale revision, without new audit or fence increments', async () => {
  const initial = await create();
  const key = randomUUID();
  const intent = {
    portfolioId: initial.portfolio.portfolioId,
    name: 'Original successful rename',
    expectedPortfolioVersion: 1,
  };
  const original = await f.repository.renamePortfolio(f.actors[0]!.tokenHash, key, intent);
  await f.repository.renamePortfolio(f.actors[0]!.tokenHash, randomUUID(), {
    portfolioId: initial.portfolio.portfolioId,
    name: 'Later metadata',
    expectedPortfolioVersion: 2,
  });
  expect(await f.repository.renamePortfolio(f.actors[0]!.tokenHash, key, intent)).toEqual(original);
  expect(await f.privateModels.Event.countDocuments({})).toBe(3);
  expect(
    (await f.repository.getPortfolio(f.actors[0]!.tokenHash, initial.portfolio.portfolioId))
      .version,
  ).toBe(3);
});
it('conflicts changed intent or operation under the same owner key', async () => {
  const key = randomUUID();
  const initial = await f.repository.createPortfolio(f.actors[0]!.tokenHash, key, {
    name: 'Original',
    type: 'SWING',
  });
  await expect(
    f.repository.createPortfolio(f.actors[0]!.tokenHash, key, { name: 'Changed', type: 'SWING' }),
  ).rejects.toThrow('IDEMPOTENCY_CONFLICT');
  await expect(
    f.repository.renamePortfolio(f.actors[0]!.tokenHash, key, {
      portfolioId: initial.portfolio.portfolioId,
      name: 'Another operation',
      expectedPortfolioVersion: 1,
    }),
  ).rejects.toThrow('IDEMPOTENCY_CONFLICT');
});
it('scopes receipt keys by owner, not by role or family', async () => {
  const key = randomUUID();
  const intent = { name: 'Same intent', type: 'SWING' };
  const a = await f.repository.createPortfolio(f.actors[0]!.tokenHash, key, intent);
  const b = await f.repository.createPortfolio(f.actors[1]!.tokenHash, key, intent);
  expect(a.portfolio.portfolioId).not.toBe(b.portfolio.portfolioId);
  expect(await f.privateModels.Receipt.countDocuments({})).toBe(2);
});
it('rejects reuse across two owned portfolios without unscoped receipt lookup or partial rename', async () => {
  const key = randomUUID();
  await f.repository.createPortfolio(f.actors[0]!.tokenHash, key, {
    name: 'Original key resource',
    type: 'SWING',
  });
  const other = await create(0, 'Other resource');
  await expect(
    f.repository.renamePortfolio(f.actors[0]!.tokenHash, key, {
      portfolioId: other.portfolio.portfolioId,
      name: 'Must roll back',
      expectedPortfolioVersion: 1,
    }),
  ).rejects.toThrow('IDEMPOTENCY_CONFLICT');
  expect(
    (await f.repository.getPortfolio(f.actors[0]!.tokenHash, other.portfolio.portfolioId)).name,
  ).toBe('Other resource');
});
it('normalizes valid UUID key casing before durable lookup', async () => {
  const key = 'abcdefab-cdef-4abc-8def-abcdefabcdef',
    intent = { name: 'Canonical key', type: 'SWING' };
  const original = await f.repository.createPortfolio(f.actors[0]!.tokenHash, key, intent);
  expect(
    await f.repository.createPortfolio(f.actors[0]!.tokenHash, key.toUpperCase(), intent),
  ).toEqual(original);
  expect(await f.privateModels.Receipt.countDocuments({})).toBe(1);
});
it('arbitrates concurrent identical creation without duplicate parents, events or receipts', async () => {
  const key = randomUUID(),
    intent = { name: 'Concurrent identical', type: 'SWING' };
  const results = await Promise.all([
    f.repository.createPortfolio(f.actors[0]!.tokenHash, key, intent),
    f.repository.createPortfolio(f.actors[0]!.tokenHash, key, intent),
  ]);
  expect(results[0]).toEqual(results[1]);
  for (const model of [f.privateModels.Portfolio, f.privateModels.Event, f.privateModels.Receipt])
    expect(await model.countDocuments({})).toBe(1);
});
it('rejects a newly submitted stale metadata revision without partial changes', async () => {
  const initial = await create();
  await expect(
    f.repository.renamePortfolio(f.actors[0]!.tokenHash, randomUUID(), {
      portfolioId: initial.portfolio.portfolioId,
      name: 'Stale',
      expectedPortfolioVersion: 0,
    }),
  ).rejects.toThrow('PORTFOLIO_VALIDATION_FAILED');
  await f.repository.renamePortfolio(f.actors[0]!.tokenHash, randomUUID(), {
    portfolioId: initial.portfolio.portfolioId,
    name: 'Current',
    expectedPortfolioVersion: 1,
  });
  await expect(
    f.repository.renamePortfolio(f.actors[0]!.tokenHash, randomUUID(), {
      portfolioId: initial.portfolio.portfolioId,
      name: 'Stale',
      expectedPortfolioVersion: 1,
    }),
  ).rejects.toThrow('VERSION_CONFLICT');
  expect(await f.privateModels.Event.countDocuments({})).toBe(2);
});
it('initializes only empty controls with UNKNOWN reference and no financial writes or revisions', async () => {
  const result = await stream();
  expect(result.stream).toMatchObject({
    capitalPhase: 'UNINITIALIZED',
    initialTargetPaise: null,
    currentTargetPaise: null,
    allocationRevision: 0,
    financialCommandRevision: 0,
    streamRevision: 0,
  });
  expect(
    (
      await f.repository.listRecords(
        f.actors[0]!.tokenHash,
        result.portfolio.portfolioId,
        'Trigger',
      )
    )[0]!.record,
  ).toMatchObject({ referenceState: 'UNKNOWN', lastAcceptedTrigger: null, acceptedEventId: null });
  for (const model of [
    f.privateModels.Trade,
    f.privateModels.Position,
    f.privateModels.CapitalLedger,
    f.privateModels.Reconciliation,
  ])
    expect(await model.countDocuments({})).toBe(0);
});
it('does not create missing stock references and rolls back the parent fence on failure', async () => {
  const initial = await create();
  await expect(
    f.repository.createStockStream(f.actors[0]!.tokenHash, randomUUID(), {
      portfolioId: initial.portfolio.portfolioId,
      stockId: 'f'.repeat(24),
      expectedPortfolioVersion: 1,
    }),
  ).rejects.toThrow('STOCK_REFERENCE_UNAVAILABLE');
  expect(
    (await f.repository.getPortfolio(f.actors[0]!.tokenHash, initial.portfolio.portfolioId))
      .mutationFence,
  ).toBe(0);
  expect(await f.privateModels.Allocation.countDocuments({})).toBe(0);
});
it('fences concurrent stream updates and preserves separate financial revisions', async () => {
  const initial = await stream();
  const intent = {
    portfolioId: initial.portfolio.portfolioId,
    stockId: privateIds.stockId,
    expectedPortfolioVersion: 1,
    expectedStreamRevision: 0,
    expectedFinancialCommandRevision: 0,
  };
  const attempts = await Promise.allSettled([
    f.repository.fenceStockStream(f.actors[0]!.tokenHash, randomUUID(), intent),
    f.repository.fenceStockStream(f.actors[0]!.tokenHash, randomUUID(), intent),
  ]);
  expect(attempts.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(attempts.filter((r) => r.status === 'rejected').map((r) => r.reason.message)).toEqual([
    'VERSION_CONFLICT',
  ]);
  const current = await f.repository.listRecords(
    f.actors[0]!.tokenHash,
    initial.portfolio.portfolioId,
    'Allocation',
  );
  expect(current[0]!.record).toMatchObject({
    streamRevision: 1,
    allocationRevision: 0,
    financialCommandRevision: 0,
  });
  expect(
    (await f.repository.getPortfolio(f.actors[0]!.tokenHash, initial.portfolio.portfolioId))
      .mutationFence,
  ).toBe(2);
  expect(await f.privateModels.Event.countDocuments({})).toBe(3);
});
it('rejects financial-revision conflicts even when the stream fence matches', async () => {
  const initial = await stream();
  await expect(
    f.repository.fenceStockStream(f.actors[0]!.tokenHash, randomUUID(), {
      portfolioId: initial.portfolio.portfolioId,
      stockId: privateIds.stockId,
      expectedPortfolioVersion: 1,
      expectedStreamRevision: 0,
      expectedFinancialCommandRevision: 1,
    }),
  ).rejects.toThrow('VERSION_CONFLICT');
  expect(
    (await f.repository.getPortfolio(f.actors[0]!.tokenHash, initial.portfolio.portfolioId))
      .mutationFence,
  ).toBe(1);
});
it('rolls back the parent, journal and receipt together if durable audit insertion fails', async () => {
  const insert = vi
    .spyOn(f.privateModels.Receipt.collection, 'insertOne')
    .mockRejectedValueOnce(new Error('Artificial write failure'));
  try {
    await expect(create()).rejects.toThrow('PORTFOLIO_STORAGE_UNAVAILABLE');
  } finally {
    insert.mockRestore();
  }
  for (const model of [f.privateModels.Portfolio, f.privateModels.Event, f.privateModels.Receipt])
    expect(await model.countDocuments({})).toBe(0);
});
function uncertain() {
  return Object.assign(new Error('Artificial lost acknowledgement'), {
    hasErrorLabel: (label: string) => label === 'UnknownTransactionCommitResult',
  });
}
it('recovers a real committed outcome after lost acknowledgements without replaying mutation', async () => {
  const start = f.connection.startSession.bind(f.connection);
  const spy = vi.spyOn(f.connection, 'startSession').mockImplementationOnce(async (...args) => {
    const session = await start(...args);
    const commit = session.commitTransaction.bind(session);
    let committed = false;
    session.commitTransaction = async () => {
      if (!committed) {
        await commit();
        committed = true;
      }
      throw uncertain();
    };
    return session;
  });
  const key = randomUUID(),
    intent = { name: 'Recovered original', type: 'SWING' };
  try {
    const result = await f.repository.createPortfolio(f.actors[0]!.tokenHash, key, intent);
    expect(await f.repository.createPortfolio(f.actors[0]!.tokenHash, key, intent)).toEqual(result);
    for (const model of [f.privateModels.Portfolio, f.privateModels.Event, f.privateModels.Receipt])
      expect(await model.countDocuments({})).toBe(1);
  } finally {
    spy.mockRestore();
  }
});
it('reports uncertainty when durable recovery cannot read, then recovers with the same key', async () => {
  const start = f.connection.startSession.bind(f.connection);
  const spy = vi
    .spyOn(f.connection, 'startSession')
    .mockImplementationOnce(async (...args) => {
      const session = await start(...args);
      const commit = session.commitTransaction.bind(session);
      let committed = false;
      session.commitTransaction = async () => {
        if (!committed) {
          await commit();
          committed = true;
        }
        throw uncertain();
      };
      return session;
    })
    .mockRejectedValueOnce(new Error('Artificial recovery outage'));
  const key = randomUUID(),
    intent = { name: 'Uncertain original', type: 'SWING' };
  try {
    await expect(f.repository.createPortfolio(f.actors[0]!.tokenHash, key, intent)).rejects.toThrow(
      'COMMAND_OUTCOME_UNCERTAIN',
    );
  } finally {
    spy.mockRestore();
  }
  const result = await f.repository.createPortfolio(f.actors[0]!.tokenHash, key, intent);
  expect(result.portfolio.name).toBe(intent.name);
  expect(await f.privateModels.Portfolio.countDocuments({})).toBe(1);
});
it('never reruns a possibly committed callback when receipt recovery finds no outcome', async () => {
  const start = f.connection.startSession.bind(f.connection);
  const writes = vi.spyOn(f.privateModels.Portfolio.collection, 'insertOne');
  const sessions = vi
    .spyOn(f.connection, 'startSession')
    .mockImplementationOnce(async (...args) => {
      const session = await start(...args);
      session.commitTransaction = async () => {
        throw uncertain();
      };
      return session;
    });
  try {
    await expect(create()).rejects.toThrow('COMMAND_OUTCOME_UNCERTAIN');
    expect(writes).toHaveBeenCalledTimes(1);
    expect(await f.privateModels.Portfolio.countDocuments({})).toBe(0);
  } finally {
    writes.mockRestore();
    sessions.mockRestore();
  }
});
it.each(['expired', 'revoked', 'disabled-user', 'disabled-family', 'missing'] as const)(
  'rejects %s authority on fresh writes and original-receipt recovery',
  async (kind) => {
    const key = randomUUID(),
      intent = { name: 'Authorized once', type: 'SWING' };
    await f.repository.createPortfolio(f.actors[0]!.tokenHash, key, intent);
    const actor = f.actors[0]!;
    if (kind === 'expired')
      await f.models.Session.updateOne(
        { sessionTokenHash: actor.tokenHash },
        { $set: { expiresAt: new Date(0) } },
      );
    if (kind === 'revoked')
      await f.models.Session.updateOne(
        { sessionTokenHash: actor.tokenHash },
        { $set: { revokedAt: new Date() } },
      );
    if (kind === 'disabled-user')
      await f.models.User.updateOne({ _id: actor.ownerId }, { $set: { status: 'DISABLED' } });
    if (kind === 'disabled-family')
      await f.models.Family.updateOne({ _id: actor.familyId }, { $set: { status: 'DISABLED' } });
    const token = kind === 'missing' ? 'f'.repeat(64) : actor.tokenHash;
    await expect(f.repository.createPortfolio(token, key, intent)).rejects.toThrow('UNAUTHORIZED');
    await expect(f.repository.listPortfolios(token)).rejects.toThrow('UNAUTHORIZED');
  },
);
it('constrains private financial/audit reads by parent, owner and family', async () => {
  const a = await create(1, 'First'),
    b = await create(1, 'Second');
  const records = scopedPrivateRecords({ ...f.actors[1]!, portfolioId: a.portfolio.portfolioId });
  f.assertOwned();
  const doc = new f.privateModels.Trade(records.Trade);
  await doc.validate();
  await f.privateModels.Trade.collection.insertOne({
    ...doc.toObject({ transform: false }),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  const audit = new f.privateModels.TradeAudit(records.TradeAudit);
  await audit.validate();
  await f.privateModels.TradeAudit.collection.insertOne({
    ...audit.toObject({ transform: false }),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  expect(
    await f.repository.listRecords(f.actors[1]!.tokenHash, a.portfolio.portfolioId, 'Trade'),
  ).toHaveLength(1);
  await expect(
    f.repository.getRecord(
      f.actors[1]!.tokenHash,
      b.portfolio.portfolioId,
      'Trade',
      doc._id.toHexString(),
    ),
  ).rejects.toThrow('NOT_FOUND');
  await expect(
    f.repository.getRecord(
      f.actors[0]!.tokenHash,
      a.portfolio.portfolioId,
      'Trade',
      doc._id.toHexString(),
    ),
  ).rejects.toThrow('NOT_FOUND');
  expect(
    await f.repository.getRecord(
      f.actors[1]!.tokenHash,
      a.portfolio.portfolioId,
      'TradeAudit',
      audit._id.toHexString(),
    ),
  ).toMatchObject({ ownerId: f.actors[1]!.ownerId });
  await expect(
    f.repository.getRecord(
      f.actors[0]!.tokenHash,
      a.portfolio.portfolioId,
      'TradeAudit',
      audit._id.toHexString(),
    ),
  ).rejects.toThrow('NOT_FOUND');
  await expect(
    f.repository.getRecord(
      f.actors[2]!.tokenHash,
      a.portfolio.portfolioId,
      'TradeAudit',
      audit._id.toHexString(),
    ),
  ).rejects.toThrow('NOT_FOUND');
  await f.privateModels.Trade.collection.updateOne(
    { _id: doc._id },
    { $set: { familyId: new f.connection.base.Types.ObjectId(f.actors[2]!.familyId) } },
  );
  expect(
    await f.repository.listRecords(f.actors[1]!.tokenHash, a.portfolio.portfolioId, 'Trade'),
  ).toHaveLength(0);
});
it('stores no session hash in private audit or receipts and returns immutable plain DTOs', async () => {
  const result = await create();
  expect(Object.isFrozen(result.portfolio)).toBe(true);
  const events = await f.repository.listRecords(
    f.actors[0]!.tokenHash,
    result.portfolio.portfolioId,
    'Event',
  );
  const receipts = await f.repository.listRecords(
    f.actors[0]!.tokenHash,
    result.portfolio.portfolioId,
    'Receipt',
  );
  expect(JSON.stringify({ events, receipts, result })).not.toContain(f.actors[0]!.tokenHash);
});
it('leaves all portfolio/trade/charge/trigger HTTP routes unmounted', async () => {
  const app = createApp(parseEnvironment({ NODE_ENV: 'test', LOG_LEVEL: 'silent' }));
  for (const path of [
    '/api/v1/portfolios',
    '/api/v1/trades/buys',
    '/api/v1/trades/sells',
    '/api/v1/portfolios/example/triggers/seed',
  ])
    expect((await request(app).post(path).send({})).status).toBe(404);
  expect((await request(app).get('/api/v1/health')).status).toBe(200);
});
