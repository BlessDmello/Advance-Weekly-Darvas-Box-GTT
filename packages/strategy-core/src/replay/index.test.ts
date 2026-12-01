import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { replay, capitalAllocation, darvas, eligibility } from '@darvas/strategy-core';
import { REPLAY_LIMITS, triggerStateSchema } from '@darvas/contracts';
import type { ReplayInput, ReplayEvent } from '@darvas/contracts';
import {
  goldenReplay,
  replayFixture,
  replayScript,
  syntheticReplayGate,
} from '../../tests/replay-fixtures.js';
import {
  capacityPosition,
  purchaseCommand,
  observationCommand,
  positionCommandId,
} from '../../tests/position-fixtures.js';
import {
  initialized,
  command as capitalCommand,
  ready,
  charge,
  mutable,
} from '../../tests/capital-fixtures.js';

const run = (input: ReplayInput) => replay.runReplay(input);
function prefix(count: number) {
  const input = goldenReplay();
  input.events = input.events.slice(0, count);
  return input;
}
function findBuy(input: ReplayInput, n = 0) {
  return input.events.filter(
    (e) => e.type === 'POSITION_COMMAND' && e.command.type === 'CONFIRM_PURCHASE',
  )[n]!;
}
function add(input: ReplayInput, payload: Record<string, unknown>, eventAt: string) {
  const prior = input.events.at(-1)!;
  input.events.push({
    id: positionCommandId(7000 + input.events.length),
    ordinal: prior.ordinal + 1,
    prerequisites: [prior.id],
    eventAt,
    ...payload,
  } as ReplayEvent);
}

