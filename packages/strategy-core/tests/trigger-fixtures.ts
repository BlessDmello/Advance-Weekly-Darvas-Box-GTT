import {
  CAR_POLICY_VERSION,
  DMA_POLICY_VERSION,
  DARVAS_LIFECYCLE_POLICY_VERSION,
  DARVAS_WEEKLY_POLICY_VERSION,
  indicatorLineageSchema,
} from '@darvas/contracts';
import type {
  DarvasMarketInput,
  TriggerEligibility,
  TriggerIdentity,
  TriggerObservationEvidence,
  EligibilityInput,
  CarInput,
} from '@darvas/contracts';
import { car, dma, eligibility, darvas } from '@darvas/strategy-core';
import { syntheticEligibilityInput } from './eligibility-fixtures.js';

export const syntheticTriggerIdentity: TriggerIdentity = {
  ownerId: '1'.repeat(24),
  portfolioId: '2'.repeat(24),
  stateId: '3'.repeat(24),
  stockId: 'a'.repeat(24),
  policyVersion: DARVAS_LIFECYCLE_POLICY_VERSION,
};
/** Explicitly artificial calendar/prices. Weekdays here are a fixture construction rule, not NSE evidence. */
export function triggerMarket(evaluationSession = '2026-11-23'): DarvasMarketInput {
  const context: DarvasMarketInput['context'] = {
    stock: { stockId: 'a'.repeat(24), exchange: 'NSE', symbol: 'SYNTH&TEST', series: 'EQ' },
    datasetRevision: 7,
    contentHash: 'b'.repeat(64),
    calendarSource: 'ARTIFICIAL trigger calendar',
    calendarVersion: 'synthetic-trigger-calendar-v1',
    referenceVersion: 'synthetic-trigger-reference-v1',
    priceBasis: 'ADJUSTED',
    adjustmentVersion: 'synthetic-adjustment-v1',
    priceProvenanceVerified: true,
    calculationPolicyVersion: DARVAS_WEEKLY_POLICY_VERSION,
  };
  const dates: string[] = [];
  for (
    let n = Date.parse('2025-11-01T00:00:00Z');
    n <= Date.parse('2026-12-06T00:00:00Z');
    n += 86_400_000
  )
    dates.push(new Date(n).toISOString().slice(0, 10));
  const days = dates.map((sessionDate) => {
    const weekday = new Date(`${sessionDate}T00:00:00Z`).getUTCDay();
    const isOpen = weekday > 0 && weekday < 6;
    return {
      exchange: 'NSE' as const,
      sessionDate,
      isOpen,
      sessionType: isOpen ? ('REGULAR' as const) : ('CLOSED' as const),
      closeTimeLocal: isOpen ? '15:30' : null,
      timezone: 'Asia/Kolkata' as const,
      calendarSource: context.calendarSource!,
      calendarVersion: context.calendarVersion!,
    };
  });
  return {
    evaluationSession,
    context,
    calendar: {
      verified: true,
      coverage: { from: dates[0]!, to: dates.at(-1)! },
      completedThroughSession: evaluationSession,
      days,
    },
    observations: days
      .filter((day) => day.isOpen)
      .map((day) => ({
        stockId: context.stock.stockId,
        datasetRevision: 7,
        sessionDate: day.sessionDate,
        high:
          day.sessionDate === '2026-01-05'
            ? '300'
            : day.sessionDate < '2026-11-23'
              ? '110'
              : day.sessionDate === '2026-11-23' || day.sessionDate >= '2026-11-30'
                ? '115'
                : '109',
        priceBasis: 'ADJUSTED' as const,
        adjustmentVersion: context.adjustmentVersion,
      })),
  };
}
export function triggerEvidence(date = '2026-11-23'): TriggerObservationEvidence {
  return {
    observationId: `synthetic-daily-${date}`,
    verified: true,
    completedAt: `${date}T10:00:00Z`,
    availableAt: `${date}T10:01:00Z`,
    // Artificial simultaneous completion/assessment/touch boundary, NOT provider or intraday proof.
    firstTouchAt: `${date}T10:00:00Z`,
    firstTouchVerified: true,
    touchEvidenceId: `synthetic-touch-${date}`,
  };
}
export function triggerGate(
  market = triggerMarket(),
  change?: (input: EligibilityInput) => void,
): TriggerEligibility {
  const observations = market.observations
    .filter((row) => row.sessionDate <= market.evaluationSession)
    .map((row, i) => {
      const cents = 10000n + BigInt(i);
      return { ...row, close: `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}` };
    });
  const carInput: CarInput = {
    ...market,
    observations,
    context: { ...market.context, calculationPolicyVersion: CAR_POLICY_VERSION },
  };
  const lineage = indicatorLineageSchema.strip().parse(market.context);
  const dmaInput = {
    ...market,
    observations: observations.map((row) => ({
      stockId: row.stockId,
      datasetRevision: row.datasetRevision,
      sessionDate: row.sessionDate,
      close: row.close,
      priceBasis: row.priceBasis,
      adjustmentVersion: row.adjustmentVersion,
    })),
    context: { ...lineage, calculationPolicyVersion: DMA_POLICY_VERSION },
  };
  const template = syntheticEligibilityInput().readiness;
  const input: EligibilityInput = {
    car: car.calculateCar(carInput),
    dma: dma.calculateDma(dmaInput),
    readiness: {
      ...template,
      evaluationSession: market.evaluationSession,
      context: lineage,
      completedThroughSession: market.evaluationSession,
      quality: {
        ...template.quality,
        expectedSession: market.evaluationSession,
        latestSession: market.evaluationSession,
        calendarVersion: market.context.calendarVersion,
      },
      publication: {
        ...template.publication,
        datasetRevision: market.context.datasetRevision,
        contentHash: market.context.contentHash,
        asOfSession: market.evaluationSession,
      },
    },
  };
  change?.(input);
  return {
    result: eligibility.calculateEligibility(input),
    authorityVerified: true,
    authorityEvidenceId: 'artificial-test-only-independent-review',
    establishedAt: `${market.evaluationSession}T10:00:00Z`,
    validUntil: `${market.evaluationSession}T11:00:00Z`,
  };
}
export function triggerCreation(market = triggerMarket()) {
  return {
    identity: { ...syntheticTriggerIdentity },
    candidate: darvas.calculateWeeklyCandidate(market),
    candidateKnownAt: '2026-11-20T10:01:00Z',
    reference: { state: 'UNINITIALIZED' as const },
    decisionAt: `${market.evaluationSession}T10:02:00Z`,
    previous: null,
  };
}
export function triggerCommand(market = triggerMarket(), gate = triggerGate(market)) {
  return {
    type: 'OBSERVE' as const,
    candidate: darvas.calculateWeeklyCandidate(market),
    market,
    evidence: triggerEvidence(market.evaluationSession),
    gate,
    decisionAt: `${market.evaluationSession}T10:02:00Z`,
  };
}
