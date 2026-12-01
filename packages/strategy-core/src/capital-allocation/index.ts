import {
  CAPITAL_POLICY_VERSION,
  CAPITAL_EVENT_LIMIT,
  CAPITAL_PAYLOAD_LIMIT,
  EXACT_LIMITS,
  createCapitalInputSchema,
  reduceCapitalInputSchema,
  capitalStateSchema,
  capitalSnapshotSchema,
  capitalEventSchema,
  capitalTransitionSchema,
  closedSequenceAccountingSchema,
  closedSequenceAssessmentSchema,
  capitalQuantityInputSchema,
  capitalQuantityAssessmentSchema,
  positionStateSchema,
  freezeAnalysis,
} from '@darvas/contracts';
import type {
  CapitalIdentity,
  CapitalState,
  CapitalSnapshot,
  CapitalCommand,
  CapitalEvent,
  CapitalReason,
  ActualChargeRecord,
  ClosedSequenceAccounting,
  PositionState,
  PositionBasis,
  PositionExactAmount,
} from '@darvas/contracts';
import { validatePositionAccounting } from '../positions/index.js';
import {
  ArithmeticError,
  rational,
  decimalRational,
  add,
  subtract,
  multiply,
  divide,
  compare,
  exactDecimal,
  serializeRational,
} from '../math/exact.js';
import type { Rational } from '../math/exact.js';

export const status = 'implemented' as const;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const instant = (at: string) => Date.parse(at);
const zero = () => rational(0n);
function bounded(input: unknown): void {
  if (JSON.stringify(input).length > CAPITAL_PAYLOAD_LIMIT)
    throw new Error('Capital input capacity exceeded.');
}
function amount(value: Rational): PositionExactAmount {
  let text: string | null = null;
  try {
    text = exactDecimal(value);
  } catch (error) {
    if (
      !(error instanceof ArithmeticError) ||
      !['INVALID_FORMAT', 'ARITHMETIC_LIMIT'].includes(error.code)
    )
      throw error;
  }
  return {
    value: serializeRational(value),
    exactDecimal: text !== null && text.length <= EXACT_LIMITS.decimalCharacters ? text : null,
  };
}
const ratio = (value: PositionExactAmount) =>
  rational(BigInt(value.value.numerator), BigInt(value.value.denominator));
