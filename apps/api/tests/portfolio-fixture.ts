import { preparePortfolioStorage, createPortfolioRepository } from '@darvas/database';
import type { startAuthFixture } from '../../../tests/support/mongo.js';
import type { MarketDependencies } from '../src/modules/imports/service.js';
/** Startup-only test preparation. Never part of production composition or manual seeding. */
export async function portfolioTestDependencies(
  f: Awaited<ReturnType<typeof startAuthFixture>>,
  policy: MarketDependencies['policy'],
) {
  f.assertOwned();
  await preparePortfolioStorage(f.connection, true);
  return {
    repository: async () => {
      f.assertOwned();
      return createPortfolioRepository(f.connection);
    },
    policy,
  };
}
