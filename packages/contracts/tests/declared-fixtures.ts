import { canonicalPurchase, canonicalSale, manualRecordingBasisSchema } from '../src/index.js';
export const declaredIds = {
  ownerId: '1'.repeat(24),
  familyId: '2'.repeat(24),
  portfolioId: '3'.repeat(24),
  stockId: '4'.repeat(24),
  positionId: '5'.repeat(24),
};
export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export function declaredFixture() {
  const identity = {
    ...declaredIds,
    stock: {
      stockId: declaredIds.stockId,
      exchange: 'NSE' as const,
      symbol: 'ARTIFICIAL',
      series: 'EQ',
    },
  };
  const basis = manualRecordingBasisSchema.parse({
    currency: 'INR',
    executionPriceBasis: 'AS_EXECUTED',
    unitScopeId: uuid(1),
    compatibility: 'DECLARED_COMPATIBLE',
    stockReferenceVersion: 'synthetic-reference-v1',
    independentlyVerifiedCorporateActionVersion: null,
    independentlyVerifiedQuoteUnitVersion: null,
    independentlyVerifiedCalendarVersion: null,
  });
  const request = canonicalPurchase({
    portfolioId: declaredIds.portfolioId,
    stockId: declaredIds.stockId,
    positionId: null,
    triggerEventId: null,
    expectedRevisions: {
      portfolioVersion: 1,
      streamRevision: 1,
      financialCommandRevision: 0,
      allocationRevision: 1,
      positionRevision: 0,
      targetRevision: 0,
    },
    execution: {
      executionRecordId: uuid(2),
      executedAt: '2026-01-05T10:00:00+05:30',
      quantity: '2',
      executionPrice: '100.00',
      manuallyConfirmed: true,
      evidenceReference: 'Artificial statement',
      unitDeclaration: {
        compatibility: 'DECLARED_COMPATIBLE',
        explanation: 'Same declared execution units',
      },
      charges: { completeness: 'INCOMPLETE', amount: null, evidenceReference: null },
    },
  });
  return {
    identity,
    basis,
    commands: [
      {
        eventId: uuid(3),
        tradeId: '6'.repeat(24),
        request,
        recordedAt: '2026-01-07T00:00:00.000Z',
        financialCommandRevision: 1,
      },
    ],
  };
}

export function declaredClosureFixture() {
  const purchases = declaredFixture(),
    base = purchases.commands[0]!;
  const request = canonicalSale({
    portfolioId: purchases.identity.portfolioId,
    stockId: purchases.identity.stockId,
    positionId: purchases.identity.positionId,
    closureDeclaration: 'ALREADY_EXECUTED_FULL_SALE',
    expectedRevisions: {
      portfolioVersion: 1,
      streamRevision: 2,
      financialCommandRevision: 1,
      allocationRevision: 2,
      positionRevision: 1,
      targetRevision: 1,
    },
    execution: {
      ...base.request.execution,
      executionRecordId: uuid(20),
      executedAt: '2026-01-06T10:00:00+05:30',
      executionPrice: '106.00',
    },
  });
  return {
    purchases,
    command: {
      eventId: uuid(21),
      tradeId: '7'.repeat(24),
      request,
      recordedAt: '2026-01-07T00:00:00.000Z',
      financialCommandRevision: 2,
    },
  };
}

export function declaredAccountingFixture() {
  return { base: declaredClosureFixture(), amendments: [] };
}
export function chargeCommand(index: number, tradeId = '6'.repeat(24), tradeRevision = index + 1) {
  return {
    eventId: uuid(100 + index * 2),
    auditEventId: uuid(101 + index * 2),
    tradeId,
    request: {
      reason: 'Artificial actual charge amendment',
      changes: {
        charges: {
          completeness: 'FINAL' as const,
          amount: '0',
          evidenceReference: 'Synthetic charge note',
        },
      },
      expectedRevisions: {
        portfolioVersion: 1,
        streamRevision: 3 + index,
        financialCommandRevision: 2 + index,
        allocationRevision: 3 + index,
        positionRevision: 2,
        targetRevision: 1,
      },
      expectedTradeRevision: tradeRevision,
      expectedChargeRevision: tradeRevision,
      expectedAccountingRevision: index,
    },
    recordedAt: '2026-01-08T00:00:00.000Z',
    financialCommandRevision: 3 + index,
  };
}
