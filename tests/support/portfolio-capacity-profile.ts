// Excluded test support. No application imports, runtime switch or trusted evidence.
import { AsyncLocalStorage } from 'node:async_hooks';
import { performance } from 'node:perf_hooks';
import { cpus, platform, release } from 'node:os';

type Bucket = { calls: number; inclusiveMs: number; exclusiveMs: number; units: number };
type Operation = {
  name: string;
  phase: string;
  fixture: Record<string, number>;
  milliseconds: number;
  outcome: string;
  spans: Record<string, Bucket>;
  callbackAttempts: number;
  budgetAtCallbackEndMs: number[];
  processCpuMs: number;
  heapDeltaBytes: number;
};
type Frame = { operation: Operation; childrenMs: number };
type Callable = (this: unknown, ...args: never[]) => unknown;
const allowedErrors = new Set([
  'TRANSACTION_BUDGET',
  'PORTFOLIO_STORAGE_UNAVAILABLE',
  'HISTORY_CAPACITY_EXCEEDED',
  'VERSION_CONFLICT',
  'RECONCILIATION_REQUIRED',
  'POSITION_CLOSED',
  'SEQUENCE_ALREADY_APPLIED',
  'SEQUENCE_ALREADY_ADVANCED',
]);
export function safeProfileError(error: unknown): string {
  if (!error || typeof error !== 'object') return 'UNCLASSIFIED';
  const value = 'code' in error ? error.code : error instanceof Error ? error.message : '';
  return typeof value === 'string' && allowedErrors.has(value) ? value : 'UNCLASSIFIED';
}

/** One owned, bounded collector. Wrappers preserve this, synchronous returns and errors. */
export class PortfolioCapacityProfile {
  private readonly context = new AsyncLocalStorage<Frame>();
  private readonly operations: Operation[] = [];
  private dropped = 0;
  private bookkeepingMs = 0;
  private fixture: Record<string, number> = {};
  private readonly patches: (() => void)[] = [];
  private readonly patched = new WeakMap<object, Set<string>>();
  constructor(readonly enabled: boolean) {}

  setFixture(value: Record<string, number>) {
    this.fixture = { ...value };
  }

  measure<T>(name: string, work: () => T, units = 0): T {
    const parent = this.context.getStore();
    if (!this.enabled || !parent) return work();
    const start = performance.now();
    const frame: Frame = { operation: parent.operation, childrenMs: 0 };
    const finish = () => {
      const end = performance.now(),
        elapsed = end - start;
      parent.childrenMs += elapsed;
      const spans = frame.operation.spans;
      if (Object.hasOwn(spans, name) || Object.keys(spans).length < 160) {
        const bucket = (spans[name] ??= { calls: 0, inclusiveMs: 0, exclusiveMs: 0, units: 0 });
        bucket.calls++;
        bucket.inclusiveMs += elapsed;
        bucket.exclusiveMs += Math.max(0, elapsed - frame.childrenMs);
        bucket.units += units;
      } else this.dropped++;
      this.bookkeepingMs += performance.now() - end;
    };
    return this.context.run(frame, () => {
      let result: T;
      try {
        result = work();
      } catch (error) {
        finish();
        throw error;
      }
      if (result instanceof Promise) {
        return result.then(
          (value) => {
            finish();
            return value;
          },
          (error: unknown) => {
            finish();
            throw error;
          },
        ) as T;
      }
      finish();
      return result;
    });
  }

  wrap<F extends Callable>(name: string, original: F, units?: (args: unknown[]) => number): F {
    // Keep the caller's this unchanged while retaining the collector receiver.
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const profile = this;
    return function (this: unknown, ...args: never[]) {
      return profile.measure(name, () => Reflect.apply(original, this, args), units?.(args) ?? 0);
    } as F;
  }

