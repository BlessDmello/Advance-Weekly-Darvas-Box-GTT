import { expect, it } from 'vitest';
import {
  declaredThirdSequenceCloseInputSchema,
  declaredThirdSequenceClosedPositionSchema,
} from './declared-third-sequence-closures.js';
import { declaredClosedPositionSchema, canonicalSale } from './declared-closures.js';
import { thirdClosureFixture } from '../tests/declared-third-sequence-closure-fixtures.js';
it('accepts only the unchanged explicitly declared sale request', () => {
  expect(
    declaredThirdSequenceCloseInputSchema.parse(thirdClosureFixture()).command.request
      .closureDeclaration,
  ).toBe('ALREADY_EXECUTED_FULL_SALE');
});
it.each(['origin', 'ownerId', 'familyId', 'role', 'verified', 'policyVersion', 'sequenceNo'])(
  'rejects caller %s',
  (field) => {
    expect(() =>
      canonicalSale({ ...thirdClosureFixture().command.request, [field]: 'forged' }),
    ).toThrow();
  },
);
it('keeps legacy closed policy sequence-1-only and third closure sequence-3-only', () => {
  expect(declaredClosedPositionSchema.shape.sequenceNo.safeParse(2).success).toBe(false);
  expect(declaredThirdSequenceClosedPositionSchema.shape.sequenceNo.safeParse(1).success).toBe(
    false,
  );
  expect(declaredThirdSequenceClosedPositionSchema.shape.sequenceNo.parse(3)).toBe(3);
});
it('retains the complete bounded purchase-input requirement', () => {
  const x = thirdClosureFixture();
  expect(
    declaredThirdSequenceCloseInputSchema.safeParse({
      ...x,
      purchases: { ...x.purchases, commands: Array(257).fill(x.purchases.commands[0]) },
    }).success,
  ).toBe(false);
});
