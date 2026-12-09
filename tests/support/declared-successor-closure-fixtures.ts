// Artificial owner bookkeeping in a disposable loopback replica set only.
import { randomUUID } from 'node:crypto';
import { canonicalSale, declaredSuccessorResultSchema } from '@darvas/contracts';
import { successorFixture, successorAdditionalInput } from './declared-successor-fixtures.js';
import { purchasePolicy } from './declared-purchase-fixtures.js';
import type { startPortfolioFixture } from './portfolio-fixtures.js';
export function successorSaleInput(input: unknown) {
  const r = declaredSuccessorResultSchema.parse(input);
  return canonicalSale({
    portfolioId: r.position.portfolioId,
    stockId: r.position.stockId,
    positionId: r.position.positionId,
    closureDeclaration: 'ALREADY_EXECUTED_FULL_SALE',
    expectedRevisions: {
      portfolioVersion: r.portfolio.version,
      streamRevision: r.stream.streamRevision,
      financialCommandRevision: r.stream.financialCommandRevision,
      allocationRevision: r.stream.allocationRevision,
      positionRevision: r.position.positionRevision,
      targetRevision: r.position.targetRevision,
    },
    execution: {
      ...r.trade.source,
      executionRecordId: randomUUID(),
      executedAt: '2026-01-10T10:00:00+05:30',
      quantity: r.position.openQuantity,
      executionPrice: '106.00',
      unitDeclaration: {
        compatibility: 'DECLARED_COMPATIBLE',
        explanation: 'Fresh artificial same-unit sale confirmation',
      },
    },
  });
}
export async function successorClosureFixture(
  f: Awaited<ReturnType<typeof startPortfolioFixture>>,
  actor = 0,
  additional = false,
) {
  const x = await successorFixture(f, actor),
    firstKey = randomUUID(),
    first = declaredSuccessorResultSchema.parse(
      await f.repository.recordPurchase(x.token, firstKey, x.input, purchasePolicy()),
    );
  const additionalKey = randomUUID(),
    additionalInput = successorAdditionalInput(first),
    last = additional
      ? declaredSuccessorResultSchema.parse(
          await f.repository.recordPurchase(
            x.token,
            additionalKey,
            additionalInput,
            purchasePolicy(),
          ),
        )
      : first;
  return {
    ...x,
    firstKey,
    first,
    additionalKey,
    additionalInput,
    last,
    saleInput: successorSaleInput(last),
  };
}
