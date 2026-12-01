import {
  REPLAY_POLICY_VERSION,
  REPLAY_LIMITS,
  replayInputSchema,
  replayStateSchema,
  replayResultSchema,
  indicatorLineageSchema,
  DMA_POLICY_VERSION,
  CAR_POLICY_VERSION,
  CAPITAL_POLICY_VERSION,
  sameIndicatorLineage,
  freezeAnalysis,
} from '@darvas/contracts';
import type {
  ReplayInput,
  ReplayState,
  ReplayEvent,
  ReplayStep,
  ReplayReason,
  ReplayResult,
  DarvasMarketInput,
  PositionCommand,
} from '@darvas/contracts';
import { validateIndicatorContext } from '../indicator-context.js';
import { calculateDma } from '../dma/index.js';
import { calculateCar } from '../car/index.js';
import { calculateEligibility } from '../eligibility/index.js';
import {
  calculateWeeklyCandidate,
  tradingWeekForSession,
  createTriggerState,
  reduceTriggerState,
  validateTriggerState,
} from '../darvas/index.js';
import {
  validatePositionAccounting,
  createPositionState,
  reducePositionState,
} from '../positions/index.js';
import { validateCapitalState, reduceCapitalState } from '../capital-allocation/index.js';
import { compare, decimalRational } from '../math/exact.js';