  async operation<T>(name: string, phase: string, work: () => Promise<T>): Promise<T> {
    if (!this.enabled) return work();
    if (this.operations.length >= 256) {
      this.dropped++;
      return work();
    }
    const operation: Operation = {
      name,
      phase,
      fixture: { ...this.fixture },
      milliseconds: 0,
      outcome: 'PENDING',
      spans: {},
      callbackAttempts: 0,
      budgetAtCallbackEndMs: [],
      processCpuMs: 0,
      heapDeltaBytes: 0,
    };
    this.operations.push(operation);
    const start = performance.now(),
      cpu = process.cpuUsage(),
      heap = process.memoryUsage().heapUsed;
    try {
      const result = await this.context.run({ operation, childrenMs: 0 }, work);
      operation.outcome = 'FULFILLED';
      return result;
    } catch (error) {
      operation.outcome = safeProfileError(error);
      throw error;
    } finally {
      operation.milliseconds = performance.now() - start;
      const usage = process.cpuUsage(cpu);
      operation.processCpuMs = (usage.user + usage.system) / 1000;
      operation.heapDeltaBytes = process.memoryUsage().heapUsed - heap;
    }
  }

  /** Patch only fixture-owned mutable methods; restore descriptors after the file. */
  patch(object: object, key: string, name: string): void {
    const original: unknown = Reflect.get(object, key);
    if (typeof original !== 'function') return;
    this.replace(object, key, this.wrap(name, original as Callable));
  }

  replace(object: object, key: string, value: unknown): void {
    const keys = this.patched.get(object) ?? new Set<string>();
    if (keys.has(key)) return;
    if (this.patches.length >= 2048) {
      this.dropped++;
      return;
    }
    keys.add(key);
    this.patched.set(object, keys);
    const descriptor = Object.getOwnPropertyDescriptor(object, key);
    Object.defineProperty(object, key, {
      configurable: true,
      writable: true,
      value,
    });
    this.patches.push(() => {
      if (descriptor) Object.defineProperty(object, key, descriptor);
      else Reflect.deleteProperty(object, key);
    });
  }

  transactionCallback<T>(start: number, work: () => Promise<T>): Promise<T> {
    const operation = this.context.getStore()?.operation;
    if (operation) operation.callbackAttempts++;
    return this.measure('transaction.callback', async () => {
      try {
        return await work();
      } finally {
        if (operation && operation.budgetAtCallbackEndMs.length < 3)
          operation.budgetAtCallbackEndMs.push(performance.now() - start);
      }
    });
  }

  restore(): void {
    for (const restore of this.patches.reverse()) restore();
    this.patches.length = 0;
  }
  report() {
    return {
      enabled: this.enabled,
      operations: this.operations,
      dropped: this.dropped,
      measuredBookkeepingMs: this.bookkeepingMs,
      environment: {
        node: process.version,
        os: `${platform()} ${release()}`,
        logicalCpus: cpus().length,
      },
      limitations: [
        'Client-observed query/cursor latency is not MongoDB server execution time.',
        'Exclusive time subtracts instrumented children only; uninstrumented work remains unattributed.',
        'Bookkeeping excludes AsyncLocalStorage, wrapper dispatch and promise continuation overhead.',
        'Native async calls gain observer continuations; return values and original errors are preserved.',
        'No inference of GC, OS scheduling or CPU contention from elapsed time alone.',
      ],
    };
  }
}

// Test-file-only opt-in. Production never imports this file or reads this variable.
export const capacityProfile = new PortfolioCapacityProfile(
  process.env.PORTFOLIO_CAPACITY_PROFILE === '1',
);

export function profileModule<T extends Record<string, unknown>>(module: T, prefix: string): T {
  if (!capacityProfile.enabled) return module;
  return Object.fromEntries(
    Object.entries(module).map(([key, value]) => [
      key,
      typeof value === 'function' && !/^class\s/.test(Function.prototype.toString.call(value))
        ? capacityProfile.wrap(
            `${prefix}.${key}`,
            value as Callable,
            key === 'foldAccounting'
              ? (args) => {
                  const input = args[0] as { amendments?: unknown[] } | undefined;
                  return input?.amendments?.length ?? 0;
                }
              : key === 'replayCharges'
                ? (args) => (Array.isArray(args[2]) ? args[2].length : 0)
                : undefined,
          )
        : value,
    ]),
  ) as T;
}