describe('synthetic revised-history composition, never production trading', () => {
  it('replays the independently specified golden accounting and a second complete sequence', () => {
    const result = run(goldenReplay());
    expect(result).toMatchObject({
      completion: 'COMPLETED',
      evidenceAvailability: 'AVAILABLE',
      accountingCompletion: 'COMPLETE',
      pointInTimeVerified: false,
      actionable: false,
      productionScreeningEnabled: false,
    });
    expect(result.lastConsistentState!.closedSequences).toHaveLength(2);
    const first = result.lastConsistentState!.closedSequences[0]!;
    expect(first).toMatchObject({
      purchasedQuantity: '4',
      openQuantity: '0',
      purchaseNotional: { exactDecimal: '408.5' },
      averagePurchasePrice: { exactDecimal: '102.125' },
      target: { revision: 3, price: { exactDecimal: '108.2525' } },
    });
    const outcomes = result.lastConsistentState!.capital.outcomes;
    expect(outcomes[0]).toMatchObject({
      previousTargetPaise: '100000',
      newTargetPaise: '100683',
      accounting: {
        saleProceeds: { exactDecimal: '436' },
        buyCharges: { exactDecimal: '4' },
        sellCharges: { exactDecimal: '3' },
        grossGain: { exactDecimal: '27.5' },
        netRealizedGain: { exactDecimal: '20.5' },
        exactIncrement: { value: { numerator: '41', denominator: '6' }, exactDecimal: null },
        postedIncrementPaise: '683',
        roundingDifference: { value: { numerator: '-1', denominator: '300' } },
      },
    });
    expect(outcomes[1]).toMatchObject({
      previousTargetPaise: '100683',
      newTargetPaise: '100883',
      accounting: { netRealizedGain: { exactDecimal: '6' }, postedIncrementPaise: '200' },
    });
    expect(result.lastConsistentState!.reference).toMatchObject({ state: 'KNOWN', price: '109' });
    expect(result.processedEvents).toHaveLength(goldenReplay().events.length);
    expect(result.unprocessedEvents).toEqual([]);
  });
  it('accepts a trigger without inventing a purchase or increasing allocation', () => {
    const result = run(prefix(3));
    expect(result.lastConsistentState).toMatchObject({
      reference: { state: 'KNOWN', price: '100' },
      position: { status: 'NO_POSITION', openQuantity: '0' },
      capital: { currentTargetPaise: '100000', outcomes: [] },
    });
    expect(result.steps.at(-1)!.proposedEvents.trigger).toHaveLength(2);
  });
  it.each([
    ['97.25', 'IGNORED'],
    ['102.75', 'IGNORED'],
    ['97.24999999999999999999999999999999', 'CREATED'],
    ['102.7500000000000000000000000000001', 'CREATED'],
  ])('uses exact last-reference band at %s', (high, outcome) => {
    const input = prefix(2);
    input.market.observations.forEach((r) => {
      r.close = '90';
      if (r.sessionDate >= '2026-11-16' && r.sessionDate <= '2026-11-20') r.high = high!;
    });
    input.initial.reference = {
      state: 'KNOWN',
      price: '100',
      acceptedSession: '2026-11-13',
      context: input.market.context,
    };
    const result = run(input);
    expect(result.completion).toBe('COMPLETED');
    expect(result.steps.at(-1)!.triggerOutcome).toBe(outcome);
    expect(result.lastConsistentState!.reference).toMatchObject({ price: '100' });
  });
  it('keeps first-touch gate failure terminal despite a later improved gate', () => {
    const input = prefix(3),
      failed = input.events[2]!;
    if (failed.type !== 'TRIGGER_OBSERVATION') throw new Error('Fixture');
    failed.gate.authorityVerified = false;
    add(
      input,
      {
        ...failed,
        id: positionCommandId(7777),
        ordinal: 4,
        prerequisites: [failed.id],
        gate: { ...failed.gate, authorityVerified: true },
      },
      '2026-11-23T10:04:00Z',
    );
    input.events.at(-1)!.eventAt = '2026-11-23T10:04:00Z';
    const result = run(input);
    expect(result.lastConsistentState!.trigger!.phase).toBe('BLOCKED_BY_GATE');
    expect(result.steps.at(-1)!.triggerOutcome).toBe('TERMINAL');
    expect(result.lastConsistentState!.reference.state).toBe('UNINITIALIZED');
  });
  it('marks missing eligibility unavailable without turning it into a negative calculation', () => {
    const input = prefix(3),
      event = input.events[2]!;
    if (event.type !== 'TRIGGER_OBSERVATION') throw new Error('Fixture');
    event.gate.result = null;
    const result = run(input);
    expect(result).toMatchObject({ completion: 'COMPLETED', evidenceAvailability: 'UNAVAILABLE' });
    expect(result.lastConsistentState!.trigger!.reasons).toContain('ELIGIBILITY_MISSING');
  });
  it('retains a touched target without a sale or capital increment', () => {
    const input = goldenReplay();
    const index = input.events.findIndex(
      (e) => e.type === 'POSITION_COMMAND' && e.command.type === 'OBSERVE_TARGET',
    );
    input.events = input.events.slice(0, index + 1);
    const result = run(input);
    expect(result.lastConsistentState).toMatchObject({
      position: { status: 'TARGET_TOUCHED', openQuantity: '4' },
      capital: { currentTargetPaise: '100000', outcomes: [] },
      reference: { price: '105.7' },
    });
  });
  it('separates consumed events, finalized accounting and explicit capital application', () => {
    const input = goldenReplay(),
      index = input.events.findIndex(
        (e) => e.type === 'POSITION_COMMAND' && e.command.type === 'CONFIRM_FULL_SALE',
      );
    input.events = input.events.slice(0, index + 1);
    const result = run(input);
    expect(result).toMatchObject({
      completion: 'COMPLETED',
      accountingCompletion: 'PENDING',
      lastConsistentState: {
        position: { status: 'CLOSED' },
        capital: { currentTargetPaise: '100000', phase: 'CLOSED_AWAITING_CHARGES' },
      },
    });
  });
  it('permits supplied manual fills without manufacturing a qualifying trigger', () => {
    const input = prefix(4),
      event = input.events[2]!;
    if (event.type !== 'TRIGGER_OBSERVATION') throw new Error('Fixture');
    event.gate.authorityVerified = false;
    const result = run(input);
    expect(result.lastConsistentState!.position.openQuantity).toBe('2');
    expect(result.lastConsistentState!.reference.state).toBe('UNINITIALIZED');
  });
  it('does not liquidate a loss-making holding on a below-target HIGH', () => {
    const s = replayScript();
    s.capital('INITIALIZE_ALLOCATION', { initialTargetPaise: '100000' }, '2026-11-23', '02:00:00');
    s.buy('2026-11-24', '1', '100');
    s.fee('2026-11-24', '0');
    const date = '2026-11-25';
    s.input.market.raw.observations.find((r) => r.sessionDate === date)!.high = '50';
    s.target(date);
    expect(run(s.input).lastConsistentState).toMatchObject({
      position: { status: 'OPEN', openQuantity: '1', target: { price: { exactDecimal: '106' } } },
      capital: { outcomes: [] },
    });
  });
  it.each(['STALE', 'UNKNOWN'] as const)(
    'retains unavailable %s freshness without reporting valid negative evidence',
    (freshness) => {
      const input = prefix(3),
        observed = input.events[2]!;
      if (observed.type !== 'TRIGGER_OBSERVATION') throw new Error('Fixture');
      const previous = observed.gate.result!;
      observed.gate.result = eligibility.calculateEligibility({
        dma: previous.dma,
        car: previous.car,
        readiness: {
          ...previous.readiness,
          quality: {
            ...previous.readiness.quality,
            freshness,
            expectedSession:
              freshness === 'STALE' ? '2026-11-24' : previous.readiness.quality.expectedSession,
          },
        },
      });
      const result = run(input);
      expect(result).toMatchObject({
        completion: 'COMPLETED',
        evidenceAvailability: 'UNAVAILABLE',
      });
      expect(result.steps.at(-1)!.reasons).toContain(
        freshness === 'STALE' ? 'STALE_MARKET_DATA' : 'FRESHNESS_UNKNOWN',
      );
    },
  );
  it('uses a reviewed synthetic holiday and live Sunday in the previous completed week', () => {
    const input = prefix(3),
      holiday = input.market.calendar.days.find((d) => d.sessionDate === '2026-11-19')!;
    holiday.isOpen = false;
    holiday.sessionType = 'CLOSED';
    holiday.closeTimeLocal = null;
    input.market.observations = input.market.observations.filter(
      (r) => r.sessionDate !== holiday.sessionDate,
    );
    input.market.raw.observations = input.market.raw.observations.filter(
      (r) => r.sessionDate !== holiday.sessionDate,
    );
    const sunday = input.market.calendar.days.find((d) => d.sessionDate === '2026-11-22')!;
    sunday.isOpen = true;
    sunday.sessionType = 'SPECIAL';
    sunday.closeTimeLocal = '18:00';
    input.market.observations.push({
      ...input.market.observations[0]!,
      sessionDate: sunday.sessionDate,
      high: '101',
      close: '98.500',
    });
    input.market.raw.observations.push({ sessionDate: sunday.sessionDate, high: '101' });
    input.market.observations.sort((a, b) => a.sessionDate.localeCompare(b.sessionDate));
    input.market.raw.observations.sort((a, b) => a.sessionDate.localeCompare(b.sessionDate));
    input.market.observations.find((r) => r.sessionDate === '2026-11-23')!.high = '101';
    const candidate = input.events[1]!,
      observed = input.events[2]!;
    if (candidate.type !== 'WEEK_CANDIDATE' || observed.type !== 'TRIGGER_OBSERVATION')
      throw new Error('Fixture');
    candidate.candidateKnownAt = '2026-11-22T12:31:00Z';
    observed.gate = syntheticReplayGate(input, observed.evaluationSession);
    const result = run(input);
    expect(result.completion).toBe('COMPLETED');
    expect(result.lastConsistentState!.reference).toMatchObject({ price: '101' });
    expect(
      result.lastConsistentState!.trigger!.candidate.source.verifiedSessions!.map(
        (d) => d.sessionDate,
      ),
    ).toContain('2026-11-22');
    expect(
      result.lastConsistentState!.trigger!.candidate.source.verifiedSessions!.map(
        (d) => d.sessionDate,
      ),
    ).not.toContain('2026-11-19');
  });
  it('expires only a complete untouched week and never treats Friday as a universal ending', () => {
    const input = prefix(2);
    input.market.observations
      .filter((r) => r.sessionDate >= '2026-11-23' && r.sessionDate <= '2026-11-28')
      .forEach((r) => {
        r.high = '99.5';
      });
    const evidence = {
      observationId: 'artificial-untouched',
      verified: true,
      completedAt: '2026-11-27T10:00:00Z',
      availableAt: '2026-11-27T10:01:00Z',
      firstTouchAt: null,
      firstTouchVerified: false,
      touchEvidenceId: null,
    };
    const gate = {
      result: null,
      authorityVerified: false,
      authorityEvidenceId: null,
      establishedAt: null,
      validUntil: null,
    };
    add(
      input,
      {
        type: 'TRIGGER_OBSERVATION',
        evaluationSession: '2026-11-27',
        evidence,
        gate,
        expire: true,
      },
      '2026-11-27T10:02:00Z',
    );
    expect(run(input)).toMatchObject({
      completion: 'COMPLETED',
      evidenceAvailability: 'AVAILABLE',
      lastConsistentState: { trigger: { phase: 'EXPIRED' } },
    });
    const saturday = input.market.calendar.days.find((d) => d.sessionDate === '2026-11-28')!;
    saturday.isOpen = true;
    saturday.sessionType = 'SPECIAL';
    saturday.closeTimeLocal = '18:00';
    input.market.observations.push({
      ...input.market.observations[0]!,
      sessionDate: saturday.sessionDate,
      high: '99.5',
      close: '98.500',
    });
    input.market.observations.sort((a, b) => a.sessionDate.localeCompare(b.sessionDate));
    expect(run(input)).toMatchObject({
      reason: 'TRIGGER_UNAVAILABLE',
      underlyingReasons: ['WEEK_STILL_ACTIVE'],
    });
    const event = input.events.at(-1)!;
    if (event.type !== 'TRIGGER_OBSERVATION') throw new Error('Fixture');
    event.evaluationSession = saturday.sessionDate;
    event.eventAt = '2026-11-28T12:32:00Z';
    event.evidence.completedAt = '2026-11-28T12:30:00Z';
    event.evidence.availableAt = '2026-11-28T12:31:00Z';
    expect(run(input).lastConsistentState!.trigger!.phase).toBe('EXPIRED');
  });
});

