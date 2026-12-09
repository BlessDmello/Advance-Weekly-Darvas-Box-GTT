import { capacityProfile } from '../support/portfolio-capacity-profile.js';
import { seedThirdSequenceChargeHistory } from '../support/declared-third-sequence-accounting-fixtures.js';
import { declaredThirdSequenceAccounting } from '@darvas/strategy-core';
import {
  declaredThirdSequenceEventSchema,
  declaredThirdSequenceClosureEventSchema,
  declaredThirdSequenceChargeEventSchema,
} from '@darvas/contracts';
import { validationValue } from '../../packages/database/src/models/market-options.js';
import { thirdSaleInput } from '../support/declared-third-sequence-fixtures.js';
import { performance } from 'node:perf_hooks';
import { declaredThirdSequenceResultSchema, canonicalPurchase } from '@darvas/contracts';
import {
  seedThirdPurchases,
  thirdAdditionalInput,
} from '../support/declared-third-sequence-fixtures.js';
import { declaredSuccessorClosureResultSchema } from '@darvas/contracts';
import { seedSuccessorChargeHistory } from '../support/declared-successor-accounting-fixtures.js';
import { successorSaleInput } from '../support/declared-successor-closure-fixtures.js';
import { randomUUID } from 'node:crypto';
import type * as CapacityContracts from '@darvas/contracts';
import type * as CapacityMongo from 'mongodb-memory-server-core';
import type * as CapacityTransactionModule from '../../packages/database/src/market-transaction.js';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { declaredSuccessorResultSchema } from '@darvas/contracts';
import { startPortfolioFixture } from '../support/portfolio-fixtures.js';
import {
  initializePurchase,
  purchasePolicy,
  saleInput,
} from '../support/declared-purchase-fixtures.js';
import { seedMaximumPurchasePosition } from '../support/declared-closure-fixtures.js';
import { seedChargeHistory, chargeRequest } from '../support/declared-accounting-fixtures.js';
import {
  seedSuccessorPurchases,
  successorAdditionalInput,
} from '../support/declared-successor-fixtures.js';
// Excluded file-local instrumentation. Disabled for the baseline; no production switches.
vi.mock('../../packages/database/dist/market-transaction.js', async (original) => {
  const actual = await original<typeof CapacityTransactionModule>();
  const { capacityProfile: profile } = await import('../support/portfolio-capacity-profile.js');
  return {
    ...actual,
    marketTransaction: async <T>(...args: Parameters<typeof actual.marketTransaction<T>>) => {
      const start = performance.now();
      try {
        if (!profile.enabled) return await actual.marketTransaction<T>(...args);
        return await profile.measure('transaction.wrapper', () =>
          actual.marketTransaction<T>(args[0], (session) =>
            profile.transactionCallback(start, () => args[1](session)),
          ),
        );
      } catch (error) {
        const record = error && typeof error === 'object' ? error : {};
        const code = 'code' in record ? record.code : undefined;
        console.info(
          'Synthetic capacity transaction failure',
          JSON.stringify({
            milliseconds: Math.round(performance.now() - start),
            cause:
              error instanceof Error && error.message === 'TRANSACTION_BUDGET'
                ? 'TRANSACTION_BUDGET'
                : typeof code === 'number'
                  ? `MONGO_${code}`
                  : 'UNCLASSIFIED',
          }),
        );
        throw error;
      }
    },
  };
});
vi.mock('../../packages/database/dist/portfolio-storage.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'storage');
});
vi.mock('../../packages/database/dist/market-content.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'hash');
});
vi.mock('../../packages/database/dist/models/market-options.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'bson');
});
vi.mock('../../packages/database/dist/portfolio-successor-proof.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'proof.second');
});
vi.mock('../../packages/database/dist/portfolio-third-sequence-proof.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'proof.third');
});
vi.mock('../../packages/database/dist/portfolio-charge-history.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'history');
});
vi.mock('../../packages/database/dist/portfolio-capital.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'proof.firstCapital');
});
vi.mock('../../packages/database/dist/portfolio-successor-capital.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'proof.secondCapital');
});
vi.mock('../../packages/database/dist/portfolio-successor-sequences.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'proof.advance');
});
vi.mock('../../packages/strategy-core/dist/declared-purchases/index.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'purchase.first');
});
vi.mock(
  '../../packages/strategy-core/dist/declared-successor-purchases/index.js',
  async (original) => {
    const actual = await original<Record<string, unknown>>();
    const { profileModule } = await import('../support/portfolio-capacity-profile.js');
    return profileModule(actual, 'purchase.second');
  },
);
vi.mock(
  '../../packages/strategy-core/dist/declared-third-sequence-purchases/index.js',
  async (original) => {
    const actual = await original<Record<string, unknown>>();
    const { profileModule } = await import('../support/portfolio-capacity-profile.js');
    return profileModule(actual, 'purchase.third');
  },
);
vi.mock('../../packages/strategy-core/dist/declared-purchases/fold.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'purchase.kernel');
});
vi.mock('../../packages/strategy-core/dist/declared-closures/index.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'closure.first');
});
vi.mock(
  '../../packages/strategy-core/dist/declared-successor-closures/index.js',
  async (original) => {
    const actual = await original<Record<string, unknown>>();
    const { profileModule } = await import('../support/portfolio-capacity-profile.js');
    return profileModule(actual, 'closure.second');
  },
);
vi.mock(
  '../../packages/strategy-core/dist/declared-third-sequence-closures/index.js',
  async (original) => {
    const actual = await original<Record<string, unknown>>();
    const { profileModule } = await import('../support/portfolio-capacity-profile.js');
    return profileModule(actual, 'closure.third');
  },
);
vi.mock('../../packages/strategy-core/dist/declared-accounting/index.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'accounting.first');
});
vi.mock(
  '../../packages/strategy-core/dist/declared-successor-accounting/index.js',
  async (original) => {
    const actual = await original<Record<string, unknown>>();
    const { profileModule } = await import('../support/portfolio-capacity-profile.js');
    return profileModule(actual, 'accounting.second');
  },
);
vi.mock(
  '../../packages/strategy-core/dist/declared-third-sequence-accounting/index.js',
  async (original) => {
    const actual = await original<Record<string, unknown>>();
    const { profileModule } = await import('../support/portfolio-capacity-profile.js');
    return profileModule(actual, 'accounting.third');
  },
);
vi.mock('../../packages/strategy-core/dist/declared-accounting/kernel.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'accounting.kernel');
});
vi.mock('../../packages/strategy-core/dist/declared-capital/index.js', async (original) => {
  const actual = await original<Record<string, unknown>>();
  const { profileModule } = await import('../support/portfolio-capacity-profile.js');
  return profileModule(actual, 'capital.first');
});
vi.mock(
  '../../packages/strategy-core/dist/declared-successor-capital/index.js',
  async (original) => {
    const actual = await original<Record<string, unknown>>();
    const { profileModule } = await import('../support/portfolio-capacity-profile.js');
    return profileModule(actual, 'capital.second');
  },
);
vi.mock('@darvas/contracts', async (original) => {
  const actual = await original<typeof CapacityContracts>();
  const { capacityProfile: profile } = await import('../support/portfolio-capacity-profile.js');
  if (!profile.enabled) return actual;
  for (const [name, schema] of Object.entries(actual)) {
    if (
      /^(declared|manualRecording)/.test(name) &&
      name.endsWith('Schema') &&
      schema &&
      typeof schema === 'object' &&
      'parse' in schema
    )
      profile.patch(schema, 'parse', 'schema.parse');
  }
  return { ...actual, freezeAnalysis: profile.wrap('freeze.dto', actual.freezeAnalysis) };
});

