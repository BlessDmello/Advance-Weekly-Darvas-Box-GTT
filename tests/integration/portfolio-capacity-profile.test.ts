import { describe, expect, it } from 'vitest';
import {
  PortfolioCapacityProfile,
  safeProfileError,
} from '../support/portfolio-capacity-profile.js';

describe('excluded capacity profiler delegation', () => {
  it('preserves synchronous identity, arguments and this without making a promise', async () => {
    const profile = new PortfolioCapacityProfile(true),
      result = { marker: 'synthetic' };
    const receiver = {
      marker: result,
      work(argument: object) {
        expect(argument).toBe(result);
        return this.marker;
      },
    };
    const wrapped = profile.wrap('sync', receiver.work);
    await profile.operation('synthetic', 'VERIFICATION', async () => {
      expect(wrapped.call(receiver, result)).toBe(result);
      expect(profile.measure('undefined', () => undefined)).toBeUndefined();
    });
    expect(profile.report().operations[0]!.spans.sync!.calls).toBe(1);
  });
  it('preserves original synchronous and asynchronous errors', async () => {
    const profile = new PortfolioCapacityProfile(true),
      error = new Error('private text');
    await profile.operation('synthetic', 'VERIFICATION', async () => {
      expect(() =>
        profile.measure('throw', () => {
          throw error;
        }),
      ).toThrow(error);
      await expect(profile.measure('reject', () => Promise.reject(error))).rejects.toBe(error);
    });
    expect(JSON.stringify(profile.report())).not.toContain('private text');
  });
  it('preserves asynchronous success values and sessions without extra invocation', async () => {
    const profile = new PortfolioCapacityProfile(true),
      session = {},
      result = {};
    let calls = 0;
    const work = profile.wrap('async', async (argument: object) => {
      calls++;
      expect(argument).toBe(session);
      return result;
    });
    await profile.operation('synthetic', 'VERIFICATION', async () => {
      expect(work(session)).toBeInstanceOf(Promise);
      expect(await work(session)).toBe(result);
    });
    expect(calls).toBe(2);
  });
  it('does not swallow callback errors or add transaction attempts', async () => {
    const profile = new PortfolioCapacityProfile(true),
      error = new Error('TRANSACTION_BUDGET');
    await expect(
      profile.operation('synthetic', 'VERIFICATION', () =>
        profile.transactionCallback(performance.now(), () => Promise.reject(error)),
      ),
    ).rejects.toBe(error);
    const operation = profile.report().operations[0]!;
    expect(operation.callbackAttempts).toBe(1);
    expect(operation.outcome).toBe('TRANSACTION_BUDGET');
    expect(operation.budgetAtCallbackEndMs).toHaveLength(1);
  });
  it('keeps nested inclusive and exclusive attribution separate', async () => {
    const profile = new PortfolioCapacityProfile(true);
    await profile.operation('synthetic', 'VERIFICATION', async () => {
      profile.measure('parent', () => profile.measure('child', () => 'unchanged', 1024));
    });
    const spans = profile.report().operations[0]!.spans;
    expect(spans.parent!.inclusiveMs).toBeGreaterThanOrEqual(spans.child!.inclusiveMs);
    expect(spans.parent!.exclusiveMs).toBeLessThanOrEqual(spans.parent!.inclusiveMs);
    expect(spans.child!.units).toBe(1024);
  });
  it('restores fixture-owned methods and never changes disabled delegation', async () => {
    const profile = new PortfolioCapacityProfile(true),
      value = {};
    const owner = {
        work() {
          return value;
        },
      },
      original = owner.work;
    profile.patch(owner, 'work', 'owned');
    expect(owner.work()).toBe(value);
    profile.restore();
    expect(owner.work).toBe(original);
    const disabled = new PortfolioCapacityProfile(false),
      promise = Promise.resolve(value);
    expect(disabled.measure('disabled', () => promise)).toBe(promise);
    await disabled.operation('synthetic', 'VERIFICATION', async () => value);
    expect(disabled.report().operations).toHaveLength(0);
  });
  it('bounds retained operations and never exposes arbitrary exception text', async () => {
    const profile = new PortfolioCapacityProfile(true);
    for (let i = 0; i < 260; i++) await profile.operation('bounded', 'SETUP', async () => null);
    expect(profile.report().operations).toHaveLength(256);
    expect(profile.report().dropped).toBe(4);
    expect(safeProfileError(new Error('secret'))).toBe('UNCLASSIFIED');
    expect(safeProfileError({ code: 'VERSION_CONFLICT' })).toBe('VERSION_CONFLICT');
  });
});
