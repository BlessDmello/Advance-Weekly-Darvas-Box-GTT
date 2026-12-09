import { expect, it } from 'vitest';
import {
  declaredSuccessorFoldInputSchema,
  declaredSuccessorOriginSchema,
} from './declared-successor-purchases.js';
import { declaredPositionSchema, canonicalPurchase } from './declared-purchases.js';
import { declaredClosedPositionSchema } from './declared-closures.js';
import { declaredSuccessorFixture } from '../tests/declared-successor-fixtures.js';
it('accepts a bounded synthetic successor context without granting independent authority', () => {
  expect(
    declaredSuccessorFoldInputSchema.parse(declaredSuccessorFixture()).origin.currentTargetPaise,
  ).toBe('10400');
});
it.each(['ownerId', 'familyId', 'role', 'origin', 'sequenceNo', 'verified', 'policyVersion'])(
  'rejects caller-supplied %s in the unchanged purchase request',
  (field) => {
    expect(() =>
      canonicalPurchase({ ...declaredSuccessorFixture().commands[0]!.request, [field]: 'forged' }),
    ).toThrow();
  },
);
it.each([
  'priorPositionId',
  'priorOutcomeId',
  'advancementEventId',
  'priorEvidenceHash',
  'priorOutcomeHash',
  'advancementProofHash',
  'stockReferenceVersion',
  'unitScopeId',
])('requires valid origin %s', (field) => {
  expect(
    declaredSuccessorOriginSchema.safeParse({
      ...declaredSuccessorFixture().origin,
      [field]: 'invalid',
    }).success,
  ).toBe(false);
});
it('does not broaden legacy OPEN or CLOSED sequence contracts', () => {
  expect(declaredPositionSchema.shape.sequenceNo.safeParse(2).success).toBe(false);
  expect(declaredClosedPositionSchema.shape.sequenceNo.safeParse(2).success).toBe(false);
  expect(declaredPositionSchema.shape.sequenceNo.parse(1)).toBe(1);
});
it('keeps the 256 purchase bound, requires a genuine first command and rejects unknown fields', () => {
  const x = declaredSuccessorFixture();
  expect(declaredSuccessorFoldInputSchema.safeParse({ ...x, commands: [] }).success).toBe(false);
  expect(
    declaredSuccessorFoldInputSchema.safeParse({ ...x, commands: Array(257).fill(x.commands[0]) })
      .success,
  ).toBe(false);
  expect(declaredSuccessorFoldInputSchema.safeParse({ ...x, enableTrading: true }).success).toBe(
    false,
  );
});