vi.mock('mongodb-memory-server-core', async (original) => {
  const actual = await original<typeof CapacityMongo>();
  const { capacityProfile: profile } = await import('../support/portfolio-capacity-profile.js');
  if (profile.enabled) profile.patch(actual.MongoMemoryReplSet, 'create', 'fixture.mongoStartup');
  return actual;
});
let observedMongoVersion: string | null = null;
let f: Awaited<ReturnType<typeof startPortfolioFixture>>;
let state: Awaited<ReturnType<typeof setup>>;
type Phase = 'SETUP' | 'VERIFICATION' | 'REJECTION';
type OperationMeasurement = {
  operation: string;
  phase: Phase;
  testCase: string;
  milliseconds: number;
  outcome: 'FULFILLED' | 'REJECTED';
  surfaceErrorCode?: string;
};
const fixtureTimings: Record<string, number> = {};
const operationMeasurements: OperationMeasurement[] = [];
let phase: Phase = 'SETUP';
let activeCase = 'initial fixture setup';
// Only test-owned call boundaries are timed. No arguments, identities or raw errors are logged.
function measuredRepository(repository: typeof f.repository): typeof f.repository {
  return new Proxy(repository, {
    get(target, key, receiver) {
      const method: unknown = Reflect.get(target, key, receiver);
      if (typeof method !== 'function' || typeof key !== 'string') return method;
      return async (...args: unknown[]) => {
        const start = performance.now(),
          capturedPhase = phase,
          testCase = activeCase;
        let outcome: OperationMeasurement['outcome'] = 'REJECTED';
        let surfaceErrorCode: string | undefined;
        try {
          if (capacityProfile.enabled) await captureProfileFixture();
          const result: unknown = await capacityProfile.operation(
            `${testCase} / ${key}`,
            capturedPhase,
            () => Reflect.apply(method, target, args) as Promise<unknown>,
          );
          outcome = 'FULFILLED';
          return result;
        } catch (error) {
          const code = error && typeof error === 'object' && 'code' in error ? error.code : null;
          surfaceErrorCode = [
            'HISTORY_CAPACITY_EXCEEDED',
            'PORTFOLIO_STORAGE_UNAVAILABLE',
            'VERSION_CONFLICT',
            'RECONCILIATION_REQUIRED',
            'SEQUENCE_ALREADY_APPLIED',
            'SEQUENCE_ALREADY_ADVANCED',
            'POSITION_CLOSED',
          ].includes(String(code))
            ? String(code)
            : 'UNCLASSIFIED';
          throw error;
        } finally {
          operationMeasurements.push({
            operation: key,
            phase: capturedPhase,
            testCase,
            milliseconds: Math.round(performance.now() - start),
            outcome,
            ...(surfaceErrorCode ? { surfaceErrorCode } : {}),
          });
        }
      };
    },
  });
}
// Extra count reads occur only outside repository transactions and are not timed as operations.
// They establish actual fixture cardinalities rather than inferring them from receipt replays.
async function captureProfileFixture() {
  f.assertOwned();
  capacityProfile.setFixture({
    executions: await f.privateModels.Trade.countDocuments(),
    amendments: await f.privateModels.Event.countDocuments({ operation: 'AMEND_DECLARED_CHARGES' }),
    outcomes: await f.privateModels.CapitalLedger.countDocuments(),
  });
}
function instrumentOwnedFixture() {
  if (!capacityProfile.enabled) return;
  const profile = capacityProfile;
  const startSession = f.connection.startSession;
  profile.replace(
    f.connection,
    'startSession',
    function (this: typeof f.connection, ...args: Parameters<typeof startSession>) {
      return profile
        .measure('session.start', () => Reflect.apply(startSession, this, args))
        .then((session) => {
          for (const key of [
            'startTransaction',
            'commitTransaction',
            'abortTransaction',
            'endSession',
          ])
            profile.patch(session, key, `session.${key}`);
          return session;
        });
    },
  );
  for (const [name, model] of Object.entries({ ...f.models, ...f.privateModels })) {
    const collection = model.collection;
    for (const key of [
      'findOne',
      'insertOne',
      'insertMany',
      'updateOne',
      'replaceOne',
      'deleteOne',
    ])
      profile.patch(collection, key, `query.${name}.${key}`);
    const find = collection.find;
    profile.replace(
      collection,
      'find',
      function (this: typeof collection, ...args: Parameters<typeof find>) {
        const cursor = Reflect.apply(find, this, args);
        const toArray = cursor.toArray;
        cursor.toArray = profile.wrap(`cursor.${name}.toArray`, toArray);
        return cursor;
      },
    );
  }
  profile.patch(JSON, 'stringify', 'serialize.json');
}
async function measureFixture<T>(name: string, work: () => Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    return await capacityProfile.operation(name, 'SETUP', work);
  } finally {
    fixtureTimings[name] = Math.round(performance.now() - start);
  }
}
async function receiptCounts() {
  f.assertOwned();
  return [
    await f.privateModels.Event.countDocuments(),
    await f.privateModels.Receipt.countDocuments(),
    await f.privateModels.CapitalLedger.countDocuments(),
  ];
}
async function setup() {
  const x = await measureFixture('planningSetupMs', () => initializePurchase(f));
  x.input.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Artificial actual zero',
  };
  const firstBuyKey = randomUUID();
  const first = await f.repository.recordPurchase(x.token, firstBuyKey, x.input, purchasePolicy()),
    max = await measureFixture('sequence1PurchaseSeedingMs', () =>
      seedMaximumPurchasePosition(f, first),
    ),
    sale = saleInput(max);
  sale.execution.executionPrice = '106';
  sale.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Artificial actual zero',
  };
  const firstSaleKey = randomUUID();
  const closed = await f.repository.recordSale(x.token, firstSaleKey, sale, purchasePolicy()),
    history = await measureFixture('sequence1ChargeSeedingMs', () =>
      seedChargeHistory(f, closed, 1023),
    );
  const firstFeeKey = randomUUID(),
    firstFeeInput = chargeRequest(history, first.trade.tradeId, '1');
  const amended = await f.repository.amendCharges(
    x.token,
    first.trade.tradeId,
    firstFeeKey,
    firstFeeInput,
  );
  const firstCapitalKey = randomUUID();
  const firstCapitalInput = {
    confirmed: true,
    reason: 'Artificial maximum history outcome',
    expectedRevisions: amended.revisions,
    expectedAccountingRevision: 1024,
  };
  const cap = await f.repository.applyCapitalOutcome(
    x.token,
    x.portfolioId,
    closed.position.positionId,
    firstCapitalKey,
    firstCapitalInput,
    purchasePolicy(),
  );
  const firstAdvanceKey = randomUUID();
  const firstAdvanceInput = {
    confirmed: true,
    reason: 'Artificial maximum history successor',
    priorPositionId: closed.position.positionId,
    priorOutcomeId: cap.outcome.outcomeId,
    expectedSequenceNo: 1,
    expectedAccountingRevision: 1024,
    expectedRevisions: cap.revisions,
  };
  const advance = await f.repository.advanceSequence(
    x.token,
    x.portfolioId,
    closed.trade.stockId,
    firstAdvanceKey,
    firstAdvanceInput,
    purchasePolicy(),
  );
  const input = {
    ...x.input,
    expectedRevisions: {
      ...advance.transition.appliedRevisions,
      positionRevision: 0,
      targetRevision: 0,
    },
    execution: {
      ...x.input.execution,
      executedAt: '2026-01-08T10:00:00+05:30',
      executionRecordId: randomUUID(),
    },
  };
  const key = randomUUID(),
    second = declaredSuccessorResultSchema.parse(
      await f.repository.recordPurchase(x.token, key, input, purchasePolicy()),
    );
  const maxSecond = await measureFixture('sequence2PurchaseSeedingMs', () =>
      seedSuccessorPurchases(f, second),
    ),
    last = successorAdditionalInput(maxSecond);
  last.execution.executedAt = '2026-01-09T10:00:00+05:30';
  last.execution.executionPrice = '100.00';
  const lastKey = randomUUID(),
    final = declaredSuccessorResultSchema.parse(
      await f.repository.recordPurchase(x.token, lastKey, last, purchasePolicy()),
    );
  const successorSale = successorSaleInput(final);
  successorSale.execution.executionPrice = '106.00';
  const saleKey = randomUUID();
  const successorClosed = declaredSuccessorClosureResultSchema.parse(
    await f.repository.recordSale(x.token, saleKey, successorSale, purchasePolicy()),
  );
  const seeded = await measureFixture('sequence2ChargeSeedingMs', () =>
    seedSuccessorChargeHistory(f, successorClosed, 1023),
  );
  const amendmentKey = randomUUID(),
    amendmentInput = chargeRequest(seeded, second.trade.tradeId, '1');
  const amendedSuccessor = await f.repository.amendCharges(
    x.token,
    second.trade.tradeId,
    amendmentKey,
    amendmentInput,
  );
  const successorCapitalKey = randomUUID(),
    successorCapitalInput = {
      confirmed: true as const,
      reason: 'Artificial complete maximum successor capital',
      expectedRevisions: amendedSuccessor.revisions,
      expectedAccountingRevision: 1024,
    };
  const successorOutcome = await f.repository.applyCapitalOutcome(
    x.token,
    x.portfolioId,
    successorClosed.position.positionId,
    successorCapitalKey,
    successorCapitalInput,
    purchasePolicy(),
  );
  return {
    x,
    first,
    firstBuyKey,
    firstSaleKey,
    firstSaleInput: sale,
    firstFeeKey,
    firstFeeInput,
    amended,
    firstCapitalKey,
    firstCapitalInput,
    closed,
    cap,
    advance,
    firstAdvanceKey,
    firstAdvanceInput,
    second,
    input,
    key,
    final,
    last,
    lastKey,
    successorClosed,
    successorCapitalKey,
    successorCapitalInput,
    successorOutcome,
    amendedSuccessor,
    amendmentInput,
    amendmentKey,
    sale: successorSale,
    saleKey,
  };
}
beforeAll(async () => {
  await measureFixture('initialFixtureTotalMs', async () => {
    f = await measureFixture('databaseAndReferenceStartupMs', () => startPortfolioFixture());
    if (capacityProfile.enabled) {
      f.assertOwned();
      const info = await f.connection.db!.admin().command({ buildInfo: 1 });
      observedMongoVersion = typeof info.version === 'string' ? info.version : null;
    }
    instrumentOwnedFixture();
    f.repository = measuredRepository(f.repository);
    state = await setup();
  });
});
beforeEach(({ task }) => {
  phase = 'VERIFICATION';
  activeCase = task.name;
});
afterAll(async () => {
  f?.assertOwned();
  const retained = f
    ? {
        executions: await f.privateModels.Trade.countDocuments(),
        amendments: await f.privateModels.Event.countDocuments({
          operation: 'AMEND_DECLARED_CHARGES',
        }),
        outcomes: await f.privateModels.CapitalLedger.countDocuments(),
      }
    : null;
  console.info(
    'Synthetic capacity timings in milliseconds',
    JSON.stringify({
      fixture: fixtureTimings,
      operations: operationMeasurements.filter((m) => m.phase !== 'REJECTION'),
      rejection: operationMeasurements.filter((m) => m.phase === 'REJECTION'),
      namedThirdOperations: thirdBenchmarks,
      initialFixtureTotalIncludesSetupOperations: true,
      retained,
    }),
  );
  capacityProfile.restore();
  if (capacityProfile.enabled)
    console.info(
      'Synthetic capacity profile',
      JSON.stringify({ ...capacityProfile.report(), mongoVersion: observedMongoVersion }),
    );
  await f?.close();
});

