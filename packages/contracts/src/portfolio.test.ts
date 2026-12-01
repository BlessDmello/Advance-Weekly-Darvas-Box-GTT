import { expect, it } from 'vitest';
import { z } from 'zod';
import {
  portfolioRecordSchema,
  allocationTargetRecordSchema,
  triggerStateRecordSchema,
  portfolioPositionRecordSchema,
  portfolioTradeRecordSchema,
  portfolioTradeAuditRecordSchema,
  portfolioCapitalLedgerRecordSchema,
  portfolioEventRecordSchema,
  portfolioCommandReceiptRecordSchema,
  portfolioReconciliationRecordSchema,
  portfolioCreateIntentSchema,
  portfolioFenceIntentSchema,
  portfolioExactAmountSchema,
  portfolioEvidenceSchema,
  portfolioPageSchema,
} from './portfolio.js';
import {
  privateRecords,
  privatePosition,
  privateTrade,
  privateAudit,
  privateReceipt,
  privateAllocation,
  privateTrigger,
  privateLedger,
  privateEvidence,
  privateIds,
} from '../tests/portfolio-fixtures.js';

const schemas = {
  Portfolio: portfolioRecordSchema,
  Allocation: allocationTargetRecordSchema,
  Trigger: triggerStateRecordSchema,
  Position: portfolioPositionRecordSchema,
  Trade: portfolioTradeRecordSchema,
  TradeAudit: portfolioTradeAuditRecordSchema,
  CapitalLedger: portfolioCapitalLedgerRecordSchema,
  Event: portfolioEventRecordSchema,
  Receipt: portfolioCommandReceiptRecordSchema,
  Reconciliation: portfolioReconciliationRecordSchema,
};
it.each(Object.keys(schemas) as (keyof typeof schemas)[])(
  'round-trips the %s storage contract without authority or I/O',
  (key) => {
    const value = schemas[key].parse(privateRecords()[key]);
    expect(JSON.parse(JSON.stringify(value))).toEqual(value);
  },
);
it.each(['ownerId', 'familyId', 'portfolioId'])(
  'requires explicit private %s on all records',
  (field) => {
    for (const key of Object.keys(schemas) as (keyof typeof schemas)[]) {
      const value: Record<string, unknown> = privateRecords()[key];
      delete value[field];
      expect(schemas[key].safeParse(value).success).toBe(false);
    }
  },
);
it.each(['ownerId', 'familyId', 'role', 'verified', 'actionable', 'screeningEnabled'])(
  'rejects client authority field %s in foundation intents',
  (field) => {
    expect(
      portfolioCreateIntentSchema.safeParse({ name: 'Fixture', type: 'SWING', [field]: 'invented' })
        .success,
    ).toBe(false);
  },
);
it.each(['0', '-1', '1.2', '01', '1e2', 'NaN', 'Infinity', 'x', '1'.repeat(31)])(
  'rejects malformed or oversized whole quantity %s without throwing from safeParse',
  (quantity) => {
    expect(portfolioTradeRecordSchema.safeParse({ ...privateTrade(), quantity }).success).toBe(
      false,
    );
    expect(
      portfolioPositionRecordSchema.safeParse({ ...privatePosition(), openQuantity: quantity })
        .success,
    ).toBe(false);
  },
);
it('preserves exact integers beyond Number and rejects numeric prices', () => {
  expect(
    portfolioTradeRecordSchema.parse({ ...privateTrade(), quantity: '9007199254740993' }).quantity,
  ).toBe('9007199254740993');
  expect(
    portfolioTradeRecordSchema.safeParse({ ...privateTrade(), executionPrice: 10.23 }).success,
  ).toBe(false);
  const value = {
    ...privateAllocation(),
    initialTargetPaise: '1234567890123456789012345678901234567890',
    currentTargetPaise: '1234567890123456789012345678901234567890',
    capitalPhase: 'ALLOCATION_INITIALIZED',
    allocationRevision: 1,
  };
  expect(allocationTargetRecordSchema.parse(value).currentTargetPaise).toBe(
    value.currentTargetPaise,
  );
});
it.each([
  { value: { numerator: '1', denominator: '3' }, exactDecimal: null },
  { value: { numerator: '54219', denominator: '5000' }, exactDecimal: '10.8438' },
])('preserves independently specified rational $value.numerator/$value.denominator', (value) =>
  expect(portfolioExactAmountSchema.parse(value)).toEqual(value),
);
it.each([
  { value: { numerator: '2', denominator: '6' }, exactDecimal: null },
  { value: { numerator: '1', denominator: '3' }, exactDecimal: '0.33' },
  { value: { numerator: 'x', denominator: '1' }, exactDecimal: '1' },
  { value: { numerator: '1', denominator: '0' }, exactDecimal: null },
])('rejects inconsistent or unreduced rational %#', (value) =>
  expect(portfolioExactAmountSchema.safeParse(value).success).toBe(false),
);
it('does not invent capital initialization or a trigger reference', () => {
  expect(
    allocationTargetRecordSchema.safeParse({ ...privateAllocation(), currentTargetPaise: '100000' })
      .success,
  ).toBe(false);
  expect(
    triggerStateRecordSchema.safeParse({
      ...privateTrigger(),
      referenceState: 'KNOWN',
      lastAcceptedTrigger: '100',
    }).success,
  ).toBe(false);
  expect(privateTrigger().referenceState).toBe('UNKNOWN');
});
it('requires explicit complete charge evidence, including zero', () => {
  const record = privateTrade();
  expect(
    portfolioTradeRecordSchema.safeParse({ ...record, chargeCompleteness: 'FINAL' }).success,
  ).toBe(false);
  expect(
    portfolioTradeRecordSchema.parse({
      ...record,
      chargeCompleteness: 'FINAL',
      charges: '0',
      chargeRevision: 1,
      chargeEvidenceReference: 'synthetic explicit zero',
    }).charges,
  ).toBe('0');
});
it.each(['ownerId', 'familyId', 'portfolioId'])(
  'rejects an audit or receipt with another %s',
  (field) => {
    const audit = privateAudit();
    (audit.after as Record<string, unknown>)[field] = 'f'.repeat(24);
    expect(portfolioTradeAuditRecordSchema.safeParse(audit).success).toBe(false);
    const receipt = privateReceipt();
    (receipt.result.portfolio as Record<string, unknown>)[field] = 'f'.repeat(24);
    expect(portfolioCommandReceiptRecordSchema.safeParse(receipt).success).toBe(false);
  },
);
it('binds capital outcomes to the owner, stock, position and exact posted target', () => {
  const ledger = privateLedger();
  ledger.outcome.newTargetPaise = '100201';
  expect(portfolioCapitalLedgerRecordSchema.safeParse(ledger).success).toBe(false);
  ledger.outcome.newTargetPaise = 'invalid';
  expect(portfolioCapitalLedgerRecordSchema.safeParse(ledger).success).toBe(false);
});
it('keeps synthetic and user-declared evidence distinct from independent verification', () => {
  expect(
    portfolioEvidenceSchema.safeParse({
      ...privateEvidence(),
      brokerVerification: 'INDEPENDENTLY_VERIFIED',
    }).success,
  ).toBe(false);
  expect(
    portfolioEvidenceSchema.parse({
      ...privateEvidence(),
      kind: 'USER_DECLARED',
      brokerVerification: 'UNVERIFIED',
    }).kind,
  ).toBe('USER_DECLARED');
});
it('requires separate expected stream and financial revisions and bounded pagination', () => {
  expect(
    portfolioFenceIntentSchema.safeParse({
      portfolioId: privateIds.portfolioId,
      stockId: privateIds.stockId,
      expectedPortfolioVersion: 1,
      expectedStreamRevision: 0,
    }).success,
  ).toBe(false);
  expect(portfolioPageSchema.safeParse({ limit: 101 }).success).toBe(false);
  expect(portfolioPageSchema.parse({}).limit).toBe(25);
});
it('emits browser-safe JSON schemas for all ten collections', () => {
  for (const schema of Object.values(schemas))
    expect(JSON.stringify(z.toJSONSchema(schema))).not.toContain('node:');
});
