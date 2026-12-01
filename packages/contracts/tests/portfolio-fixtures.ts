import { CAPITAL_POLICY_VERSION } from '../src/capital-allocation.js';
import { POSITION_POLICY_VERSION } from '../src/positions.js';
import { DARVAS_LIFECYCLE_POLICY_VERSION } from '../src/darvas-lifecycle.js';

// Artificial storage records only. No broker evidence, genuine NSE calendar or signals.
export const privateIds = {
  ownerId: '1'.repeat(24),
  familyId: '2'.repeat(24),
  portfolioId: '3'.repeat(24),
  stockId: '4'.repeat(24),
  positionId: '5'.repeat(24),
  tradeId: '6'.repeat(24),
};
export const privateUuid = (n = 1) => `00000000-0000-4000-8000-${n.toString().padStart(12, '0')}`;
export const privateAt = '2026-01-05T10:00:00.000Z';
export const privateBasis = {
  currency: 'INR' as const,
  executionPriceBasis: 'AS_EXECUTED' as const,
  corporateActionVersion: 'synthetic-epoch',
  quoteUnitVersion: 'synthetic-shares',
  referenceVersion: 'synthetic-reference',
  calendarSource: 'Artificial calendar only',
  calendarVersion: 'synthetic-calendar',
};
export const privateEvidence = () => ({
  kind: 'SYNTHETIC',
  brokerVerification: 'SYNTHETIC_ONLY',
  reference: 'Artificial evidence only',
  authorityId: null,
  independentProofHash: null,
});
const amount = (n: string, d = '1', exactDecimal: string | null = n) => ({
  value: { numerator: n, denominator: d },
  exactDecimal,
});
export function privatePortfolio() {
  return {
    ownerId: privateIds.ownerId,
    familyId: privateIds.familyId,
    portfolioId: privateIds.portfolioId,
    name: 'Synthetic portfolio',
    type: 'SWING',
    status: 'ACTIVE',
    version: 1,
    mutationFence: 0,
  };
}
export function privateAllocation() {
  return {
    ...privatePortfolioScope(),
    stockId: privateIds.stockId,
    initialTargetPaise: null,
    currentTargetPaise: null,
    capitalPhase: 'UNINITIALIZED',
    allocationRevision: 0,
    financialCommandRevision: 0,
    streamRevision: 0,
    currentPositionId: null,
    sequenceNo: 0,
  };
}
export function privatePortfolioScope() {
  return {
    ownerId: privateIds.ownerId,
    familyId: privateIds.familyId,
    portfolioId: privateIds.portfolioId,
  };
}
export function privateTrigger() {
  return {
    ...privatePortfolioScope(),
    stockId: privateIds.stockId,
    ruleVersion: DARVAS_LIFECYCLE_POLICY_VERSION,
    revision: 0,
    referenceState: 'UNKNOWN',
    lastAcceptedTrigger: null,
    lastAcceptedSession: null,
    acceptedEventId: null,
    lineage: null,
    seedSource: 'UNKNOWN',
  };
}
export function privatePosition() {
  return {
    ...privatePortfolioScope(),
    stockId: privateIds.stockId,
    positionId: privateIds.positionId,
    sequenceNo: 1,
    status: 'OPEN',
    positionRevision: 1,
    targetRevision: 1,
    financialCommandRevision: 1,
    purchasedQuantity: '3',
    openQuantity: '3',
    purchaseNotional: amount('3069', '100', '30.69'),
    averagePurchasePrice: amount('1023', '100', '10.23'),
    targetPrice: amount('54219', '5000', '10.8438'),
    basis: { ...privateBasis },
    policyVersion: POSITION_POLICY_VERSION,
    openedAt: privateAt,
    closedAt: null,
    evidence: privateEvidence(),
    originalEvidenceHash: 'a'.repeat(64),
    lastFinancialEventId: 'synthetic-purchase',
  };
}
export function privateTrade() {
  return {
    ...privatePortfolioScope(),
    stockId: privateIds.stockId,
    positionId: privateIds.positionId,
    tradeId: privateIds.tradeId,
    side: 'BUY',
    executionRecordId: privateUuid(2),
    clientRequestId: privateUuid(3),
    quantity: '3',
    executionPrice: '10.2300',
    originalPriceText: '10.2300',
    executedAt: privateAt,
    originalTimestampText: '2026-01-05T15:30:00+05:30',
    basis: { ...privateBasis },
    evidence: privateEvidence(),
    status: 'ACTIVE',
    revision: 1,
    chargeRevision: 0,
    charges: null,
    chargeCompleteness: 'INCOMPLETE',
    chargeEvidenceReference: null,
    originalEvidenceHash: 'b'.repeat(64),
    latestAuditEventId: privateUuid(4),
  };
}
export function privateAudit() {
  return {
    ...privatePortfolioScope(),
    stockId: privateIds.stockId,
    tradeId: privateIds.tradeId,
    positionId: privateIds.positionId,
    auditEventId: privateUuid(4),
    actorId: privateIds.ownerId,
    action: 'CREATED',
    reason: 'Artificial original record',
    fromRevision: 0,
    toRevision: 1,
    before: null,
    after: privateTrade(),
    recordedAt: privateAt,
  };
}
export function privateEvent() {
  return {
    ...privatePortfolioScope(),
    stockId: null,
    eventId: privateUuid(),
    keyHash: 'c'.repeat(64),
    intentHash: 'd'.repeat(64),
    operation: 'CREATE_PORTFOLIO',
    actorId: privateIds.ownerId,
    portfolioVersion: 1,
    mutationFence: 0,
    streamRevision: null,
    financialCommandRevision: null,
    recordedAt: privateAt,
  };
}
export function privateReceipt() {
  return {
    ...privatePortfolioScope(),
    stockId: null,
    keyHash: 'c'.repeat(64),
    intentHash: 'd'.repeat(64),
    operation: 'CREATE_PORTFOLIO',
    resourceType: 'PORTFOLIO',
    expectedRevisions: {
      portfolioVersion: null,
      streamRevision: null,
      financialCommandRevision: null,
    },
    status: 'COMMITTED',
    result: {
      operation: 'CREATE_PORTFOLIO',
      eventId: privateUuid(),
      portfolio: privatePortfolio(),
      stream: null,
    },
    auditEventId: privateUuid(),
    committedAt: privateAt,
  };
}
export function privateReconciliation() {
  return {
    ...privatePortfolioScope(),
    stockId: privateIds.stockId,
    reconciliationId: '7'.repeat(24),
    revision: 1,
    status: 'PROPOSED',
    active: true,
    baseFinancialCommandRevision: 0,
    proposalHash: 'e'.repeat(64),
    candidateHash: null,
    checkpoint: 0,
    requestedBy: privateIds.ownerId,
    reason: 'Artificial schema fixture, not an executed reconciliation',
    recordedAt: privateAt,
  };
}
export function privateLedger() {
  const identity = {
    ownerId: privateIds.ownerId,
    portfolioId: privateIds.portfolioId,
    stock: { stockId: privateIds.stockId, exchange: 'NSE', symbol: 'SYNTHETIC', series: 'EQ' },
  };
  const positionId = '8'.repeat(24);
  const records = ['synthetic-buy', 'synthetic-sell'].map((executionId) => ({
    policyVersion: CAPITAL_POLICY_VERSION,
    identity,
    positionId,
    executionId,
    executionEvidenceId: `${executionId}-proof`,
    amount: '0',
    completeness: 'FINAL',
    evidenceId: `${executionId}-zero-charge`,
    revision: 1,
    recordedAt: privateAt,
    correctionReason: null,
  }));
  return {
    ...privatePortfolioScope(),
    stockId: privateIds.stockId,
    closedPositionId: positionId,
    financialCommandRevision: 6,
    evidence: privateEvidence(),
    outcome: {
      id: 'synthetic-outcome',
      sourceAllocationRevision: 5,
      previousTargetPaise: '100000',
      newTargetPaise: '100200',
      appliedAt: privateAt,
      chargeRecords: records,
      accounting: {
        lineage: {
          policyVersion: CAPITAL_POLICY_VERSION,
          identity: { ...identity, positionId },
          basis: { ...privateBasis },
          positionRevision: 2,
          closureEventId: 'synthetic-sell',
          closedAt: privateAt,
          chargeBindings: records.map((r) => ({ executionId: r.executionId, revision: 1 })),
        },
        purchaseNotional: amount('100'),
        saleProceeds: amount('106'),
        buyCharges: amount('0'),
        sellCharges: amount('0'),
        grossGain: amount('6'),
        netRealizedGain: amount('6'),
        exactIncrement: amount('2'),
        postedIncrementPaise: '200',
        roundingDifference: amount('0'),
        gainClassification: 'POSITIVE',
      },
    },
  };
}
export function privateRecords() {
  return {
    Portfolio: privatePortfolio(),
    Allocation: privateAllocation(),
    Trigger: privateTrigger(),
    Position: privatePosition(),
    Trade: privateTrade(),
    TradeAudit: privateAudit(),
    CapitalLedger: privateLedger(),
    Event: privateEvent(),
    Receipt: privateReceipt(),
    Reconciliation: privateReconciliation(),
  };
}
