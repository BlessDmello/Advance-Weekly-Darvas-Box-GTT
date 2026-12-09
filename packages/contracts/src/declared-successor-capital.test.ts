import { expect, it } from 'vitest';
import { successorClosureFixture } from '../tests/declared-successor-closure-fixtures.js';
import { declaredSuccessorCapitalInputSchema } from './declared-successor-capital.js';
import { declaredCapitalInputSchema, declaredCapitalRequestSchema } from './declared-capital.js';
function fixture() {
  const base = successorClosureFixture(),
    r = base.command.request.expectedRevisions,
    i = base.purchases.identity;
  base.purchases.commands[0]!.request.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Artificial actual zero',
  };
  const revisions = {
    ...r,
    streamRevision: r.streamRevision + 1,
    financialCommandRevision: r.financialCommandRevision + 1,
    allocationRevision: r.allocationRevision + 1,
    positionRevision: 2,
  };
  return {
    history: { base, amendments: [] },
    source: {
      ownerId: i.ownerId,
      familyId: i.familyId,
      portfolioId: i.portfolioId,
      stockId: i.stockId,
      initialTargetPaise: base.purchases.origin.initialTargetPaise,
      currentTargetPaise: base.purchases.origin.currentTargetPaise,
      capitalPhase: 'READY_TO_FINALIZE' as const,
      sequenceNo: 2,
      currentPositionId: i.positionId,
      streamRevision: revisions.streamRevision,
      financialCommandRevision: revisions.financialCommandRevision,
      allocationRevision: revisions.allocationRevision,
    },
    originalEvidenceHash: 'e'.repeat(64),
    originHash: 'f'.repeat(64),
    outcomeId: '8'.repeat(24),
    recordedAt: '2026-01-16T00:00:00.000Z',
    request: {
      confirmed: true as const,
      reason: 'Artificial explicit successor capital outcome',
      expectedAccountingRevision: 0,
      expectedRevisions: revisions,
    },
  };
}

it('accepts successor history and preserves the existing request', () => {
  const f = fixture();
  expect(declaredSuccessorCapitalInputSchema.parse(f).source.currentTargetPaise).toBe('10400');
  expect(declaredCapitalRequestSchema.parse(f.request)).toEqual(f.request);
});
it('does not reinterpret successor input as first-sequence history', () =>
  expect(declaredCapitalInputSchema.safeParse(fixture()).success).toBe(false));
it.each([
  'ownerId',
  'familyId',
  'role',
  'newTargetPaise',
  'verified',
  'sourceOutcome',
  'increment',
])('rejects client authority %s', (field) =>
  expect(
    declaredCapitalRequestSchema.safeParse({ ...fixture().request, [field]: 'forged' }).success,
  ).toBe(false),
);
it('requires the origin fingerprint and complete retained origin', () => {
  const f = fixture();
  expect(
    declaredSuccessorCapitalInputSchema.safeParse({ ...f, originHash: undefined }).success,
  ).toBe(false);
  expect(
    declaredSuccessorCapitalInputSchema.safeParse({
      ...f,
      history: {
        ...f.history,
        base: { ...f.history.base, purchases: { ...f.history.base.purchases, origin: undefined } },
      },
    }).success,
  ).toBe(false);
});