it('posts the 257th successor execution as one full sale with exact retained target', async () => {
  const { successorClosed: r } = state;
  expect(r.position).toMatchObject({
    sequenceNo: 2,
    status: 'CLOSED',
    positionRevision: 257,
    targetRevision: 256,
    purchasedQuantity: '257',
    openQuantity: '0',
    averagePurchasePrice: { exactDecimal: '100' },
    targetPrice: { exactDecimal: '106' },
    accounting: {
      executionCount: 257,
      capitalApplied: false,
      netGainAvailability: 'NOT_CALCULATED',
    },
  });
  expect(await f.privateModels.Trade.countDocuments()).toBe(514);
  expect(await f.privateModels.TradeAudit.countDocuments()).toBe(2562);
  expect(await f.privateModels.Event.countDocuments({ operation: 'AMEND_DECLARED_CHARGES' })).toBe(
    2048,
  );
});
it('reads both maximum-history closed positions in one owned snapshot', async () => {
  expect(
    (await f.repository.positions(state.x.token, state.x.portfolioId)).map((v) => v.record.status),
  ).toEqual(['CLOSED', 'CLOSED']);
});
it('replays the original first successor purchase after maximum closure', async () => {
  const { x, key, input, second } = state;
  expect(await f.repository.recordPurchase(x.token, key, input, purchasePolicy())).toEqual(second);
});
it('replays the original last successor purchase after maximum closure', async () => {
  const { x, lastKey, last, final } = state;
  expect(await f.repository.recordPurchase(x.token, lastKey, last, purchasePolicy())).toEqual(
    final,
  );
});
it('replays the original maximum successor sale exactly', async () => {
  const { x, saleKey, sale, successorClosed } = state;
  expect(await f.repository.recordSale(x.token, saleKey, sale, purchasePolicy())).toEqual(
    successorClosed,
  );
});
it('retains predecessor applied accounting without mixing successor proceeds', async () => {
  const { x, closed } = state;
  const r = await f.repository.accounting(x.token, x.portfolioId, closed.position.positionId);
  expect(r.accounting).toMatchObject({
    capitalApplied: true,
    netRealizedGain: { exactDecimal: '1541' },
  });
});
it('rejects a second successor sale without creating an execution or outcome', async () => {
  const { x, sale } = state;
  await expect(
    f.repository.recordSale(
      x.token,
      randomUUID(),
      { ...sale, execution: { ...sale.execution, executionRecordId: randomUUID() } },
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'POSITION_CLOSED' });
  expect(await f.privateModels.Trade.countDocuments()).toBe(514);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
});

