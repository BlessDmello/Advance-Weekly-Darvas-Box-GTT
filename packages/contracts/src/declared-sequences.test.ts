import { expect, it } from 'vitest';
import {
  declaredSequenceRequestSchema,
  declaredSequenceTransitionSchema,
} from './declared-sequences.js';
import { MANUAL_RECORDING_POLICY_VERSION } from './manual-recording.js';
import { declaredCapitalFixture } from '../tests/declared-capital-fixtures.js';
function request() {
  const x = declaredCapitalFixture();
  return {
    ...x.request,
    priorPositionId: x.source.currentPositionId,
    priorOutcomeId: x.outcomeId,
    expectedSequenceNo: 1,
  };
}
it('admits explicit first-sequence bookkeeping with no independently verified authority', () => {
  expect(declaredSequenceRequestSchema.parse(request()).confirmed).toBe(true);
});
it.each([
  'ownerId',
  'familyId',
  'role',
  'currentTargetPaise',
  'screeningReady',
  'verified',
  'sequenceNo',
])('rejects caller field %s', (field) => {
  expect(declaredSequenceRequestSchema.safeParse({ ...request(), [field]: 'forged' }).success).toBe(
    false,
  );
});
it.each([false, undefined, null])('requires confirmation %s', (confirmed) => {
  expect(declaredSequenceRequestSchema.safeParse({ ...request(), confirmed }).success).toBe(false);
});
it.each(['', '  ', 'x'.repeat(501)])('requires bounded reason', (reason) => {
  expect(declaredSequenceRequestSchema.safeParse({ ...request(), reason }).success).toBe(false);
});
it.each([0, 2, 3])('does not enable arbitrary sequence %s', (expectedSequenceNo) => {
  expect(
    declaredSequenceRequestSchema.safeParse({ ...request(), expectedSequenceNo }).success,
  ).toBe(false);
});
it('retains the 1024 amendment and complete six-revision bounds', () => {
  expect(
    declaredSequenceRequestSchema.safeParse({ ...request(), expectedAccountingRevision: 1024 })
      .success,
  ).toBe(true);
  expect(
    declaredSequenceRequestSchema.safeParse({ ...request(), expectedAccountingRevision: 1025 })
      .success,
  ).toBe(false);
  const x = request();
  const { targetRevision: _removed, ...rest } = x.expectedRevisions;
  void _removed;
  expect(declaredSequenceRequestSchema.safeParse({ ...x, expectedRevisions: rest }).success).toBe(
    false,
  );
});
it('keeps monetary strings exact and rejects automatic positions or capital rebasing in results', () => {
  const x = declaredCapitalFixture(),
    revisions = x.request.expectedRevisions;
  const v = {
    policyVersion: 'declared-first-sequence-advancement-v1',
    portfolioId: x.source.portfolioId,
    stockId: x.source.stockId,
    priorPositionId: x.source.currentPositionId,
    priorOutcomeId: x.outcomeId,
    fromSequenceNo: 1,
    toSequenceNo: 2,
    phase: 'NEXT_SEQUENCE_AVAILABLE',
    currentPositionId: null,
    initialTargetPaise: '5000000',
    currentTargetPaise: '5000400',
    accountingRevision: 0,
    sourceRevisions: revisions,
    appliedRevisions: {
      ...revisions,
      streamRevision: 4,
      financialCommandRevision: 3,
      allocationRevision: 4,
    },
    reason: 'Synthetic explicit advancement',
    recordedAt: x.recordedAt,
    assurance: {
      policyVersion: MANUAL_RECORDING_POLICY_VERSION,
      evidenceKind: 'USER_DECLARED',
      brokerVerification: 'UNVERIFIED',
      strategyCompliance: 'UNASSESSED',
      screeningReady: false,
      actionable: false,
    },
  };
  expect(declaredSequenceTransitionSchema.safeParse(v).success).toBe(true);
  expect(
    declaredSequenceTransitionSchema.safeParse({
      ...v,
      currentPositionId: x.source.currentPositionId,
    }).success,
  ).toBe(false);
  expect(
    declaredSequenceTransitionSchema.safeParse({
      ...v,
      appliedRevisions: { ...v.appliedRevisions, positionRevision: 3 },
    }).success,
  ).toBe(false);
});
