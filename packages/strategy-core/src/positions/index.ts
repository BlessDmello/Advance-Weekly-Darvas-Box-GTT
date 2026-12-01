import {
  POSITION_POLICY_VERSION,
  POSITION_EVENT_LIMIT,
  EXACT_LIMITS,
  createPositionInputSchema,
  reducePositionInputSchema,
  positionStateSchema,
  positionSnapshotSchema,
  positionEventSchema,
  positionTransitionSchema,
  freezeAnalysis,
} from '@darvas/contracts';
import type {
  PositionIdentity,
  PositionBasis,
  PositionSnapshot,
  PositionState,
  PositionCommand,
  PositionEvent,
  PositionReason,
  PositionTransition,
  PositionExactAmount,
  PositionTargetObservation,
  TradingSession,
  FrozenAnalysis,
} from '@darvas/contracts';
import {
  ArithmeticError,
  add,
  multiply,
  divide,
  compare,
  decimalRational,
  rational,
  serializeRational,
  exactDecimal,
} from '../math/exact.js';
import type { Rational } from '../math/exact.js';

export const status = 'implemented' as const;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const time = (at: string) => Date.parse(at);
const dateInKolkata = (at: string) => new Date(time(at) + 19_800_000).toISOString().slice(0, 10);
const sessionClose = (day: TradingSession) =>
  time(`${day.sessionDate}T${day.closeTimeLocal}:00+05:30`);
const ratio = (amount: PositionExactAmount) =>
  rational(BigInt(amount.value.numerator), BigInt(amount.value.denominator));
