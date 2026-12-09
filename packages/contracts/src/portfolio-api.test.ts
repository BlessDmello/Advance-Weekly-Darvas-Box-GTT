import { expect, it } from 'vitest';
import { z } from 'zod';
import {
  allocationInitializeRequestSchema,
  portfolioUpdateRequestSchema,
  portfolioIfMatchSchema,
  portfolioListQuerySchema,
  portfolioCreateRequestSchema,
  portfolioApiErrorSchema,
} from './portfolio-api.js';
const request = {
  initialTarget: '123.45',
  reason: 'Synthetic owner plan',
  expectedStreamRevision: 0,
  expectedFinancialCommandRevision: 0,
};
it.each(['0', '0.00', '-1', '1.001', '01', '1e2', 100, '', '1,000.00'])(
  'rejects invalid planning capital %j',
  (initialTarget) => {
    expect(allocationInitializeRequestSchema.safeParse({ ...request, initialTarget }).success).toBe(
      false,
    );
  },
);
it('supports exact large owner-defined targets without a default', () => {
  expect(
    allocationInitializeRequestSchema.parse({ ...request, initialTarget: `${'9'.repeat(38)}.99` })
      .initialTarget,
  ).toBe(`${'9'.repeat(38)}.99`);
  const { initialTarget: _, ...missing } = request;
  void _;
  expect(allocationInitializeRequestSchema.safeParse(missing).success).toBe(false);
});
it.each(['ownerId', 'familyId', 'role', 'verified', 'status', 'type'])(
  'rejects unauthorized metadata %s',
  (field) => {
    expect(
      portfolioUpdateRequestSchema.safeParse({ name: 'Name', [field]: 'untrusted' }).success,
    ).toBe(false);
  },
);
it('requires a strong bounded version and strict bounded pagination', () => {
  expect(portfolioIfMatchSchema.parse('"1000000000"')).toBe(1_000_000_000);
  for (const v of ['1', 'W/"1"', '"01"', '*', '"0"', '"1000000001"'])
    expect(portfolioIfMatchSchema.safeParse(v).success).toBe(false);
  expect(portfolioListQuerySchema.parse({})).toEqual({ limit: 25 });
  for (const q of [
    { limit: '101' },
    { limit: '0' },
    { limit: '1e2' },
    { limit: ['1'] },
    { cursor: 'foreign' },
    { ownerId: 'spoof' },
  ])
    expect(portfolioListQuerySchema.safeParse(q).success).toBe(false);
});
it('keeps request/response contracts browser safe and create names normalized', () => {
  expect(portfolioCreateRequestSchema.parse({ name: ' Synthetic ', type: 'SWING' }).name).toBe(
    'Synthetic',
  );
  expect(() => JSON.stringify(z.toJSONSchema(portfolioApiErrorSchema))).not.toThrow();
});