it('retains both 257 execution and 1024 amendment histories independently', async () => {
  const { x, amendedSuccessor: r, closed, successorClosed } = state;
  expect(r.accounting).toMatchObject({
    sequenceNo: 2,
    accountingRevision: 1024,
    executionCount: 257,
    capitalApplied: false,
  });
  const current = await f.repository.accounting(
    x.token,
    x.portfolioId,
    successorClosed.position.positionId,
  );
  expect(current.accounting).toMatchObject({
    ...r.accounting,
    capitalApplied: true,
    phase: 'CAPITAL_OUTCOME_APPLIED',
  });
  expect(current.charges).toHaveLength(257);
  const old = await f.repository.accounting(x.token, x.portfolioId, closed.position.positionId);
  expect(old.accounting).toMatchObject({ capitalApplied: true, accountingRevision: 1024 });
});
it('replays the exact 1024th successor charge receipt under maximum predecessor and successor histories', async () => {
  const { x, second, amendmentKey, amendmentInput, amendedSuccessor } = state;
  expect(
    await f.repository.amendCharges(x.token, second.trade.tradeId, amendmentKey, amendmentInput),
  ).toEqual(amendedSuccessor);
});
it('freezes successor fees after maximum capital application without pruning history', async () => {
  const { x, second, amendedSuccessor: r } = state;
  await expect(
    f.repository.amendCharges(
      x.token,
      second.trade.tradeId,
      randomUUID(),
      chargeRequest(r, second.trade.tradeId, '1'),
    ),
  ).rejects.toMatchObject({ code: 'RECONCILIATION_REQUIRED' });
  expect(await f.privateModels.Event.countDocuments({ operation: 'AMEND_DECLARED_CHARGES' })).toBe(
    2048,
  );
});
it('retains the first and final successor accounting assessments at maximum capacity', async () => {
  const { x, successorClosed } = state;
  const p = await f.repository.accountingAudit(
    x.token,
    x.portfolioId,
    successorClosed.position.positionId,
    { afterRevision: 1023, limit: 100 },
  );
  expect(p.initialAssessment.accountingRevision).toBe(0);
  expect(p.rows).toHaveLength(1);
  expect(p.rows[0]!.accounting.accountingRevision).toBe(1024);
});

it('keeps both complete replay inputs below the independent code-unit bound and each audit document below BSON capacity', async () => {
  const { closed, successorClosed } = state;
  for (const position of [closed.position, successorClosed.position]) {
    const rows = await f.privateModels.Event.collection
      .find({ positionId: new f.connection.base.Types.ObjectId(position.positionId) })
      .toArray();
    const purchases = rows
      .filter((r) => r.operation === 'RECORD_DECLARED_PURCHASE')
      .sort((a, b) => a.positionRevision - b.positionRevision);
    const sale = rows.find((r) => r.operation === 'RECORD_DECLARED_FULL_SALE')!;
    const amendments = rows
      .filter((r) => r.operation === 'AMEND_DECLARED_CHARGES')
      .sort((a, b) => a.accountingRevision - b.accountingRevision);
    expect(purchases).toHaveLength(256);
    expect(amendments).toHaveLength(1024);
    const json = JSON.stringify({
      base: {
        purchases: {
          identity: purchases[0]!.identity,
          basis: purchases[0]!.basis,
          ...(position.sequenceNo === 2 ? { origin: purchases[0]!.origin } : {}),
          commands: purchases.map((r) => r.command),
        },
        command: sale.command,
      },
      amendments: amendments.map((r) => r.command),
    });
    expect(json.length).toBeLessThanOrEqual(4194304);
  }
  const sizes = await f.privateModels.Event.collection
    .aggregate([{ $group: { _id: null, maximum: { $max: { $bsonSize: '$$ROOT' } } } }])
    .toArray();
  expect(sizes[0]!.maximum).toBeLessThan(16 * 1024 * 1024);
});

it('applies only successor net to the verified maximum carried-forward target', () => {
  const o = state.successorOutcome.outcome;
  expect(o).toMatchObject({
    sequenceNo: 2,
    initialTargetPaise: '10000',
    previousTargetPaise: '61367',
    sourceAccounting: {
      accountingRevision: 1024,
      executionCount: 257,
      netRealizedGain: { exactDecimal: '1541' },
      capitalApplied: false,
    },
    postedIncrementPaise: '51367',
    newTargetPaise: '112734',
  });
  expect(o.chargeBindings).toHaveLength(257);
  expect(JSON.stringify(o).length).toBeLessThanOrEqual(1048576);
});
it('replays the original successor 201 result with both full histories and rejects fresh-key reapplication', async () => {
  const { x, successorClosed, successorCapitalKey, successorCapitalInput, successorOutcome } =
    state;
  expect(
    await f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      successorClosed.position.positionId,
      successorCapitalKey,
      successorCapitalInput,
      purchasePolicy(),
    ),
  ).toEqual(successorOutcome);
  await expect(
    f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      successorClosed.position.positionId,
      randomUUID(),
      successorCapitalInput,
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'SEQUENCE_ALREADY_APPLIED' });
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
});
it('retains original capital/charge bindings and current applied reads at maximum history', async () => {
  const { x, successorClosed, successorOutcome } = state;
  expect(
    (await f.repository.capitalOutcome(x.token, x.portfolioId, successorClosed.position.positionId))
      .outcome,
  ).toEqual(successorOutcome.outcome);
  expect(
    (
      await f.repository.accountingAudit(
        x.token,
        x.portfolioId,
        successorClosed.position.positionId,
        { limit: 1, afterRevision: 1023 },
      )
    ).rows[0]!.accounting.capitalApplied,
  ).toBe(false);
});

