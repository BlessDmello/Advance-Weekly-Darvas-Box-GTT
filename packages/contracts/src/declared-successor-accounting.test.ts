import { expect, it } from 'vitest';
import { successorClosureFixture } from '../tests/declared-successor-closure-fixtures.js';
import {
  declaredSuccessorAccountingInputSchema,
  declaredSuccessorAccountingAssessmentSchema,
} from './declared-successor-accounting.js';
import {
  declaredAccountingInputSchema,
  declaredAccountingAssessmentSchema,
} from './declared-accounting.js';
it('accepts the complete successor origin and closed execution history', () => {
  expect(
    declaredSuccessorAccountingInputSchema.parse({
      base: successorClosureFixture(),
      amendments: [],
    }).base.purchases.origin.currentTargetPaise,
  ).toBe('10400');
});
it('does not reinterpret successor history as legacy accounting', () => {
  expect(
    declaredAccountingInputSchema.safeParse({ base: successorClosureFixture(), amendments: [] })
      .success,
  ).toBe(false);
});
it.each(['ownerId', 'role', 'capitalApplied', 'netRealizedGain', 'verification'])(
  'rejects caller authority or computed %s',
  (key) => {
    expect(
      declaredSuccessorAccountingInputSchema.safeParse({
        base: successorClosureFixture(),
        amendments: [],
        [key]: true,
      }).success,
    ).toBe(false);
  },
);
it('requires the complete origin and rejects legacy policy assessments', () => {
  const f = successorClosureFixture();
  expect(
    declaredSuccessorAccountingInputSchema.safeParse({
      base: { ...f, purchases: { ...f.purchases, origin: undefined } },
      amendments: [],
    }).success,
  ).toBe(false);
  expect(
    declaredSuccessorAccountingAssessmentSchema.shape.policyVersion.safeParse(
      'declared-charge-accounting-exact-v1',
    ).success,
  ).toBe(false);
  expect(
    declaredAccountingAssessmentSchema.shape.policyVersion.safeParse(
      'declared-successor-charge-accounting-v1',
    ).success,
  ).toBe(false);
});
