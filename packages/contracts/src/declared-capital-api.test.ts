import { it, expect } from 'vitest';
import {
  appliedAccountingViewSchema,
  appliedSuccessorAccountingViewSchema,
} from './declared-capital-api.js';
import { accountingResponseSchema } from './declared-accounting-api.js';
import { declaredAccountingAssessmentSchema } from './declared-accounting.js';
import { declaredCapitalFixture } from '../tests/declared-capital-fixtures.js';
// Independent structural DTO fixture: no calculation implementation generates its expectations.
function assessment() {
  const x = declaredCapitalFixture();
  const amt = (n: string) => ({ value: { numerator: n, denominator: '1' }, exactDecimal: n });
  return {
    policyVersion: 'declared-charge-accounting-exact-v1',
    portfolioId: x.source.portfolioId,
    stockId: x.source.stockId,
    positionId: x.source.currentPositionId,
    accountingRevision: 0,
    closureEventId: x.history.base.command.eventId,
    positionRevision: 2,
    targetRevision: 1,
    availability: 'AVAILABLE',
    phase: 'READY_TO_FINALIZE',
    executionCount: 2,
    finalChargeCount: 2,
    incompleteChargeCount: 0,
    purchaseNotional: amt('200'),
    saleProceeds: amt('212'),
    grossGain: amt('12'),
    buyCharges: amt('0'),
    sellCharges: amt('0'),
    netRealizedGain: amt('12'),
    gainClassification: 'POSITIVE',
    capitalApplied: false,
    assurance: {
      policyVersion: 'user-declared-bookkeeping-v1',
      evidenceKind: 'USER_DECLARED',
      brokerVerification: 'UNVERIFIED',
      strategyCompliance: 'UNASSESSED',
      screeningReady: false,
      actionable: false,
    },
  };
}
it('keeps the original assessment false and introduces a separate applied view', () => {
  const original = assessment(),
    applied = {
      ...original,
      capitalApplied: true,
      phase: 'CAPITAL_OUTCOME_APPLIED',
      outcomeId: '8'.repeat(24),
    };
  expect(declaredAccountingAssessmentSchema.safeParse(original).success).toBe(true);
  expect(declaredAccountingAssessmentSchema.safeParse(applied).success).toBe(false);
  expect(appliedAccountingViewSchema.safeParse(applied).success).toBe(true);
  const x = declaredCapitalFixture();
  const charges = [
    x.history.base.purchases.commands[0]!.tradeId,
    x.history.base.command.tradeId,
  ].map((tradeId) => ({
    tradeId,
    revision: 1,
    chargeRevision: 1,
    currentCharges: {
      completeness: 'FINAL',
      amount: '0',
      evidenceReference: 'Artificial actual zero',
    },
  }));
  expect(
    accountingResponseSchema.safeParse({
      data: { accounting: applied, charges, revisions: x.request.expectedRevisions },
    }).success,
  ).toBe(true);
  expect(original.capitalApplied).toBe(false);
});

it('retains a separate successor applied view without promoting the stored assessment', () => {
  const original = {
    ...assessment(),
    policyVersion: 'declared-successor-charge-accounting-v1',
    sequenceNo: 2,
  };
  const applied = {
    ...original,
    capitalApplied: true,
    phase: 'CAPITAL_OUTCOME_APPLIED',
    outcomeId: '8'.repeat(24),
  };
  expect(appliedSuccessorAccountingViewSchema.safeParse(applied).success).toBe(true);
  expect(appliedAccountingViewSchema.safeParse(applied).success).toBe(false);
  expect(original.capitalApplied).toBe(false);
  expect(
    appliedSuccessorAccountingViewSchema.safeParse({ ...applied, netRealizedGain: null }).success,
  ).toBe(false);
});
