import {
  DARVAS_EVENT_LIMIT,
  createTriggerInputSchema,
  breakoutObservationInputSchema,
  breakoutObservationSchema,
  reduceTriggerInputSchema,
  triggerTransitionSchema,
  triggerStateSchema,
  sameIndicatorLineage,
  freezeAnalysis,
} from '@darvas/contracts';
import type {
  DarvasCandidateResult,
  TriggerIdentity,
  TriggerState,
  TriggerEvent,
  TriggerReason,
  TriggerTransition,
  TriggerEligibility,
  TriggerObservationEvidence,
  BreakoutObservation,
  FrozenAnalysis,
} from '@darvas/contracts';
import { compare, decimalRational } from '../math/exact.js';
import {
  buildCompletedWeeklyBars,
  calculateWeeklyCandidate,
  evaluateIgnorableRange,
  tradingWeekForSession,
} from './index.js';

const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const instant = (value: string) => Date.parse(value);
const closeAt = (date: string, close: string) => instant(`${date}T${close}:00+05:30`);
function candidateId(identity: TriggerIdentity, week: string) {
  return JSON.stringify([
    identity.policyVersion,
    identity.ownerId,
    identity.portfolioId,
    identity.stateId,
    identity.stockId,
    week,
  ]);
}
const eventId = (id: string, kind: TriggerEvent['kind']) => JSON.stringify([id, kind]);
function sameCandidate(a: DarvasCandidateResult, b: DarvasCandidateResult) {
  return (
    equal(a.source, b.source) &&
    equal(a.evaluationWeek, b.evaluationWeek) &&
    a.candidatePrice === b.candidatePrice &&
    sameIndicatorLineage(a.context, b.context)
  );
}
function finish(
  state: TriggerState | null,
  outcome: TriggerTransition['outcome'],
  reasons: readonly TriggerReason[] = [],
  events: TriggerEvent[] = [],
): FrozenAnalysis<TriggerTransition> {
  const accepted = events.find((event) => event.kind === 'ACCEPTED');
  // Parse first, then freeze the new DTO, never the caller's input graph.
  return freezeAnalysis(
    triggerTransitionSchema.parse({
      state,
      outcome,
      reasons: [...new Set(reasons)],
      proposedEvents: events,
      eligibilityReasons: state?.eligibilityReasons ?? [],
      referenceTransition: accepted
        ? { eventId: accepted.id, before: accepted.referenceBefore, after: accepted.referenceAfter }
        : null,
      actionable: false,
    }),
  );
}
/** Checks persisted pure-state consistency, not authentication or cryptographic integrity. */
function validateState(state: TriggerState) {
  const seen = new Set<string>();
  let reference = state.events[0]!.referenceBefore;
  let week = '';
  let phase: TriggerEvent['kind'] | null = null;
  let lastTime = -Infinity;
  for (const event of state.events) {
    const id = candidateId(state.identity, event.weekStart);
    if (
      seen.has(event.id) ||
      event.id !== eventId(id, event.kind) ||
      event.candidateId !== id ||
      event.context.stock.stockId !== state.identity.stockId ||
      !equal(reference, event.referenceBefore) ||
      instant(event.decidedAt) < lastTime ||
      instant(event.candidateKnownAt) > instant(event.decidedAt) ||
      (event.observedAt !== null && instant(event.observedAt) > instant(event.decidedAt)) ||
      tradingWeekForSession(event.sessionDate).start !== event.weekStart
    )
      throw new Error('Inconsistent trigger event history.');
    seen.add(event.id);
    if (week !== event.weekStart) {
      if (
        week > event.weekStart ||
        (phase !== null && !['IGNORED', 'ACCEPTED', 'BLOCKED_BY_GATE', 'EXPIRED'].includes(phase))
      )
        throw new Error('Nonterminal or out-of-order trigger history.');
      week = event.weekStart;
      phase = null;
    }
    const permitted: string[] =
      phase === null
        ? ['CREATED']
        : phase === 'CREATED'
          ? ['WATCHING', 'IGNORED']
          : phase === 'WATCHING'
            ? ['TOUCHED', 'EXPIRED']
            : phase === 'TOUCHED'
              ? ['ACCEPTED', 'BLOCKED_BY_GATE']
              : [];
    if (!permitted.includes(event.kind)) throw new Error('Invalid trigger event transition.');
    if (event.kind === 'ACCEPTED') {
      if (
        !equal(event.referenceAfter, {
          state: 'KNOWN',
          price: event.candidatePrice,
          acceptedSession: event.sessionDate,
          context: event.context,
        }) ||
        !event.gate ||
        !event.observation ||
        gateReasons(
          event.gate,
          { candidate: { context: event.context }, candidateKnownAt: event.candidateKnownAt },
          event.sessionDate,
          event.observation,
          event.decidedAt,
        ).length
      )
        throw new Error('Invalid accepted reference.');
    } else if (!equal(event.referenceAfter, reference))
      throw new Error('Unexpected reference mutation.');
    reference = event.referenceAfter;
    phase = event.kind;
    lastTime = instant(event.decidedAt);
  }
  if (
    phase !== state.phase ||
    week !== state.candidate.evaluationWeek.start ||
    state.candidateId !== candidateId(state.identity, week) ||
    !equal(reference, state.reference) ||
    state.candidate.context.stock.stockId !== state.identity.stockId ||
    state.candidate.availability !== 'AVAILABLE' ||
    !state.candidate.candidatePrice ||
    instant(state.lastDecisionAt) < lastTime ||
    state.events
      .filter((event) => event.candidateId === state.candidateId)
      .some(
        (event) =>
          event.candidatePrice !== state.candidate.candidatePrice ||
          !sameIndicatorLineage(event.context, state.candidate.context),
      )
  )
    throw new Error('Inconsistent trigger state.');
  const creation = state.events.find((event) => event.candidateId === state.candidateId)!;
  const band = evaluateIgnorableRange({
    evaluationSession: state.candidate.evaluationSession,
    context: state.candidate.context,
    candidatePrice: state.candidate.candidatePrice,
    reference: creation.referenceBefore,
  });
  if (
    band.availability !== 'AVAILABLE' ||
    (band.outcome === 'IGNORED') !== (state.phase === 'IGNORED') ||
    creation.candidateKnownAt !== state.candidateKnownAt
  )
    throw new Error('Inconsistent candidate reference.');
  for (let i = 0; i < state.observations.length; i++) {
    const row = state.observations[i]!;
    if (
      row.sessionDate < week ||
      row.sessionDate > state.candidate.evaluationWeek.end ||
      (i > 0 && state.observations[i - 1]!.sessionDate >= row.sessionDate)
    )
      throw new Error('Inconsistent observation history.');
  }
}
function eventFor(
  state: TriggerState,
  kind: TriggerEvent['kind'],
  sessionDate: string,
  decidedAt: string,
  observedAt: string | null = null,
): TriggerEvent {
  return {
    id: eventId(state.candidateId, kind),
    candidateId: state.candidateId,
    kind,
    weekStart: state.candidate.evaluationWeek.start,
    candidatePrice: state.candidate.candidatePrice!,
    context: state.candidate.context,
    sessionDate,
    observedAt,
    decidedAt,
    candidateKnownAt: state.candidateKnownAt,
    observation: null,
    gate: null,
    referenceBefore: state.reference,
    referenceAfter: state.reference,
    reasons: state.reasons,
    eligibilityReasons: state.eligibilityReasons,
  };
}

