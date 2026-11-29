import { connectDatabase, disconnectDatabase, inspectMarketData } from '@darvas/database';
import { marketPreparationConfig } from './market-data-prepare.js';
import { readMarketReferencePolicy } from '../modules/imports/service.js';

export async function main(environment: Record<string, string | undefined>, args: string[]) {
  let connection;
  try {
    if (args.length) throw new Error('Read-only command takes no arguments.');
    const { config } = marketPreparationConfig(environment, []);
    const policy = readMarketReferencePolicy(environment);
    connection = await connectDatabase(config);
    if (connection.name !== config.databaseName) throw new Error('Target mismatch.');
    console.info(JSON.stringify(await inspectMarketData(connection, policy)));
    return 0;
  } catch {
    console.error(
      'Read-only market inspection failed. Review the explicit development target, permissions and configuration. No repair was attempted.',
    );
    return 1;
  } finally {
    if (connection) await disconnectDatabase(connection).catch(() => {});
  }
}
if (import.meta.main) process.exitCode = await main(process.env, process.argv.slice(2));
