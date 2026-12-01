import { connectDatabase, disconnectDatabase, preparePortfolioStorage } from '@darvas/database';
import { marketPreparationConfig } from './market-data-prepare.js';

// Same explicit development-only target/argument checks; never invoked by server composition.
export const portfolioPreparationConfig = marketPreparationConfig;
export async function main(environment: Record<string, string | undefined>, args: string[]) {
  let connection;
  try {
    const input = portfolioPreparationConfig(environment, args);
    connection = await connectDatabase(input.config);
    const report = await preparePortfolioStorage(connection, input.apply);
    console.info(JSON.stringify(report));
    console.info(
      input.apply
        ? 'Private storage prepared. No financial records created.'
        : 'Dry-run only. Review before explicitly using --apply.',
    );
    return 0;
  } catch {
    console.error(
      'Private storage preparation unavailable. Review target, connectivity and storage compatibility. Credentials are never logged.',
    );
    return 1;
  } finally {
    if (connection) await disconnectDatabase(connection).catch(() => {});
  }
}
if (import.meta.main) process.exitCode = await main(process.env, process.argv.slice(2));
