import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { darvas, dma } from '@darvas/strategy-core';
import { triggerStateSchema } from '@darvas/contracts';
import type {
  DarvasMarketInput,
  TriggerEligibility,
  TriggerObservationEvidence,
} from '@darvas/contracts';
import {
  triggerMarket,
  triggerCreation,
  triggerCommand,
  triggerGate,
  triggerEvidence,
  syntheticTriggerIdentity,
} from '../../tests/trigger-fixtures.js';
import { addSyntheticSpecialSession, closeSyntheticSession } from '../../tests/darvas-fixtures.js';

function watching(market = triggerMarket()) {
  return triggerStateSchema.parse(darvas.createTriggerState(triggerCreation(market)).state);
}
function reduce(
  market = triggerMarket(),
  gate = triggerGate(market),
  evidence = triggerEvidence(market.evaluationSession),
) {
  const state = watching(market);
  return darvas.reduceTriggerState({
    identity: syntheticTriggerIdentity,
    state,
    command: { ...triggerCommand(market, gate), evidence },
  });
}
function activeHigh(market: DarvasMarketInput, high: string) {
  market.observations
    .filter((row) => row.sessionDate >= '2026-11-23')
    .forEach((row) => {
      row.high = high;
    });
}
function observe(market: DarvasMarketInput, evidence = triggerEvidence(market.evaluationSession)) {
  const { gate: _gate, type: _type, ...input } = triggerCommand(market);
  void _gate;
  void _type;
  return darvas.observeBreakout({ ...input, evidence });
}

