import { declaredChargeViewSchema, freezeAnalysis } from '@darvas/contracts';
import type {
  DeclaredChargeView,
  DeclaredChargeCommand,
  DeclaredAccountingAssessment,
  DeclaredClosedPosition,
  declaredCloseInputSchema,
} from '@darvas/contracts';
import { DeclaredPurchaseError } from '../declared-purchases/index.js';
import { rational, add, subtract, multiply, decimalRational } from '../math/exact.js';
import { closedAccountingAmounts, serializePortfolioAmount as amount } from '../math/portfolio.js';
type LegacyBase = ReturnType<typeof declaredCloseInputSchema.parse>;
type Base = {
  purchases: Pick<LegacyBase['purchases'], 'commands'>;
  command: LegacyBase['command'];
};
type Position = Omit<DeclaredClosedPosition, 'policyVersion' | 'sequenceNo'>;
type Values = Omit<DeclaredAccountingAssessment, 'policyVersion'>;
function fail(code: string): never {
  throw new DeclaredPurchaseError(code);
}
/** Internal replay only. Public wrappers validate their complete closure and their own policy first. */
export function replayCharges<A extends Values>(
  base: Base,
  position: Position,
  amendments: readonly DeclaredChargeCommand[],
  assessValues: (values: Values) => A,
) {
  const executions = [
    ...base.purchases.commands.map((c) => ({
      tradeId: c.tradeId,
      side: 'BUY',
      source: c.request.execution,
    })),
    { tradeId: base.command.tradeId, side: 'SELL', source: base.command.request.execution },
  ];
  const views = new Map<string, DeclaredChargeView>(
    executions.map((e) => [
      e.tradeId,
      declaredChargeViewSchema.parse({
        tradeId: e.tradeId,
        revision: 1,
        chargeRevision: 1,
        currentCharges: e.source.charges,
      }),
    ]),
  );
  const assessments: A[] = [];
  const transitions: { before: DeclaredChargeView; after: DeclaredChargeView }[] = [];
  let finalCount = 0,
    buyTotal = rational(0n),
    sellTotal = rational(0n);
  const sides = new Map(executions.map((e) => [e.tradeId, e.side]));
  function countCharge(
    tradeId: string,
    charge: DeclaredChargeView['currentCharges'],
    direction: 1 | -1,
  ) {
    if (charge.completeness !== 'FINAL') return;
    finalCount += direction;
    const value = decimalRational(charge.amount!);
    if (sides.get(tradeId) === 'BUY')
      buyTotal = direction === 1 ? add(buyTotal, value) : subtract(buyTotal, value);
    else sellTotal = direction === 1 ? add(sellTotal, value) : subtract(sellTotal, value);
  }
  for (const v of views.values()) countCharge(v.tradeId, v.currentCharges, 1);
  function assess(revision: number) {
    const ready = finalCount === views.size;
    const purchaseNotional = rational(
      BigInt(position.purchaseNotional.value.numerator),
      BigInt(position.purchaseNotional.value.denominator),
    );
    const quantity = BigInt(base.command.request.execution.quantity),
      price = decimalRational(base.command.request.execution.executionPrice);
    const proceeds = multiply(rational(quantity), price),
      gross = subtract(proceeds, purchaseNotional);
    // Unknown fees never enter net arithmetic as zero or as a partial final total.
    const totals = ready
      ? closedAccountingAmounts(purchaseNotional, quantity, price, buyTotal, sellTotal)
      : null;
    return assessValues({
      portfolioId: position.portfolioId,
      stockId: position.stockId,
      positionId: position.positionId,
      accountingRevision: revision,
      closureEventId: position.saleEventId,
      positionRevision: position.positionRevision,
      targetRevision: position.targetRevision,
      availability: ready ? 'AVAILABLE' : 'INCOMPLETE',
      phase: ready ? 'READY_TO_FINALIZE' : 'CLOSED_AWAITING_CHARGES',
      executionCount: executions.length,
      finalChargeCount: finalCount,
      incompleteChargeCount: executions.length - finalCount,
      purchaseNotional: position.purchaseNotional,
      saleProceeds: amount(proceeds),
      grossGain: amount(gross),
      buyCharges: ready ? amount(buyTotal) : null,
      sellCharges: ready ? amount(sellTotal) : null,
      netRealizedGain: totals ? amount(totals.net) : null,
      gainClassification: totals ? totals.gainClassification : null,
      capitalApplied: false,
      assurance: position.assurance,
    });
  }
  assessments.push(assess(0));
  let recordedAt = position.lastRecordedAt,
    financialRevision = position.financialCommandRevision;
  const ids = new Set<string>();
  for (const [i, c] of amendments.entries()) {
    const before = views.get(c.tradeId),
      r = c.request;
    if (!before) fail('IDENTITY_MISMATCH');
    if (c.eventId === c.auditEventId || ids.has(c.eventId) || ids.has(c.auditEventId))
      fail('DUPLICATE_EXECUTION');
    if (
      r.expectedAccountingRevision !== i ||
      r.expectedTradeRevision !== before.revision ||
      r.expectedChargeRevision !== before.chargeRevision ||
      r.expectedRevisions.positionRevision !== position.positionRevision ||
      r.expectedRevisions.targetRevision !== position.targetRevision ||
      r.expectedRevisions.financialCommandRevision !== financialRevision ||
      c.financialCommandRevision !== financialRevision + 1
    )
      fail('VERSION_CONFLICT');
    if (Date.parse(c.recordedAt) < Date.parse(recordedAt)) fail('RECORDED_TIME_OUT_OF_ORDER');
    const after = declaredChargeViewSchema.parse({
      ...before,
      revision: before.revision + 1,
      chargeRevision: before.chargeRevision + 1,
      currentCharges: r.changes.charges,
    });
    countCharge(c.tradeId, before.currentCharges, -1);
    countCharge(c.tradeId, after.currentCharges, 1);
    views.set(c.tradeId, after);
    transitions.push({ before, after });
    financialRevision = c.financialCommandRevision;
    recordedAt = c.recordedAt;
    ids.add(c.eventId);
    ids.add(c.auditEventId);
    assessments.push(assess(i + 1));
  }
  return freezeAnalysis({
    position,
    views: [...views.values()],
    assessment: assessments.at(-1)!,
    assessments,
    transitions,
    financialCommandRevision: financialRevision,
    actionable: false as const,
  });
}
