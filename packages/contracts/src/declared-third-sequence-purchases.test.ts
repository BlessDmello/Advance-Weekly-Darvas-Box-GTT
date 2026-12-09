import {
  declaredSuccessorPositionSchema,
  declaredSuccessorTradeRecordSchema,
} from './declared-successor-purchases.js';
import { expect, it } from 'vitest';
import {
  declaredThirdSequenceFoldInputSchema,
  declaredThirdSequenceOriginSchema,
} from './declared-third-sequence-purchases.js';
import { declaredPositionSchema, canonicalPurchase } from './declared-purchases.js';
import { declaredClosedPositionSchema } from './declared-closures.js';
import { declaredThirdSequenceFixture } from '../tests/declared-third-sequence-fixtures.js';
it('accepts a bounded synthetic successor context without granting independent authority', () => {
  expect(
    declaredThirdSequenceFoldInputSchema.parse(declaredThirdSequenceFixture()).origin
      .currentTargetPaise,
  ).toBe('10400');
});
it.each(['ownerId', 'familyId', 'role', 'origin', 'sequenceNo', 'verified', 'policyVersion'])(
  'rejects caller-supplied %s in the unchanged purchase request',
  (field) => {
    expect(() =>
      canonicalPurchase({
        ...declaredThirdSequenceFixture().commands[0]!.request,
        [field]: 'forged',
      }),
    ).toThrow();
  },
);
it.each([
  'priorPositionId',
  'priorOutcomeId',
  'advancementEventId',
  'predecessorOriginHash',
  'priorEvidenceHash',
  'priorOutcomeHash',
  'advancementProofHash',
  'stockReferenceVersion',
  'unitScopeId',
])('requires valid origin %s', (field) => {
  expect(
    declaredThirdSequenceOriginSchema.safeParse({
      ...declaredThirdSequenceFixture().origin,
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
  const x = declaredThirdSequenceFixture();
  expect(declaredThirdSequenceFoldInputSchema.safeParse({ ...x, commands: [] }).success).toBe(
    false,
  );
  expect(
    declaredThirdSequenceFoldInputSchema.safeParse({
      ...x,
      commands: Array(257).fill(x.commands[0]),
    }).success,
  ).toBe(false);
  expect(
    declaredThirdSequenceFoldInputSchema.safeParse({ ...x, enableTrading: true }).success,
  ).toBe(false);
});

it('keeps second-sequence schemas literal-2 only', () => {
  expect(declaredSuccessorPositionSchema.shape.sequenceNo.safeParse(3).success).toBe(false);
  expect(
    declaredSuccessorTradeRecordSchema.shape.policyVersion.safeParse(
      'declared-third-sequence-purchases-v1',
    ).success,
  ).toBe(false);
});