describe('synthetic first-touch lifecycle, never trades', () => {
  it('creates one watching candidate from a complete previous week', () => {
    const result = darvas.createTriggerState(triggerCreation());
    expect(result.outcome).toBe('CREATED');
    expect(result.state?.candidate.candidatePrice).toBe('110');
    expect(result.state?.reference).toEqual({ state: 'UNINITIALIZED' });
    expect(result.proposedEvents.map((event) => event.kind)).toEqual(['CREATED', 'WATCHING']);
    expect(result.referenceTransition).toBeNull();
  });
  it('accepts the candidate, not daily HIGH or CMP, without any purchase', () => {
    const result = reduce();
    expect(result.outcome).toBe('ACCEPTED');
    expect(result.state?.gate?.result).toMatchObject({
      status: 'ELIGIBLE',
      dma: { classification: 'BULL' },
      car: { classification: 'BUY_AVERAGE_OUT' },
    });
    expect(result.state?.observations[0]?.high).toBe('115');
    expect(result.state?.reference).toMatchObject({
      state: 'KNOWN',
      price: '110',
      acceptedSession: '2026-11-23',
    });
    expect(result.proposedEvents.map((event) => event.kind)).toEqual(['TOUCHED', 'ACCEPTED']);
    expect(result.referenceTransition?.after).toEqual(result.state?.reference);
    expect(result.proposedEvents[1]?.observation?.firstTouchAt).toBe('2026-11-23T10:00:00Z');
    expect(result.proposedEvents[1]?.observedAt).toBe('2026-11-23T10:01:00Z');
    expect(result.proposedEvents[1]?.decidedAt).toBe('2026-11-23T10:02:00Z');
    expect(result.actionable).toBe(false);
    expect(Object.keys(result.state!)).not.toContain('position');
  });
  it.each([
    ['110', true],
    ['109.9999999999999999999999999999999', false],
    ['110.0000000000000000000000000000001', true],
  ])('compares daily HIGH %s exactly', (high, touched) => {
    const market = triggerMarket();
    activeHigh(market, high as string);
    expect(observe(market).touched).toBe(touched);
    expect(reduce(market).outcome).toBe(touched ? 'ACCEPTED' : 'WATCHING');
  });
  it('leaves an untouched candidate and reference unchanged', () => {
    const market = triggerMarket();
    activeHigh(market, '109');
    const result = reduce(market);
    expect(result.proposedEvents).toEqual([]);
    expect(result.state?.reference).toEqual({ state: 'UNINITIALIZED' });
    expect(result.state?.phase).toBe('WATCHING');
  });
  it.each([
    ['97.25', 'IGNORED'],
    ['102.75', 'IGNORED'],
    ['97.24999999999999999999999999999999', 'CREATED'],
    ['102.7500000000000000000000000000001', 'CREATED'],
  ])('uses the inclusive last-trigger band for candidate %s', (high, expected) => {
    const market = triggerMarket();
    market.observations
      .filter((row) => row.sessionDate >= '2026-11-16' && row.sessionDate <= '2026-11-20')
      .forEach((row) => {
        row.high = high;
      });
    const input = triggerCreation(market);
    const result = darvas.createTriggerState({
      ...input,
      reference: {
        state: 'KNOWN',
        price: '100',
        acceptedSession: '2026-11-13',
        context: market.context,
      },
    });
    expect(result.outcome).toBe(expected);
    expect(result.state?.reference).toMatchObject({ price: '100' });
    expect(result.referenceTransition).toBeNull();
  });
  it('never treats an UNKNOWN historical reference as first use', () => {
    const result = darvas.createTriggerState({
      ...triggerCreation(),
      reference: { state: 'UNKNOWN' },
    });
    expect(result.state).toBeNull();
    expect(result.reasons).toEqual(['REFERENCE_HISTORY_UNKNOWN']);
  });
  it('rejects an omitted reference instead of defaulting initialization', () => {
    const input: Record<string, unknown> = triggerCreation();
    delete input.reference;
    expect(() => darvas.createTriggerState(input)).toThrow();
  });
  it.each(['stateId', 'portfolioId', 'ownerId', 'stockId'] as const)(
    'rejects a changed %s identity',
    (key) => {
      const identity = { ...syntheticTriggerIdentity, [key]: 'f'.repeat(24) };
      expect(
        darvas.reduceTriggerState({ identity, state: watching(), command: triggerCommand() })
          .reasons,
      ).toEqual(['IDENTITY_MISMATCH']);
    },
  );
  it('refuses an incompatible accepted reference', () => {
    const market = triggerMarket();
    const result = darvas.createTriggerState({
      ...triggerCreation(market),
      reference: {
        state: 'KNOWN',
        price: '100',
        acceptedSession: '2026-11-13',
        context: { ...market.context, adjustmentVersion: 'other' },
      },
    });
    expect(result.reasons).toContain('REFERENCE_LINEAGE_INCOMPATIBLE');
    expect(result.state).toBeNull();
  });
  it('requires candidate availability after its actual last source-session close', () => {
    expect(
      darvas.createTriggerState({ ...triggerCreation(), candidateKnownAt: '2026-11-20T09:59:59Z' })
        .reasons,
    ).toEqual(['CANDIDATE_TIMING_UNVERIFIED']);
  });
  it('rejects candidate availability after the decision', () => {
    expect(
      darvas.createTriggerState({ ...triggerCreation(), candidateKnownAt: '2026-11-24T10:00:00Z' })
        .reasons,
    ).toEqual(['DECISION_ORDER_INVALID']);
  });
  it('withholds an incomplete previous-week candidate', () => {
    const market = triggerMarket();
    market.observations = market.observations.filter((row) => row.sessionDate !== '2026-11-20');
    expect(darvas.createTriggerState(triggerCreation(market)).reasons).toContain(
      'MISSING_EXPECTED_HIGH',
    );
  });
  it('idempotently repeats candidate creation before and after acceptance', () => {
    const input = triggerCreation();
    for (const previous of [watching(), reduce().state]) {
      const result = darvas.createTriggerState({ ...input, previous });
      expect(result.outcome).toBe('DUPLICATE');
      expect(result.proposedEvents).toEqual([]);
      expect(result.state).toEqual(previous);
    }
  });
  it('does not replace a same-week candidate after a source correction', () => {
    const market = triggerMarket();
    market.observations.find((row) => row.sessionDate === '2026-11-20')!.high = '112';
    expect(
      darvas.createTriggerState({ ...triggerCreation(market), previous: watching() }).reasons,
    ).toEqual(['CANDIDATE_CONFLICT']);
  });
  it('never accepts repeated touches twice', () => {
    const accepted = reduce();
    const result = darvas.reduceTriggerState({
      identity: syntheticTriggerIdentity,
      state: accepted.state,
      command: triggerCommand(),
    });
    expect(result.outcome).toBe('TERMINAL');
    expect(result.proposedEvents).toEqual([]);
    expect(result.referenceTransition).toBeNull();
    expect(result.state).toEqual(accepted.state);
    expect(result.state?.events.filter((event) => event.kind === 'ACCEPTED')).toHaveLength(1);
  });
  it('deduplicates an untouched observation', () => {
    const market = triggerMarket();
    activeHigh(market, '109');
    const prior = reduce(market);
    expect(
      darvas.reduceTriggerState({
        identity: syntheticTriggerIdentity,
        state: prior.state,
        command: triggerCommand(market),
      }).outcome,
    ).toBe('DUPLICATE');
  });
  it('rejects inconsistent supplied event history', () => {
    const state = watching();
    state.events[0]!.id = 'forged';
    expect(() =>
      darvas.reduceTriggerState({
        identity: syntheticTriggerIdentity,
        state,
        command: triggerCommand(),
      }),
    ).toThrow('Inconsistent trigger event history');
  });
  it('rejects duplicated accepted events in supplied state', () => {
    const state = triggerStateSchema.parse(reduce().state);
    state.events.push(state.events.at(-1)!);
    expect(() =>
      darvas.reduceTriggerState({
        identity: syntheticTriggerIdentity,
        state,
        command: triggerCommand(),
      }),
    ).toThrow();
  });
  it('preserves blocked reasons despite a later same-week gate improvement', () => {
    const market = triggerMarket();
    const blocked = reduce(
      market,
      triggerGate(market, (input) => {
        input.readiness.quality.freshness = 'STALE';
        input.readiness.quality.latestSession = '2026-11-20';
      }),
    );
    expect(blocked.outcome).toBe('BLOCKED_BY_GATE');
    expect(blocked.eligibilityReasons).toContain('STALE_MARKET_DATA');
    const result = darvas.reduceTriggerState({
      identity: syntheticTriggerIdentity,
      state: blocked.state,
      command: triggerCommand(triggerMarket('2026-11-24')),
    });
    expect(result.outcome).toBe('TERMINAL');
    expect(result.state).toEqual(blocked.state);
    expect(result.eligibilityReasons).toEqual(blocked.eligibilityReasons);
  });
  it.each(['STALE', 'UNKNOWN'] as const)('blocks %s freshness', (freshness) => {
    const market = triggerMarket();
    expect(
      reduce(
        market,
        triggerGate(market, (input) => {
          input.readiness.quality.freshness = freshness;
          if (freshness === 'STALE') input.readiness.quality.latestSession = '2026-11-20';
        }),
      ).outcome,
    ).toBe('BLOCKED_BY_GATE');
  });
  it('blocks a genuine calculated negative gate', () => {
    const market = triggerMarket();
    const gate = triggerGate(market, (input) => {
      input.dma = dma.calculateDma({
        evaluationSession: market.evaluationSession,
        context: input.dma!.context,
        calendar: market.calendar,
        observations: market.observations
          .filter((row) => row.sessionDate <= market.evaluationSession)
          .map((row) => ({
            stockId: row.stockId,
            datasetRevision: row.datasetRevision,
            sessionDate: row.sessionDate,
            close: '100',
            priceBasis: row.priceBasis,
            adjustmentVersion: row.adjustmentVersion,
          })),
      });
    });
    expect(gate.result?.status).toBe('NOT_ELIGIBLE');
    expect(reduce(market, gate).eligibilityReasons).toContain('DMA_NOT_BULL');
  });
  it('blocks insufficient data and preserves its reason', () => {
    const market = triggerMarket(),
      gate = triggerGate(market, (input) => {
        input.dma = null;
      });
    expect(gate.result?.status).toBe('INSUFFICIENT_DATA');
    expect(reduce(market, gate).eligibilityReasons).toContain('DMA_RESULT_MISSING');
  });
  it('blocks deferred processing rather than treating publication as READY', () => {
    const market = triggerMarket(),
      gate = triggerGate(market, (input) => {
        input.readiness.publication.derivedStatus = 'DEFERRED';
      });
    expect(gate.result?.status).toBe('UNAVAILABLE');
    expect(reduce(market, gate).eligibilityReasons).toContain('DERIVED_PROCESSING_DEFERRED');
  });
  it.each([
    [
      'missing result',
      (gate: TriggerEligibility) => {
        gate.result = null;
      },
      'ELIGIBILITY_MISSING',
    ],
    [
      'untrusted authority',
      (gate: TriggerEligibility) => {
        gate.authorityVerified = false;
      },
      'ELIGIBILITY_UNTRUSTED',
    ],
    [
      'missing evidence',
      (gate: TriggerEligibility) => {
        gate.authorityEvidenceId = null;
      },
      'ELIGIBILITY_UNTRUSTED',
    ],
    [
      'expired assessment',
      (gate: TriggerEligibility) => {
        gate.validUntil = '2026-11-23T10:01:59Z';
      },
      'ELIGIBILITY_EXPIRED',
    ],
    [
      'unknown timing',
      (gate: TriggerEligibility) => {
        gate.establishedAt = null;
      },
      'CAUSALITY_UNESTABLISHED',
    ],
    [
      'post-touch assessment',
      (gate: TriggerEligibility) => {
        gate.establishedAt = '2026-11-23T10:00:01Z';
      },
      'CAUSALITY_UNESTABLISHED',
    ],
    [
      'pre-completion assessment',
      (gate: TriggerEligibility) => {
        gate.establishedAt = '2026-11-23T09:59:59Z';
      },
      'CAUSALITY_UNESTABLISHED',
    ],
  ] as const)('blocks %s', (_label, change, expected) => {
    const gate = triggerGate();
    change(gate);
    const result = reduce(triggerMarket(), gate);
    expect(result.outcome).toBe('BLOCKED_BY_GATE');
    expect(result.reasons).toContain(expected);
    expect(result.state?.reference).toEqual({ state: 'UNINITIALIZED' });
  });
  it.each([
    [
      'unknown touch time',
      (e: TriggerObservationEvidence) => {
        e.firstTouchAt = null;
      },
    ],
    [
      'unverified touch time',
      (e: TriggerObservationEvidence) => {
        e.firstTouchVerified = false;
      },
    ],
    [
      'missing touch evidence',
      (e: TriggerObservationEvidence) => {
        e.touchEvidenceId = null;
      },
    ],
    [
      'intraday touch preceding EOD eligibility',
      (e: TriggerObservationEvidence) => {
        e.firstTouchAt = '2026-11-23T09:00:00Z';
      },
    ],
    [
      'touch outside its session',
      (e: TriggerObservationEvidence) => {
        e.firstTouchAt = '2026-11-22T10:00:00Z';
      },
    ],
  ] as const)('fails closed for %s', (_label, change) => {
    const evidence = triggerEvidence();
    change(evidence);
    expect(reduce(triggerMarket(), triggerGate(), evidence).reasons).toContain(
      'CAUSALITY_UNESTABLISHED',
    );
  });
  it('does not backdate a late-known candidate to an earlier touch', () => {
    const state = darvas.createTriggerState({
      ...triggerCreation(),
      candidateKnownAt: '2026-11-23T10:00:01Z',
    }).state;
    expect(
      darvas.reduceTriggerState({
        identity: syntheticTriggerIdentity,
        state,
        command: triggerCommand(),
      }).reasons,
    ).toContain('CAUSALITY_UNESTABLISHED');
  });
  it.each([
    'stock',
    'datasetRevision',
    'contentHash',
    'calendarVersion',
    'referenceVersion',
    'adjustmentVersion',
  ] as const)('blocks mismatched eligibility %s', (key) => {
    const other = triggerMarket();
    if (key === 'stock') {
      other.context.stock.stockId = 'c'.repeat(24);
      other.observations.forEach((row) => {
        row.stockId = other.context.stock.stockId;
      });
    } else if (key === 'datasetRevision') {
      other.context.datasetRevision = 8;
      other.observations.forEach((row) => {
        row.datasetRevision = 8;
      });
    } else if (key === 'contentHash') other.context.contentHash = 'c'.repeat(64);
    else if (key === 'adjustmentVersion') {
      other.context.adjustmentVersion = 'other';
      other.observations.forEach((row) => {
        row.adjustmentVersion = 'other';
      });
    } else if (key === 'calendarVersion') {
      other.context.calendarVersion = 'other';
      other.calendar.days.forEach((day) => {
        day.calendarVersion = 'other';
      });
    } else other.context.referenceVersion = 'other';
    expect(reduce(triggerMarket(), triggerGate(other)).reasons).toContain(
      'ELIGIBILITY_LINEAGE_MISMATCH',
    );
  });
  it('blocks a gate from a different completed evaluation session', () => {
    expect(reduce(triggerMarket(), triggerGate(triggerMarket('2026-11-24'))).reasons).toContain(
      'ELIGIBILITY_SESSION_MISMATCH',
    );
  });
  it.each(['RAW', 'UNKNOWN'] as const)(
    'does not create a candidate for %s provenance',
    (priceBasis) => {
      const market = triggerMarket();
      market.context.priceBasis = priceBasis;
      market.observations.forEach((row) => {
        row.priceBasis = priceBasis;
      });
      expect(darvas.createTriggerState(triggerCreation(market)).state).toBeNull();
    },
  );
  it('refuses unavailable observation authority without consuming first touch', () => {
    const result = reduce(triggerMarket(), triggerGate(), {
      ...triggerEvidence(),
      verified: false,
    });
    expect(result.outcome).toBe('UNAVAILABLE');
    expect(result.state?.phase).toBe('WATCHING');
    expect(result.reasons).toContain('OBSERVATION_UNVERIFIED');
    expect(result.proposedEvents).toEqual([]);
  });
  it('rejects observation availability preceding completion', () => {
    expect(
      observe(triggerMarket(), { ...triggerEvidence(), availableAt: '2026-11-23T09:59:59Z' })
        .reasons,
    ).toContain('OBSERVATION_UNVERIFIED');
  });
  it('rejects completion before the actual supplied session close', () => {
    expect(
      observe(triggerMarket(), { ...triggerEvidence(), completedAt: '2026-11-23T09:59:59Z' })
        .reasons,
    ).toContain('OBSERVATION_UNVERIFIED');
  });
  it('does not use a later gate for an unprocessed prior-day first touch', () => {
    const market = triggerMarket('2026-11-24');
    expect(reduce(market).reasons).toEqual(['PRIOR_TOUCH_UNPROCESSED']);
  });
  it('rejects missing expected HIGHs before recognizing a touch', () => {
    const market = triggerMarket('2026-11-24');
    market.observations = market.observations.filter((row) => row.sessionDate !== '2026-11-23');
    expect(observe(market).reasons).toContain('MISSING_EXPECTED_HIGH');
  });
  it('rejects duplicate historical sessions', () => {
    const market = triggerMarket();
    market.observations.push({ ...market.observations.at(-10)! });
    expect(observe(market).availability).toBe('UNAVAILABLE');
  });
  it('does not use a future HIGH as a first touch', () => {
    const market = triggerMarket();
    activeHigh(market, '109');
    market.observations.find((row) => row.sessionDate === '2026-11-24')!.high = '99999';
    expect(observe(market).touched).toBe(false);
  });
  it('expires an untouched candidate on the verified final session with no reference advance', () => {
    const market = triggerMarket('2026-11-27');
    activeHigh(market, '109');
    const command = triggerCommand(market),
      { gate: _gate, ...expiration } = command;
    void _gate;
    const result = darvas.reduceTriggerState({
      identity: syntheticTriggerIdentity,
      state: watching(market),
      command: { ...expiration, type: 'EXPIRE' },
    });
    expect(result.outcome).toBe('EXPIRED');
    expect(result.proposedEvents.map((e) => e.kind)).toEqual(['EXPIRED']);
    expect(result.state?.reference).toEqual({ state: 'UNINITIALIZED' });
    expect(result.referenceTransition).toBeNull();
  });
  it('does not expire before a verified special weekend session', () => {
    const market = triggerMarket('2026-11-27');
    activeHigh(market, '109');
    addSyntheticSpecialSession(market, '2026-11-28', '109');
    const { gate: _gate, ...command } = triggerCommand(market);
    void _gate;
    expect(
      darvas.reduceTriggerState({
        identity: syntheticTriggerIdentity,
        state: watching(market),
        command: { ...command, type: 'EXPIRE' },
      }).reasons,
    ).toEqual(['WEEK_STILL_ACTIVE']);
  });
  it('uses a special Saturday close, not assumed Friday or 15:30', () => {
    const market = triggerMarket('2026-11-28');
    activeHigh(market, '109');
    addSyntheticSpecialSession(market, '2026-11-28', '110');
    const evidence = {
      ...triggerEvidence('2026-11-28'),
      completedAt: '2026-11-28T12:30:00Z',
      availableAt: '2026-11-28T12:31:00Z',
      firstTouchAt: '2026-11-28T12:30:00Z',
    };
    const gate = triggerGate(market);
    gate.establishedAt = '2026-11-28T12:30:00Z';
    gate.validUntil = '2026-11-28T13:30:00Z';
    const result = darvas.reduceTriggerState({
      identity: syntheticTriggerIdentity,
      state: watching(market),
      command: {
        ...triggerCommand(market, gate),
        evidence,
        decisionAt: '2026-11-28T12:32:00Z',
      },
    });
    expect(result.outcome).toBe('ACCEPTED');
  });
  it('expires on a Thursday when all remaining dates are verified closed', () => {
    const market = triggerMarket('2026-11-26');
    activeHigh(market, '109');
    closeSyntheticSession(market, '2026-11-27');
    const { gate: _gate, ...command } = triggerCommand(market);
    void _gate;
    expect(
      darvas.reduceTriggerState({
        identity: syntheticTriggerIdentity,
        state: watching(market),
        command: { ...command, type: 'EXPIRE' },
      }).outcome,
    ).toBe('EXPIRED');
  });
  it('does not expire a week containing an unprocessed touch', () => {
    const market = triggerMarket('2026-11-27');
    const { gate: _gate, ...command } = triggerCommand(market);
    void _gate;
    expect(
      darvas.reduceTriggerState({
        identity: syntheticTriggerIdentity,
        state: watching(market),
        command: { ...command, type: 'EXPIRE' },
      }).outcome,
    ).toBe('UNAVAILABLE');
  });
  it.each([true, false])('reconsiders next week after blocking; eligibility=%s', (allowed) => {
    const blocked = reduce(triggerMarket(), { ...triggerGate(), authorityVerified: false });
    const market = triggerMarket('2026-11-30');
    const created = darvas.createTriggerState({
      ...triggerCreation(market),
      previous: blocked.state,
      reference: blocked.state!.reference,
      candidateKnownAt: '2026-11-27T10:01:00Z',
    });
    expect(created.outcome).toBe('CREATED');
    expect(created.state?.candidate.candidatePrice).toBe('115');
    const result = darvas.reduceTriggerState({
      identity: syntheticTriggerIdentity,
      state: created.state,
      command: triggerCommand(market, { ...triggerGate(market), authorityVerified: allowed }),
    });
    expect(result.outcome).toBe(allowed ? 'ACCEPTED' : 'BLOCKED_BY_GATE');
  });
  it.each([true, false])(
    'uses the same gate for an additional-buy opportunity; eligibility=%s',
    (allowed) => {
      const accepted = reduce();
      const market = triggerMarket('2026-11-30');
      market.context.datasetRevision = 8;
      market.context.contentHash = 'c'.repeat(64);
      market.observations.forEach((row) => {
        row.datasetRevision = 8;
      });
      // A modeled full exit is external; it must not reset the last accepted reference.
      const externalPosition = { status: 'CLOSED', weightedAverageCost: '999' };
      void externalPosition;
      const created = darvas.createTriggerState({
        ...triggerCreation(market),
        previous: accepted.state,
        reference: accepted.state!.reference,
        candidateKnownAt: '2026-11-27T10:01:00Z',
      });
      expect(created.state?.reference).toEqual(accepted.state?.reference);
      const result = darvas.reduceTriggerState({
        identity: syntheticTriggerIdentity,
        state: created.state,
        command: triggerCommand(market, { ...triggerGate(market), authorityVerified: allowed }),
      });
      expect(result.outcome).toBe(allowed ? 'ACCEPTED' : 'BLOCKED_BY_GATE');
      expect(result.state?.reference).toMatchObject({ price: allowed ? '115' : '110' });
      expect(result.state?.events.filter((event) => event.kind === 'ACCEPTED')).toHaveLength(
        allowed ? 2 : 1,
      );
    },
  );
  it('requires explicit terminal closure before starting a later candidate', () => {
    const market = triggerMarket('2026-11-30');
    expect(
      darvas.createTriggerState({
        ...triggerCreation(market),
        previous: watching(),
        candidateKnownAt: '2026-11-27T10:01:00Z',
      }).reasons,
    ).toEqual(['PRIOR_WEEK_NOT_TERMINAL']);
  });
  it('detects changed previously observed HIGHs without rewriting history', () => {
    const market = triggerMarket();
    activeHigh(market, '109');
    const previous = reduce(market);
    market.evaluationSession = market.calendar.completedThroughSession = '2026-11-24';
    market.observations.find((row) => row.sessionDate === '2026-11-23')!.high = '108';
    expect(
      darvas.reduceTriggerState({
        identity: syntheticTriggerIdentity,
        state: previous.state,
        command: triggerCommand(market),
      }).reasons,
    ).toEqual(['OBSERVATION_CONFLICT']);
  });
  it('rejects backwards decisions without mutating the accepted-reference stream', () => {
    const command = triggerCommand();
    command.decisionAt = '2026-11-23T10:01:59Z';
    const result = darvas.reduceTriggerState({
      identity: syntheticTriggerIdentity,
      state: watching(),
      command,
    });
    expect(result.reasons).toEqual(['DECISION_ORDER_INVALID']);
    expect(result.proposedEvents).toEqual([]);
  });
  it('rejects nonchronological observations even when the older day has no touch', () => {
    const market = triggerMarket('2026-11-24');
    activeHigh(market, '109');
    const prior = reduce(market);
    const older = triggerMarket();
    activeHigh(older, '109');
    const command = triggerCommand(older);
    command.decisionAt = '2026-11-24T10:03:00Z';
    expect(
      darvas.reduceTriggerState({ identity: syntheticTriggerIdentity, state: prior.state, command })
        .reasons,
    ).toEqual(['OBSERVATION_OUT_OF_ORDER']);
  });
  it('fails closed at the bounded cumulative event limit without pruning history', () => {
    const market = triggerMarket(),
      input = triggerCreation(market);
    const reference = {
      state: 'KNOWN' as const,
      price: '100',
      acceptedSession: '2023-01-02',
      context: market.context,
    };
    const state = triggerStateSchema.parse(
      darvas.createTriggerState({ ...input, reference }).state,
    );
    const history = [];
    for (let week = 127; week > 0; week--) {
      const date = new Date(Date.parse('2026-11-23T00:00:00Z') - week * 7 * 86_400_000)
        .toISOString()
        .slice(0, 10);
      const id = JSON.stringify([
        syntheticTriggerIdentity.policyVersion,
        syntheticTriggerIdentity.ownerId,
        syntheticTriggerIdentity.portfolioId,
        syntheticTriggerIdentity.stateId,
        syntheticTriggerIdentity.stockId,
        date,
      ]);
      for (const kind of ['CREATED', 'IGNORED'] as const)
        history.push({
          ...state.events[0]!,
          id: JSON.stringify([id, kind]),
          candidateId: id,
          kind,
          weekStart: date,
          sessionDate: date,
          candidatePrice: '100',
          candidateKnownAt: `${date}T09:00:00Z`,
          decidedAt: `${date}T10:00:00Z`,
        });
    }
    state.events = [...history, ...state.events];
    expect(state.events).toHaveLength(256);
    const result = darvas.reduceTriggerState({
      identity: syntheticTriggerIdentity,
      state,
      command: triggerCommand(market),
    });
    expect(result.reasons).toEqual(['EVENT_CAPACITY_EXCEEDED']);
    expect(result.state?.events).toHaveLength(256);
  });
  it('is deterministic, immutable and independent of runtime clock/random/network', () => {
    const input = {
      identity: syntheticTriggerIdentity,
      state: watching(),
      command: triggerCommand(),
    };
    const before = JSON.stringify(input),
      expected = darvas.reduceTriggerState(input);
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => {
      throw Error('clock');
    });
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw Error('random');
    });
    vi.stubGlobal('fetch', () => {
      throw Error('network');
    });
    try {
      expect(darvas.reduceTriggerState(input)).toEqual(expected);
      expect(JSON.stringify(input)).toBe(before);
      expect(Object.isFrozen(input.state)).toBe(false);
      expect(Object.isFrozen(expected.state?.events)).toBe(true);
      expect(Reflect.set(expected.state!.events, '0', null)).toBe(false);
    } finally {
      clock.mockRestore();
      random.mockRestore();
      vi.unstubAllGlobals();
    }
  });
  it('runs compiled lifecycle under Node permissions denying writes, network and subprocesses', () => {
    const root = fileURLToPath(new URL('../../../../', import.meta.url));
    const output = execFileSync(
      process.execPath,
      [
        '--permission',
        `--allow-fs-read=${root}`,
        '--input-type=module',
        '-e',
        "import {readFileSync} from 'node:fs';import {darvas} from '@darvas/strategy-core';const i=JSON.parse(readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(darvas.reduceTriggerState(i).outcome));",
      ],
      {
        cwd: fileURLToPath(new URL('../../', import.meta.url)),
        input: JSON.stringify({
          identity: syntheticTriggerIdentity,
          state: watching(),
          command: triggerCommand(),
        }),
        encoding: 'utf8',
        env: {
          NODE_DISABLE_COMPILE_CACHE: '1',
          ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
        },
      },
    );
    expect(JSON.parse(output)).toBe('ACCEPTED');
  }, 10_000);
});