let maximumAdvance: Awaited<ReturnType<typeof f.repository.advanceSequence>>;
const maximumAdvanceKey = randomUUID();
function maximumAdvanceInput() {
  const o = state.successorOutcome;
  return {
    confirmed: true,
    reason: 'Artificial complete bounded advancement 2 to 3',
    priorPositionId: o.outcome.positionId,
    priorOutcomeId: o.outcome.outcomeId,
    expectedSequenceNo: 2,
    expectedAccountingRevision: 1024,
    expectedRevisions: o.revisions,
  };
}
it('advances sequence 2 with both complete maximum histories under unchanged transaction limits', async () => {
  const { x, successorOutcome } = state;
  maximumAdvance = await f.repository.advanceSequence(
    x.token,
    x.portfolioId,
    successorOutcome.outcome.stockId,
    maximumAdvanceKey,
    maximumAdvanceInput(),
    purchasePolicy(),
  );
  expect(maximumAdvance.transition).toMatchObject({
    fromSequenceNo: 2,
    toSequenceNo: 3,
    phase: 'NEXT_SEQUENCE_AVAILABLE',
    currentPositionId: null,
    initialTargetPaise: '10000',
    currentTargetPaise: '112734',
    accountingRevision: 1024,
    appliedRevisions: { positionRevision: 257, targetRevision: 256 },
  });
  expect(await f.privateModels.Position.countDocuments()).toBe(2);
  expect(await f.privateModels.Trade.countDocuments()).toBe(514);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
});
it('replays the exact maximum successor advancement receipt and rejects fresh-key repetition', async () => {
  const { x, successorOutcome } = state;
  expect(
    await f.repository.advanceSequence(
      x.token,
      x.portfolioId,
      successorOutcome.outcome.stockId,
      maximumAdvanceKey,
      maximumAdvanceInput(),
      purchasePolicy(),
    ),
  ).toEqual(maximumAdvance);
  await expect(
    f.repository.advanceSequence(
      x.token,
      x.portfolioId,
      successorOutcome.outcome.stockId,
      randomUUID(),
      maximumAdvanceInput(),
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'SEQUENCE_ALREADY_ADVANCED' });
});
it('keeps both maximum closed histories readable after the second pointer clearing', async () => {
  expect(
    (await f.repository.positions(state.x.token, state.x.portfolioId)).map((p) => p.record.status),
  ).toEqual(['CLOSED', 'CLOSED']);
});
it('keeps the maximum successor applied outcome readable after advancement', async () => {
  const { x, successorClosed, successorOutcome } = state;
  expect(
    (await f.repository.capitalOutcome(x.token, x.portfolioId, successorClosed.position.positionId))
      .outcome,
  ).toEqual(successorOutcome.outcome);
});
it('keeps the maximum successor capital receipt exact after advancement', async () => {
  const { x, successorClosed, successorOutcome, successorCapitalKey, successorCapitalInput } =
    state;
  expect(
    await f.repository.applyCapitalOutcome(
      x.token,
      x.portfolioId,
      successorClosed.position.positionId,
      successorCapitalKey,
      successorCapitalInput,
      purchasePolicy(),
    ),
  ).toEqual(successorOutcome);
});
it('keeps the maximum original successor purchase receipt exact after advancement', async () => {
  const { x, second, input, key } = state;
  expect(await f.repository.recordPurchase(x.token, key, input, purchasePolicy())).toEqual(second);
});
it('keeps maximum fee histories frozen and rejects stale successor purchase input', async () => {
  const { x, second, amendmentInput } = state;
  await expect(
    f.repository.amendCharges(x.token, second.trade.tradeId, randomUUID(), amendmentInput),
  ).rejects.toMatchObject({ code: 'RECONCILIATION_REQUIRED' });
  await expect(
    f.repository.recordPurchase(
      x.token,
      randomUUID(),
      { ...state.input, positionId: null },
      purchasePolicy(),
    ),
  ).rejects.toMatchObject({ code: 'VERSION_CONFLICT' });
  expect(await f.privateModels.Event.countDocuments({ operation: 'AMEND_DECLARED_CHARGES' })).toBe(
    2048,
  );
  expect(
    await f.privateModels.Event.countDocuments({ operation: 'ADVANCE_DECLARED_SEQUENCE' }),
  ).toBe(2);
});

// Complete two CLOSED histories and one full OPEN third history; production budgets are unchanged.
const thirdBenchmarks: Record<string, number> = {};
async function benchmark<T>(name: string, work: () => Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    return await work();
  } finally {
    thirdBenchmarks[name] = Math.round(performance.now() - start);
  }
}
let thirdFirst: ReturnType<typeof declaredThirdSequenceResultSchema.parse>,
  thirdLast: ReturnType<typeof declaredThirdSequenceResultSchema.parse>;
const thirdFirstKey = randomUUID(),
  thirdLastKey = randomUUID();
let thirdFirstInput: ReturnType<typeof canonicalPurchase>,
  thirdLastInput: ReturnType<typeof canonicalPurchase>;
