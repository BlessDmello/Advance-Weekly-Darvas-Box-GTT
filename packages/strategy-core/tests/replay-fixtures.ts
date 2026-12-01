import {
  CAPITAL_POLICY_VERSION,
  REPLAY_POLICY_VERSION,
  DMA_POLICY_VERSION,
  CAR_POLICY_VERSION,
  ELIGIBILITY_POLICY_VERSION,
  DARVAS_WEEKLY_POLICY_VERSION,
  DARVAS_LIFECYCLE_POLICY_VERSION,
  POSITION_POLICY_VERSION,
  replayInputSchema,
  positionStateSchema,
  capitalStateSchema,
  indicatorLineageSchema,
} from '@darvas/contracts';
import type {
  ReplayInput,
  ReplayEvent,
  TriggerEligibility,
  PositionCommand,
  CapitalCommand,
} from '@darvas/contracts';
import { positions, capitalAllocation, dma, car, eligibility } from '@darvas/strategy-core';
import {
  syntheticPositionIdentity,
  syntheticPositionBasis,
  positionCommandId,
  purchaseCommand,
  observationCommand,
  saleCommand,
} from './position-fixtures.js';

// Fiction only. In particular the completion=assessment=first-touch boundary is artificial.
// This producer is outside production src/build/exports and has no runtime configuration hook.
export function replayFixture(): ReplayInput {
  const basis = syntheticPositionBasis;
  const days = [];
  for (
    let at = Date.parse('2025-11-01T00:00:00Z');
    at <= Date.parse('2026-12-20T00:00:00Z');
    at += 86400000
  ) {
    const sessionDate = new Date(at).toISOString().slice(0, 10),
      weekday = new Date(at).getUTCDay();
    const isOpen = weekday > 0 && weekday < 6; // Artificial fixture pattern, never exchange reference evidence.
    days.push({
      exchange: 'NSE' as const,
      sessionDate,
      isOpen,
      sessionType: isOpen ? ('REGULAR' as const) : ('CLOSED' as const),
      closeTimeLocal: isOpen ? '15:30' : null,
      timezone: 'Asia/Kolkata' as const,
      calendarSource: basis.calendarSource,
      calendarVersion: basis.calendarVersion,
    });
  }
  const context = {
    stock: syntheticPositionIdentity.stock,
    datasetRevision: 7,
    contentHash: 'b'.repeat(64),
    referenceVersion: basis.referenceVersion,
    calendarSource: basis.calendarSource,
    calendarVersion: basis.calendarVersion,
    priceBasis: 'ADJUSTED' as const,
    adjustmentVersion: 'synthetic-replay-adjustment-v1',
    priceProvenanceVerified: true,
    calculationPolicyVersion: DARVAS_WEEKLY_POLICY_VERSION,
  };
  const highs: Record<string, string> = {
    '2026-01-05': '300',
    '2026-11-27': '102.80',
    '2026-11-30': '102.80',
    '2026-12-01': '102.80',
    '2026-12-04': '105.70',
    '2026-12-07': '105.70',
    '2026-12-08': '105.70',
    '2026-12-09': '109',
    '2026-12-10': '109',
    '2026-12-14': '109',
    '2026-12-16': '106',
    '2026-12-17': '106',
  };
  const observations = days
    .filter((day) => day.isOpen)
    .map((day, i) => ({
      stockId: context.stock.stockId,
      datasetRevision: 7,
      sessionDate: day.sessionDate,
      high: highs[day.sessionDate] ?? (day.sessionDate >= '2026-11-16' ? '100' : '99'),
      close: `${98n + BigInt(i) / 1000n}.${(BigInt(i) % 1000n).toString().padStart(3, '0')}`,
      priceBasis: 'ADJUSTED' as const,
      adjustmentVersion: context.adjustmentVersion,
    }));
  const { positionId: _id, ...identity } = syntheticPositionIdentity;
  void _id;
  return replayInputSchema.parse({
    manifest: {
      runId: positionCommandId(9000),
      mode: 'SYNTHETIC_REVISED_HISTORY',
      policyVersion: REPLAY_POLICY_VERSION,
      identity,
      triggerIdentity: {
        ownerId: identity.ownerId,
        portfolioId: identity.portfolioId,
        stockId: identity.stock.stockId,
        stateId: '3'.repeat(24),
        policyVersion: DARVAS_LIFECYCLE_POLICY_VERSION,
      },
      basis,
      fromSession: '2026-11-23',
      toSession: '2026-12-18',
      policyVersions: {
        dma: DMA_POLICY_VERSION,
        car: CAR_POLICY_VERSION,
        eligibility: ELIGIBILITY_POLICY_VERSION,
        weekly: DARVAS_WEEKLY_POLICY_VERSION,
        trigger: DARVAS_LIFECYCLE_POLICY_VERSION,
        position: POSITION_POLICY_VERSION,
        capital: CAPITAL_POLICY_VERSION,
      },
    },
    market: {
      context,
      calendar: {
        verified: true,
        coverage: { from: days[0]!.sessionDate, to: days.at(-1)!.sessionDate },
        completedThroughSession: '2026-12-18',
        days,
      },
      observations,
      raw: {
        context: {
          ...indicatorLineageSchema.strip().parse(context),
          datasetRevision: 8,
          contentHash: 'c'.repeat(64),
          priceBasis: 'RAW',
          adjustmentVersion: null,
        },
        observations: observations.map((row) => ({ sessionDate: row.sessionDate, high: row.high })),
      },
      unitBinding: {
        evidenceId: 'artificial-reviewed-no-action-unit-equivalence',
        verified: true,
        corporateActionVersion: basis.corporateActionVersion,
        quoteUnitVersion: basis.quoteUnitVersion,
      },
    },
    initial: {
      reference: { state: 'UNINITIALIZED' },
      trigger: null,
      position: positions.createPositionState({ identity: syntheticPositionIdentity, basis }),
      capital: capitalAllocation.createCapitalState({ identity, basis }),
      closedSequences: [],
    },
    events: [],
  });
}
export function syntheticReplayGate(input: ReplayInput, date: string): TriggerEligibility {
  const observations = input.market.observations.filter((r) => r.sessionDate <= date);
  const calendar = { ...input.market.calendar, completedThroughSession: date };
  const context = indicatorLineageSchema.strip().parse(input.market.context);
  const dmaResult = dma.calculateDma({
    evaluationSession: date,
    calendar,
    context: { ...context, calculationPolicyVersion: DMA_POLICY_VERSION },
    observations: observations.map(({ high: _h, ...r }) => {
      void _h;
      return r;
    }),
  });
  const carResult = car.calculateCar({
    evaluationSession: date,
    calendar,
    context: { ...input.market.context, calculationPolicyVersion: CAR_POLICY_VERSION },
    observations,
  });
  const result = eligibility.calculateEligibility({
    dma: dmaResult,
    car: carResult,
    readiness: {
      evaluationSession: date,
      context,
      independentlyVerified: true,
      priceProvenanceVerified: true,
      completedThroughSession: date,
      quality: {
        valid: true,
        complete: true,
        freshness: 'FRESH',
        expectedSession: date,
        latestSession: date,
        calendarVersion: context.calendarVersion,
        missingSessions: [],
        missingSessionCount: 0,
        blockingErrorCount: 0,
        warningCount: 0,
      },
      publication: {
        verified: true,
        datasetRevision: context.datasetRevision,
        contentHash: context.contentHash,
        asOfSession: date,
        derivedStatus: 'READY',
      },
    },
  });
  return {
    result,
    authorityVerified: true,
    authorityEvidenceId: 'synthetic-excluded-fixture-review',
    establishedAt: `${date}T10:00:00Z`,
    validUntil: `${date}T11:00:00Z`,
  };
}
/** Builds reviewed commands with existing leaf engines, NEVER with the replay under test. */
export function replayScript(input = replayFixture()) {
  let p = positionStateSchema.parse(input.initial.position),
    c = capitalStateSchema.parse(input.initial.capital);
  let serial = 0;
  const emit = (payload: Record<string, unknown>, date: string, at = '10:14:00') => {
    serial++;
    const event = {
      id: positionCommandId(5000 + serial),
      ordinal: serial,
      eventAt: `${date}T${at}Z`,
      prerequisites: input.events.length ? [input.events.at(-1)!.id] : [],
      ...payload,
    } as ReplayEvent;
    input.events.push(event);
    return event;
  };
  const capital = (
    type: CapitalCommand['type'],
    fields: Record<string, unknown>,
    date: string,
    at = '10:14:00',
  ) => {
    const command = {
      type,
      commandId: positionCommandId(3000 + serial),
      policyVersion: CAPITAL_POLICY_VERSION,
      identity: input.manifest.identity,
      basis: input.manifest.basis,
      expectedRevision: c.revision,
      recordedAt: `${date}T${at}Z`,
      ...fields,
    } as CapitalCommand;
    const result = capitalAllocation.reduceCapitalState({ state: c, command });
    if (result.status !== 'APPLIED')
      throw new Error(`Invalid synthetic capital command: ${result.reasons.join(',')}`);
    c = capitalStateSchema.parse(result.state);
    emit({ type: 'CAPITAL_COMMAND', command }, date, at);
  };
  const week = (date: string, known: string) => {
    emit(
      { type: 'WEEK_CANDIDATE', evaluationSession: date, candidateKnownAt: `${known}T10:01:00Z` },
      date,
      '10:02:00',
    );
    emit(
      {
        type: 'TRIGGER_OBSERVATION',
        evaluationSession: date,
        expire: false,
        gate: syntheticReplayGate(input, date),
        evidence: {
          observationId: `artificial-${date}`,
          verified: true,
          completedAt: `${date}T10:00:00Z`,
          availableAt: `${date}T10:01:00Z`,
          firstTouchAt: `${date}T10:00:00Z`,
          firstTouchVerified: true,
          touchEvidenceId: `artificial-simultaneous-touch-${date}`,
        },
      },
      date,
      '10:03:00',
    );
  };
  const execution = (command: PositionCommand, date: string) => {
    const result = positions.reducePositionState({ state: p, command });
    if (result.status !== 'APPLIED')
      throw new Error(`Invalid synthetic position command: ${result.reasons.join(',')}`);
    p = positionStateSchema.parse(result.state);
    const capitalSync = {
      commandId: positionCommandId(2000 + serial),
      expectedRevision: c.revision,
      recordedAt: `${date}T10:11:00Z`,
    };
    const sync = capitalAllocation.reduceCapitalState({
      state: c,
      command: {
        ...capitalSync,
        type: 'SYNC_POSITION',
        policyVersion: CAPITAL_POLICY_VERSION,
        identity: input.manifest.identity,
        basis: input.manifest.basis,
        position: p,
      },
    });
    if (sync.status !== 'APPLIED') throw new Error('Invalid artificial synchronization.');
    c = capitalStateSchema.parse(sync.state);
    emit({ type: 'POSITION_COMMAND', command, capitalSync }, date, '10:12:00');
  };
  const buy = (date: string, quantity: string, price: string) =>
    execution(
      { ...purchaseCommand(100 + serial, p.revision, date, quantity, price), identity: p.identity },
      date,
    );
  const target = (date: string) => {
    const source = observationCommand(
      p.revision,
      p.target!.revision,
      date,
      input.market.raw.observations.find((r) => r.sessionDate === date)!.high,
      100 + serial,
    );
    const command = {
      ...source,
      identity: p.identity,
      observation: { ...source.observation, context: input.market.raw.context },
    };
    const result = positions.reducePositionState({ state: p, command });
    if (result.status !== 'APPLIED') throw new Error('Invalid artificial target observation.');
    p = positionStateSchema.parse(result.state);
    emit({ type: 'POSITION_COMMAND', command, capitalSync: null }, date, '10:12:00');
  };
  const sell = (date: string, price: string) =>
    execution(
      { ...saleCommand(p, price, p.openQuantity, date, 100 + serial), identity: p.identity },
      date,
    );
  const fee = (date: string, amount: string) => {
    const fill = p.events.filter((e) => e.command.type !== 'OBSERVE_TARGET').at(-1)!;
    if (fill.command.type === 'OBSERVE_TARGET') throw new Error('Fixture');
    capital(
      'RECORD_CHARGES',
      {
        record: {
          policyVersion: CAPITAL_POLICY_VERSION,
          identity: input.manifest.identity,
          positionId: p.identity.positionId,
          executionId: fill.id,
          executionEvidenceId: fill.command.execution.evidenceId,
          amount,
          completeness: 'FINAL',
          evidenceId: `artificial-charge-${serial}`,
          revision: 1,
          recordedAt: `${date}T10:13:00Z`,
          correctionReason: null,
        },
      },
      date,
    );
  };
  const post = (date: string) =>
    capital(
      'APPLY_OUTCOME',
      {
        positionId: p.identity.positionId,
        expectedPositionRevision: p.revision,
        chargeBindings:
          capitalAllocation.assessClosedSequence(c).accounting!.lineage.chargeBindings,
      },
      date,
      '10:15:00',
    );
  const start = (date: string) => {
    const identity = { ...p.identity, positionId: '5'.repeat(24) };
    p = positionStateSchema.parse(
      positions.createPositionState({ identity, basis: input.manifest.basis }),
    );
    emit(
      { type: 'START_POSITION', input: { identity, basis: input.manifest.basis } },
      date,
      '03:00:00',
    );
  };
  return { input, emit, capital, week, buy, target, sell, fee, post, start };
}
export function goldenReplay() {
  const s = replayScript();
  s.capital('INITIALIZE_ALLOCATION', { initialTargetPaise: '100000' }, '2026-11-23', '02:00:00');
  s.week('2026-11-23', '2026-11-20');
  s.buy('2026-11-24', '2', '100');
  s.fee('2026-11-24', '2');
  s.week('2026-11-30', '2026-11-27');
  s.buy('2026-12-01', '1', '102.80');
  s.fee('2026-12-01', '1');
  s.week('2026-12-07', '2026-12-04');
  s.buy('2026-12-08', '1', '105.70');
  s.fee('2026-12-08', '1');
  s.target('2026-12-09');
  s.sell('2026-12-10', '109');
  s.fee('2026-12-10', '3');
  s.post('2026-12-10');
  s.capital('ADVANCE_SEQUENCE', {}, '2026-12-10', '10:16:00');
  s.start('2026-12-11');
  s.week('2026-12-14', '2026-12-11');
  s.buy('2026-12-15', '1', '100');
  s.fee('2026-12-15', '0');
  s.target('2026-12-16');
  s.sell('2026-12-17', '106');
  s.fee('2026-12-17', '0');
  s.post('2026-12-17');
  return s.input;
}
