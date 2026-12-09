import { describe, expect, it } from 'vitest';
import {
  MANUAL_RECORDING_POLICY_VERSION,
  manualPurchaseRequestSchema,
  manualFullClosureRequestSchema,
  manualExecutionTimestampSchema,
  manualChargeInputSchema,
  manualRecordingAssuranceSchema,
  manualRecordingBasisSchema,
  manualBookkeepingProjectionSchema,
  positionExecutionSchema,
  portfolioTradeRecordSchema,
} from './index.js';

const uuid = '00000000-0000-4000-8000-000000000001';
const revisions = {
  portfolioVersion: 1,
  streamRevision: 0,
  financialCommandRevision: 0,
  positionRevision: 0,
  targetRevision: 0,
  allocationRevision: 1,
};
const execution = {
  executionRecordId: uuid,
  executedAt: '2026-11-23T10:15:00.000+05:30',
  quantity: '2',
  executionPrice: '100.0100',
  manuallyConfirmed: true,
  evidenceReference: 'Artificial owner note',
  brokerOrderReference: null,
  brokerExecutionReference: null,
  notes: null,
  unitDeclaration: {
    compatibility: 'DECLARED_COMPATIBLE',
    explanation: 'Artificial same-unit fills',
  },
  charges: { completeness: 'INCOMPLETE', amount: null, evidenceReference: null },
};
const request = () => ({
  portfolioId: '1'.repeat(24),
  stockId: '2'.repeat(24),
  positionId: null,
  expectedRevisions: revisions,
  execution,
  triggerEventId: null,
});
const assurance = {
  policyVersion: MANUAL_RECORDING_POLICY_VERSION,
  evidenceKind: 'USER_DECLARED',
  brokerVerification: 'UNVERIFIED',
  strategyCompliance: 'UNASSESSED',
  screeningReady: false,
  actionable: false,
};
const basis = {
  currency: 'INR',
  executionPriceBasis: 'AS_EXECUTED',
  unitScopeId: uuid,
  compatibility: 'DECLARED_COMPATIBLE',
  stockReferenceVersion: 'synthetic-stock-v1',
  independentlyVerifiedCorporateActionVersion: null,
  independentlyVerifiedQuoteUnitVersion: null,
  independentlyVerifiedCalendarVersion: null,
};
const amount = { value: { numerator: '100', denominator: '1' }, exactDecimal: '100' };