it('opens third sequence after both maximum predecessor histories under existing transaction limits', async () => {
  thirdFirstInput = canonicalPurchase({
    ...state.input,
    positionId: null,
    expectedRevisions: {
      ...maximumAdvance.transition.appliedRevisions,
      positionRevision: 0,
      targetRevision: 0,
    },
    execution: {
      ...state.input.execution,
      executionRecordId: randomUUID(),
      executedAt: '2026-01-12T10:00:00+05:30',
      executionPrice: '100.00',
      quantity: '2',
      unitDeclaration: {
        compatibility: 'DECLARED_COMPATIBLE',
        explanation: 'Fresh artificial third capacity units',
      },
    },
  });
  thirdFirst = declaredThirdSequenceResultSchema.parse(
    await benchmark('firstPurchaseMs', () =>
      f.repository.recordPurchase(state.x.token, thirdFirstKey, thirdFirstInput, purchasePolicy()),
    ),
  );
  expect(thirdFirst.position.sequenceNo).toBe(3);
  expect(thirdFirst.stream.currentTargetPaise).toBe('112734');
});
describe('with the complete third purchase history prepared', () => {
  beforeAll(async () => {
    const seeded = await measureFixture('sequence3PurchaseSeedingMs', () =>
      seedThirdPurchases(f, thirdFirst),
    );
    thirdLastInput = thirdAdditionalInput(seeded);
    thirdLastInput.execution.executionPrice = '100.00';
  });
  it('posts the 256th third purchase with all three histories retained and no budget increase', async () => {
    thirdLast = declaredThirdSequenceResultSchema.parse(
      await benchmark('purchase256Ms', () =>
        f.repository.recordPurchase(state.x.token, thirdLastKey, thirdLastInput, purchasePolicy()),
      ),
    );
    expect(thirdLast.position).toMatchObject({
      sequenceNo: 3,
      purchasedQuantity: '257',
      averagePurchasePrice: { exactDecimal: '100' },
      targetPrice: { exactDecimal: '106' },
      positionRevision: 256,
      targetRevision: 256,
    });
    expect(thirdLast.stream.currentTargetPaise).toBe('112734');
    expect(await f.privateModels.Trade.countDocuments()).toBe(770);
    expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
  });
  it('replays the first third receipt at full three-sequence capacity', async () => {
    expect(
      await benchmark('firstReceiptMs', () =>
        f.repository.recordPurchase(
          state.x.token,
          thirdFirstKey,
          thirdFirstInput,
          purchasePolicy(),
        ),
      ),
    ).toEqual(thirdFirst);
  });
  it('replays the last third receipt at full three-sequence capacity', async () => {
    expect(
      await benchmark('lastReceiptMs', () =>
        f.repository.recordPurchase(state.x.token, thirdLastKey, thirdLastInput, purchasePolicy()),
      ),
    ).toEqual(thirdLast);
  });
  it('lists all three maximum-history positions in one owned snapshot', async () => {
    const positions = await benchmark('positionsMs', () =>
      f.repository.positions(state.x.token, state.x.portfolioId),
    );
    expect(positions.map((p) => p.record.status).sort()).toEqual(['CLOSED', 'CLOSED', 'OPEN']);
  });
  it('reads third trade and complete creation audit at full three-history capacity', async () => {
    const trade = await benchmark('tradeReadMs', () =>
      f.repository.trade(state.x.token, thirdLast.trade.tradeId),
    );
    expect(trade.quantity).toBe('1');
    const audit = await benchmark('auditReadMs', () =>
      f.repository.tradeAudit(state.x.token, thirdLast.trade.tradeId),
    );
    expect(audit).toBeDefined();
  });
  it('retains the maximum predecessor applied read after third purchases', async () => {
    const r = await benchmark('firstAccountingMs', () =>
      f.repository.accounting(state.x.token, state.x.portfolioId, state.closed.position.positionId),
    );
    expect(r.accounting.capitalApplied).toBe(true);
  });
  it('retains maximum successor applied accounting and original outcome receipt after third purchases', async () => {
    const { x, successorClosed, successorOutcome, successorCapitalInput, successorCapitalKey } =
      state;
    expect(
      (
        await benchmark('secondOutcomeReadMs', () =>
          f.repository.capitalOutcome(x.token, x.portfolioId, successorClosed.position.positionId),
        )
      ).outcome,
    ).toEqual(successorOutcome.outcome);
    expect(
      await benchmark('secondOutcomeReceiptMs', () =>
        f.repository.applyCapitalOutcome(
          x.token,
          x.portfolioId,
          successorClosed.position.positionId,
          successorCapitalKey,
          successorCapitalInput,
          purchasePolicy(),
        ),
      ),
    ).toEqual(successorOutcome);
  });
  it('replays the original sequence-1 advancement receipt exactly after all third purchases', async () => {
    const before = await receiptCounts();
    expect(
      await benchmark('firstAdvanceReceiptMs', () =>
        f.repository.advanceSequence(
          state.x.token,
          state.x.portfolioId,
          state.closed.trade.stockId,
          state.firstAdvanceKey,
          state.firstAdvanceInput,
          purchasePolicy(),
        ),
      ),
    ).toEqual(state.advance);
    expect(await receiptCounts()).toEqual(before);
  });
  it('replays the original sequence-2 advancement receipt exactly after all third purchases', async () => {
    const before = await receiptCounts();
    expect(
      await benchmark('secondAdvanceReceiptMs', () =>
        f.repository.advanceSequence(
          state.x.token,
          state.x.portfolioId,
          state.successorOutcome.outcome.stockId,
          maximumAdvanceKey,
          maximumAdvanceInput(),
          purchasePolicy(),
        ),
      ),
    ).toEqual(maximumAdvance);
    expect(await receiptCounts()).toEqual(before);
  });
  it('enforces the third 256 purchase bound without pruning either predecessor', async () => {
    phase = 'REJECTION';
    try {
      await expect(
        benchmark('rejection257Ms', () =>
          f.repository.recordPurchase(
            state.x.token,
            randomUUID(),
            thirdAdditionalInput(thirdLast),
            purchasePolicy(),
          ),
        ),
      ).rejects.toMatchObject({ code: 'HISTORY_CAPACITY_EXCEEDED' });
    } finally {
      phase = 'VERIFICATION';
    }
    expect(
      await f.privateModels.Event.countDocuments({ operation: 'AMEND_DECLARED_CHARGES' }),
    ).toBe(2048);
    expect(await f.privateModels.Trade.countDocuments()).toBe(770);
  });
});

let maximumThirdClosure: Awaited<ReturnType<typeof f.repository.recordSale>>;
const maximumThirdSaleKey = randomUUID();
let maximumThirdSaleInput: ReturnType<typeof thirdSaleInput>;
it('closes third sequence with all three maximum histories and 771 retained executions', async () => {
  maximumThirdSaleInput = thirdSaleInput(thirdLast);
  maximumThirdSaleInput.execution.executionPrice = '106.00';
  maximumThirdClosure = await benchmark('thirdFullSaleMs', () =>
    f.repository.recordSale(
      state.x.token,
      maximumThirdSaleKey,
      maximumThirdSaleInput,
      purchasePolicy(),
    ),
  );
  expect(maximumThirdClosure.position).toMatchObject({
    status: 'CLOSED',
    sequenceNo: 3,
    openQuantity: '0',
    positionRevision: 257,
    targetRevision: 256,
    accounting: {
      capitalApplied: false,
      netGainAvailability: 'NOT_CALCULATED',
      executionCount: 257,
    },
  });
  expect(await f.privateModels.Trade.countDocuments()).toBe(771);
  expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
});
it('replays maximum third sale and first/last purchases exactly after closure', async () => {
  const before = await receiptCounts();
  expect(
    await benchmark('thirdSaleReceiptMs', () =>
      f.repository.recordSale(
        state.x.token,
        maximumThirdSaleKey,
        maximumThirdSaleInput,
        purchasePolicy(),
      ),
    ),
  ).toEqual(maximumThirdClosure);
  expect(
    await benchmark('thirdFirstReceiptAfterClosureMs', () =>
      f.repository.recordPurchase(state.x.token, thirdFirstKey, thirdFirstInput, purchasePolicy()),
    ),
  ).toEqual(thirdFirst);
  expect(
    await benchmark('thirdLastReceiptAfterClosureMs', () =>
      f.repository.recordPurchase(state.x.token, thirdLastKey, thirdLastInput, purchasePolicy()),
    ),
  ).toEqual(thirdLast);
  expect(await receiptCounts()).toEqual(before);
});
it('retains both original advancement receipts after maximum third closure', async () => {
  const before = await receiptCounts();
  expect(
    await benchmark('firstAdvanceAfterClosureMs', () =>
      f.repository.advanceSequence(
        state.x.token,
        state.x.portfolioId,
        thirdLast.trade.stockId,
        state.firstAdvanceKey,
        state.firstAdvanceInput,
        purchasePolicy(),
      ),
    ),
  ).toEqual(state.advance);
  expect(
    await benchmark('secondAdvanceAfterClosureMs', () =>
      f.repository.advanceSequence(
        state.x.token,
        state.x.portfolioId,
        thirdLast.trade.stockId,
        maximumAdvanceKey,
        maximumAdvanceInput(),
        purchasePolicy(),
      ),
    ),
  ).toEqual(maximumAdvance);
  expect(await receiptCounts()).toEqual(before);
});
it('reads all three closed maximum histories, sale and audit under unchanged limits', async () => {
  expect(
    (
      await benchmark('closedPositionsMs', () =>
        f.repository.positions(state.x.token, state.x.portfolioId),
      )
    ).map((v) => v.record.status),
  ).toEqual(['CLOSED', 'CLOSED', 'CLOSED']);
  expect(
    (
      await benchmark('closedSaleReadMs', () =>
        f.repository.trade(state.x.token, maximumThirdClosure.trade.tradeId),
      )
    ).side,
  ).toBe('SELL');
  expect(
    await benchmark('closedSaleAuditMs', () =>
      f.repository.tradeAudit(state.x.token, maximumThirdClosure.trade.tradeId),
    ),
  ).toHaveLength(1);
});

