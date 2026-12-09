import { expect, it } from 'vitest';
import {
  canonicalPurchase,
  declaredFoldInputSchema,
  manualPurchaseRequestSchema,
} from './index.js';
import { declaredFixture } from '../tests/declared-fixtures.js';
it('canonicalizes UUID case and absent optional metadata without changing price/time originals', () => {
  const input = declaredFixture().commands[0]!.request;
  input.execution.executionRecordId = 'A0000000-0000-4000-8000-000000000001';
  const v = canonicalPurchase(input);
  expect(v.execution.executionRecordId).toBe('a0000000-0000-4000-8000-000000000001');
  expect(v.execution.executionPrice).toBe('100.00');
  expect(v.execution.executedAt).toBe('2026-01-05T10:00:00+05:30');
});
it.each(['ownerId', 'familyId', 'assurance', 'policyVersion'])(
  'rejects client authority field %s',
  (key) => {
    const r = declaredFixture().commands[0]!.request;
    expect(manualPurchaseRequestSchema.safeParse({ ...r, [key]: 'invented' }).success).toBe(false);
  },
);
it.each(['0', '-1', '1.5', '01', '1e2'])('rejects invalid whole quantity %s', (quantity) => {
  const r = declaredFixture().commands[0]!.request;
  r.execution.quantity = quantity;
  expect(() => canonicalPurchase(r)).toThrow();
});
it.each(['2026-02-30T10:00:00+05:30', '2026-01-01', '2026-01-01T10:00:00'])(
  'rejects invalid/ambiguous timestamp %s',
  (executedAt) => {
    const r = declaredFixture().commands[0]!.request;
    r.execution.executedAt = executedAt;
    expect(() => canonicalPurchase(r)).toThrow();
  },
);
it('preserves incomplete charges as null and permits explicit final zero charges', () => {
  const r = declaredFixture().commands[0]!.request;
  expect(canonicalPurchase(r).execution.charges.amount).toBe(null);
  r.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Artificial zero charge statement',
  };
  expect(canonicalPurchase(r).execution.charges.amount).toBe('0');
});
it('rejects final charges without evidence/amount and retains bounded full history', () => {
  const r = declaredFixture().commands[0]!.request;
  r.execution.charges = { completeness: 'FINAL', amount: null, evidenceReference: null } as never;
  expect(() => canonicalPurchase(r)).toThrow();
  const f = declaredFixture();
  f.commands = Array.from({ length: 257 }, () => f.commands[0]!);
  expect(declaredFoldInputSchema.safeParse(f).success).toBe(false);
});
