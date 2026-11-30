import { expect, it, vi } from 'vitest';
import { approvalPolicyArguments, main } from './market-approval-policy.js';
it('defaults to dry-run with an explicit absolute operator file', () => {
  expect(
    approvalPolicyArguments([
      '--policy',
      process.platform === 'win32' ? 'C:\\operator\\policy.json' : '/operator/policy.json',
    ]).apply,
  ).toBe(false);
});
it.each([
  [],
  ['--apply'],
  ['--policy', 'relative.json'],
  ['--policy', 'https://example.test/policy.json'],
  ['--unknown'],
  ['--policy', 'a', '--policy', 'b'],
])('rejects unsafe or ambiguous policy arguments %j', (...args) => {
  expect(() => approvalPolicyArguments(args as string[])).toThrow();
});
it('refuses production before reading files or opening a database and logs no credentials', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    expect(
      await main(
        { NODE_ENV: 'production', MONGODB_URI: 'mongodb://SYNTHETIC_SECRET@127.0.0.1/production' },
        [],
      ),
    ).toBe(1);
    expect(log.mock.calls.flat().join(' ')).not.toContain('SYNTHETIC_SECRET');
  } finally {
    log.mockRestore();
  }
});
