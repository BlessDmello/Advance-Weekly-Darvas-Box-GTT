import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  connectDatabase,
  disconnectDatabase,
  inspectMarketData,
  reconcileReferencePilot,
} from '@darvas/database';
import type { DatabaseConnection } from '@darvas/database';
import { loadReviewedReferencePilot } from '../modules/imports/reference-artifacts.js';
import { main as inspect } from './market-data-inspect.js';
import { main as references, referenceArguments } from './market-data-references.js';
import { syntheticReferencePilot } from '../../../../tests/support/reference-fixtures.js';

vi.mock('@darvas/database', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  connectDatabase: vi.fn(),
  disconnectDatabase: vi.fn(),
  inspectMarketData: vi.fn(),
  reconcileReferencePilot: vi.fn(),
}));
vi.mock('../modules/imports/reference-artifacts.js', () => ({
  loadReviewedReferencePilot: vi.fn(),
}));
const environment = {
  NODE_ENV: 'development',
  MONGODB_URI: 'mongodb://127.0.0.1/advanced_darvas_dev',
  MONGODB_DB_NAME: 'advanced_darvas_dev',
  MARKET_REFERENCE_REVIEWERS: 'synthetic-trust',
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, 'info').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(connectDatabase).mockResolvedValue({
    name: 'advanced_darvas_dev',
  } as DatabaseConnection);
  vi.mocked(disconnectDatabase).mockResolvedValue();
  vi.mocked(loadReviewedReferencePilot).mockResolvedValue(syntheticReferencePilot());
});
afterEach(() => vi.restoreAllMocks());
it('inspect is read-only and closes the owned connection', async () => {
  vi.mocked(inspectMarketData).mockResolvedValue({ readOnly: true } as never);
  expect(await inspect(environment, [])).toBe(0);
  expect(inspectMarketData).toHaveBeenCalled();
  expect(disconnectDatabase).toHaveBeenCalled();
});
it('references defaults to dry-run and requires a reviewed plan for apply', async () => {
  vi.mocked(reconcileReferencePilot).mockResolvedValue({
    apply: false,
    conflicts: [],
    activeImports: false,
  } as never);
  expect(await references(environment, ['--manifest', 'synthetic.json'])).toBe(0);
  expect(reconcileReferencePilot).toHaveBeenLastCalledWith(
    { name: 'advanced_darvas_dev' },
    expect.anything(),
    { apply: false },
  );
  expect(await references(environment, ['--manifest', 'synthetic.json', '--apply'])).toBe(1);
  expect(
    await references(environment, [
      '--manifest',
      'synthetic.json',
      '--apply',
      '--plan-hash',
      'a'.repeat(64),
    ]),
  ).toBe(0);
  expect(reconcileReferencePilot).toHaveBeenLastCalledWith(
    { name: 'advanced_darvas_dev' },
    expect.anything(),
    { apply: true, expectedPlanHash: 'a'.repeat(64) },
  );
});
it.each([
  { ...environment, NODE_ENV: 'production' },
  { ...environment, NODE_ENV: 'test' },
  { ...environment, MONGODB_DB_NAME: 'production' },
  { ...environment, MONGODB_URI: 'mongodb://127.0.0.1/other' },
  { ...environment, MONGODB_URI: 'mongodb+srv://YOUR_PASSWORD@YOUR_HOST/advanced_darvas_dev' },
])('both CLIs refuse unintended targets before connecting %#', async (input) => {
  expect(await inspect(input, [])).toBe(1);
  expect(await references(input, ['--manifest', 'synthetic.json'])).toBe(1);
  expect(connectDatabase).not.toHaveBeenCalled();
});
it.each(
  [
    [],
    ['--manifest'],
    ['--manifest', 'a', '--manifest', 'b'],
    ['--manifest', 'a', '--force'],
    ['--manifest', 'a', '--plan-hash', 'a'.repeat(64)],
    ['--manifest', 'a', '--apply', '--plan-hash', 'bad'],
  ].map((args) => ({ args })),
)('rejects unsupported arguments %#', ({ args }) => {
  expect(() => referenceArguments(args)).toThrow();
});
it('does not connect if artifact or reviewer verification fails', async () => {
  vi.mocked(loadReviewedReferencePilot).mockRejectedValue(
    new Error('private local path or credential detail'),
  );
  expect(await references(environment, ['--manifest', 'synthetic.json'])).toBe(1);
  expect(connectDatabase).not.toHaveBeenCalled();
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('private local');
});
it('does not log arbitrary source-reference or provider text from the stored policy candidate', async () => {
  vi.mocked(reconcileReferencePilot).mockResolvedValue({
    apply: true,
    conflicts: [],
    activeImports: false,
    policyCandidate: {
      stocks: [],
      calendars: [],
      priceSources: [
        {
          provider: 'private-provider-marker',
          reference: 'https://example.com/?token=private-token-marker',
          basis: 'RAW',
          adjustmentVersion: null,
        },
      ],
    },
  } as never);
  expect(
    await references(environment, [
      '--manifest',
      'synthetic.json',
      '--apply',
      '--plan-hash',
      'a'.repeat(64),
    ]),
  ).toBe(0);
  const output = JSON.stringify(vi.mocked(console.info).mock.calls);
  expect(output).not.toContain('private-token-marker');
  expect(output).not.toContain('private-provider-marker');
  expect(output).toContain('policyCandidateHash');
});
it('refuses a connection that resolves to a different database and still closes it', async () => {
  vi.mocked(connectDatabase).mockResolvedValue({
    name: 'unexpected_database',
  } as DatabaseConnection);
  expect(await inspect(environment, [])).toBe(1);
  expect(await references(environment, ['--manifest', 'synthetic.json'])).toBe(1);
  expect(inspectMarketData).not.toHaveBeenCalled();
  expect(reconcileReferencePilot).not.toHaveBeenCalled();
  expect(disconnectDatabase).toHaveBeenCalledTimes(2);
});
it('sanitizes driver failures, refuses inspect mutations and closes on errors', async () => {
  expect(await inspect(environment, ['--apply'])).toBe(1);
  expect(connectDatabase).not.toHaveBeenCalled();
  vi.mocked(inspectMarketData).mockRejectedValue(new Error('mongodb://private-secret-host'));
  expect(await inspect(environment, [])).toBe(1);
  expect(disconnectDatabase).toHaveBeenCalled();
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('private-secret-host');
});