/** Read-only structural/history validation; never proof of ownership or source authority. */
export function validateTriggerState(input: unknown): FrozenAnalysis<TriggerState> {
  const state = triggerStateSchema.parse(input);
  validateState(state);
  return freezeAnalysis(state);
}
/** Start one weekly candidate. Prior terminal state is required to carry an existing stream. */
export function createTriggerState(input: unknown): FrozenAnalysis<TriggerTransition> {
  const checked = createTriggerInputSchema.parse(input);
  const { identity, candidate, reference, previous, decisionAt, candidateKnownAt } = checked;
  if (previous) validateState(previous);
  if (
    identity.stockId !== candidate.context.stock.stockId ||
    (previous && !equal(identity, previous.identity))
  )
    return finish(previous, 'UNAVAILABLE', ['IDENTITY_MISMATCH']);
  if (previous && previous.candidateId === candidateId(identity, candidate.evaluationWeek.start)) {
    if (
      sameCandidate(previous.candidate, candidate) &&
      previous.candidateKnownAt === candidateKnownAt &&
      (equal(reference, previous.reference) ||
        equal(
          reference,
          previous.events.find((e) => e.candidateId === previous.candidateId)!.referenceBefore,
        ))
    )
      return finish(previous, 'DUPLICATE', previous.reasons);
    return finish(previous, 'UNAVAILABLE', ['CANDIDATE_CONFLICT']);
  }
  if (
    previous &&
    (!equal(reference, previous.reference) ||
      candidate.evaluationWeek.start < previous.candidate.evaluationWeek.start)
  )
    return finish(previous, 'UNAVAILABLE', ['CANDIDATE_CONFLICT']);
  if (previous?.phase === 'WATCHING')
    return finish(previous, 'UNAVAILABLE', ['PRIOR_WEEK_NOT_TERMINAL']);
  if (
    instant(candidateKnownAt) > instant(decisionAt) ||
    (previous && instant(previous.lastDecisionAt) > instant(decisionAt))
  )
    return finish(previous, 'UNAVAILABLE', ['DECISION_ORDER_INVALID']);
  if (candidate.availability !== 'AVAILABLE' || candidate.candidatePrice === null)
    return finish(previous, 'UNAVAILABLE', candidate.reasons);
  const sourceClose = Math.max(
    ...candidate.source.verifiedSessions!.map((day) =>
      closeAt(day.sessionDate, day.closeTimeLocal!),
    ),
  );
  if (instant(candidateKnownAt) < sourceClose)
    return finish(previous, 'UNAVAILABLE', ['CANDIDATE_TIMING_UNVERIFIED']);
  const band = evaluateIgnorableRange({
    evaluationSession: candidate.evaluationSession,
    context: candidate.context,
    candidatePrice: candidate.candidatePrice,
    reference,
  });
  if (band.availability !== 'AVAILABLE') return finish(previous, 'UNAVAILABLE', band.reasons);
  if ((previous?.events.length ?? 0) + 2 > DARVAS_EVENT_LIMIT)
    return finish(previous, 'UNAVAILABLE', ['EVENT_CAPACITY_EXCEEDED']);
  const state: TriggerState = {
    identity,
    candidateId: candidateId(identity, candidate.evaluationWeek.start),
    candidate,
    candidateKnownAt,
    phase: band.outcome === 'IGNORED' ? 'IGNORED' : 'WATCHING',
    reference,
    events: previous?.events ?? [],
    observations: [],
    gate: null,
    reasons: [],
    eligibilityReasons: [],
    lastDecisionAt: decisionAt,
  };
  const events = [
    eventFor(state, 'CREATED', candidate.evaluationSession, decisionAt),
    eventFor(
      state,
      state.phase === 'IGNORED' ? 'IGNORED' : 'WATCHING',
      candidate.evaluationSession,
      decisionAt,
    ),
  ];
  state.events.push(...events);
  return finish(state, state.phase === 'IGNORED' ? 'IGNORED' : 'CREATED', [], events);
}

