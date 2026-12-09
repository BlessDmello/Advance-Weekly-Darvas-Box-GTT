import type { DeclaredPosition, DeclaredClosedPosition, DeclaredCommand } from '@darvas/contracts';
import { declaredAccountingStatusSchema } from '@darvas/contracts';
import type { declaredClosureCommandSchema } from '@darvas/contracts';
import { compare, decimalRational, rational } from '../math/exact.js';
import { DeclaredPurchaseError } from '../declared-purchases/index.js';
function fail(code: string): never {
  throw new DeclaredPurchaseError(code);
}
type Common = Omit<DeclaredPosition, 'policyVersion' | 'sequenceNo'>;
/** Internal unconditional full-sale validation shared by separate policy wrappers. */
export function validateDeclaredClosure(
  folded: { position: Common | null; commands: readonly DeclaredCommand[] },
  command: ReturnType<typeof declaredClosureCommandSchema.parse>,
): Omit<DeclaredClosedPosition, 'policyVersion' | 'sequenceNo'> {
  const open = folded.position;
  if (!open) fail('NO_OPEN_POSITION');
  const r = command.request,
    source = r.execution;
  if (
    r.portfolioId !== open.portfolioId ||
    r.stockId !== open.stockId ||
    r.positionId !== open.positionId
  )
    fail('IDENTITY_MISMATCH');
  if (source.unitDeclaration.compatibility !== 'DECLARED_COMPATIBLE')
    fail('UNIT_COMPATIBILITY_UNKNOWN');
  if (
    r.expectedRevisions.positionRevision !== open.positionRevision ||
    r.expectedRevisions.targetRevision !== open.targetRevision ||
    r.expectedRevisions.financialCommandRevision !== open.financialCommandRevision ||
    command.financialCommandRevision !== open.financialCommandRevision + 1
  )
    fail('VERSION_CONFLICT');
  for (const prior of folded.commands)
    if (
      prior.eventId === command.eventId ||
      prior.tradeId === command.tradeId ||
      prior.request.execution.executionRecordId === source.executionRecordId
    )
      fail('DUPLICATE_EXECUTION');
  if (BigInt(source.quantity) !== BigInt(open.openQuantity))
    fail(
      BigInt(source.quantity) < BigInt(open.openQuantity)
        ? 'PARTIAL_SALE_NOT_SUPPORTED'
        : 'SALE_QUANTITY_MISMATCH',
    );
  const target = open.targetPrice.value;
  if (
    compare(
      decimalRational(source.executionPrice),
      rational(BigInt(target.numerator), BigInt(target.denominator)),
    ) < 0
  )
    fail('SALE_BELOW_TARGET');
  const executed = new Date(source.executedAt).toISOString();
  if (Date.parse(executed) > Date.parse(command.recordedAt)) fail('FUTURE_EXECUTION');
  if (Date.parse(executed) <= Date.parse(open.lastExecutionAt)) fail('EXECUTION_ORDER_UNKNOWN');
  if (Date.parse(command.recordedAt) < Date.parse(open.lastRecordedAt))
    fail('RECORDED_TIME_OUT_OF_ORDER');
  const charges = [...folded.commands.map((v) => v.request.execution.charges), source.charges];
  const finalChargeCount = charges.filter((v) => v.completeness === 'FINAL').length;
  const accounting = declaredAccountingStatusSchema.parse({
    phase: finalChargeCount === charges.length ? 'READY_TO_FINALIZE' : 'CLOSED_AWAITING_CHARGES',
    capitalApplied: false,
    executionCount: charges.length,
    finalChargeCount,
    incompleteChargeCount: charges.length - finalChargeCount,
    netGainAvailability: 'NOT_CALCULATED',
    assurance: open.assurance,
  });
  return {
    ...open,
    status: 'CLOSED' as const,
    openQuantity: '0' as const,
    positionRevision: open.positionRevision + 1,
    financialCommandRevision: command.financialCommandRevision,
    closedAt: executed,
    lastExecutionAt: executed,
    lastRecordedAt: command.recordedAt,
    lastFinancialEventId: command.eventId,
    saleEventId: command.eventId,
    saleTradeId: command.tradeId,
    accounting,
  };
}
