import { expect, it } from 'vitest';
import {
  declaredSuccessorCloseInputSchema,
  declaredSuccessorClosedPositionSchema,
} from './declared-successor-closures.js';
import { declaredClosedPositionSchema, canonicalSale } from './declared-closures.js';
import { successorClosureFixture } from '../tests/declared-successor-closure-fixtures.js';
it('accepts only the unchanged explicitly declared sale request', () => {
  expect(
    declaredSuccessorCloseInputSchema.parse(successorClosureFixture()).command.request
      .closureDeclaration,
  ).toBe('ALREADY_EXECUTED_FULL_SALE');
});
it.each(['origin', 'ownerId', 'familyId', 'role', 'verified', 'policyVersion', 'sequenceNo'])(
  'rejects caller %s',
  (field) => {
    expect(() =>
      canonicalSale({ ...successorClosureFixture().command.request, [field]: 'forged' }),
    ).toThrow();
  },
);
it('keeps legacy closed policy sequence-1-only and successor closure sequence-2-only', () => {
  expect(declaredClosedPositionSchema.shape.sequenceNo.safeParse(2).success).toBe(false);
  expect(declaredSuccessorClosedPositionSchema.shape.sequenceNo.safeParse(1).success).toBe(false);
  expect(declaredSuccessorClosedPositionSchema.shape.sequenceNo.parse(2)).toBe(2);
});
it('retains the complete bounded purchase-input requirement', () => {
  const x = successorClosureFixture();
  expect(
    declaredSuccessorCloseInputSchema.safeParse({
      ...x,
      purchases: { ...x.purchases, commands: Array(257).fill(x.purchases.commands[0]) },
    }).success,
  ).toBe(false);
});