it('replays maximum first purchase and sale receipts after third closure', async () => {
  expect(
    await benchmark('firstBuyAfterClosureMs', () =>
      f.repository.recordPurchase(
        state.x.token,
        state.firstBuyKey,
        state.x.input,
        purchasePolicy(),
      ),
    ),
  ).toEqual(state.first);
  expect(
    await benchmark('firstSaleAfterClosureMs', () =>
      f.repository.recordSale(
        state.x.token,
        state.firstSaleKey,
        state.firstSaleInput,
        purchasePolicy(),
      ),
    ),
  ).toEqual(state.closed);
});
it('replays maximum first fee and capital receipts after third closure', async () => {
  expect(
    await benchmark('firstFeeAfterClosureMs', () =>
      f.repository.amendCharges(
        state.x.token,
        state.first.trade.tradeId,
        state.firstFeeKey,
        state.firstFeeInput,
      ),
    ),
  ).toEqual(state.amended);
  expect(
    await benchmark('firstCapitalAfterClosureMs', () =>
      f.repository.applyCapitalOutcome(
        state.x.token,
        state.x.portfolioId,
        state.closed.position.positionId,
        state.firstCapitalKey,
        state.firstCapitalInput,
        purchasePolicy(),
      ),
    ),
  ).toEqual(state.cap);
});
it('replays maximum successor purchase and sale receipts after third closure', async () => {
  expect(
    await benchmark('secondBuyAfterClosureMs', () =>
      f.repository.recordPurchase(state.x.token, state.key, state.input, purchasePolicy()),
    ),
  ).toEqual(state.second);
  expect(
    await benchmark('secondSaleAfterClosureMs', () =>
      f.repository.recordSale(state.x.token, state.saleKey, state.sale, purchasePolicy()),
    ),
  ).toEqual(state.successorClosed);
});
it('replays maximum successor fee and capital receipts after third closure', async () => {
  expect(
    await benchmark('secondFeeAfterClosureMs', () =>
      f.repository.amendCharges(
        state.x.token,
        state.second.trade.tradeId,
        state.amendmentKey,
        state.amendmentInput,
      ),
    ),
  ).toEqual(state.amendedSuccessor);
  expect(
    await benchmark('secondCapitalAfterClosureMs', () =>
      f.repository.applyCapitalOutcome(
        state.x.token,
        state.x.portfolioId,
        state.successorClosed.position.positionId,
        state.successorCapitalKey,
        state.successorCapitalInput,
        purchasePolicy(),
      ),
    ),
  ).toEqual(state.successorOutcome);
});

