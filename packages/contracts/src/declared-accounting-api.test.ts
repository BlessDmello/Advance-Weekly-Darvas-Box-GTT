import {
  currentDeclaredTradeDtoSchema,
  chargeAmendmentResponseSchema,
} from './declared-accounting-api.js';
import { expect, it } from 'vitest';
import {
  chargeAuditDtoSchema,
  successorChargeAuditDtoSchema,
  accountingAuditQuerySchema,
} from './declared-accounting-api.js';
it('omits private scope and integrity fields from charge audit DTOs', () => {
  const keys = Object.keys(chargeAuditDtoSchema.shape);
  for (const p of [
    'ownerId',
    'familyId',
    'stockId',
    'actorId',
    'keyHash',
    'intentHash',
    'originalEvidenceHash',
    'eventId',
  ])
    expect(keys).not.toContain(p);
});
it.each(['a1_0', 'a1_1', 'a1_1024'])('accepts revision-stable cursor %s', (cursor) =>
  expect(accountingAuditQuerySchema.parse({ cursor }).cursor).toBe(cursor),
);
it.each(['a1_1025', 'a1_-1', 'p1_123', 'a1_01', 'a1_1.5'])(
  'rejects malformed or excessive cursor %s',
  (cursor) => expect(() => accountingAuditQuerySchema.parse({ cursor })).toThrow(),
);
it('bounds history pages and rejects client authority', () => {
  expect(accountingAuditQuerySchema.parse({}).limit).toBe(25);
  expect(() => accountingAuditQuerySchema.parse({ limit: 101 })).toThrow();
  expect(() => accountingAuditQuerySchema.parse({ ownerId: 'forged' })).toThrow();
});

it('successor charge DTO retains public policy but omits lineage hashes and scope', () => {
  const keys = Object.keys(successorChargeAuditDtoSchema.shape);
  for (const key of [
    'ownerId',
    'familyId',
    'originHash',
    'originalEvidenceHash',
    'keyHash',
    'intentHash',
    'actorId',
  ])
    expect(keys).not.toContain(key);
  expect(keys).toContain('policyVersion');
});

it('adds third purchases to current reads without granting third charge responses', () => {
  expect(
    currentDeclaredTradeDtoSchema.options.some(
      (v) => v.shape.policyVersion.safeParse('declared-third-sequence-purchases-v1').success,
    ),
  ).toBe(true);
  expect(
    chargeAmendmentResponseSchema.shape.data.options.some(
      (v) =>
        v.shape.accounting.shape.policyVersion.safeParse('declared-third-sequence-purchases-v1')
          .success,
    ),
  ).toBe(false);
});

it('adds literal third accounting responses while keeping lineage out of audit DTOs', async () => {
  const { thirdSequenceChargeAuditDtoSchema } = await import('./declared-accounting-api.js');
  const policies = chargeAmendmentResponseSchema.shape.data.options.map(
    (v) => v.shape.accounting.shape.policyVersion.value,
  );
  expect(policies).toContain('declared-third-sequence-charge-accounting-v1');
  for (const key of [
    'ownerId',
    'familyId',
    'originHash',
    'originalEvidenceHash',
    'keyHash',
    'intentHash',
    'actorId',
  ])
    expect(Object.keys(thirdSequenceChargeAuditDtoSchema.shape)).not.toContain(key);
});
