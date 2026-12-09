import {
  declaredThirdSequenceFixture,
  thirdAdditionalFixture,
} from './declared-third-sequence-fixtures.js';
import { canonicalSale } from '../src/declared-closures.js';
export function thirdClosureFixture(additional = false) {
  const purchases = additional ? thirdAdditionalFixture() : declaredThirdSequenceFixture(),
    r = purchases.origin.originRevisions,
    n = purchases.commands.length;
  const command = {
    eventId: '00000000-0000-4000-8000-000000000090',
    tradeId: '000000000000000000000090',
    recordedAt: '2026-01-15T00:00:00.000Z',
    financialCommandRevision: r.financialCommandRevision + n + 1,
    request: canonicalSale({
      portfolioId: purchases.identity.portfolioId,
      stockId: purchases.identity.stockId,
      positionId: purchases.identity.positionId,
      closureDeclaration: 'ALREADY_EXECUTED_FULL_SALE',
      expectedRevisions: {
        portfolioVersion: 1,
        streamRevision: r.streamRevision + n,
        financialCommandRevision: r.financialCommandRevision + n,
        allocationRevision: r.allocationRevision + n,
        positionRevision: n,
        targetRevision: n,
      },
      execution: {
        ...purchases.commands[0]!.request.execution,
        executionRecordId: '00000000-0000-4000-8000-000000000091',
        executedAt: '2026-01-10T10:00:00+05:30',
        quantity: additional ? '3' : '2',
        executionPrice: additional ? '102.644' : '95.506',
        charges: {
          completeness: 'FINAL',
          amount: '0',
          evidenceReference: 'Artificial actual zero',
        },
      },
    }),
  };
  return { purchases, command };
}
