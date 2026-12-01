import mongoose, { type Connection } from 'mongoose';
import { z } from 'zod';
export type { Connection as DatabaseConnection } from 'mongoose';
export { createAuthRepository } from './auth-repository.js';
export { createAuthModels, toPublicUser } from './models/index.js';
export { prepareAuthStorage, verifyAuthStorage } from './auth-indexes.js';
export { createInitialAdmin, BootstrapError } from './bootstrap.js';
export type { InitialAdminRecord } from './bootstrap.js';
export { isInvitationValid, isSessionValid } from './auth-validity.js';
export { createInvitationRepository, InvitationStorageError } from './invitation-repository.js';
export type { InvitationRepository } from './invitation-repository.js';
export { prepareInvitationStorage, verifyInvitationStorage } from './invitation-storage.js';
export { createMarketModels } from './market-models.js';
export type { MarketModels } from './market-models.js';
export {
  createMarketRepository,
  MarketStorageError,
  marketFingerprint,
  stockReferenceFingerprint,
  sameMarketObservation,
} from './market-repository.js';
export type { MarketRepository } from './market-repository.js';
export { readPublishedPrices } from './published-prices.js';
export { createPublishedAnalysisRepository } from './published-analysis.js';
export {
  createMarketGovernanceRepository,
  provisionMarketApprovalPolicy,
  MarketGovernanceError,
} from './market-governance.js';
export {
  createMarketGovernanceModels,
  inspectMarketGovernanceStorage,
  verifyMarketGovernanceStorage,
  prepareMarketGovernanceStorage,
} from './market-governance-storage.js';
export { migrateMarketGenerations } from './market-generation-migration.js';
export { legacyMarketValidators } from './market-validators.js';
export { createGenerationRepository } from './market-generations.js';
export type { GenerationFence } from './market-generations.js';
export { createImportRunnerRepository, importCheckpoint } from './import-runner-repository.js';
export type { ImportRunnerRepository } from './import-runner-repository.js';
export { inspectMarketData } from './market-inspection.js';
export { reconcileReferencePilot, referenceContentHash } from './market-reference-repository.js';
export {
  inspectReferenceStorage,
  prepareReferenceStorage,
  ReferenceOperationError,
} from './reference-storage.js';
export {
  planCandidateGeneration,
  generationCapacity,
  GenerationStorageError,
} from './market-generation-plan.js';
export {
  inspectMarketStorage,
  prepareMarketStorage,
  verifyMarketStorage,
} from './market-storage.js';

const databaseConfigSchema = z.object({
  uri: z.string().regex(/^mongodb(?:\+srv)?:\/\//),
  databaseName: z.string().trim().min(1),
});

export type DatabaseConfig = z.infer<typeof databaseConfigSchema>;

/** Call explicitly at the persistence composition boundary, never at module import. */
export function readDatabaseConfig(
  environment: Record<string, string | undefined>,
): DatabaseConfig {
  const result = databaseConfigSchema.safeParse({
    uri: environment.MONGODB_URI,
    databaseName: environment.MONGODB_DB_NAME,
  });
  if (!result.success) {
    throw new Error('Valid MONGODB_URI and MONGODB_DB_NAME are required to connect to MongoDB.');
  }
  return result.data;
}

/** Caller owns this connection and must close it on shutdown. Does not create collections/indexes. */
export async function connectDatabase(config: DatabaseConfig): Promise<Connection> {
  const { uri, databaseName } = databaseConfigSchema.parse(config);
  const connection = mongoose.createConnection(uri, {
    dbName: databaseName,
    autoCreate: false,
    autoIndex: false,
    serverSelectionTimeoutMS: 5_000,
    maxPoolSize: 5,
  });
  try {
    return await connection.asPromise();
  } catch {
    await connection.close().catch(() => undefined);
    throw new Error('MongoDB connection failed. Check server configuration and Atlas access.');
  }
}

export async function disconnectDatabase(connection: Connection): Promise<void> {
  await connection.close();
}
export { createPortfolioModels } from './portfolio-models.js';
export type { PortfolioModels, PortfolioModelKey } from './portfolio-models.js';
export { createPortfolioRepository, PortfolioError } from './portfolio-repository.js';
export {
  inspectPortfolioStorage,
  verifyPortfolioStorage,
  preparePortfolioStorage,
  PortfolioStorageError,
} from './portfolio-storage.js';
