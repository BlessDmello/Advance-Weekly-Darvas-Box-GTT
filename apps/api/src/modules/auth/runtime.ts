import {
  connectDatabase,
  createAuthRepository,
  disconnectDatabase,
  readDatabaseConfig,
  verifyAuthStorage,
  createInvitationRepository,
  verifyInvitationStorage,
  createMarketRepository,
  createImportRunnerRepository,
  verifyMarketStorage,
  createPublishedAnalysisRepository,
  createPortfolioRepository,
} from '@darvas/database';
import type { DatabaseConnection } from '@darvas/database';
import type { AuthRuntime } from './types.js';

export function createAuthRuntime(environment: Record<string, string | undefined>): AuthRuntime & {
  invitationRepository(): Promise<ReturnType<typeof createInvitationRepository>>;
  runnerRepository(): Promise<ReturnType<typeof createImportRunnerRepository>>;
  marketRepository(): Promise<ReturnType<typeof createMarketRepository>>;
  publishedAnalysisRepository(): Promise<ReturnType<typeof createPublishedAnalysisRepository>>;
  portfolioRepository(): Promise<ReturnType<typeof createPortfolioRepository>>;
} {
  // Called by server composition only; no import-time connection or automatic DDL.
  let owned: Promise<DatabaseConnection> | undefined;
  let closing = false;
  let verified: Promise<void> | undefined;
  let invitationsVerified: Promise<void> | undefined;
  let marketVerified: Promise<void> | undefined;
  async function database() {
    if (closing) throw new Error('Authentication unavailable.');
    owned ??= connectDatabase(readDatabaseConfig(environment)).catch((error: unknown) => {
      owned = undefined;
      throw error;
    });
    return owned;
  }
  return {
    async repository() {
      const connection = await database();
      verified ??= verifyAuthStorage(connection).catch((error: unknown) => {
        verified = undefined;
        throw error;
      });
      await verified;
      return createAuthRepository(connection);
    },
    async invitationRepository() {
      const connection = await database();
      invitationsVerified ??= verifyInvitationStorage(connection).catch((error: unknown) => {
        invitationsVerified = undefined;
        throw error;
      });
      await invitationsVerified;
      return createInvitationRepository(connection);
    },
    async marketRepository() {
      const connection = await database();
      marketVerified ??= verifyMarketStorage(connection).catch((error: unknown) => {
        marketVerified = undefined;
        throw error;
      });
      await marketVerified;
      return createMarketRepository(connection);
    },
    async runnerRepository() {
      await this.marketRepository();
      return createImportRunnerRepository(await database());
    },
    async publishedAnalysisRepository() {
      return createPublishedAnalysisRepository(await database());
    },
    async portfolioRepository() {
      // Repository checks private storage metadata on each operation; no DDL/readiness cache.
      return createPortfolioRepository(await database());
    },
    async close() {
      closing = true;
      if (owned) {
        const connection = await owned.catch(() => undefined);
        if (connection) await disconnectDatabase(connection);
      }
    },
  };
}