const paise = (value: string) => rational(BigInt(value), 100n);
function initial(identity: CapitalIdentity, basis: PositionBasis): CapitalSnapshot {
  return {
    policyVersion: CAPITAL_POLICY_VERSION,
    identity,
    basis,
    revision: 0,
    phase: 'UNINITIALIZED',
    initialTargetPaise: null,
    currentTargetPaise: null,
    position: null,
    chargeRecords: [],
    outcomes: [],
    lastRecordedAt: null,
  };
}
function streamId(identity: CapitalIdentity, suffix: string) {
  return JSON.stringify([
    CAPITAL_POLICY_VERSION,
    identity.ownerId,
    identity.portfolioId,
    identity.stock.stockId,
    suffix,
  ]);
}
function executions(position: PositionState) {
  return position.events.flatMap((event) =>
    event.command.type === 'OBSERVE_TARGET' ? [] : [{ id: event.id, command: event.command }],
  );
}
function chargeData(
  snapshot: CapitalSnapshot,
  buysOnly = false,
): { records: ActualChargeRecord[]; reasons: CapitalReason[] } {
  const records: ActualChargeRecord[] = [],
    reasons: CapitalReason[] = [];
  if (!snapshot.position) return { records, reasons };
  for (const execution of executions(snapshot.position)) {
    if (buysOnly && execution.command.type !== 'CONFIRM_PURCHASE') continue;
    const record = snapshot.chargeRecords.find((item) => item.executionId === execution.id);
    if (!record) reasons.push('MISSING_ACTUAL_CHARGES');
    else if (record.completeness !== 'FINAL') reasons.push('INCOMPLETE_ACTUAL_CHARGES');
    else records.push(record);
  }
  return { records, reasons: [...new Set(reasons)] };
}
function chargeTotal(records: ActualChargeRecord[]): Rational {
  return records.reduce((sum, record) => add(sum, decimalRational(record.amount!)), zero());
}
function phaseFor(snapshot: CapitalSnapshot): CapitalSnapshot['phase'] {
  if (snapshot.position?.status !== 'CLOSED') return 'SEQUENCE_OPEN';
  return chargeData(snapshot).reasons.length ? 'CLOSED_AWAITING_CHARGES' : 'READY_TO_FINALIZE';
}
function accounting(snapshot: CapitalSnapshot): {
  accounting: ClosedSequenceAccounting | null;
  reasons: CapitalReason[];
} {
  const position = snapshot.position;
  if (!position || position.status !== 'CLOSED')
    return { accounting: null, reasons: ['POSITION_NOT_CLOSED'] };
  const charges = chargeData(snapshot);
  if (charges.reasons.length) return { accounting: null, reasons: charges.reasons };
  const fills = executions(position),
    sale = fills.find((fill) => fill.command.type === 'CONFIRM_FULL_SALE')!;
  const buyIds = new Set(
    fills.filter((fill) => fill.command.type === 'CONFIRM_PURCHASE').map((fill) => fill.id),
  );
  const buyCharges = chargeTotal(
    charges.records.filter((record) => buyIds.has(record.executionId)),
  );
  const sellCharges = chargeTotal(
    charges.records.filter((record) => record.executionId === sale.id),
  );
  const proceeds = multiply(
    rational(BigInt(sale.command.execution.quantity)),
    decimalRational(sale.command.execution.price),
  );
  const gross = subtract(proceeds, ratio(position.purchaseNotional));
  const net = subtract(subtract(gross, buyCharges), sellCharges);
  const positive = compare(net, zero());
  const increment = positive > 0 ? divide(net, rational(3n)) : zero();
  // Approved ledger HALF_UP; display formatting never supplies a posting.
  const scaled = increment.numerator * 100n;
  const posted =
    scaled / increment.denominator +
    ((scaled % increment.denominator) * 2n >= increment.denominator ? 1n : 0n);
  return {
    reasons: [],
    accounting: closedSequenceAccountingSchema.parse({
      lineage: {
        policyVersion: CAPITAL_POLICY_VERSION,
        identity: position.identity,
        basis: position.basis,
        positionRevision: position.revision,
        closureEventId: sale.id,
        closedAt: position.closedAt,
        chargeBindings: charges.records.map((record) => ({
          executionId: record.executionId,
          revision: record.revision,
        })),
      },
      purchaseNotional: position.purchaseNotional,
      saleProceeds: amount(proceeds),
      buyCharges: amount(buyCharges),
      sellCharges: amount(sellCharges),
      grossGain: amount(gross),
      netRealizedGain: amount(net),
      exactIncrement: amount(increment),
      postedIncrementPaise: posted.toString(),
      roundingDifference: amount(subtract(rational(posted, 100n), increment)),
      gainClassification: positive > 0 ? 'POSITIVE' : positive < 0 ? 'NEGATIVE' : 'ZERO',
    }),
  };
}
function overAllocated(snapshot: CapitalSnapshot): boolean {
  if (
    !snapshot.position ||
    snapshot.currentTargetPaise === null ||
    ['CAPITAL_OUTCOME_APPLIED', 'NEXT_SEQUENCE_AVAILABLE'].includes(snapshot.phase)
  )
    return false;
  const charges = chargeData(snapshot, true);
  const knownUsed = add(ratio(snapshot.position.purchaseNotional), chargeTotal(charges.records));
  return compare(knownUsed, paise(snapshot.currentTargetPaise)) > 0;
}
type Step = { next: CapitalSnapshot; event: CapitalEvent } | { reasons: CapitalReason[] };
function run(snapshot: CapitalSnapshot, command: CapitalCommand): Step {
  const reasons: CapitalReason[] = [];
  if (!same(snapshot.identity, command.identity)) reasons.push('IDENTITY_MISMATCH');
  if (!same(snapshot.basis, command.basis)) reasons.push('BASIS_MISMATCH');
  if (snapshot.revision !== command.expectedRevision) reasons.push('STALE_ALLOCATION_REVISION');
  if (snapshot.lastRecordedAt && instant(command.recordedAt) < instant(snapshot.lastRecordedAt))
    reasons.push('RECORDED_TIME_OUT_OF_ORDER');
  if (snapshot.revision >= CAPITAL_EVENT_LIMIT) reasons.push('EVENT_CAPACITY_EXCEEDED');
  if (reasons.length) return { reasons };
  let next: CapitalSnapshot = {
    ...snapshot,
    revision: snapshot.revision + 1,
    lastRecordedAt: command.recordedAt,
  };
  let outcomeId: string | null = null;
  if (command.type === 'INITIALIZE_ALLOCATION') {
    if (snapshot.phase !== 'UNINITIALIZED') return { reasons: ['ALREADY_INITIALIZED'] };
    next = {
      ...next,
      phase: 'ALLOCATION_INITIALIZED',
      initialTargetPaise: command.initialTargetPaise,
      currentTargetPaise: command.initialTargetPaise,
    };
  } else {
    if (snapshot.phase === 'UNINITIALIZED') return { reasons: ['ALLOCATION_UNINITIALIZED'] };
    if (command.type === 'SYNC_POSITION') {
      const position = positionStateSchema.parse(validatePositionAccounting(command.position));
      const { positionId: _positionId, ...identity } = position.identity;
      void _positionId;
      if (!same(identity, snapshot.identity)) reasons.push('IDENTITY_MISMATCH');
      if (!same(position.basis, snapshot.basis)) reasons.push('BASIS_MISMATCH');
      if (position.status === 'NO_POSITION') reasons.push('POSITION_NOT_STARTED');
      if (position.lastRecordedAt && instant(position.lastRecordedAt) > instant(command.recordedAt))
        reasons.push('POSITION_TIME_CONFLICT');
      if (
        snapshot.outcomes.some(
          (outcome) =>
            outcome.accounting.lineage.identity.positionId === position.identity.positionId,
        )
      )
        reasons.push('RECONCILIATION_REQUIRED');
      if (snapshot.position) {
        if (
          snapshot.position.identity.positionId !== position.identity.positionId ||
          ['CAPITAL_OUTCOME_APPLIED', 'READY_TO_FINALIZE', 'CLOSED_AWAITING_CHARGES'].includes(
            snapshot.phase,
          )
        )
          reasons.push('PREVIOUS_ACCOUNTING_INCOMPLETE');
        else if (position.revision <= snapshot.position.revision)
          reasons.push(
            position.revision === snapshot.position.revision && same(position, snapshot.position)
              ? 'POSITION_ALREADY_CURRENT'
              : 'POSITION_REVISION_CONFLICT',
          );
        else if (
          !same(position.events.slice(0, snapshot.position.events.length), snapshot.position.events)
        )
          reasons.push('POSITION_HISTORY_CONFLICT');
      } else if (!['ALLOCATION_INITIALIZED', 'NEXT_SEQUENCE_AVAILABLE'].includes(snapshot.phase))
        reasons.push('PREVIOUS_ACCOUNTING_INCOMPLETE');
      const previous = snapshot.outcomes.at(-1);
      const priorFills = new Set(
        snapshot.outcomes.flatMap((outcome) =>
          outcome.chargeRecords.map((record) => record.executionEvidenceId),
        ),
      );
      if (executions(position).some((fill) => priorFills.has(fill.command.execution.evidenceId)))
        reasons.push('EXECUTION_ALREADY_ACCOUNTED');
      if (
        !snapshot.position &&
        previous &&
        position.openedAt &&
        instant(position.openedAt) <= instant(previous.accounting.lineage.closedAt)
      )
        reasons.push('POSITION_TIME_CONFLICT');
      if (reasons.length) return { reasons: [...new Set(reasons)] };
      next = { ...next, position };
      next.phase = phaseFor(next);
    } else if (command.type === 'RECORD_CHARGES') {
      const record = command.record;
      if (
        snapshot.outcomes.some(
          (outcome) => outcome.accounting.lineage.identity.positionId === record.positionId,
        )
      )
        return { reasons: ['RECONCILIATION_REQUIRED'] };
      if (
        !snapshot.position ||
        record.positionId !== snapshot.position.identity.positionId ||
        !same(record.identity, snapshot.identity)
      )
        return { reasons: ['CHARGE_EXECUTION_MISMATCH'] };
      const execution = executions(snapshot.position).find(
        (fill) => fill.id === record.executionId,
      );
      if (!execution || execution.command.execution.evidenceId !== record.executionEvidenceId)
        return { reasons: ['CHARGE_EXECUTION_MISMATCH'] };
      const previous = snapshot.chargeRecords.find(
        (item) => item.executionId === record.executionId,
      );
      if (record.revision !== (previous?.revision ?? 0) + 1)
        reasons.push('CHARGE_REVISION_CONFLICT');
      if (
        instant(record.recordedAt) > instant(command.recordedAt) ||
        instant(record.recordedAt) < instant(execution.command.execution.executedAt) ||
        (previous && instant(record.recordedAt) < instant(previous.recordedAt))
      )
        reasons.push('CHARGE_TIME_CONFLICT');
      if (reasons.length) return { reasons };
      next = {
        ...next,
        chargeRecords: [
          ...snapshot.chargeRecords.filter((item) => item.executionId !== record.executionId),
          record,
        ],
      };
      next.phase = phaseFor(next);
    } else if (command.type === 'APPLY_OUTCOME') {
      if (
        snapshot.outcomes.some(
          (outcome) => outcome.accounting.lineage.identity.positionId === command.positionId,
        )
      )
        return { reasons: ['SEQUENCE_ALREADY_APPLIED'] };
      if (!snapshot.position || snapshot.position.identity.positionId !== command.positionId)
        return { reasons: ['IDENTITY_MISMATCH'] };
      if (snapshot.position.revision !== command.expectedPositionRevision)
        return { reasons: ['POSITION_REVISION_CONFLICT'] };
      const assessed = accounting(snapshot);
      if (!assessed.accounting) return { reasons: assessed.reasons };
      if (!same(command.chargeBindings, assessed.accounting.lineage.chargeBindings))
        return { reasons: ['CHARGE_BINDING_CONFLICT'] };
      const target = (
        BigInt(snapshot.currentTargetPaise!) + BigInt(assessed.accounting.postedIncrementPaise)
      ).toString();
      if (target.length > 40) return { reasons: ['ALLOCATION_LIMIT'] };
      outcomeId = streamId(snapshot.identity, command.positionId);
      next = {
        ...next,
        phase: 'CAPITAL_OUTCOME_APPLIED',
        currentTargetPaise: target,
        outcomes: [
          ...snapshot.outcomes,
          {
            id: outcomeId,
            accounting: assessed.accounting,
            chargeRecords: chargeData(snapshot).records,
            sourceAllocationRevision: snapshot.revision,
            previousTargetPaise: snapshot.currentTargetPaise!,
            newTargetPaise: target,
            appliedAt: command.recordedAt,
          },
        ],
      };
    } else {
      if (snapshot.phase !== 'CAPITAL_OUTCOME_APPLIED') return { reasons: ['OUTCOME_NOT_APPLIED'] };
      next = { ...next, phase: 'NEXT_SEQUENCE_AVAILABLE', position: null, chargeRecords: [] };
    }
  }
  next = capitalSnapshotSchema.parse(next);
  return {
    next,
    event: capitalEventSchema.parse({
      id: streamId(snapshot.identity, command.commandId),
      allocationRevision: next.revision,
      command,
      outcomeId,
    }),
  };
}
function validate(state: CapitalState): CapitalSnapshot {
  let snapshot = initial(state.identity, state.basis);
  const ids = new Set<string>();
  for (const event of state.events) {
    if (ids.has(event.command.commandId)) throw new Error('Duplicate capital command history.');
    ids.add(event.command.commandId);
    const step = run(snapshot, event.command);
    if ('reasons' in step || !same(step.event, event))
      throw new Error('Inconsistent capital event history.');
    snapshot = step.next;
  }
  const { events: _events, ...supplied } = state;
  void _events;
  if (!same(capitalSnapshotSchema.parse(supplied), snapshot))
    throw new Error('Inconsistent capital accounting.');
  return snapshot;
}
/** Reuse the bounded capital/position fold without a command or state mutation. */
export function validateCapitalState(input: unknown) {
  bounded(input);
  const state = capitalStateSchema.parse(input);
  validate(state);
  return freezeAnalysis(state);
}
export function createCapitalState(input: unknown) {
  bounded(input);
  const { identity, basis } = createCapitalInputSchema.parse(input);
  return freezeAnalysis(capitalStateSchema.parse({ ...initial(identity, basis), events: [] }));
}
export function reduceCapitalState(input: unknown) {
  bounded(input);
  const { state, command } = reduceCapitalInputSchema.parse(input);
  const snapshot = validate(state);
  const result = (
    status: 'APPLIED' | 'DUPLICATE' | 'REJECTED',
    next = state,
    events: CapitalEvent[] = [],
    reasons: CapitalReason[] = [],
  ) =>
    freezeAnalysis(
      capitalTransitionSchema.parse({
        status,
        state: next,
        proposedEvents: events,
        reasons,
        warnings: overAllocated(next) ? ['OVER_ALLOCATED'] : [],
        actionable: false,
      }),
    );
  if (!same(state.identity, command.identity))
    return result('REJECTED', state, [], ['IDENTITY_MISMATCH']);
  const previous = state.events.find((event) => event.command.commandId === command.commandId);
  if (previous)
    return same(previous.command, command)
      ? result('DUPLICATE')
      : result('REJECTED', state, [], ['COMMAND_ID_CONFLICT']);
  const step = run(snapshot, command);
  if ('reasons' in step) return result('REJECTED', state, [], step.reasons);
  const next = { ...step.next, events: [...state.events, step.event] };
  bounded(next);
  return result('APPLIED', next, [step.event]);
}
export function assessClosedSequence(input: unknown) {
  bounded(input);
  const state = capitalStateSchema.parse(input);
  const assessed = accounting(validate(state));
  return freezeAnalysis(
    closedSequenceAssessmentSchema.parse({
      ...assessed,
      status: assessed.accounting ? 'AVAILABLE' : 'UNAVAILABLE',
      actionable: false,
    }),
  );
}
export function assessQuantity(input: unknown) {
  bounded(input);
  const { state, proposedPrice, estimatedOrderCharges } = capitalQuantityInputSchema.parse(input);
  const snapshot = validate(state);
  const result = {
    status: 'UNAVAILABLE' as 'AVAILABLE' | 'UNAVAILABLE',
    policyVersion: CAPITAL_POLICY_VERSION,
    identity: snapshot.identity,
    allocationRevision: snapshot.revision,
    positionRevision: snapshot.position?.revision ?? null,
    proposedPrice,
    estimatedOrderCharges,
    targetPaise: snapshot.currentTargetPaise,
    purchaseNotional:
      snapshot.position?.purchaseNotional ??
      (snapshot.currentTargetPaise === null ? null : amount(zero())),
    buyCharges: null as PositionExactAmount | null,
    usedAllocation: null as PositionExactAmount | null,
    remainingAllocation: null as PositionExactAmount | null,
    suggestedQuantity: null as string | null,
    estimatedTotalCost: null as PositionExactAmount | null,
    reasons: [] as CapitalReason[],
    warnings: [] as ('OVER_ALLOCATED' | 'BUDGET_EXHAUSTED' | 'ORDER_CHARGES_EXCEED_REMAINING')[],
    manualOverridesAllowed: true as const,
    brokerageCashVerified: false as const,
    actionable: false as const,
  };
  if (snapshot.currentTargetPaise === null) result.reasons.push('ALLOCATION_UNINITIALIZED');
  else if (snapshot.position?.status === 'CLOSED')
    result.reasons.push('PREVIOUS_ACCOUNTING_INCOMPLETE');
  else {
    const charges = chargeData(snapshot, true);
    result.reasons.push(...charges.reasons);
    if (!charges.reasons.length) {
      const used = add(
        snapshot.position ? ratio(snapshot.position.purchaseNotional) : zero(),
        chargeTotal(charges.records),
      );
      const remaining = subtract(paise(snapshot.currentTargetPaise), used);
      const budget = subtract(remaining, decimalRational(estimatedOrderCharges));
      const shares =
        compare(budget, zero()) > 0 ? divide(budget, decimalRational(proposedPrice)) : zero();
      const quantity = shares.numerator / shares.denominator;
      result.buyCharges = amount(chargeTotal(charges.records));
      result.usedAllocation = amount(used);
      result.remainingAllocation = amount(remaining);
      if (compare(remaining, zero()) < 0) result.warnings.push('OVER_ALLOCATED');
      if (compare(remaining, zero()) <= 0) result.warnings.push('BUDGET_EXHAUSTED');
      if (compare(budget, zero()) < 0) result.warnings.push('ORDER_CHARGES_EXCEED_REMAINING');
      if (quantity.toString().length > 30) result.reasons.push('QUANTITY_LIMIT');
      else {
        result.suggestedQuantity = quantity.toString();
        result.status = 'AVAILABLE';
        result.estimatedTotalCost = amount(
          quantity === 0n
            ? zero()
            : add(
                multiply(rational(quantity), decimalRational(proposedPrice)),
                decimalRational(estimatedOrderCharges),
              ),
        );
      }
    }
  }
  return freezeAnalysis(capitalQuantityAssessmentSchema.parse(result));
}