describe('ordered events, immutable prefixes and explicit conflicts', () => {
  it('ignores an identical duplicate even after later event ordinals without another outcome', () => {
    const input = goldenReplay(),
      result = run(input);
    input.events.push(
      input.events.find((e) => e.type === 'CAPITAL_COMMAND' && e.command.type === 'APPLY_OUTCOME')!,
    );
    const repeated = run(input);
    expect(repeated.completion).toBe('COMPLETED');
    expect(repeated.steps.at(-1)!.status).toBe('DUPLICATE');
    expect(repeated.lastConsistentState).toEqual(result.lastConsistentState);
  });
  it('rejects changed payloads under an applied event ID', () => {
    const input = prefix(3);
    input.events.push({ ...input.events[2]!, eventAt: '2026-11-23T10:04:00Z' });
    expect(run(input)).toMatchObject({
      completion: 'STOPPED',
      stoppedIndex: 3,
      reason: 'EVENT_ID_CONFLICT',
    });
  });
  it.each(['ordinal', 'timestamp', 'prerequisite'])(
    'stops on invalid %s without sorting',
    (kind) => {
      const input = prefix(4);
      if (kind === 'ordinal') input.events[3]!.ordinal = 1;
      if (kind === 'timestamp') input.events[3]!.eventAt = '2026-11-22T00:00:00Z';
      if (kind === 'prerequisite') input.events[3]!.prerequisites = [positionCommandId(9999)];
      const result = run(input);
      expect(result.completion).toBe('STOPPED');
      expect(result.stoppedIndex).toBe(3);
      expect(result.unprocessedEvents).toEqual(input.events.slice(3));
      expect(result.lastConsistentState!.position.openQuantity).toBe('0');
    },
  );
  it('rolls back a successful position proposal when capital synchronization conflicts', () => {
    const input = prefix(5),
      buy = findBuy(input);
    if (buy.type !== 'POSITION_COMMAND') throw new Error('Fixture');
    buy.capitalSync!.expectedRevision = 0;
    const result = run(input);
    expect(result).toMatchObject({
      completion: 'STOPPED',
      stoppedIndex: 3,
      reason: 'COMPOSITE_CONFLICT',
      underlyingReasons: ['STALE_ALLOCATION_REVISION'],
    });
    expect(result.lastConsistentState).toMatchObject({
      position: { status: 'NO_POSITION', openQuantity: '0' },
      capital: { phase: 'ALLOCATION_INITIALIZED', revision: 1 },
      reference: { price: '100' },
    });
    expect(result.unprocessedEvents).toEqual(input.events.slice(3));
  });
  it('requires explicit synchronization for manual fills', () => {
    const input = prefix(4),
      buy = findBuy(input);
    if (buy.type !== 'POSITION_COMMAND') throw new Error('Fixture');
    buy.capitalSync = null;
    expect(run(input)).toMatchObject({
      reason: 'COMPOSITE_CONFLICT',
      underlyingReasons: ['CAPITAL_SYNC_REQUIRED'],
      lastConsistentState: { position: { openQuantity: '0' } },
    });
  });
  it.each(['UNKNOWN', 'missing calendar', 'unit binding', 'adjustment epoch', 'raw basis'])(
    'fails closed on %s',
    (kind) => {
      const input = prefix(3);
      if (kind === 'UNKNOWN') input.initial.reference = { state: 'UNKNOWN' };
      if (kind === 'missing calendar') input.market.calendar.days.splice(10, 1);
      if (kind === 'unit binding') input.market.unitBinding.verified = false;
      if (kind === 'adjustment epoch') input.market.unitBinding.corporateActionVersion = 'other';
      if (kind === 'raw basis') input.market.raw.context.priceBasis = 'ADJUSTED';
      const result = run(input);
      expect(result.completion).toBe('STOPPED');
      expect(result.lastConsistentState).toBeNull();
      expect(result.unprocessedEvents).toEqual(input.events);
    },
  );
  it('rejects mixed generations and forged eligibility rather than relabeling them', () => {
    const input = prefix(3),
      event = input.events[2]!;
    if (event.type !== 'TRIGGER_OBSERVATION') throw new Error('Fixture');
    event.gate.result!.context.contentHash = 'e'.repeat(64);
    // A forged internally inconsistent DTO fails schema validation before any state is accepted.
    expect(() => run(input)).toThrow();
    const mismatch = prefix(3),
      observation = mismatch.events[2]!;
    if (observation.type !== 'TRIGGER_OBSERVATION') throw new Error('Fixture');
    mismatch.market.observations.find((r) => r.sessionDate === '2026-11-23')!.close = '90';
    expect(run(mismatch).reason).toBe('ELIGIBILITY_CALCULATION_CONFLICT');
  });
  it('does not expose future observations to a historical CAR assessment', () => {
    const input = prefix(3),
      original = run(input);
    input.market.observations
      .filter((r) => r.sessionDate > '2026-11-23')
      .forEach((r) => {
        r.high = '999999';
        r.close = '999998';
      });
    expect(run(input).steps[2]!.calculations).toEqual(original.steps[2]!.calculations);
  });
  it('cannot advance beyond the supplied completion watermark by requesting a later evaluation', () => {
    const input = prefix(7);
    input.market.calendar.completedThroughSession = '2026-11-24';
    const result = run(input);
    expect(result).toMatchObject({
      completion: 'STOPPED',
      stoppedIndex: 5,
      reason: 'CANDIDATE_UNAVAILABLE',
      underlyingReasons: expect.arrayContaining(['EVALUATION_SESSION_INCOMPLETE']),
    });
    expect(result.lastConsistentState!.reference).toMatchObject({ price: '100' });
  });
  it('does not use a RAW observation beyond that completion watermark for a composite fill', () => {
    const input = prefix(4);
    input.market.calendar.completedThroughSession = '2026-11-23';
    expect(run(input)).toMatchObject({
      stoppedIndex: 3,
      reason: 'CALENDAR_INCOMPLETE',
      underlyingReasons: ['EVALUATION_SESSION_INCOMPLETE'],
      lastConsistentState: { position: { status: 'NO_POSITION' }, capital: { revision: 1 } },
    });
  });
  it('keeps a genuinely calculated negative gate distinct from unavailable evidence', () => {
    const input = prefix(3);
    input.market.observations.find((r) => r.sessionDate === '2026-11-23')!.close = '90';
    const event = input.events[2]!;
    if (event.type !== 'TRIGGER_OBSERVATION') throw new Error('Fixture');
    event.gate = syntheticReplayGate(input, event.evaluationSession);
    expect(event.gate.result!.status).toBe('NOT_ELIGIBLE');
    expect(run(input)).toMatchObject({
      completion: 'COMPLETED',
      evidenceAvailability: 'AVAILABLE',
      lastConsistentState: {
        trigger: { phase: 'BLOCKED_BY_GATE' },
        reference: { state: 'UNINITIALIZED' },
      },
    });
  });
  it.each(['ownerId', 'portfolioId'] as const)(
    'denies another %s before accepting any initial state',
    (key) => {
      const input = prefix(3);
      input.manifest.identity[key] = 'f'.repeat(24);
      expect(run(input)).toMatchObject({
        reason: 'IDENTITY_MISMATCH',
        lastConsistentState: null,
        processedEvents: [],
      });
    },
  );
  it('resolves every proposed-event reference to a retained underlying audit record', () => {
    const result = run(goldenReplay()),
      state = result.lastConsistentState!;
    const ids = new Set([
      ...state.trigger!.events.map((e) => e.id),
      ...state.capital.events.map((e) => e.id),
      ...state.position.events.map((e) => e.id),
      ...state.closedSequences.flatMap((p) => p.events.map((e) => e.id)),
    ]);
    for (const step of result.steps)
      for (const id of Object.values(step.proposedEvents).flat()) expect(ids.has(id)).toBe(true);
    expect(result.dataLineage.adjusted.priceBasis).toBe('ADJUSTED');
    expect(result.dataLineage.raw.priceBasis).toBe('RAW');
  }, 15_000);
  it('rejects missing prior-week HIGHs with the underlying data reason', () => {
    const input = prefix(3);
    input.market.observations = input.market.observations.filter(
      (r) => r.sessionDate !== '2026-11-19',
    );
    expect(run(input)).toMatchObject({
      reason: 'CANDIDATE_UNAVAILABLE',
      underlyingReasons: expect.arrayContaining(['MISSING_EXPECTED_HIGH']),
    });
  });
  it('rejects same-day target ordering ambiguity and accepts independent later evidence', () => {
    const input = prefix(4),
      date = '2026-11-24';
    input.market.raw.observations.find((r) => r.sessionDate === date)!.high = '106';
    const source = observationCommand(1, 1, date, '106', 777);
    const command = {
      ...source,
      observation: { ...source.observation, context: input.market.raw.context },
    };
    add(input, { type: 'POSITION_COMMAND', command, capitalSync: null }, `${date}T10:13:00Z`);
    expect(run(input)).toMatchObject({
      reason: 'POSITION_REJECTED',
      underlyingReasons: ['TARGET_ORDER_AMBIGUOUS'],
      lastConsistentState: { position: { status: 'OPEN' } },
    });
    command.observation.touchTiming = {
      at: `${date}T05:00:00Z`,
      verified: true,
      evidenceId: 'artificial-later-target-point',
    };
    expect(run(input).lastConsistentState!.position.status).toBe('TARGET_TOUCHED');
  });
  it('refuses a late confirmation inserted into an already assessed interval', () => {
    const s = replayScript();
    s.capital('INITIALIZE_ALLOCATION', { initialTargetPaise: '100000' }, '2026-11-23', '02:00:00');
    s.buy('2026-11-24', '1', '100');
    s.target('2026-11-25');
    const command = purchaseCommand(888, 2, '2026-11-25', '1', '100');
    command.recordedAt = '2026-11-26T10:10:00Z';
    add(
      s.input,
      {
        type: 'POSITION_COMMAND',
        command,
        capitalSync: {
          commandId: positionCommandId(8889),
          expectedRevision: 2,
          recordedAt: '2026-11-26T10:11:00Z',
        },
      },
      '2026-11-26T10:12:00Z',
    );
    expect(run(s.input)).toMatchObject({
      reason: 'POSITION_REJECTED',
      underlyingReasons: ['EXECUTION_BEFORE_OBSERVATION_HORIZON'],
    });
  });
  it('validates starting ledgers instead of accepting a CLOSED label', () => {
    const input = prefix(3);
    input.initial.position.status = 'CLOSED';
    expect(run(input)).toMatchObject({
      reason: 'INITIAL_STATE_INVALID',
      lastConsistentState: null,
      stoppedIndex: 0,
    });
  });
  it('rejects another reinvestment command ID for the same closed position', () => {
    const input = goldenReplay(),
      index = input.events.findIndex(
        (e) => e.type === 'CAPITAL_COMMAND' && e.command.type === 'APPLY_OUTCOME',
      );
    input.events = input.events.slice(0, index + 1);
    const result = run(input),
      previous = input.events.at(-1)!;
    if (previous.type !== 'CAPITAL_COMMAND') throw new Error('Fixture');
    add(
      input,
      {
        type: 'CAPITAL_COMMAND',
        command: {
          ...previous.command,
          commandId: positionCommandId(8222),
          expectedRevision: result.lastConsistentState!.capital.revision,
          recordedAt: '2026-12-10T10:16:00Z',
        },
      },
      '2026-12-10T10:16:00Z',
    );
    expect(run(input)).toMatchObject({
      reason: 'CAPITAL_REJECTED',
      underlyingReasons: ['SEQUENCE_ALREADY_APPLIED'],
      lastConsistentState: result.lastConsistentState,
    });
  });
  it('requires reconciliation for corrected charges after an outcome is applied', () => {
    const input = goldenReplay(),
      index = input.events.findIndex(
        (e) => e.type === 'CAPITAL_COMMAND' && e.command.type === 'APPLY_OUTCOME',
      );
    input.events = input.events.slice(0, index + 1);
    const result = run(input);
    const previous = input.events.find(
      (e) => e.type === 'CAPITAL_COMMAND' && e.command.type === 'RECORD_CHARGES',
    )!;
    if (previous.type !== 'CAPITAL_COMMAND' || previous.command.type !== 'RECORD_CHARGES')
      throw new Error('Fixture');
    add(
      input,
      {
        type: 'CAPITAL_COMMAND',
        command: {
          ...previous.command,
          commandId: positionCommandId(8333),
          expectedRevision: result.lastConsistentState!.capital.revision,
          recordedAt: '2026-12-10T10:16:00Z',
          record: {
            ...previous.command.record,
            revision: 2,
            amount: '9',
            correctionReason: 'Artificial corrected broker note',
            recordedAt: '2026-12-10T10:16:00Z',
          },
        },
      },
      '2026-12-10T10:16:00Z',
    );
    expect(run(input)).toMatchObject({
      reason: 'CAPITAL_REJECTED',
      underlyingReasons: ['RECONCILIATION_REQUIRED'],
      lastConsistentState: result.lastConsistentState,
    });
  });
  it('cannot start a new position before prior capital accounting has advanced', () => {
    const input = goldenReplay();
    const start = input.events.findIndex((e) => e.type === 'START_POSITION');
    input.events.splice(start - 1, 1);
    input.events[start - 1]!.prerequisites = [input.events[start - 2]!.id];
    expect(run(input).reason).toBe('NEW_SEQUENCE_BLOCKED');
  });
});