/** Verify an entire completed active-week prefix before recognizing its first touch. */
export function observeBreakout(input: unknown): FrozenAnalysis<BreakoutObservation> {
  const { candidate, market, evidence, decisionAt } = breakoutObservationInputSchema.parse(input);
  const failures: TriggerReason[] = [];
  const computed = calculateWeeklyCandidate(market);
  if (!sameCandidate(candidate, computed) || candidate.availability !== 'AVAILABLE')
    failures.push('CANDIDATE_CONFLICT');
  const bar = buildCompletedWeeklyBars({ ...market, weekStarts: [candidate.evaluationWeek.start] })
    .bars[0]!;
  failures.push(...bar.reasons.filter((reason) => reason !== 'WEEK_NOT_COMPLETE'));
  const day = bar.verifiedSessions?.find((day) => day.sessionDate === market.evaluationSession);
  if (
    !evidence.verified ||
    !day ||
    instant(evidence.completedAt) < closeAt(day.sessionDate, day.closeTimeLocal!) ||
    instant(evidence.availableAt) < instant(evidence.completedAt) ||
    instant(decisionAt) < instant(evidence.availableAt)
  )
    failures.push('OBSERVATION_UNVERIFIED');
  const high =
    bar.supportingHighs.find((row) => row.sessionDate === market.evaluationSession)?.high ?? null;
  const firstTouch =
    candidate.candidatePrice === null
      ? null
      : (bar.supportingHighs.find(
          (row) =>
            compare(decimalRational(row.high), decimalRational(candidate.candidatePrice!)) >= 0,
        )?.sessionDate ?? null);
  return freezeAnalysis(
    breakoutObservationSchema.parse({
      availability: failures.length ? 'UNAVAILABLE' : 'AVAILABLE',
      sessionDate: market.evaluationSession,
      high: failures.length ? null : high,
      touched: failures.length ? null : firstTouch !== null,
      firstTouchSession: failures.length ? null : firstTouch,
      reasons: [...new Set(failures)],
      actionable: false,
    }),
  );
}
function gateReasons(
  gate: TriggerEligibility,
  state: { candidate: Pick<DarvasCandidateResult, 'context'>; candidateKnownAt: string },
  session: string,
  evidence: TriggerObservationEvidence,
  decisionAt: string,
): TriggerReason[] {
  const failures: TriggerReason[] = [];
  const result = gate.result;
  if (!result) failures.push('ELIGIBILITY_MISSING');
  if (
    !gate.authorityVerified ||
    !gate.authorityEvidenceId ||
    !gate.establishedAt ||
    !gate.validUntil
  )
    failures.push('ELIGIBILITY_UNTRUSTED');
  if (result && result.status !== 'ELIGIBLE') failures.push('ELIGIBILITY_NOT_ELIGIBLE');
  if (result && result.evaluationSession !== session) failures.push('ELIGIBILITY_SESSION_MISMATCH');
  if (result && !sameIndicatorLineage(result.context, state.candidate.context))
    failures.push('ELIGIBILITY_LINEAGE_MISMATCH');
  if (gate.validUntil && instant(gate.validUntil) < instant(decisionAt))
    failures.push('ELIGIBILITY_EXPIRED');
  const touch = evidence.firstTouchAt && instant(evidence.firstTouchAt);
  if (
    !evidence.firstTouchVerified ||
    !evidence.touchEvidenceId ||
    touch === null ||
    touch === '' ||
    !gate.establishedAt ||
    instant(gate.establishedAt) < instant(evidence.completedAt) ||
    instant(gate.establishedAt) > touch ||
    instant(state.candidateKnownAt) > touch ||
    touch < instant(`${session}T00:00:00+05:30`) ||
    touch > instant(evidence.completedAt) ||
    instant(gate.establishedAt) > instant(decisionAt)
  )
    failures.push('CAUSALITY_UNESTABLISHED');
  return failures;
}

