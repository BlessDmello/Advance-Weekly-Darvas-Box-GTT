import { expect, it } from 'vitest';
import {
  declaredChargeRequestSchema,
  declaredChargeCommandSchema,
  declaredAccountingInputSchema,
} from './declared-accounting.js';
import { chargeCommand, declaredAccountingFixture } from '../tests/declared-fixtures.js';
it('accepts an explicit aggregate finalized zero with evidence', () =>
  expect(declaredChargeRequestSchema.parse(chargeCommand(0).request).changes.charges.amount).toBe(
    '0',
  ));
it.each([
  'ownerId',
  'familyId',
  'role',
  'verification',
  'netRealizedGain',
  'executionPrice',
  'quantity',
  'executedAt',
])('rejects injected %s', (key) =>
  expect(() =>
    declaredChargeRequestSchema.parse({ ...chargeCommand(0).request, [key]: 'forbidden' }),
  ).toThrow(),
);
it.each(['-1', '-0', '1e2', '1,000', 'NaN', ''])('rejects invalid actual fee %s', (amount) => {
  const c = chargeCommand(0);
  c.request.changes.charges.amount = amount;
  expect(() => declaredChargeRequestSchema.parse(c.request)).toThrow();
});
it.each(['reason', 'evidenceReference'])('requires %s on FINAL amendment', (field) => {
  const c = chargeCommand(0);
  if (field === 'reason') c.request.reason = '';
  else c.request.changes.charges.evidenceReference = '';
  expect(() => declaredChargeRequestSchema.parse(c.request)).toThrow();
});
it('keeps incomplete null and provisional zero distinct from FINAL zero', () => {
  for (const amount of [null, '0'])
    expect(
      declaredChargeRequestSchema.parse({
        ...chargeCommand(0).request,
        changes: { charges: { completeness: 'INCOMPLETE', amount, evidenceReference: null } },
      }).changes.charges.completeness,
    ).toBe('INCOMPLETE');
});
it('keeps exact precision and rejects JSON numeric fee coercion', () => {
  const c = chargeCommand(0);
  c.request.changes.charges.amount = '0.00000000000000000000001';
  expect(declaredChargeRequestSchema.parse(c.request).changes.charges.amount).toBe(
    c.request.changes.charges.amount,
  );
  expect(() =>
    declaredChargeRequestSchema.parse({
      ...c.request,
      changes: { charges: { ...c.request.changes.charges, amount: 0 } },
    }),
  ).toThrow();
});
it('limits commands to 1024 without widening execution limits', () => {
  const f = declaredAccountingFixture();
  expect(declaredAccountingInputSchema.parse(f).amendments).toEqual([]);
  expect(() =>
    declaredAccountingInputSchema.parse({
      ...f,
      amendments: Array.from({ length: 1025 }, (_, i) => chargeCommand(i)),
    }),
  ).toThrow();
});
it('requires server-issued canonical command metadata', () =>
  expect(() =>
    declaredChargeCommandSchema.parse({ ...chargeCommand(0), recordedAt: 'not-an-instant' }),
  ).toThrow());