describe('synthetic user-declared recording contracts, not active routes', () => {
  it('preserves exact original input and permits an explicitly unlinked purchase', () => {
    expect(manualPurchaseRequestSchema.parse(request())).toEqual(request());
  });
  it('requires existing revisions for an additional purchase', () => {
    const additional = { ...request(), positionId: '3'.repeat(24) };
    expect(manualPurchaseRequestSchema.safeParse(additional).success).toBe(false);
    expect(
      manualPurchaseRequestSchema.safeParse({
        ...additional,
        expectedRevisions: {
          ...revisions,
          positionRevision: 1,
          targetRevision: 1,
        },
      }).success,
    ).toBe(true);
  });
  it('rejects nonzero position revisions for a new sequence', () => {
    expect(
      manualPurchaseRequestSchema.safeParse({
        ...request(),
        expectedRevisions: {
          ...revisions,
          positionRevision: 1,
        },
      }).success,
    ).toBe(false);
  });
  it.each(['ownerId', 'familyId', 'role', 'verified', 'authorityId', 'brokerVerification'])(
    'rejects client authority field %s',
    (field) => {
      expect(
        manualPurchaseRequestSchema.safeParse({ ...request(), [field]: 'forged' }).success,
      ).toBe(false);
      expect(
        manualPurchaseRequestSchema.safeParse({
          ...request(),
          execution: {
            ...execution,
            [field]: 'forged',
          },
        }).success,
      ).toBe(false);
    },
  );
  it.each([0, '0', '-1', '1.5', '01', '1'.repeat(31)])(
    'rejects invalid quantity %s',
    (quantity) => {
      expect(
        manualPurchaseRequestSchema.safeParse({
          ...request(),
          execution: { ...execution, quantity },
        }).success,
      ).toBe(false);
    },
  );
  it.each([100, '0', '-1', '1e2', '1,000'])(
    'rejects invalid executed price %s',
    (executionPrice) => {
      expect(
        manualPurchaseRequestSchema.safeParse({
          ...request(),
          execution: { ...execution, executionPrice },
        }).success,
      ).toBe(false);
    },
  );
  it('requires actual manual confirmation and explicit charge completeness', () => {
    for (const change of [
      { manuallyConfirmed: false },
      { charges: undefined },
      { evidenceReference: '' },
    ])
      expect(
        manualPurchaseRequestSchema.safeParse({
          ...request(),
          execution: { ...execution, ...change },
        }).success,
      ).toBe(false);
  });
  it.each(['2026-11-23T04:45:00Z', '2026-11-23T10:15:00+05:30', '2026-11-23T01:00:00-04:00'])(
    'accepts and preserves explicit execution timestamp %s',
    (at) => {
      expect(manualExecutionTimestampSchema.parse(at)).toBe(at);
    },
  );
  it.each([
    '2026-11-23',
    '2026-11-23T10:15:00',
    '2026-02-30T10:15:00Z',
    '2026-11-23T25:00:00Z',
    '2026-11-23T10:15:00+14:01',
    '2026-11-23T10:15:00+05:99',
  ])('rejects date-only, ambiguous or invalid timestamp %s', (at) => {
    expect(manualExecutionTimestampSchema.safeParse(at).success).toBe(false);
  });
  it('distinguishes missing charges, provisional values and finalized actual zero', () => {
    expect(manualChargeInputSchema.parse(execution.charges).amount).toBeNull();
    expect(
      manualChargeInputSchema.parse({ ...execution.charges, amount: '2.0001' }).completeness,
    ).toBe('INCOMPLETE');
    expect(
      manualChargeInputSchema.parse({
        completeness: 'FINAL',
        amount: '0',
        evidenceReference: 'Artificial zero-charge note',
      }).amount,
    ).toBe('0');
    for (const change of [{ amount: null }, { evidenceReference: null }, { amount: '-1' }])
      expect(
        manualChargeInputSchema.safeParse({
          completeness: 'FINAL',
          amount: '1',
          evidenceReference: 'note',
          ...change,
        }).success,
      ).toBe(false);
  });
  it('declares full closure without manufacturing a target-touch event', () => {
    const { triggerEventId: _trigger, ...common } = request();
    void _trigger;
    const closure = {
      ...common,
      positionId: '3'.repeat(24),
      expectedRevisions: { ...revisions, positionRevision: 1, targetRevision: 1 },
      closureDeclaration: 'ALREADY_EXECUTED_FULL_SALE',
    };
    expect(manualFullClosureRequestSchema.parse(closure)).toEqual(closure);
    expect(
      manualFullClosureRequestSchema.safeParse({ ...closure, targetTouchedEventId: uuid }).success,
    ).toBe(false);
    expect(
      manualFullClosureRequestSchema.safeParse({ ...closure, closureDeclaration: 'PARTIAL_SALE' })
        .success,
    ).toBe(false);
  });
  it('cannot promote declaration assurance or populate independent reference authority', () => {
    expect(manualRecordingAssuranceSchema.parse(assurance)).toEqual(assurance);
    for (const change of [
      { brokerVerification: 'INDEPENDENTLY_VERIFIED' },
      { screeningReady: true },
      { actionable: true },
      { strategyCompliance: 'VERIFIED' },
    ])
      expect(manualRecordingAssuranceSchema.safeParse({ ...assurance, ...change }).success).toBe(
        false,
      );
    expect(manualRecordingBasisSchema.parse(basis)).toEqual(basis);
    expect(
      manualRecordingBasisSchema.safeParse({
        ...basis,
        independentlyVerifiedCalendarVersion: 'claimed-v1',
      }).success,
    ).toBe(false);
  });
  it('separates bookkeeping availability from unavailable market comparisons', () => {
    const available = {
      availability: 'AVAILABLE',
      assurance,
      basis,
      openQuantity: '1',
      purchaseNotional: amount,
      averagePurchasePrice: amount,
      targetPrice: { value: { numerator: '106', denominator: '1' }, exactDecimal: '106' },
      positionRevision: 1,
      targetRevision: 1,
      marketComparison: 'UNAVAILABLE',
    };
    expect(manualBookkeepingProjectionSchema.safeParse(available).success).toBe(true);
    expect(
      manualBookkeepingProjectionSchema.safeParse({
        ...available,
        basis: { ...basis, compatibility: 'UNKNOWN' },
      }).success,
    ).toBe(false);
    expect(
      manualBookkeepingProjectionSchema.safeParse({ ...available, marketComparison: 'READY' })
        .success,
    ).toBe(false);
    expect(
      manualBookkeepingProjectionSchema.safeParse({
        ...available,
        averagePurchasePrice: { ...amount, exactDecimal: '99' },
      }).success,
    ).toBe(false);
    expect(
      manualBookkeepingProjectionSchema.safeParse({
        availability: 'REVIEW_REQUIRED',
        assurance,
        reasons: ['UNIT_COMPATIBILITY_UNKNOWN'],
      }).success,
    ).toBe(true);
  });
  it('does not satisfy existing strict execution or persisted trade schemas', () => {
    expect(positionExecutionSchema.safeParse(execution).success).toBe(false);
    expect(portfolioTradeRecordSchema.safeParse(request()).success).toBe(false);
  });
});
