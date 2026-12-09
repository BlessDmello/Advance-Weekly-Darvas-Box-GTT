import { beforeEach, expect, it, vi } from 'vitest';
import * as database from '@darvas/database';
import { main, portfolioPreparationConfig } from './portfolio-prepare.js';
vi.mock('@darvas/database', async (original) => ({
  ...(await original<typeof database>()),
  connectDatabase: vi.fn(),
  disconnectDatabase: vi.fn(),
  preparePortfolioStorage: vi.fn(),
}));
const environment = {
  NODE_ENV: 'development',
  MONGODB_URI: 'mongodb://127.0.0.1/advanced_darvas_dev',
  MONGODB_DB_NAME: 'advanced_darvas_dev',
};
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(database.disconnectDatabase).mockResolvedValue(undefined);
});
it('defaults to dry-run and requires an explicit apply argument', () => {
  expect(portfolioPreparationConfig(environment, []).apply).toBe(false);
  expect(portfolioPreparationConfig(environment, ['--apply']).apply).toBe(true);
});
it.each([
  [{ ...environment, NODE_ENV: 'production' }, []],
  [{ ...environment, MONGODB_DB_NAME: 'another_database' }, []],
  [{ ...environment, MONGODB_URI: 'mongodb://127.0.0.1/other' }, []],
  [{ ...environment, MONGODB_URI: 'mongodb+srv://YOUR_HOST/advanced_darvas_dev' }, []],
  [environment, ['--force']],
  [environment, ['--apply', '--apply']],
])('refuses unintended targets or unsupported arguments %#', (env, args) =>
  expect(() => portfolioPreparationConfig(env, args as string[])).toThrow(),
);
it('closes its owned connection and reports counts without creating records', async () => {
  const connection = {} as Awaited<ReturnType<typeof database.connectDatabase>>;
  vi.mocked(database.connectDatabase).mockResolvedValue(connection);
  vi.mocked(database.preparePortfolioStorage).mockResolvedValue({
    apply: false,
    schemaVersion: 'private-portfolio-declared-third-sequence-accounting-v15',
    ready: false,
    missing: ['portfolios'],
    conflicts: [],
    upgrades: [],
  });
  const log = vi.spyOn(console, 'info').mockImplementation(() => {});
  try {
    expect(await main(environment, [])).toBe(0);
    expect(database.preparePortfolioStorage).toHaveBeenCalledWith(connection, false);
    expect(database.disconnectDatabase).toHaveBeenCalledWith(connection);
    expect(log.mock.calls.flat().join(' ')).not.toContain('mongodb://');
  } finally {
    log.mockRestore();
  }
});
it('sanitizes failures and still closes the connection', async () => {
  vi.mocked(database.connectDatabase).mockResolvedValue({} as never);
  vi.mocked(database.preparePortfolioStorage).mockRejectedValue(
    new Error('Sensitive driver detail must stay private'),
  );
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    expect(await main(environment, ['--apply'])).toBe(1);
    expect(log.mock.calls.flat().join(' ')).not.toContain('Sensitive driver');
    expect(database.disconnectDatabase).toHaveBeenCalledTimes(1);
  } finally {
    log.mockRestore();
  }
});
