import {
  declaredThirdSequenceTradeDtoSchema,
  declaredThirdSequencePositionDtoSchema,
  declaredThirdSequenceAuditDtoSchema,
} from './trade-api.js';
import { expect, it } from 'vitest';
import {
  tradeListQuerySchema,
  declaredTradeDtoSchema,
  declaredPositionDtoSchema,
} from './trade-api.js';
it('requires an authorized parent selector and bounds private pagination', () => {
  expect(tradeListQuerySchema.safeParse({}).success).toBe(false);
  expect(
    tradeListQuerySchema.safeParse({ portfolioId: '1'.repeat(24), limit: '101' }).success,
  ).toBe(false);
  expect(
    tradeListQuerySchema.parse({ portfolioId: '1'.repeat(24), limit: '1', symbol: 'ARTIFICIAL' }),
  ).toMatchObject({ limit: 1, symbol: 'ARTIFICIAL' });
});
it.each(['familyId', 'keyHash', 'intentHash', 'originalEvidenceHash', 'basis', 'ownerId'])(
  'does not include private authority field %s in public DTOs',
  (key) => {
    for (const variant of declaredTradeDtoSchema.options)
      expect(Object.keys(variant.shape)).not.toContain(key);
    for (const variant of declaredPositionDtoSchema.options)
      expect(Object.keys(variant.shape)).not.toContain(key);
  },
);

it('third DTOs expose literal policy/sequence while withholding origin and authority', () => {
  expect(declaredThirdSequencePositionDtoSchema.shape.sequenceNo.parse(3)).toBe(3);
  expect(
    declaredThirdSequenceTradeDtoSchema.shape.policyVersion.parse(
      'declared-third-sequence-purchases-v1',
    ),
  ).toBe('declared-third-sequence-purchases-v1');
  expect(declaredThirdSequenceAuditDtoSchema.shape.action.parse('CREATED')).toBe('CREATED');
  for (const variant of [
    declaredThirdSequenceTradeDtoSchema,
    declaredThirdSequencePositionDtoSchema,
    declaredThirdSequenceAuditDtoSchema,
  ])
    for (const key of [
      'ownerId',
      'familyId',
      'origin',
      'originHash',
      'basis',
      'intentHash',
      'keyHash',
    ])
      expect(Object.keys(variant.shape)).not.toContain(key);
});
