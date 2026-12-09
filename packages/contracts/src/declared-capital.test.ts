import { describe, expect, it } from 'vitest';
import {
  declaredCapitalInputSchema,
  declaredCapitalRequestSchema,
  declaredCapitalOutcomeSchema,
} from './declared-capital.js';
import { declaredCapitalFixture } from '../tests/declared-capital-fixtures.js';
describe('declared capital contract', () => {
  it('accepts an explicit synthetic first-sequence request without independent authority', () => {
    expect(declaredCapitalInputSchema.parse(declaredCapitalFixture()).request.confirmed).toBe(true);
  });
  it.each([
    'ownerId',
    'familyId',
    'role',
    'verified',
    'newTargetPaise',
    'netRealizedGain',
    'increment',
    'screeningReady',
  ])('rejects caller authority or calculated field %s', (field) => {
    expect(
      declaredCapitalRequestSchema.safeParse({
        ...declaredCapitalFixture().request,
        [field]: 'forged',
      }).success,
    ).toBe(false);
  });
  it.each([false, null, undefined])('requires literal confirmation %s', (confirmed) => {
    expect(
      declaredCapitalRequestSchema.safeParse({ ...declaredCapitalFixture().request, confirmed })
        .success,
    ).toBe(false);
  });
  it.each(['', '   ', 'x'.repeat(501)])('requires bounded reason', (reason) => {
    expect(
      declaredCapitalRequestSchema.safeParse({ ...declaredCapitalFixture().request, reason })
        .success,
    ).toBe(false);
  });
  it('admits accounting revision zero and maximum, rejects overflow', () => {
    for (const n of [0, 1024])
      expect(
        declaredCapitalRequestSchema.safeParse({
          ...declaredCapitalFixture().request,
          expectedAccountingRevision: n,
        }).success,
      ).toBe(true);
    expect(
      declaredCapitalRequestSchema.safeParse({
        ...declaredCapitalFixture().request,
        expectedAccountingRevision: 1025,
      }).success,
    ).toBe(false);
  });
});

it('retains the legacy literal sequence and policy boundaries', () => {
  expect(declaredCapitalOutcomeSchema.shape.sequenceNo.safeParse(2).success).toBe(false);
  expect(
    declaredCapitalOutcomeSchema.shape.policyVersion.safeParse(
      'declared-successor-capital-net-third-paise-half-up-v1',
    ).success,
  ).toBe(false);
});