function amount(value: Rational): PositionExactAmount {
  let decimal: string | null = null;
  try {
    decimal = exactDecimal(value);
  } catch (error) {
    if (
      !(error instanceof ArithmeticError) ||
      !['INVALID_FORMAT', 'ARITHMETIC_LIMIT'].includes(error.code)
    )
      throw error;
  }
  return {
    value: serializeRational(value),
    exactDecimal:
      decimal !== null && decimal.length <= EXACT_LIMITS.decimalCharacters ? decimal : null,
  };
}
function initial(identity: PositionIdentity, basis: PositionBasis): PositionSnapshot {
  return positionSnapshotSchema.parse({
    policyVersion: POSITION_POLICY_VERSION,
    identity,
    basis,
    revision: 0,
    status: 'NO_POSITION',
    purchasedQuantity: '0',
    openQuantity: '0',
    purchaseNotional: amount(rational(0n)),
    averagePurchasePrice: null,
    target: null,
    openedAt: null,
    closedAt: null,
    lastExecutionAt: null,
    lastRecordedAt: null,
    lastObservationSession: null,
    activeTargetTouchId: null,
  });
}
function eventId(command: PositionCommand) {
  const id = command.identity;
  return JSON.stringify([
    POSITION_POLICY_VERSION,
    id.ownerId,
    id.portfolioId,
    id.positionId,
    id.stock.stockId,
    command.commandId,
  ]);
}
function sessionReasons(
  day: TradingSession,
  openedAt: string,
  basis: PositionBasis,
): PositionReason[] {
  const reasons: PositionReason[] = [];
  if (
    !day.isOpen ||
    !day.closeTimeLocal ||
    dateInKolkata(openedAt) !== day.sessionDate ||
    time(openedAt) >= sessionClose(day)
  )
    reasons.push('SESSION_UNVERIFIED');
  if (day.calendarSource !== basis.calendarSource || day.calendarVersion !== basis.calendarVersion)
    reasons.push('SESSION_LINEAGE_MISMATCH');
  return reasons;
}
type Applied = { next: PositionSnapshot; event: PositionEvent };
type Step = Applied | { reasons: PositionReason[] };
function run(snapshot: PositionSnapshot, command: PositionCommand, events: PositionEvent[]): Step {
  const reasons: PositionReason[] = [];
  if (!same(snapshot.identity, command.identity)) reasons.push('IDENTITY_MISMATCH');
  if (!same(snapshot.basis, command.basis)) reasons.push('BASIS_MISMATCH');
  const frame = command.type === 'OBSERVE_TARGET' ? command.observation : command.execution;
  if (
    events.some((event) => {
      const previous =
        event.command.type === 'OBSERVE_TARGET'
          ? event.command.observation
          : event.command.execution;
      return (
        previous.session.sessionDate === frame.session.sessionDate &&
        (!same(previous.session, frame.session) ||
          time(previous.sessionOpenedAt) !== time(frame.sessionOpenedAt))
      );
    })
  )
    reasons.push('SESSION_EVIDENCE_CONFLICT');
  if (command.expectedRevision !== snapshot.revision) reasons.push('STALE_POSITION_REVISION');
  if (snapshot.lastRecordedAt && time(command.recordedAt) < time(snapshot.lastRecordedAt))
    reasons.push('RECORDED_TIME_OUT_OF_ORDER');
  if (snapshot.status === 'CLOSED') reasons.push('POSITION_CLOSED');
  if (events.length >= POSITION_EVENT_LIMIT) reasons.push('EVENT_CAPACITY_EXCEEDED');
  if (reasons.length) return { reasons };
  let next: PositionSnapshot = {
    ...snapshot,
    revision: snapshot.revision + 1,
    lastRecordedAt: command.recordedAt,
  };
  let kind: PositionEvent['kind'];
  let priceToTarget: PositionEvent['priceToTarget'] = null;
  if (command.type !== 'OBSERVE_TARGET') {
    const execution = command.execution;
    if (!command.manuallyConfirmed) reasons.push('MANUAL_CONFIRMATION_REQUIRED');
    if (!execution.verified) reasons.push('EXECUTION_UNVERIFIED');
    if (
      events.some(
        (event) =>
          event.command.type !== 'OBSERVE_TARGET' &&
          event.command.execution.evidenceId === execution.evidenceId,
      )
    )
      reasons.push('EXECUTION_ALREADY_RECORDED');
    reasons.push(...sessionReasons(execution.session, execution.sessionOpenedAt, snapshot.basis));
    if (
      dateInKolkata(execution.executedAt) !== execution.session.sessionDate ||
      time(execution.executedAt) < time(execution.sessionOpenedAt) ||
      time(execution.executedAt) > sessionClose(execution.session)
    )
      reasons.push('EXECUTION_OUTSIDE_SESSION');
    if (time(execution.executedAt) > time(command.recordedAt)) reasons.push('FUTURE_EXECUTION');
    if (snapshot.lastExecutionAt) {
      if (time(execution.executedAt) < time(snapshot.lastExecutionAt))
        reasons.push('EXECUTION_OUT_OF_ORDER');
      if (time(execution.executedAt) === time(snapshot.lastExecutionAt))
        reasons.push('EXECUTION_ORDER_AMBIGUOUS');
    }
    if (reasons.length) return { reasons };
    next.lastExecutionAt = execution.executedAt;
    if (command.type === 'CONFIRM_PURCHASE') {
      // Inserting a newly reported buy into an already assessed daily interval requires reconciliation.
      const observations = events.filter((event) => event.command.type === 'OBSERVE_TARGET');
      if (
        observations.some(
          (event) =>
            event.command.type === 'OBSERVE_TARGET' &&
            time(execution.executedAt) <= sessionClose(event.command.observation.session),
        )
      )
        return { reasons: ['EXECUTION_BEFORE_OBSERVATION_HORIZON'] };
      const quantity = BigInt(snapshot.purchasedQuantity) + BigInt(execution.quantity);
      if (quantity.toString().length > 30) return { reasons: ['QUANTITY_LIMIT'] };
      const notional = add(
        ratio(snapshot.purchaseNotional),
        multiply(rational(BigInt(execution.quantity)), decimalRational(execution.price)),
      );
      const average = divide(notional, rational(quantity));
      next = {
        ...next,
        status: 'OPEN',
        purchasedQuantity: quantity.toString(),
        openQuantity: quantity.toString(),
        purchaseNotional: amount(notional),
        averagePurchasePrice: amount(average),
        openedAt: snapshot.openedAt ?? execution.executedAt,
        target: {
          revision: (snapshot.target?.revision ?? 0) + 1,
          createdPositionRevision: next.revision,
          effectiveAt: execution.executedAt,
          quantity: quantity.toString(),
          price: amount(multiply(average, rational(53n, 50n))),
        },
        activeTargetTouchId: null,
      };
      kind = 'PURCHASE_CONFIRMED';
    } else {
      if (!snapshot.target || snapshot.openQuantity === '0')
        return { reasons: ['NO_OPEN_POSITION'] };
      if (BigInt(execution.quantity) !== BigInt(snapshot.openQuantity))
        reasons.push(
          BigInt(execution.quantity) < BigInt(snapshot.openQuantity)
            ? 'PARTIAL_SALE_NOT_SUPPORTED'
            : 'SALE_QUANTITY_MISMATCH',
        );
      priceToTarget = compare(decimalRational(execution.price), ratio(snapshot.target.price));
      if (priceToTarget < 0) reasons.push('SALE_BELOW_TARGET');
      const supporting = events.find(
        (event) => event.id === command.targetTouchEventId && event.kind === 'TARGET_TOUCHED',
      );
      if (!supporting) reasons.push('TARGET_EVIDENCE_MISSING');
      else if (supporting.targetRevision !== snapshot.target.revision)
        reasons.push('TARGET_EVIDENCE_STALE');
      else if (supporting.command.type === 'OBSERVE_TARGET') {
        const observation = supporting.command.observation;
        const point = observation.touchTiming;
        if (
          time(execution.executedAt) <= sessionClose(observation.session) &&
          (!point?.verified || time(point.at) >= time(execution.executedAt))
        )
          reasons.push('TARGET_EVIDENCE_AFTER_SALE');
        if (
          execution.session.sessionDate === observation.session.sessionDate &&
          compare(decimalRational(execution.price), decimalRational(observation.high)) > 0
        )
          reasons.push('SALE_PRICE_OBSERVATION_CONFLICT');
      }
      if (
        snapshot.lastObservationSession &&
        snapshot.lastObservationSession > execution.session.sessionDate
      )
        reasons.push('EXECUTION_BEFORE_OBSERVATION_HORIZON');
      if (reasons.length) return { reasons };
      next = { ...next, status: 'CLOSED', openQuantity: '0', closedAt: execution.executedAt };
      kind = 'FULL_SALE_CONFIRMED';
    }
  } else {
    if (!snapshot.target || snapshot.openQuantity === '0') return { reasons: ['NO_OPEN_POSITION'] };
    if (command.targetRevision !== snapshot.target.revision)
      reasons.push('TARGET_REVISION_MISMATCH');
    const observation = command.observation,
      day = observation.session;
    reasons.push(...observationReasons(snapshot, observation, command.recordedAt));
    if (snapshot.lastObservationSession && day.sessionDate < snapshot.lastObservationSession)
      reasons.push('OBSERVATION_OUT_OF_ORDER');
    if (
      events.some(
        (event) =>
          event.command.type === 'OBSERVE_TARGET' &&
          (event.command.observation.session.sessionDate === day.sessionDate ||
            event.command.observation.observationId === observation.observationId),
      )
    )
      reasons.push('OBSERVATION_CONFLICT');
    if (time(snapshot.target.effectiveAt) > sessionClose(day))
      reasons.push('OBSERVATION_BEFORE_TARGET');
    if (
      events.some(
        (event) =>
          event.command.type === 'CONFIRM_PURCHASE' &&
          event.command.execution.session.sessionDate === day.sessionDate &&
          compare(
            decimalRational(event.command.execution.price),
            decimalRational(observation.high),
          ) > 0,
      )
    )
      reasons.push('OBSERVATION_EXECUTION_CONFLICT');
    priceToTarget = compare(decimalRational(observation.high), ratio(snapshot.target.price));
    const point = observation.touchTiming;
    if (
      point &&
      (!point.verified ||
        time(point.at) < time(observation.sessionOpenedAt) ||
        time(point.at) > sessionClose(day))
    )
      reasons.push('TOUCH_TIMING_UNVERIFIED');
    if (priceToTarget < 0 && point) reasons.push('TOUCH_EVIDENCE_CONFLICT');
    if (
      priceToTarget >= 0 &&
      time(snapshot.target.effectiveAt) >= time(observation.sessionOpenedAt) &&
      (!point?.verified || time(point.at) <= time(snapshot.target.effectiveAt))
    )
      reasons.push('TARGET_ORDER_AMBIGUOUS');
    if (reasons.length) return { reasons };
    next = {
      ...next,
      lastObservationSession: day.sessionDate,
      status: priceToTarget >= 0 ? 'TARGET_TOUCHED' : snapshot.status,
      activeTargetTouchId:
        priceToTarget >= 0
          ? (snapshot.activeTargetTouchId ?? eventId(command))
          : snapshot.activeTargetTouchId,
    };
    kind = priceToTarget >= 0 ? 'TARGET_TOUCHED' : 'TARGET_NOT_TOUCHED';
  }
  next = positionSnapshotSchema.parse(next);
  return {
    next,
    event: positionEventSchema.parse({
      id: eventId(command),
      kind,
      command,
      positionRevision: next.revision,
      targetRevision: next.target!.revision,
      targetPrice: next.target!.price,
      openQuantity: next.openQuantity,
      priceToTarget,
    }),
  };
}
function observationReasons(
  snapshot: PositionSnapshot,
  observation: PositionTargetObservation,
  recordedAt: string,
): PositionReason[] {
  const reasons = sessionReasons(observation.session, observation.sessionOpenedAt, snapshot.basis);
  const context = observation.context;
  if (!observation.verified || !observation.executionUnitsVerified)
    reasons.push('OBSERVATION_UNVERIFIED');
  if (
    !same(context.stock, snapshot.identity.stock) ||
    context.referenceVersion !== snapshot.basis.referenceVersion ||
    context.calendarSource !== snapshot.basis.calendarSource ||
    context.calendarVersion !== snapshot.basis.calendarVersion ||
    observation.corporateActionVersion !== snapshot.basis.corporateActionVersion ||
    observation.quoteUnitVersion !== snapshot.basis.quoteUnitVersion
  )
    reasons.push('OBSERVATION_LINEAGE_MISMATCH');
  // RAW quote units must be independently bound to the frozen corporate-action/unit epoch.
  if (context.priceBasis !== 'RAW' || context.adjustmentVersion !== null)
    reasons.push('UNSUPPORTED_PRICE_BASIS');
  if (
    time(observation.completedAt) < sessionClose(observation.session) ||
    time(observation.availableAt) < time(observation.completedAt) ||
    time(recordedAt) < time(observation.availableAt)
  )
    reasons.push('OBSERVATION_INCOMPLETE_OR_FUTURE');
  return reasons;
}
function validateState(state: PositionState) {
  let snapshot = initial(state.identity, state.basis);
  const history: PositionEvent[] = [];
  const ids = new Set<string>();
  for (const event of state.events) {
    if (ids.has(event.command.commandId)) throw new Error('Duplicate position command history.');
    ids.add(event.command.commandId);
    const result = run(snapshot, event.command, history);
    if ('reasons' in result || !same(result.event, event))
      throw new Error('Inconsistent position event history.');
    snapshot = result.next;
    history.push(event);
  }
  const { events: _events, ...supplied } = state;
  void _events;
  if (!same(positionSnapshotSchema.parse(supplied), snapshot))
    throw new Error('Inconsistent position accounting.');
  return snapshot;
}
/** Reuses the complete bounded execution fold; schema validity alone is not accounting integrity. */
export function validatePositionAccounting(input: unknown): FrozenAnalysis<PositionState> {
  const state = positionStateSchema.parse(input);
  validateState(state);
  return freezeAnalysis(state);
}
export function createPositionState(input: unknown): FrozenAnalysis<PositionState> {
  const { identity, basis } = createPositionInputSchema.parse(input);
  return freezeAnalysis(positionStateSchema.parse({ ...initial(identity, basis), events: [] }));
}
export function reducePositionState(input: unknown): FrozenAnalysis<PositionTransition> {
  const { state, command } = reducePositionInputSchema.parse(input);
  const snapshot = validateState(state);
  const result = (
    status: PositionTransition['status'],
    reasons: PositionReason[] = [],
    events: PositionEvent[] = [],
    next = state,
  ) =>
    freezeAnalysis(
      positionTransitionSchema.parse({
        status,
        state: next,
        reasons: [...new Set(reasons)],
        proposedEvents: events,
        actionable: false,
      }),
    );
  if (!same(state.identity, command.identity)) return result('REJECTED', ['IDENTITY_MISMATCH']);
  const previous = state.events.find((event) => event.command.commandId === command.commandId);
  if (previous)
    return same(previous.command, command)
      ? result('DUPLICATE')
      : result('REJECTED', ['COMMAND_ID_CONFLICT']);
  const step = run(snapshot, command, state.events);
  if ('reasons' in step) return result('REJECTED', step.reasons);
  return result('APPLIED', [], [step.event], {
    ...step.next,
    events: [...state.events, step.event],
  });
}
