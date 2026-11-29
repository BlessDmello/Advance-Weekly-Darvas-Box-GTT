import {
  connectDatabase,
  disconnectDatabase,
  reconcileReferencePilot,
  ReferenceOperationError,
  marketFingerprint,
} from '@darvas/database';
import { marketHashSchema } from '@darvas/contracts';
import { marketPreparationConfig } from './market-data-prepare.js';
import { loadReviewedReferencePilot } from '../modules/imports/reference-artifacts.js';

export function referenceArguments(args: string[]) {
  let manifest: string | undefined,
    planHash: string | undefined,
    apply = false;
  const used = new Set<string>();
  for (let index = 0; index < args.length; index++) {
    const flag = args[index]!;
    if (used.has(flag)) throw new Error('Duplicate flag.');
    used.add(flag);
    if (flag === '--apply') {
      apply = true;
      continue;
    }
    if (!['--manifest', '--plan-hash'].includes(flag)) throw new Error('Unknown flag.');
    const value = args[++index];
    if (!value || value.startsWith('--')) throw new Error('Missing argument.');
    if (flag === '--manifest') manifest = value;
    else planHash = marketHashSchema.parse(value);
  }
  if (!manifest || (apply && !planHash) || (!apply && planHash))
    throw new Error('Manifest and reviewed apply plan required.');
  return { manifest, apply, planHash };
}
export async function main(environment: Record<string, string | undefined>, args: string[]) {
  let connection;
  try {
    const options = referenceArguments(args);
    const { config } = marketPreparationConfig(environment, options.apply ? ['--apply'] : []);
    const pilot = await loadReviewedReferencePilot(
      options.manifest,
      environment.MARKET_REFERENCE_REVIEWERS,
    );
    connection = await connectDatabase(config);
    if (connection.name !== config.databaseName) throw new Error('Target mismatch.');
    const result = await reconcileReferencePilot(connection, pilot, {
      apply: options.apply,
      ...(options.planHash ? { expectedPlanHash: options.planHash } : {}),
    });
    const { policyCandidate, ...summary } = result;
    console.info(
      JSON.stringify({
        ...summary,
        policyCandidateAvailable: !!policyCandidate,
        policyCandidateHash: policyCandidate ? marketFingerprint(policyCandidate) : null,
      }),
    );
    return result.conflicts.length || (!result.apply && result.activeImports) ? 1 : 0;
  } catch (error) {
    console.error(
      JSON.stringify({
        error:
          error instanceof ReferenceOperationError
            ? error.code
            : 'REFERENCE_OPERATION_REFUSED_OR_UNCONFIRMED',
        message:
          'No automatic repair or replacement. Inspect durable state before retrying an uncertain apply.',
      }),
    );
    return 1;
  } finally {
    if (connection) await disconnectDatabase(connection).catch(() => {});
  }
}
if (import.meta.main) process.exitCode = await main(process.env, process.argv.slice(2));
