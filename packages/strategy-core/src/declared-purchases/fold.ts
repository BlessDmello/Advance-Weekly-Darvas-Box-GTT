import type { DeclaredCommand, DeclaredPosition } from '@darvas/contracts';
import { purchaseArithmetic, serializePortfolioAmount } from '../math/portfolio.js';
import { rational, decimalRational } from '../math/exact.js';
import { DeclaredPurchaseError } from './index.js';
type Common = Omit<DeclaredPosition, 'policyVersion' | 'assurance' | 'sequenceNo'>;
function fail(code: string): never {
  throw new DeclaredPurchaseError(code);
}
/** Internal shared fold. Every chronology, identity, quantity and revision check is unconditional. */
export function foldPurchaseCommands<P extends Common>(
  identity: Pick<
    Common,
    'ownerId' | 'familyId' | 'portfolioId' | 'stockId' | 'positionId' | 'stock'
  >,
  basis: Common['basis'],
  commands: readonly DeclaredCommand[],
  project: (v: Common) => P,
): P | null {
  let state: P | null = null;
  let quantity = 0n,
    notional = rational(0n);
  const ids = new Set<string>(),
    executions = new Set<string>(),
    trades = new Set<string>();
  for (const command of commands) {
    const r = command.request,
      source = r.execution;
    if (
      r.portfolioId !== identity.portfolioId ||
      r.stockId !== identity.stockId ||
      (state ? r.positionId !== identity.positionId : r.positionId !== null)
    )
      fail('IDENTITY_MISMATCH');
    if (r.triggerEventId !== null) fail('TRIGGER_LINK_UNAVAILABLE');
    if (source.unitDeclaration.compatibility !== 'DECLARED_COMPATIBLE')
      fail('UNIT_COMPATIBILITY_UNKNOWN');
    if (
      r.expectedRevisions.positionRevision !== (state?.positionRevision ?? 0) ||
      r.expectedRevisions.targetRevision !== (state?.targetRevision ?? 0)
    )
      fail('VERSION_CONFLICT');
    if (
      command.financialCommandRevision !== r.expectedRevisions.financialCommandRevision + 1 ||
      (state && r.expectedRevisions.financialCommandRevision !== state.financialCommandRevision)
    )
      fail('VERSION_CONFLICT');
    if (
      ids.has(command.eventId) ||
      trades.has(command.tradeId) ||
      executions.has(source.executionRecordId)
    )
      fail('DUPLICATE_EXECUTION');
    const executed = new Date(source.executedAt).toISOString();
    if (Date.parse(executed) > Date.parse(command.recordedAt)) fail('FUTURE_EXECUTION');
    if (state && Date.parse(executed) <= Date.parse(state.lastExecutionAt))
      fail('EXECUTION_ORDER_UNKNOWN');
    if (state && Date.parse(command.recordedAt) < Date.parse(state.lastRecordedAt))
      fail('RECORDED_TIME_OUT_OF_ORDER');
    if ((quantity + BigInt(source.quantity)).toString().length > 30) fail('QUANTITY_LIMIT');
    const calculated = purchaseArithmetic(
      quantity,
      notional,
      BigInt(source.quantity),
      decimalRational(source.executionPrice),
    );
    quantity = calculated.quantity;
    notional = calculated.notional;
    state = project({
      ...identity,
      basis,
      status: 'OPEN',
      positionRevision: (state?.positionRevision ?? 0) + 1,
      targetRevision: (state?.positionRevision ?? 0) + 1,
      financialCommandRevision: command.financialCommandRevision,
      purchasedQuantity: quantity.toString(),
      openQuantity: quantity.toString(),
      purchaseNotional: serializePortfolioAmount(notional),
      averagePurchasePrice: serializePortfolioAmount(calculated.average),
      targetPrice: serializePortfolioAmount(calculated.target),
      openedAt: state?.openedAt ?? executed,
      lastExecutionAt: executed,
      lastRecordedAt: command.recordedAt,
      activeTargetTouchId: null,
      lastFinancialEventId: command.eventId,
    });
    ids.add(command.eventId);
    trades.add(command.tradeId);
    executions.add(source.executionRecordId);
  }
  return state;
}