describe('with all three complete charge histories retained', () => {
  let thirdHistory: Awaited<ReturnType<typeof seedThirdSequenceChargeHistory>>;
  let thirdFee: Awaited<ReturnType<typeof f.repository.amendCharges>>;
  const feeKey = randomUUID();
  let feeInput: ReturnType<typeof chargeRequest>;
  beforeAll(async () => {
    phase = 'SETUP';
    thirdHistory = await measureFixture('sequence3ChargeSeedingMs', () =>
      seedThirdSequenceChargeHistory(f, maximumThirdClosure, 1023),
    );
  });
  it('posts reasoned reaffirmation 1024 with 3072 total amendments and no third outcome', async () => {
    feeInput = chargeRequest(thirdHistory, thirdFirst.trade.tradeId, '0');
    thirdFee = await benchmark('thirdFee1024Ms', () =>
      f.repository.amendCharges(state.x.token, thirdFirst.trade.tradeId, feeKey, feeInput),
    );
    expect(thirdFee.accounting).toMatchObject({
      sequenceNo: 3,
      accountingRevision: 1024,
      executionCount: 257,
      finalChargeCount: 257,
      netRealizedGain: { exactDecimal: '1542' },
      capitalApplied: false,
    });
    expect(
      await f.privateModels.Event.countDocuments({ operation: 'AMEND_DECLARED_CHARGES' }),
    ).toBe(3072);
    expect(await f.privateModels.Trade.countDocuments()).toBe(771);
    expect(await f.privateModels.CapitalLedger.countDocuments()).toBe(2);
  });
  it('rejects reaffirmation 1025 without mutations and retains exact full-capacity fee replay', async () => {
    const before = await receiptCounts();
    phase = 'REJECTION';
    try {
      await expect(
        benchmark('thirdFee1025RejectionMs', () =>
          f.repository.amendCharges(
            state.x.token,
            thirdFirst.trade.tradeId,
            randomUUID(),
            chargeRequest(thirdFee, thirdFirst.trade.tradeId, '0'),
          ),
        ),
      ).rejects.toMatchObject({ code: 'HISTORY_CAPACITY_EXCEEDED' });
    } finally {
      phase = 'VERIFICATION';
    }
    expect(await receiptCounts()).toEqual(before);
    expect(
      await benchmark('thirdFeeReceiptMs', () =>
        f.repository.amendCharges(state.x.token, thirdFirst.trade.tradeId, feeKey, feeInput),
      ),
    ).toEqual(thirdFee);
    expect(await receiptCounts()).toEqual(before);
  });
  it('reads all three complete positions after maximum third accounting', async () => {
    expect(
      await benchmark('threeAccountingPositionsMs', () =>
        f.repository.positions(state.x.token, state.x.portfolioId),
      ),
    ).toHaveLength(3);
  });
  it('reads current third accounting after all three maximum histories', async () => {
    const a = await benchmark('thirdAccountingMs', () =>
      f.repository.accounting(
        state.x.token,
        state.x.portfolioId,
        maximumThirdClosure.position.positionId,
      ),
    );
    expect(a.accounting).toEqual(thirdFee.accounting);
    expect(a.charges).toHaveLength(257);
  });
  it('reads historical third accounting after all three maximum histories', async () => {
    const h = await benchmark('thirdAccountingHistoryMs', () =>
      f.repository.accountingAudit(
        state.x.token,
        state.x.portfolioId,
        maximumThirdClosure.position.positionId,
        { limit: 1, afterRevision: 1023 },
      ),
    );
    expect(h.initialAssessment.accountingRevision).toBe(0);
    expect(h.rows[0]!.accounting.accountingRevision).toBe(1024);
  });
  it('reads current third trade charge revisions after all three maximum histories', async () => {
    expect(
      (
        await benchmark('thirdCurrentFeeTradeMs', () =>
          f.repository.trade(state.x.token, thirdFirst.trade.tradeId),
        )
      ).chargeRevision,
    ).toBe(1025);
  });
  it('replays thirdClosureAfterFeesMs exactly after all three maximum accounting histories', async () => {
    const before = await receiptCounts();
    expect(
      await benchmark('thirdClosureAfterFeesMs', () =>
        f.repository.recordSale(
          state.x.token,
          maximumThirdSaleKey,
          maximumThirdSaleInput,
          purchasePolicy(),
        ),
      ),
    ).toEqual(maximumThirdClosure);
    expect(await receiptCounts()).toEqual(before);
  });
  it('replays thirdFirstAfterFeesMs exactly after all three maximum accounting histories', async () => {
    const before = await receiptCounts();
    expect(
      await benchmark('thirdFirstAfterFeesMs', () =>
        f.repository.recordPurchase(
          state.x.token,
          thirdFirstKey,
          thirdFirstInput,
          purchasePolicy(),
        ),
      ),
    ).toEqual(thirdFirst);
    expect(await receiptCounts()).toEqual(before);
  });
  it('replays thirdLastAfterFeesMs exactly after all three maximum accounting histories', async () => {
    const before = await receiptCounts();
    expect(
      await benchmark('thirdLastAfterFeesMs', () =>
        f.repository.recordPurchase(state.x.token, thirdLastKey, thirdLastInput, purchasePolicy()),
      ),
    ).toEqual(thirdLast);
    expect(await receiptCounts()).toEqual(before);
  });
  it('replays firstAdvancementAfterFeesMs exactly after all three maximum accounting histories', async () => {
    const before = await receiptCounts();
    expect(
      await benchmark('firstAdvancementAfterFeesMs', () =>
        f.repository.advanceSequence(
          state.x.token,
          state.x.portfolioId,
          thirdLast.trade.stockId,
          state.firstAdvanceKey,
          state.firstAdvanceInput,
          purchasePolicy(),
        ),
      ),
    ).toEqual(state.advance);
    expect(await receiptCounts()).toEqual(before);
  });
  it('replays secondAdvancementAfterFeesMs exactly after all three maximum accounting histories', async () => {
    const before = await receiptCounts();
    expect(
      await benchmark('secondAdvancementAfterFeesMs', () =>
        f.repository.advanceSequence(
          state.x.token,
          state.x.portfolioId,
          thirdLast.trade.stockId,
          maximumAdvanceKey,
          maximumAdvanceInput(),
          purchasePolicy(),
        ),
      ),
    ).toEqual(maximumAdvance);
    expect(await receiptCounts()).toEqual(before);
  });
  it('replays firstFeeAfterThirdFeesMs exactly after all three maximum accounting histories', async () => {
    const before = await receiptCounts();
    expect(
      await benchmark('firstFeeAfterThirdFeesMs', () =>
        f.repository.amendCharges(
          state.x.token,
          state.first.trade.tradeId,
          state.firstFeeKey,
          state.firstFeeInput,
        ),
      ),
    ).toEqual(state.amended);
    expect(await receiptCounts()).toEqual(before);
  });
  it('replays secondFeeAfterThirdFeesMs exactly after all three maximum accounting histories', async () => {
    const before = await receiptCounts();
    expect(
      await benchmark('secondFeeAfterThirdFeesMs', () =>
        f.repository.amendCharges(
          state.x.token,
          state.second.trade.tradeId,
          state.amendmentKey,
          state.amendmentInput,
        ),
      ),
    ).toEqual(state.amendedSuccessor);
    expect(await receiptCounts()).toEqual(before);
  });
  it('replays firstCapitalAfterThirdFeesMs exactly after all three maximum accounting histories', async () => {
    const before = await receiptCounts();
    expect(
      await benchmark('firstCapitalAfterThirdFeesMs', () =>
        f.repository.applyCapitalOutcome(
          state.x.token,
          state.x.portfolioId,
          state.closed.position.positionId,
          state.firstCapitalKey,
          state.firstCapitalInput,
          purchasePolicy(),
        ),
      ),
    ).toEqual(state.cap);
    expect(await receiptCounts()).toEqual(before);
  });
  it('replays secondCapitalAfterThirdFeesMs exactly after all three maximum accounting histories', async () => {
    const before = await receiptCounts();
    expect(
      await benchmark('secondCapitalAfterThirdFeesMs', () =>
        f.repository.applyCapitalOutcome(
          state.x.token,
          state.x.portfolioId,
          state.successorClosed.position.positionId,
          state.successorCapitalKey,
          state.successorCapitalInput,
          purchasePolicy(),
        ),
      ),
    ).toEqual(state.successorOutcome);
    expect(await receiptCounts()).toEqual(before);
  });
  it('keeps independent replay bounds and rejects oversized third admission without changing history', async () => {
    f.assertOwned();
    const positionId = new f.connection.base.Types.ObjectId(
      maximumThirdClosure.position.positionId,
    );
    const buys = (
      await f.privateModels.Event.collection
        .find({ positionId, operation: 'RECORD_DECLARED_PURCHASE' })
        .sort({ positionRevision: 1 })
        .toArray()
    ).map((v) => declaredThirdSequenceEventSchema.parse(validationValue(v)));
    const closure = declaredThirdSequenceClosureEventSchema.parse(
      validationValue(
        await f.privateModels.Event.collection.findOne({
          positionId,
          operation: 'RECORD_DECLARED_FULL_SALE',
        }),
      ),
    );
    const amendments = (
      await f.privateModels.Event.collection
        .find({ positionId, operation: 'AMEND_DECLARED_CHARGES' })
        .sort({ accountingRevision: 1 })
        .toArray()
    ).map((v) => declaredThirdSequenceChargeEventSchema.parse(validationValue(v)).command);
    const input = {
      base: {
        purchases: {
          identity: buys[0]!.identity,
          basis: buys[0]!.basis,
          origin: buys[0]!.origin,
          commands: buys.map((v) => v.command),
        },
        command: closure.command,
      },
      amendments,
    };
    expect(amendments).toHaveLength(1024);
    expect(JSON.stringify(input).length).toBeLessThanOrEqual(4194304);
    for (const model of [
      f.privateModels.Event,
      f.privateModels.TradeAudit,
      f.privateModels.Receipt,
    ]) {
      const sizes = await model.collection
        .aggregate<{ maximum: number }>([
          { $match: { positionId } },
          { $group: { _id: null, maximum: { $max: { $bsonSize: '$$ROOT' } } } },
        ])
        .toArray();
      expect(sizes[0]!.maximum).toBeLessThan(16 * 1024 * 1024);
    }
    const before = await receiptCounts();
    expect(() =>
      declaredThirdSequenceAccounting.foldAccounting({ ...input, oversized: 'x'.repeat(4194304) }),
    ).toThrow('HISTORY_CAPACITY_EXCEEDED');
    expect(await receiptCounts()).toEqual(before);
  });
});
