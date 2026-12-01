import { randomBytes } from 'node:crypto';
import {
  createPortfolioModels,
  preparePortfolioStorage,
  createPortfolioRepository,
  createMarketModels,
  prepareMarketStorage,
} from '@darvas/database';
import { privateRecords, privateIds } from '../../packages/contracts/tests/portfolio-fixtures.js';
import { syntheticStock } from './market-records.js';
import { startAuthFixture } from './mongo.js';

export async function startPortfolioFixture() {
  const f = await startAuthFixture();
  try {
    f.assertOwned();
    await preparePortfolioStorage(f.connection, true);
    await prepareMarketStorage(f.connection, true);
    await createMarketModels(f.connection).Stock.create({
      _id: privateIds.stockId,
      ...syntheticStock(),
    });
    const primary = (await f.models.User.findOne({ role: 'ADMIN' }).select('+passwordHash'))!;
    const foreignUserId = new f.connection.base.Types.ObjectId();
    const foreignFamily = await f.models.Family.create({
      name: 'Synthetic other family',
      createdBy: foreignUserId,
      status: 'ACTIVE',
    });
    const member = await f.models.User.create({
      familyId: primary.familyId,
      displayName: 'Synthetic member',
      emailNormalized: 'member@synthetic.invalid',
      passwordHash: primary.passwordHash,
      role: 'MEMBER',
      status: 'ACTIVE',
    });
    const other = await f.models.User.create({
      _id: foreignUserId,
      familyId: foreignFamily._id,
      displayName: 'Synthetic foreign admin',
      emailNormalized: 'other@synthetic.invalid',
      passwordHash: primary.passwordHash,
      role: 'ADMIN',
      status: 'ACTIVE',
    });
    const actors = [primary, member, other].map((u) => ({
      ownerId: u._id.toHexString(),
      familyId: u.familyId.toHexString(),
      role: u.role,
      tokenHash: randomBytes(32).toString('hex'),
    }));
    const models = createPortfolioModels(f.connection);
    async function reset() {
      f.assertOwned();
      for (const model of Object.values(models)) await model.collection.deleteMany({});
      for (const a of actors) {
        await f.models.User.collection.updateOne(
          { _id: new f.connection.base.Types.ObjectId(a.ownerId) },
          {
            $set: {
              familyId: new f.connection.base.Types.ObjectId(a.familyId),
              status: 'ACTIVE',
              role: a.role,
            },
          },
        );
        await f.models.Family.updateOne({ _id: a.familyId }, { $set: { status: 'ACTIVE' } });
        await f.models.Session.updateOne(
          { sessionTokenHash: a.tokenHash },
          {
            $set: {
              userId: a.ownerId,
              expiresAt: new Date(Date.now() + 8 * 3600_000),
              revokedAt: null,
            },
          },
          { upsert: true },
        );
      }
    }
    await reset();
    return {
      ...f,
      models: f.models,
      privateModels: models,
      actors,
      reset,
      repository: createPortfolioRepository(f.connection),
    };
  } catch (error) {
    await f.close();
    throw error;
  }
}
export function scopedPrivateRecords(scope: {
  ownerId: string;
  familyId: string;
  portfolioId: string;
}) {
  const replace = (value: unknown): unknown => {
    if (typeof value === 'string') {
      for (const key of ['ownerId', 'familyId', 'portfolioId'] as const)
        if (value === privateIds[key]) return scope[key];
      return value;
    }
    if (Array.isArray(value)) return value.map(replace);
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, replace(v)]));
    return value;
  };
  return replace(privateRecords()) as Record<
    keyof ReturnType<typeof privateRecords>,
    Record<string, unknown>
  >;
}
