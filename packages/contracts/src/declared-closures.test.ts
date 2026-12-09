import { expect, it } from 'vitest';
import {
  canonicalSale,
  declaredClosureRequestSchema,
  declaredAccountingStatusSchema,
} from './declared-closures.js';
import { declaredClosureFixture } from '../tests/declared-fixtures.js';
it('preserves original price/time text and canonicalizes the individual execution UUID', () => {
  const r = declaredClosureFixture().command.request;
  r.execution.executionRecordId = 'A0000000-0000-4000-8000-000000000001';
  const v = canonicalSale(r);
  expect(v.execution.executionRecordId).toBe('a0000000-0000-4000-8000-000000000001');
  expect(v.execution.executionPrice).toBe('106.00');
  expect(v.execution.executedAt).toBe('2026-01-06T10:00:00+05:30');
});
it.each(['ownerId', 'familyId', 'role', 'assurance', 'targetTouchedEventId'])(
  'rejects unsupported authority/evidence field %s',
  (key) => {
    const r = declaredClosureFixture().command.request;
    expect(declaredClosureRequestSchema.safeParse({ ...r, [key]: 'untrusted' }).success).toBe(
      false,
    );
  },
);
it.each(['0', '-1', '1.5', '01', '1e2'])('rejects invalid sale quantity %s', (quantity) => {
  const r = declaredClosureFixture().command.request;
  r.execution.quantity = quantity;
  expect(() => canonicalSale(r)).toThrow();
});
it.each(['2026-02-30T10:00:00+05:30', '2026-01-06', '2026-01-06T10:00:00'])(
  'rejects invalid/ambiguous execution time %s',
  (executedAt) => {
    const r = declaredClosureFixture().command.request;
    r.execution.executedAt = executedAt;
    expect(() => canonicalSale(r)).toThrow();
  },
);
it('rejects unconfirmed closure and incomplete FINAL charges', () => {
  const r = declaredClosureFixture().command.request;
  expect(() => canonicalSale({ ...r, closureDeclaration: 'AUTOMATIC' })).toThrow();
  r.execution.charges = { completeness: 'FINAL', amount: null, evidenceReference: null } as never;
  expect(() => canonicalSale(r)).toThrow();
});
it('accounting state cannot claim capital application or inconsistent charge completeness', () => {
  expect(
    declaredAccountingStatusSchema.safeParse({
      phase: 'READY_TO_FINALIZE',
      capitalApplied: true,
      executionCount: 2,
      finalChargeCount: 0,
      incompleteChargeCount: 2,
      netGainAvailability: 'NOT_CALCULATED',
    }).success,
  ).toBe(false);
});