export const status = 'synthetic-diagnostics-only' as const;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const time = (v: string) => Date.parse(v);
const bytes = (v: unknown) => JSON.stringify(v).length;
const positionIdentity = (s: ReplayState) => {
  const { positionId: _id, ...identity } = s.position.identity;
  void _id;
  return identity;
};
function prefixMarket(input: ReplayInput, date: string): DarvasMarketInput {
  return {
    evaluationSession: date,
    context: input.market.context,
    calendar: input.market.calendar,
    observations: input.market.observations
      .filter((row) => row.sessionDate <= date && row.high !== null)
      .map((row) => ({ ...row, high: row.high! }))
      .map(({ close: _close, ...row }) => {
        void _close;
        return row;
      }),
  };
}
function calculations(
  input: ReplayInput,
  date: string,
  gate: Extract<ReplayEvent, { type: 'TRIGGER_OBSERVATION' }>['gate'],
) {
  if (!gate.result) return null;
  const prefix = input.market.observations.filter((row) => row.sessionDate <= date);
  const calendar = input.market.calendar;
  const lineage = indicatorLineageSchema.strip().parse(input.market.context);
  const dma = calculateDma({
    evaluationSession: date,
    calendar,
    context: { ...lineage, calculationPolicyVersion: DMA_POLICY_VERSION },
    observations: prefix.map(({ high: _high, ...row }) => {
      void _high;
      return row;
    }),
  });
  const car = calculateCar({
    evaluationSession: date,
    calendar,
    context: { ...input.market.context, calculationPolicyVersion: CAR_POLICY_VERSION },
    observations: prefix,
  });
  // Consume supplied test evidence. Never manufacture READY, approval or authority here.
  const eligibility = calculateEligibility({ readiness: gate.result.readiness, dma, car });
  return { dma, car, eligibility };
}
function initialFailure(input: ReplayInput): { reason: ReplayReason; details: string[] } | null {
  const { manifest: m, market, initial: s } = input;
  try {
    validatePositionAccounting(s.position);
    validateCapitalState(s.capital);
    if (s.trigger) validateTriggerState(s.trigger);
    for (const closed of s.closedSequences) validatePositionAccounting(closed);
  } catch {
    return { reason: 'INITIAL_STATE_INVALID', details: [] };
  }
  if (
    !same(m.identity, positionIdentity(s)) ||
    !same(m.identity, s.capital.identity) ||
    m.triggerIdentity.ownerId !== m.identity.ownerId ||
    m.triggerIdentity.portfolioId !== m.identity.portfolioId ||
    m.triggerIdentity.stockId !== m.identity.stock.stockId ||
    (s.trigger && !same(s.trigger.identity, m.triggerIdentity))
  )
    return { reason: 'IDENTITY_MISMATCH', details: [] };
  if (s.reference.state === 'UNKNOWN') return { reason: 'REFERENCE_HISTORY_UNKNOWN', details: [] };
  if (
    s.reference.state === 'KNOWN' &&
    (s.reference.acceptedSession > m.fromSession ||
      !same(s.reference.context.stock, m.identity.stock) ||
      s.reference.context.priceBasis !== 'ADJUSTED' ||
      s.reference.context.adjustmentVersion !== market.context.adjustmentVersion ||
      s.reference.context.referenceVersion !== m.basis.referenceVersion ||
      s.reference.context.calendarVersion !== m.basis.calendarVersion ||
      s.reference.context.calendarSource !== m.basis.calendarSource)
  )
    return { reason: 'FROZEN_LINEAGE_CONFLICT', details: [] };
  if (
    (s.trigger && !same(s.reference, s.trigger.reference)) ||
    !same(s.position.basis, m.basis) ||
    !same(s.capital.basis, m.basis)
  )
    return { reason: 'INITIAL_STATE_INVALID', details: [] };
  if (
    m.fromSession > m.toSession ||
    (time(`${tradingWeekForSession(m.toSession).start}T00:00:00Z`) -
      time(`${tradingWeekForSession(m.fromSession).start}T00:00:00Z`)) /
      604800000 +
      1 >
      REPLAY_LIMITS.weeks
  )
    return { reason: 'WEEK_LIMIT', details: [] };
  const context = market.context,
    raw = market.raw.context;
  if (
    !same(context.stock, m.identity.stock) ||
    !same(raw.stock, m.identity.stock) ||
    context.priceBasis !== 'ADJUSTED' ||
    !context.adjustmentVersion ||
    !context.priceProvenanceVerified ||
    raw.priceBasis !== 'RAW' ||
    raw.adjustmentVersion !== null ||
    [context, raw].some(
      (c) =>
        c.referenceVersion !== m.basis.referenceVersion ||
        c.calendarSource !== m.basis.calendarSource ||
        c.calendarVersion !== m.basis.calendarVersion,
    ) ||
    (s.trigger && !sameIndicatorLineage(s.trigger.candidate.context, context))
  )
    return { reason: 'FROZEN_LINEAGE_CONFLICT', details: [] };
  if (
    !market.unitBinding.verified ||
    market.unitBinding.corporateActionVersion !== m.basis.corporateActionVersion ||
    market.unitBinding.quoteUnitVersion !== m.basis.quoteUnitVersion
  )
    return { reason: 'UNIT_COMPATIBILITY_UNVERIFIED', details: [] };
  const calendarReasons = validateIndicatorContext({
    evaluationSession: m.fromSession,
    context,
    calendar: market.calendar,
  });
  if (calendarReasons.length)
    return {
      reason: market.calendar.verified ? 'CALENDAR_INCOMPLETE' : 'CALENDAR_UNVERIFIED',
      details: calendarReasons,
    };
  if (!market.calendar.days.some((day) => day.sessionDate === m.toSession))
    return { reason: 'CALENDAR_INCOMPLETE', details: [] };
  const days = new Map(market.calendar.days.map((day) => [day.sessionDate, day]));
  if (
    market.observations.some(
      (row, i) =>
        !days.get(row.sessionDate)?.isOpen ||
        row.stockId !== context.stock.stockId ||
        row.datasetRevision !== context.datasetRevision ||
        row.priceBasis !== 'ADJUSTED' ||
        row.adjustmentVersion !== context.adjustmentVersion ||
        (i > 0 && row.sessionDate <= market.observations[i - 1]!.sessionDate),
    ) ||
    market.raw.observations.some(
      (row, i) =>
        !days.get(row.sessionDate)?.isOpen ||
        (i > 0 && row.sessionDate <= market.raw.observations[i - 1]!.sessionDate),
    )
  )
    return { reason: 'FROZEN_LINEAGE_CONFLICT', details: [] };
  const capitalPosition = s.capital.position;
  if (
    capitalPosition &&
    (!same(capitalPosition.identity, s.position.identity) ||
      !same(capitalPosition.events, s.position.events.slice(0, capitalPosition.events.length)) ||
      !same(
        capitalPosition.events.filter((e) => e.command.type !== 'OBSERVE_TARGET'),
        s.position.events.filter((e) => e.command.type !== 'OBSERVE_TARGET'),
      ))
  )
    return { reason: 'INITIAL_STATE_INVALID', details: [] };
  if (
    !capitalPosition &&
    s.position.status !== 'NO_POSITION' &&
    !(s.position.status === 'CLOSED' && s.capital.phase === 'NEXT_SEQUENCE_AVAILABLE')
  )
    return { reason: 'INITIAL_STATE_INVALID', details: [] };
  const ids = new Set<string>();
  for (const closed of s.closedSequences) {
    if (
      closed.status !== 'CLOSED' ||
      ids.has(closed.identity.positionId) ||
      !same(closed.basis, m.basis) ||
      !same({ ...closed.identity, positionId: s.position.identity.positionId }, s.position.identity)
    )
      return { reason: 'INITIAL_STATE_INVALID', details: [] };
    ids.add(closed.identity.positionId);
  }
  for (const outcome of s.capital.outcomes) {
    const closed =
      s.closedSequences.find(
        (p) => p.identity.positionId === outcome.accounting.lineage.identity.positionId,
      ) ?? (s.position.status === 'CLOSED' ? s.position : null);
    const source = s.capital.events.find(
      (e) =>
        e.command.type === 'SYNC_POSITION' &&
        e.command.position.identity.positionId === outcome.accounting.lineage.identity.positionId &&
        e.command.position.revision === outcome.accounting.lineage.positionRevision,
    )?.command;
    if (!closed || source?.type !== 'SYNC_POSITION' || !same(source.position, closed))
      return { reason: 'INITIAL_STATE_INVALID', details: [] };
  }
  if (
    s.position.status === 'CLOSED' &&
    !s.closedSequences.some((closed) => same(closed, s.position))
  )
    return { reason: 'INITIAL_STATE_INVALID', details: [] };
  return null;
}
type Failure = { reason: ReplayReason; details: string[] };
function commandEvidence(
  input: ReplayInput,
  command: PositionCommand,
  eventAt: string,
): Failure | null {
  const observation = command.type === 'OBSERVE_TARGET' ? command.observation : command.execution;
  const date = observation.session.sessionDate;
  if (
    !input.market.calendar.completedThroughSession ||
    date > input.market.calendar.completedThroughSession
  )
    return { reason: 'CALENDAR_INCOMPLETE', details: ['EVALUATION_SESSION_INCOMPLETE'] };
  if (date < input.manifest.fromSession || date > input.manifest.toSession)
    return { reason: 'EVENT_OUTSIDE_INTERVAL', details: [] };
  if (time(command.recordedAt) > time(eventAt))
    return { reason: 'EVENT_TIME_CONFLICT', details: [] };
  const day = input.market.calendar.days.find((d) => d.sessionDate === date);
  const raw = input.market.raw.observations.find((r) => r.sessionDate === date);
  if (!raw) return { reason: 'MISSING_MARKET_OBSERVATION', details: [] };
  if (!same(day, observation.session)) return { reason: 'FROZEN_LINEAGE_CONFLICT', details: [] };
  if (command.type === 'OBSERVE_TARGET') {
    if (
      !sameIndicatorLineage(command.observation.context, input.market.raw.context) ||
      command.observation.high !== raw.high
    )
      return { reason: 'FROZEN_LINEAGE_CONFLICT', details: [] };
  } else if (compare(decimalRational(command.execution.price), decimalRational(raw.high)) > 0)
    return { reason: 'EVIDENCE_CONFLICT', details: [] };
  return null;
}
function accountingStatus(state: ReplayState | null): ReplayResult['accountingCompletion'] {
  if (!state || state.position.status !== 'CLOSED') return 'NOT_DUE';
  return ['CAPITAL_OUTCOME_APPLIED', 'NEXT_SEQUENCE_AVAILABLE'].includes(state.capital.phase)
    ? 'COMPLETE'
    : 'PENDING';
}
/** One bounded diagnostic fold. No real authority, I/O, runtime config or automatic execution. */
export function runReplay(input: unknown) {
  if (bytes(input) > REPLAY_LIMITS.inputCharacters)
    throw new Error('Replay input capacity exceeded.');
  const checked = replayInputSchema.parse(input);
  const steps: ReplayStep[] = [],
    processed: ReplayEvent[] = [];
  let state: ReplayState | null = replayStateSchema.parse(checked.initial);
  let unavailable = false;
  const finish = (
    index: number | null,
    reason: ReplayReason | null = null,
    details: string[] = [],
  ) =>
    freezeAnalysis(
      replayResultSchema.parse({
        policyVersion: REPLAY_POLICY_VERSION,
        mode: 'SYNTHETIC_REVISED_HISTORY',
        runId: checked.manifest.runId,
        pointInTimeVerified: false,
        actionable: false,
        productionScreeningEnabled: false,
        manifest: checked.manifest,
        dataLineage: {
          adjusted: indicatorLineageSchema.strip().parse(checked.market.context),
          raw: checked.market.raw.context,
          unitBinding: checked.market.unitBinding,
        },
        completion: index === null ? 'COMPLETED' : 'STOPPED',
        evidenceAvailability: unavailable || reason ? 'UNAVAILABLE' : 'AVAILABLE',
        accountingCompletion: accountingStatus(state),
        lastConsistentState: state,
        steps,
        processedEvents: processed,
        unprocessedEvents: index === null ? [] : checked.events.slice(index),
        stoppedIndex: index,
        reason,
        underlyingReasons: details,
      }),
    );
  const invalid = initialFailure(checked);
  if (invalid) {
    state = null;
    return finish(0, invalid.reason, invalid.details);
  }
  const receipts = new Map<string, ReplayEvent>();
  let ordinal = -1;
  let at = Math.max(
    ...[state.position.lastRecordedAt, state.capital.lastRecordedAt, state.trigger?.lastDecisionAt]
      .filter((v): v is string => !!v)
      .map(time),
    -Infinity,
  );
  for (let index = 0; index < checked.events.length; index++) {
    const event = checked.events[index]!;
    const prior = receipts.get(event.id);
    if (prior && !same(prior, event)) return finish(index, 'EVENT_ID_CONFLICT');
    if (!prior && (event.ordinal <= ordinal || time(event.eventAt) < at))
      return finish(index, 'EVENT_ORDER_INVALID');
    if (!prior && event.prerequisites.some((id) => !receipts.has(id)))
      return finish(index, 'PREREQUISITE_MISSING');
    const next = replayStateSchema.parse(state);
    const step: ReplayStep = {
      eventId: event.id,
      ordinal: event.ordinal,
      status: prior ? 'DUPLICATE' : 'APPLIED',
      triggerOutcome: null,
      positionStatus: null,
      capitalStatus: null,
      proposedEvents: { trigger: [], position: [], capital: [] },
      positionRevision: next.position.revision,
      capitalRevision: next.capital.revision,
      reasons: [],
      calculations: null,
    };
    let failure: Failure | null = null;
    try {
      if (!prior) {
        if (event.type === 'WEEK_CANDIDATE' || event.type === 'TRIGGER_OBSERVATION') {
          const date = event.evaluationSession;
          if (date < checked.manifest.fromSession || date > checked.manifest.toSession)
            return finish(index, 'EVENT_OUTSIDE_INTERVAL');
          const market = prefixMarket(checked, date);
          const candidate = calculateWeeklyCandidate(market);
          if (candidate.availability !== 'AVAILABLE')
            return finish(index, 'CANDIDATE_UNAVAILABLE', candidate.reasons);
          if (event.type === 'WEEK_CANDIDATE') {
            const transition = createTriggerState({
              identity: checked.manifest.triggerIdentity,
              candidate,
              candidateKnownAt: event.candidateKnownAt,
              reference: next.reference,
              decisionAt: event.eventAt,
              previous: next.trigger,
            });
            if (transition.outcome === 'UNAVAILABLE' || !transition.state)
              failure = {
                reason: transition.reasons.includes('EVENT_CAPACITY_EXCEEDED')
                  ? 'CAPACITY_EXCEEDED'
                  : 'TRIGGER_UNAVAILABLE',
                details: [...transition.reasons],
              };
            else {
              next.trigger = replayStateSchema.shape.trigger.parse(transition.state);
              next.reference = transition.state.reference;
              step.triggerOutcome = transition.outcome;
              step.proposedEvents.trigger = transition.proposedEvents.map((e) => e.id);
            }
          } else {
            if (!next.trigger)
              return finish(index, 'TRIGGER_UNAVAILABLE', ['INITIAL_STATE_INVALID']);
            if (
              event.gate.result &&
              (!sameIndicatorLineage(event.gate.result.context, market.context) ||
                event.gate.result.evaluationSession !== date)
            )
              return finish(index, 'FROZEN_LINEAGE_CONFLICT');
            step.calculations = calculations(checked, date, event.gate);
            if (step.calculations && !same(step.calculations.eligibility, event.gate.result))
              return finish(index, 'ELIGIBILITY_CALCULATION_CONFLICT');
            const command = event.expire
              ? {
                  type: 'EXPIRE' as const,
                  candidate,
                  market,
                  evidence: event.evidence,
                  decisionAt: event.eventAt,
                }
              : {
                  type: 'OBSERVE' as const,
                  candidate,
                  market,
                  evidence: event.evidence,
                  gate: event.gate,
                  decisionAt: event.eventAt,
                };
            const transition = reduceTriggerState({
              identity: checked.manifest.triggerIdentity,
              state: next.trigger,
              command,
            });
            if (transition.outcome === 'UNAVAILABLE' || !transition.state)
              failure = {
                reason: transition.reasons.includes('EVENT_CAPACITY_EXCEEDED')
                  ? 'CAPACITY_EXCEEDED'
                  : 'TRIGGER_UNAVAILABLE',
                details: [...transition.reasons],
              };
            else {
              next.trigger = replayStateSchema.shape.trigger.parse(transition.state);
              next.reference = transition.state.reference;
              step.triggerOutcome = transition.outcome;
              step.proposedEvents.trigger = transition.proposedEvents.map((e) => e.id);
              step.reasons = [
                ...new Set([...transition.reasons, ...transition.eligibilityReasons]),
              ];
              if (
                transition.reasons.some((r) => r !== 'ELIGIBILITY_NOT_ELIGIBLE') ||
                (transition.state.gate !== null &&
                  (transition.state.gate.result === null ||
                    ['UNAVAILABLE', 'INSUFFICIENT_DATA'].includes(
                      transition.state.gate.result.status,
                    )))
              )
                unavailable = true;
            }
          }
        } else if (event.type === 'POSITION_COMMAND') {
          failure = commandEvidence(checked, event.command, event.eventAt);
          if (!failure) {
            const transition = reducePositionState({
              state: next.position,
              command: event.command,
            });
            if (transition.status === 'REJECTED')
              failure = {
                reason: transition.reasons.includes('EVENT_CAPACITY_EXCEEDED')
                  ? 'CAPACITY_EXCEEDED'
                  : 'POSITION_REJECTED',
                details: [...transition.reasons],
              };
            else {
              next.position = replayStateSchema.shape.position.parse(transition.state);
              step.positionStatus = transition.status;
              step.proposedEvents.position = transition.proposedEvents.map((e) => e.id);
              if (event.command.type !== 'OBSERVE_TARGET') {
                if (!event.capitalSync)
                  failure = { reason: 'COMPOSITE_CONFLICT', details: ['CAPITAL_SYNC_REQUIRED'] };
                else if (time(event.capitalSync.recordedAt) > time(event.eventAt))
                  failure = { reason: 'EVENT_TIME_CONFLICT', details: [] };
                else {
                  const synchronized = reduceCapitalState({
                    state: next.capital,
                    command: {
                      ...event.capitalSync,
                      type: 'SYNC_POSITION',
                      policyVersion: CAPITAL_POLICY_VERSION,
                      identity: checked.manifest.identity,
                      basis: checked.manifest.basis,
                      position: next.position,
                    },
                  });
                  if (synchronized.status === 'REJECTED')
                    failure = {
                      reason: synchronized.reasons.includes('EVENT_CAPACITY_EXCEEDED')
                        ? 'CAPACITY_EXCEEDED'
                        : 'COMPOSITE_CONFLICT',
                      details: [...synchronized.reasons],
                    };
                  else {
                    next.capital = replayStateSchema.shape.capital.parse(synchronized.state);
                    step.capitalStatus = synchronized.status;
                    step.proposedEvents.capital = synchronized.proposedEvents.map((e) => e.id);
                  }
                }
                if (
                  !failure &&
                  next.position.status === 'CLOSED' &&
                  !next.closedSequences.some(
                    (p) => p.identity.positionId === next.position.identity.positionId,
                  )
                )
                  next.closedSequences.push(next.position);
              } else if (event.capitalSync)
                failure = {
                  reason: 'UNSUPPORTED_COMMAND',
                  details: ['OBSERVATION_CAPITAL_SYNC_NOT_ALLOWED'],
                };
            }
          }
        } else if (event.type === 'CAPITAL_COMMAND') {
          if (event.command.type === 'SYNC_POSITION') return finish(index, 'UNSUPPORTED_COMMAND');
          if (time(event.command.recordedAt) > time(event.eventAt))
            return finish(index, 'EVENT_TIME_CONFLICT');
          const transition = reduceCapitalState({ state: next.capital, command: event.command });
          if (transition.status === 'REJECTED')
            failure = {
              reason: transition.reasons.includes('EVENT_CAPACITY_EXCEEDED')
                ? 'CAPACITY_EXCEEDED'
                : 'CAPITAL_REJECTED',
              details: [...transition.reasons],
            };
          else {
            next.capital = replayStateSchema.shape.capital.parse(transition.state);
            step.capitalStatus = transition.status;
            step.proposedEvents.capital = transition.proposedEvents.map((e) => e.id);
          }
        } else {
          if (
            next.position.status !== 'CLOSED' ||
            next.capital.phase !== 'NEXT_SEQUENCE_AVAILABLE' ||
            next.closedSequences.some(
              (p) => p.identity.positionId === event.input.identity.positionId,
            ) ||
            !same(event.input.basis, checked.manifest.basis) ||
            !same(
              { ...event.input.identity, positionId: next.position.identity.positionId },
              next.position.identity,
            )
          )
            return finish(index, 'NEW_SEQUENCE_BLOCKED');
          next.position = replayStateSchema.shape.position.parse(createPositionState(event.input));
        }
      }
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message.includes('capacity exceeded') || error.message === 'ARITHMETIC_LIMIT')
      )
        return finish(index, 'CAPACITY_EXCEEDED');
      throw error;
    }
    if (failure) return finish(index, failure.reason, failure.details);
    step.positionRevision = next.position.revision;
    step.capitalRevision = next.capital.revision;
    if (
      bytes({ state: next, steps: [...steps, step], events: checked.events }) >
      REPLAY_LIMITS.resultCharacters - 32768
    )
      return finish(index, 'CAPACITY_EXCEEDED');
    state = next;
    steps.push(step);
    processed.push(event);
    receipts.set(event.id, event);
    if (!prior) {
      ordinal = event.ordinal;
      at = time(event.eventAt);
    }
  }
  return finish(null);
}
