import { open, lstat } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  connectDatabase,
  disconnectDatabase,
  provisionMarketApprovalPolicy,
} from '@darvas/database';
import { marketApprovalPolicySchema } from '@darvas/contracts';
import { marketPreparationConfig } from './market-data-prepare.js';

export function approvalPolicyArguments(args: string[]) {
  const parsed: Record<string, string> = {};
  let apply = false;
  for (let i = 0; i < args.length; i++) {
    const key = args[i]!;
    if (key === '--apply' && !apply) {
      apply = true;
      continue;
    }
    if (
      !['--policy', '--plan', '--idempotency-key'].includes(key) ||
      parsed[key] ||
      !args[i + 1] ||
      args[i + 1]!.startsWith('--')
    )
      throw new Error('INVALID_ARGUMENTS');
    parsed[key] = args[++i]!;
  }
  const filename = parsed['--policy'];
  if (
    !filename ||
    !path.isAbsolute(filename) ||
    /^(?:\\\\|\/\/)/.test(filename) ||
    (apply && (!parsed['--plan'] || !parsed['--idempotency-key']))
  )
    throw new Error('EXPLICIT_POLICY_AND_PLAN_REQUIRED');
  return {
    filename,
    apply,
    plan: parsed['--plan'],
    key: parsed['--idempotency-key'] ?? randomUUID(),
  };
}
export async function main(environment: Record<string, string | undefined>, args: string[]) {
  let connection;
  try {
    const config = marketPreparationConfig(environment, []).config;
    const input = approvalPolicyArguments(args);
    if ((await lstat(input.filename)).isSymbolicLink()) throw new Error('POLICY_LINK_REFUSED');
    const handle = await open(input.filename, 'r');
    let raw;
    try {
      const stat = await handle.stat();
      if (!stat.isFile() || stat.size > 256_000) throw new Error('POLICY_CAPACITY');
      const chunks: Buffer[] = [];
      let length = 0;
      for await (const chunk of handle.createReadStream({ autoClose: false })) {
        length += chunk.length;
        if (length > 256_000) throw new Error('POLICY_CAPACITY');
        chunks.push(chunk);
      }
      const after = await handle.stat();
      if (length !== stat.size || after.mtimeMs !== stat.mtimeMs || after.size !== stat.size)
        throw new Error('POLICY_CHANGED');
      raw = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } finally {
      await handle.close();
    }
    const policy = marketApprovalPolicySchema.parse(raw);
    connection = await connectDatabase(config);
    const result = await provisionMarketApprovalPolicy(connection, policy, {
      apply: input.apply,
      ...(input.plan ? { expectedPlanHash: input.plan } : {}),
      idempotencyKey: input.key,
    });
    console.info(
      JSON.stringify({
        apply: result.apply,
        policyHash: result.policyHash,
        planHash: result.planHash,
        eventId: result.receipt?.eventId ?? null,
        grants: policy.grants.length,
      }),
    );
    return 0;
  } catch {
    console.error(
      'Approval-policy operation failed. Check explicit development target, prepared storage, reviewed policy and unchanged plan. No credentials are logged.',
    );
    return 1;
  } finally {
    if (connection) await disconnectDatabase(connection).catch(() => {});
  }
}
if (import.meta.main) process.exitCode = await main(process.env, process.argv.slice(2));