describe('bounded histories and pure replay output', () => {
  it('preserves 256 cumulative trigger events without resetting the accepted reference', () => {
    const input = prefix(3);
    input.initial.reference = {
      state: 'KNOWN',
      price: '100',
      acceptedSession: '2023-01-02',
      context: input.market.context,
    };
    input.market.observations
      .filter((r) => r.sessionDate >= '2026-11-16' && r.sessionDate <= '2026-11-23')
      .forEach((r) => {
        r.high = '110';
      });
    const observed = input.events[2]!;
    if (observed.type !== 'TRIGGER_OBSERVATION') throw new Error('Fixture');
    observed.gate = syntheticReplayGate(input, observed.evaluationSession);
    const initialInput = { ...input, events: input.events.slice(0, 2) };
    const start = run(initialInput).lastConsistentState!;
    const trigger = triggerStateSchema.parse(start.trigger),
      history = [];
    for (let week = 127; week > 0; week--) {
      const date = new Date(Date.parse('2026-11-23T00:00:00Z') - week * 7 * 86400000)
        .toISOString()
        .slice(0, 10);
      const id = JSON.stringify([
        trigger.identity.policyVersion,
        trigger.identity.ownerId,
        trigger.identity.portfolioId,
        trigger.identity.stateId,
        trigger.identity.stockId,
        date,
      ]);
      for (const kind of ['CREATED', 'IGNORED'] as const)
        history.push({
          ...trigger.events[0]!,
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
    trigger.events = [...history, ...trigger.events];
    input.initial = { ...JSON.parse(JSON.stringify(start)), trigger };
    input.events = [{ ...observed, prerequisites: [] }];
    const result = run(input);
    expect(result.reason).toBe('CAPACITY_EXCEEDED');
    expect(result.lastConsistentState!.trigger!.events).toHaveLength(256);
    expect(result.lastConsistentState!.reference).toMatchObject({ state: 'KNOWN', price: '100' });
  });
  it('preserves exhausted position history and the failed event', () => {
    const input = replayFixture(),
      position = capacityPosition();
    const initializedCapital = initialized();
    const capital = capitalAllocation.reduceCapitalState({
      state: initializedCapital,
      command: capitalCommand(initializedCapital, 'SYNC_POSITION', { position }),
    }).state;
    input.initial.position = position;
    input.initial.capital = capitalStateSchema(capital);
    const command = purchaseCommand(257, 256, '2026-11-24');
    command.recordedAt = '2026-12-30T12:00:00Z';
    input.events = [
      {
        id: positionCommandId(8000),
        ordinal: 1,
        prerequisites: [],
        eventAt: command.recordedAt,
        type: 'POSITION_COMMAND',
        command,
        capitalSync: {
          commandId: positionCommandId(8001),
          expectedRevision: capital.revision,
          recordedAt: command.recordedAt,
        },
      },
    ];
    const result = run(input);
    expect(result.reason).toBe('CAPACITY_EXCEEDED');
    expect(result.lastConsistentState!.position.events).toHaveLength(256);
    expect(result.unprocessedEvents).toEqual(input.events);
  }, 20_000);
  it('preserves exhausted capital history without applying its ready outcome', () => {
    let capital = ready();
    while (capital.revision < 128) {
      const previous = capital.chargeRecords.find(
        (r) => r.executionId === capital.position!.events[0]!.id,
      )!;
      capital = capitalAllocation.reduceCapitalState({
        state: capital,
        command: capitalCommand(capital, 'RECORD_CHARGES', {
          record: charge(capital.position!, 0, '0', previous.revision + 1),
        }),
      }).state;
    }
    const input = replayFixture();
    input.initial.position = positionState(capital.position!);
    input.initial.capital = mutable(capital);
    input.initial.closedSequences = [positionState(capital.position!)];
    const command = capitalCommand(capital, 'APPLY_OUTCOME', {
      positionId: capital.position!.identity.positionId,
      expectedPositionRevision: capital.position!.revision,
      chargeBindings:
        capitalAllocation.assessClosedSequence(capital).accounting!.lineage.chargeBindings,
    });
    input.events = [
      {
        id: positionCommandId(8100),
        ordinal: 1,
        prerequisites: [],
        eventAt: command.recordedAt,
        type: 'CAPITAL_COMMAND',
        command,
      },
    ];
    expect(run(input)).toMatchObject({
      reason: 'CAPACITY_EXCEEDED',
      lastConsistentState: { capital: { revision: 128, outcomes: [] } },
    });
  }, 20_000);
  it('keeps supplied inputs unchanged and returns frozen deterministic results', () => {
    const input = goldenReplay(),
      before = JSON.stringify(input),
      result = run(input);
    expect(run(input)).toEqual(result);
    expect(JSON.stringify(input)).toBe(before);
    expect(Object.isFrozen(input)).toBe(false);
    expect(
      Object.isFrozen(
        result.lastConsistentState!.capital.outcomes[0]!.accounting.netRealizedGain.value,
      ),
    ).toBe(true);
  });
  it('has no wall-clock, randomness or network dependency', () => {
    const input = prefix(3),
      expected = run(input);
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => {
      throw new Error('clock');
    });
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('random');
    });
    vi.stubGlobal('fetch', () => {
      throw new Error('network');
    });
    try {
      expect(run(input)).toEqual(expected);
    } finally {
      clock.mockRestore();
      random.mockRestore();
      vi.unstubAllGlobals();
    }
  });
  it('runs compiled replay with filesystem writes, network and subprocesses denied', () => {
    const root = fileURLToPath(new URL('../../../../', import.meta.url));
    const output = execFileSync(
      process.execPath,
      [
        '--permission',
        `--allow-fs-read=${root}`,
        '--input-type=module',
        '-e',
        "import{readFileSync}from'node:fs';import{replay}from'@darvas/strategy-core';const r=replay.runReplay(JSON.parse(readFileSync(0,'utf8')));process.stdout.write(r.lastConsistentState.capital.currentTargetPaise);",
      ],
      {
        cwd: fileURLToPath(new URL('../../', import.meta.url)),
        input: JSON.stringify(goldenReplay()),
        encoding: 'utf8',
        env: {
          NODE_DISABLE_COMPILE_CACHE: '1',
          ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
        },
      },
    );
    expect(output).toBe('100883');
  }, 10_000);
  it('validates read-only trigger/capital helpers and bounds admission without pruning', () => {
    const result = run(prefix(3));
    expect(darvas.validateTriggerState(result.lastConsistentState!.trigger)).toEqual(
      result.lastConsistentState!.trigger,
    );
    expect(capitalAllocation.validateCapitalState(result.lastConsistentState!.capital)).toEqual(
      result.lastConsistentState!.capital,
    );
    const altered = triggerStateSchema.parse(result.lastConsistentState!.trigger);
    altered.reference = { state: 'UNINITIALIZED' };
    expect(() => darvas.validateTriggerState(altered)).toThrow();
    expect(() => replay.runReplay({ huge: 'x'.repeat(REPLAY_LIMITS.inputCharacters) })).toThrow(
      'capacity',
    );
  });
});
function capitalStateSchema(value: unknown) {
  return mutable(value);
}
function positionState(value: unknown) {
  return JSON.parse(JSON.stringify(value)) as ReplayInput['initial']['position'];
}
