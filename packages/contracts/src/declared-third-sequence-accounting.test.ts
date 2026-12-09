import { expect, it } from 'vitest';
import { thirdClosureFixture } from '../tests/declared-third-sequence-closure-fixtures.js';
import {
  declaredThirdSequenceAccountingInputSchema,
  declaredThirdSequenceAccountingAssessmentSchema,
} from './declared-third-sequence-accounting.js';
import {
  declaredAccountingInputSchema,
  declaredAccountingAssessmentSchema,
} from './declared-accounting.js';
it('accepts the complete thirdSequence origin and closed execution history', () => {
  expect(
    declaredThirdSequenceAccountingInputSchema.parse({
      base: thirdClosureFixture(),
      amendments: [],
    }).base.purchases.origin.currentTargetPaise,
  ).toBe('10400');
});
it('does not reinterpret thirdSequence history as legacy accounting', () => {
  expect(
    declaredAccountingInputSchema.safeParse({ base: thirdClosureFixture(), amendments: [] })
      .success,
  ).toBe(false);
});
it.each(['ownerId', 'role', 'capitalApplied', 'netRealizedGain', 'verification'])(
  'rejects caller authority or computed %s',
  (key) => {
    expect(
      declaredThirdSequenceAccountingInputSchema.safeParse({
        base: thirdClosureFixture(),
        amendments: [],
        [key]: true,
      }).success,
    ).toBe(false);
  },
);
it('requires the complete origin and rejects legacy policy assessments', () => {
  const f = thirdClosureFixture();
  expect(
    declaredThirdSequenceAccountingInputSchema.safeParse({
      base: { ...f, purchases: { ...f.purchases, origin: undefined } },
      amendments: [],
    }).success,
  ).toBe(false);
  expect(
    declaredThirdSequenceAccountingAssessmentSchema.shape.policyVersion.safeParse(
      'declared-charge-accounting-exact-v1',
    ).success,
  ).toBe(false);
  expect(
    declaredAccountingAssessmentSchema.shape.policyVersion.safeParse(
      'declared-third-sequence-charge-accounting-v1',
    ).success,
  ).toBe(false);
});
