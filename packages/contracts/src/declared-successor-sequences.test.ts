import { expect, it } from 'vitest';
import { declaredSuccessorSequenceRequestSchema } from './declared-successor-sequences.js';
import { declaredSequenceRequestSchema } from './declared-sequences.js';
import { declaredSequenceCommandRequestSchema } from './declared-sequences-api.js';
import { declaredCapitalFixture } from '../tests/declared-capital-fixtures.js';
function request() {
  const x = declaredCapitalFixture();
  return {
    ...x.request,
    priorPositionId: x.source.currentPositionId,
    priorOutcomeId: x.outcomeId,
    expectedSequenceNo: 2,
  };
}

it('adds exactly one explicit request branch without widening the legacy schema', () => {
  expect(declaredSuccessorSequenceRequestSchema.parse(request()).expectedSequenceNo).toBe(2);
  expect(declaredSequenceCommandRequestSchema.parse(request()).expectedSequenceNo).toBe(2);
  expect(declaredSequenceRequestSchema.safeParse(request()).success).toBe(false);
  expect(
    declaredSequenceCommandRequestSchema.parse({ ...request(), expectedSequenceNo: 1 })
      .expectedSequenceNo,
  ).toBe(1);
});
it.each([0, 3, 4, -1, '2', null, undefined])(
  'rejects unapproved sequence %s',
  (expectedSequenceNo) => {
    expect(
      declaredSequenceCommandRequestSchema.safeParse({ ...request(), expectedSequenceNo }).success,
    ).toBe(false);
  },
);
it.each([
  'ownerId',
  'familyId',
  'role',
  'newTargetPaise',
  'source',
  'outcome',
  'policyVersion',
  'verified',
])('rejects caller authority %s', (field) => {
  expect(
    declaredSequenceCommandRequestSchema.safeParse({ ...request(), [field]: 'forged' }).success,
  ).toBe(false);
});
it.each([false, null, undefined])('requires explicit confirmation %s', (confirmed) => {
  expect(
    declaredSuccessorSequenceRequestSchema.safeParse({ ...request(), confirmed }).success,
  ).toBe(false);
});
it('retains reason, amendment and complete revision bounds', () => {
  expect(
    declaredSuccessorSequenceRequestSchema.safeParse({ ...request(), reason: ' ' }).success,
  ).toBe(false);
  expect(
    declaredSuccessorSequenceRequestSchema.safeParse({ ...request(), reason: 'x'.repeat(501) })
      .success,
  ).toBe(false);
  expect(
    declaredSuccessorSequenceRequestSchema.safeParse({
      ...request(),
      expectedAccountingRevision: 1024,
    }).success,
  ).toBe(true);
  expect(
    declaredSuccessorSequenceRequestSchema.safeParse({
      ...request(),
      expectedAccountingRevision: 1025,
    }).success,
  ).toBe(false);
  const v = request();
  const { targetRevision: _removed, ...rest } = v.expectedRevisions;
  void _removed;
  expect(
    declaredSuccessorSequenceRequestSchema.safeParse({ ...v, expectedRevisions: rest }).success,
  ).toBe(false);
});
