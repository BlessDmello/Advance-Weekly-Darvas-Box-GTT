import { CAR_POLICY_VERSION, DMA_POLICY_VERSION } from '@darvas/contracts';
import type { EligibilityInput, IndicatorLineage, DmaInput } from '@darvas/contracts';
import { syntheticCarInput } from './car-fixtures.js';

// Synthetic result DTOs, not real publication/approval evidence or spreadsheet golden data.
export function syntheticEligibilityInput(): EligibilityInput {
  const evaluationSession = '2026-11-27';
  const context: IndicatorLineage = {
    stock: { stockId: 'a'.repeat(24), exchange: 'NSE', symbol: 'SYNTH&TEST', series: 'EQ' },
    datasetRevision: 7,
    contentHash: 'b'.repeat(64),
    calendarSource: 'Synthetic CAR test calendar',
    calendarVersion: 'synthetic-calendar-v1',
    referenceVersion: 'synthetic-reference-v1',
    priceBasis: 'ADJUSTED',
    adjustmentVersion: 'synthetic-adjustment-v1',
  };
  const window = <N extends 50 | 100 | 200>(n: N) => ({
    requiredSessions: n,
    expectedSessions: n,
    availableSessions: n,
    fromSession: new Date(Date.parse(`${evaluationSession}T00:00:00Z`) - (n - 1) * 86_400_000)
      .toISOString()
      .slice(0, 10),
    missingSessions: [],
    value: '100',
  });
  // CLOSE 92..101 has exact anchored means 92,92.5,..96.5.
  const means = [
    ['92', '1', '92'],
    ['185', '2', '92.5'],
    ['93', '1', '93'],
    ['187', '2', '93.5'],
    ['94', '1', '94'],
    ['189', '2', '94.5'],
    ['95', '1', '95'],
    ['191', '2', '95.5'],
    ['96', '1', '96'],
    ['193', '2', '96.5'],
  ];
  return {
    readiness: {
      evaluationSession,
      context,
      independentlyVerified: true,
      priceProvenanceVerified: true,
      completedThroughSession: evaluationSession,
      quality: {
        valid: true,
        complete: true,
        freshness: 'FRESH',
        expectedSession: evaluationSession,
        latestSession: evaluationSession,
        calendarVersion: context.calendarVersion,
        missingSessions: [],
        missingSessionCount: 0,
        blockingErrorCount: 0,
        warningCount: 0,
      },
      publication: {
        verified: true,
        datasetRevision: 7,
        contentHash: context.contentHash,
        asOfSession: evaluationSession,
        derivedStatus: 'READY',
      },
    },
    dma: {
      evaluationSession,
      context: {
        ...context,
        stock: { ...context.stock },
        calculationPolicyVersion: DMA_POLICY_VERSION,
      },
      availability: 'AVAILABLE',
      reasons: [],
      cmp: '101',
      sma50: window(50),
      sma100: window(100),
      sma200: window(200),
      classification: 'BULL',
      distance200Pct: { numerator: '1', denominator: '1' },
      comparisons: {
        cmpToSma50: 1,
        cmpToSma100: 1,
        cmpToSma200: 1,
        distanceToBullLower: 1,
        distanceToBullUpper: -1,
        distanceToBearLower: 1,
        distanceToBearUpper: 1,
        bullBand: { lower: '0.01', upper: '10', inclusive: true },
        bearBand: { lower: '-10', upper: '-0.01', inclusive: true },
      },
    },
    car: {
      evaluationSession,
      context: {
        ...context,
        stock: { ...context.stock },
        calculationPolicyVersion: CAR_POLICY_VERSION,
        priceProvenanceVerified: true,
      },
      lookback: { from: '2025-11-28', to: evaluationSession, inclusive: true },
      availability: 'AVAILABLE',
      classification: 'BUY_AVERAGE_OUT',
      reasons: [],
      anchor: { sessionDate: '2026-11-18', high: '200' },
      anchorEvidence: { highestHigh: '200', candidateSessions: ['2026-11-18'] },
      counts: {
        expectedHighSessions: 200,
        observedHighSessions: 200,
        expectedAnchoredCloses: 10,
        genuineAnchoredCloses: 10,
      },
      missingHighSessions: [],
      missingCloseSessions: [],
      latestMeans: means.map(([numerator, denominator, exactDecimal], i) => ({
        sessionDate: `2026-11-${18 + i}`,
        observationCount: i + 1,
        value: { numerator: numerator!, denominator: denominator! },
        exactDecimal: exactDecimal!,
      })),
      comparisons: Array<boolean>(9).fill(true),
    },
  };
}

// One consistent, independently specified source series for the real-library composition test:
// 150*100 + 40*100.875 + sum(92..101) = 20000; latest 50/100/200 means are all 100.
// CMP=101 => +1%; unique HIGH=200 starts 10 linear closes, whose anchored means rise.
export function syntheticJointIndicatorInputs() {
  const car = syntheticCarInput([
    ...Array<string>(150).fill('100'),
    ...Array<string>(40).fill('100.875'),
    '92',
    '93',
    '94',
    '95',
    '96',
    '97',
    '98',
    '99',
    '100',
    '101',
  ]);
  car.observations.forEach((row, i) => {
    row.high = i === 190 ? '200' : '150';
  });
  const dma: DmaInput = {
    evaluationSession: car.evaluationSession,
    context: {
      ...syntheticEligibilityInput().readiness.context,
      calculationPolicyVersion: DMA_POLICY_VERSION,
    },
    calendar: car.calendar,
    observations: car.observations.map((row) => ({
      stockId: row.stockId,
      datasetRevision: row.datasetRevision,
      sessionDate: row.sessionDate,
      close: row.close!,
      priceBasis: row.priceBasis,
      adjustmentVersion: row.adjustmentVersion,
    })),
  };
  return { dma, car };
}