/** One deterministic transition; no ownership authentication, execution, persistence or replay loop. */
export function reduceTriggerState(input: unknown): FrozenAnalysis<TriggerTransition> {
  const { identity, state, command } = reduceTriggerInputSchema.parse(input);
  validateState(state);
  if (!equal(identity, state.identity)) return finish(state, 'UNAVAILABLE', ['IDENTITY_MISMATCH']);
  if (!sameCandidate(command.candidate, state.candidate))
    return finish(state, 'UNAVAILABLE', ['CANDIDATE_CONFLICT']);
  if (state.phase !== 'WATCHING') return finish(state, 'TERMINAL', state.reasons);
  const date = command.market.evaluationSession;
  const prior = state.observations.find((row) => row.sessionDate === date);
  if (
    prior &&
    equal(prior.evidence, command.evidence) &&
    prior.high === command.market.observations.find((row) => row.sessionDate === date)?.high &&
    command.type === 'OBSERVE'
  )
    return finish(state, 'DUPLICATE', state.reasons);
  if (instant(command.decisionAt) < instant(state.lastDecisionAt))
    return finish(state, 'UNAVAILABLE', ['DECISION_ORDER_INVALID']);
  const observation = observeBreakout({
    candidate: command.candidate,
    market: command.market,
    evidence: command.evidence,
    decisionAt: command.decisionAt,
  });
  if (observation.availability !== 'AVAILABLE')
    return finish(state, 'UNAVAILABLE', observation.reasons);
  if (prior && (prior.high !== observation.high || !equal(prior.evidence, command.evidence)))
    return finish(state, 'UNAVAILABLE', ['OBSERVATION_CONFLICT']);
  if (state.observations.some((row) => row.sessionDate > date))
    return finish(state, 'UNAVAILABLE', ['OBSERVATION_OUT_OF_ORDER']);
  if (
    state.observations.some(
      (row) =>
        row.high !==
        command.market.observations.find((value) => value.sessionDate === row.sessionDate)?.high,
    )
  )
    return finish(state, 'UNAVAILABLE', ['OBSERVATION_CONFLICT']);
  if (observation.firstTouchSession && observation.firstTouchSession !== date)
    return finish(state, 'UNAVAILABLE', ['PRIOR_TOUCH_UNPROCESSED']);
  if (state.events.length + 2 > DARVAS_EVENT_LIMIT)
    return finish(state, 'UNAVAILABLE', ['EVENT_CAPACITY_EXCEEDED']);
  if (command.type === 'EXPIRE') {
    const bar = buildCompletedWeeklyBars({
      ...command.market,
      weekStarts: [state.candidate.evaluationWeek.start],
    }).bars[0]!;
    if (bar.completion !== 'COMPLETE' || observation.touched)
      return finish(state, 'UNAVAILABLE', ['WEEK_STILL_ACTIVE']);
    state.phase = 'EXPIRED';
    state.lastDecisionAt = command.decisionAt;
    if (!prior)
      state.observations.push({
        sessionDate: date,
        high: observation.high!,
        evidence: command.evidence,
      });
    const event = eventFor(
      state,
      'EXPIRED',
      date,
      command.decisionAt,
      command.evidence.availableAt,
    );
    event.observation = command.evidence;
    state.events.push(event);
    return finish(state, 'EXPIRED', [], [event]);
  }
  if (!prior)
    state.observations.push({
      sessionDate: date,
      high: observation.high!,
      evidence: command.evidence,
    });
  state.lastDecisionAt = command.decisionAt;
  if (!observation.touched) return finish(state, 'WATCHING');
  const touched = eventFor(
    state,
    'TOUCHED',
    date,
    command.decisionAt,
    command.evidence.availableAt,
  );
  touched.observation = command.evidence;
  state.gate = command.gate;
  state.reasons = gateReasons(command.gate, state, date, command.evidence, command.decisionAt);
  const day = command.market.calendar.days.find((day) => day.sessionDate === date)!;
  if (
    command.evidence.firstTouchAt &&
    instant(command.evidence.firstTouchAt) > closeAt(date, day.closeTimeLocal!)
  )
    state.reasons.push('CAUSALITY_UNESTABLISHED');
  state.reasons = [...new Set(state.reasons)];
  state.eligibilityReasons = command.gate.result?.reasons ?? [];
  state.phase = state.reasons.length ? 'BLOCKED_BY_GATE' : 'ACCEPTED';
  const resolved = eventFor(
    state,
    state.phase,
    date,
    command.decisionAt,
    command.evidence.availableAt,
  );
  resolved.observation = command.evidence;
  resolved.gate = command.gate;
  if (state.phase === 'ACCEPTED') {
    state.reference = {
      state: 'KNOWN',
      price: state.candidate.candidatePrice!,
      acceptedSession: date,
      context: state.candidate.context,
    };
    resolved.referenceAfter = state.reference;
  }
  state.events.push(touched, resolved);
  return finish(state, state.phase, state.reasons, [touched, resolved]);
}
