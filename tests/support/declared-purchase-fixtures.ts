// Artificial bookkeeping examples, never broker fills or NSE reference evidence.
import { randomUUID } from 'node:crypto';
import { stockReferenceFingerprint } from '@darvas/database';
import { privateIds } from '../../packages/contracts/tests/portfolio-fixtures.js';
import { syntheticStock } from './market-records.js';
import type { createPortfolioRepository } from '@darvas/database';
import type {
  ManualPurchaseRequest,
  ManualFullClosureRequest,
  DeclaredResult,
} from '@darvas/contracts';
type PurchaseSnapshot = {
  portfolio: Pick<DeclaredResult['portfolio'], 'portfolioId' | 'version'>;
  stream: Pick<
    DeclaredResult['stream'],
    'streamRevision' | 'financialCommandRevision' | 'allocationRevision'
  >;
  position: Pick<
    DeclaredResult['position'],
    'positionId' | 'positionRevision' | 'targetRevision' | 'openQuantity'
  >;
};
export const purchasePolicy = () => ({
  stocks: [
    { stockId: privateIds.stockId, fingerprint: stockReferenceFingerprint(syntheticStock()) },
  ],
  calendars: [],
  priceSources: [],
});
export function purchaseInput(portfolioId = privateIds.portfolioId): ManualPurchaseRequest {
  return {
    portfolioId,
    stockId: privateIds.stockId,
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
      executionRecordId: randomUUID(),
      executedAt: '2026-01-05T10:00:00+05:30',
      quantity: '2',
      executionPrice: '100.00',
      manuallyConfirmed: true,
      evidenceReference: 'Synthetic owner statement',
      unitDeclaration: {
        compatibility: 'DECLARED_COMPATIBLE',
        explanation: 'Artificial same execution units',
      },
      charges: { completeness: 'INCOMPLETE', amount: null, evidenceReference: null },
    },
  };
}
export function additionalInput(previous: PurchaseSnapshot): ManualPurchaseRequest {
  const v = purchaseInput(previous.portfolio.portfolioId);
  v.positionId = previous.position.positionId;
  v.expectedRevisions = {
    portfolioVersion: previous.portfolio.version,
    streamRevision: previous.stream.streamRevision,
    financialCommandRevision: previous.stream.financialCommandRevision,
    allocationRevision: previous.stream.allocationRevision,
    positionRevision: previous.position.positionRevision,
    targetRevision: previous.position.targetRevision,
  };
  v.execution.executedAt = '2026-01-06T10:00:00+05:30';
  v.execution.quantity = '1';
  v.execution.executionPrice = '101.00';
  return v;
}
export async function initializePurchase(
  f: { repository: ReturnType<typeof createPortfolioRepository>; actors: { tokenHash: string }[] },
  actor = 0,
) {
  const token = f.actors[actor]!.tokenHash;
  const created = await f.repository.createPortfolio(token, randomUUID(), {
    name: 'Synthetic purchase ledger',
    type: 'SWING',
  });
  const portfolioId = created.portfolio.portfolioId;
  await f.repository.initializeAllocation(
    token,
    randomUUID(),
    {
      portfolioId,
      stockId: privateIds.stockId,
      expectedPortfolioVersion: 1,
      initialTargetPaise: '10000',
      expectedStreamRevision: 0,
      expectedFinancialCommandRevision: 0,
      reason: 'Artificial explicit allocation',
    },
    purchasePolicy(),
  );
  return { token, input: purchaseInput(portfolioId), portfolioId };
}

export function saleInput(previous: PurchaseSnapshot): ManualFullClosureRequest {
  const r = additionalInput(previous);
  return {
    portfolioId: r.portfolioId,
    stockId: r.stockId,
    positionId: previous.position.positionId,
    closureDeclaration: 'ALREADY_EXECUTED_FULL_SALE',
    expectedRevisions: r.expectedRevisions,
    execution: {
      ...r.execution,
      quantity: previous.position.openQuantity,
      executionPrice: '107.000',
      executedAt: '2026-01-07T10:00:00+05:30',
    },
  };
}
