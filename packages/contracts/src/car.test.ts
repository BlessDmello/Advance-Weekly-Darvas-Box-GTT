import { describe, expect, it } from 'vitest';
import {
  CAR_POLICY_VERSION,
  carInputSchema,
  carMeanSchema,
  carObservationSchema,
  carResultSchema,
} from './car.js';
import type { CarResult } from './car.js';

// Independent DTO example: arithmetic progression 1..10 has prefix means (n+1)/2.
function example(): CarResult {
  const means = [
    ['1', '1', '1'],
    ['3', '2', '1.5'],
    ['2', '1', '2'],
    ['5', '2', '2.5'],
    ['3', '1', '3'],
    ['7', '2', '3.5'],
    ['4', '1', '4'],
    ['9', '2', '4.5'],
    ['5', '1', '5'],
    ['11', '2', '5.5'],
  ];
  return {
    evaluationSession: '2026-11-27',
    context: {
      stock: { stockId: 'a'.repeat(24), exchange: 'NSE', symbol: 'SYNTH', series: 'EQ' },
      datasetRevision: 1,
      contentHash: 'b'.repeat(64),
      calendarSource: 'Synthetic',
      calendarVersion: 'test-v1',
      referenceVersion: 'test-ref-v1',
      priceBasis: 'ADJUSTED',
      adjustmentVersion: 'test-adjusted-v1',
      priceProvenanceVerified: true,
      calculationPolicyVersion: CAR_POLICY_VERSION,
    },
    lookback: { from: '2025-11-28', to: '2026-11-27', inclusive: true },
    availability: 'AVAILABLE',
    classification: 'BUY_AVERAGE_OUT',
    reasons: [],
    anchor: { sessionDate: '2026-11-18', high: '100' },
    anchorEvidence: { highestHigh: '100', candidateSessions: ['2026-11-18'] },
    counts: {
      expectedHighSessions: 10,
      observedHighSessions: 10,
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
  };
}
describe('additive browser-safe CAR contracts', () => {
  it('round-trips exact JSON evidence', () => {
    const dto = example();
    expect(carResultSchema.parse(JSON.parse(JSON.stringify(dto)))).toEqual(dto);
  });
  it('accepts an explicitly unavailable input context without treating it as approved', () => {
    const dto = example();
    dto.context.priceBasis = 'UNKNOWN';
    dto.context.priceProvenanceVerified = false;
    expect(
      carInputSchema.safeParse({
        evaluationSession: dto.evaluationSession,
        context: dto.context,
        calendar: { verified: false, coverage: null, completedThroughSession: null, days: [] },
        observations: [],
      }).success,
    ).toBe(true);
  });
  it.each([
    [
      'missing provenance flag',
      (r: CarResult) => {
        delete (r.context as Partial<CarResult['context']>).priceProvenanceVerified;
      },
    ],
    [
      'wrong policy version',
      (r: CarResult) => {
        Object.assign(r.context, { calculationPolicyVersion: 'other' });
      },
    ],
    [
      'RAW ready result',
      (r: CarResult) => {
        r.context.priceBasis = 'RAW';
      },
    ],
    [
      'unverified ready result',
      (r: CarResult) => {
        r.context.priceProvenanceVerified = false;
      },
    ],
    [
      'missing adjustment',
      (r: CarResult) => {
        r.context.adjustmentVersion = null;
      },
    ],
    [
      'missing lineage',
      (r: CarResult) => {
        r.context.referenceVersion = null;
      },
    ],
    [
      'wrong boundary',
      (r: CarResult) => {
        r.lookback.from = '2025-11-27';
      },
    ],
    [
      'wrong evaluation',
      (r: CarResult) => {
        r.evaluationSession = '2026-11-26';
      },
    ],
    [
      'unavailable with means',
      (r: CarResult) => {
        r.availability = 'UNAVAILABLE';
        r.classification = 'UNAVAILABLE';
        r.reasons = ['CALENDAR_UNVERIFIED'];
      },
    ],
    [
      'false success',
      (r: CarResult) => {
        r.comparisons[0] = false;
      },
    ],
    [
      'missing comparison',
      (r: CarResult) => {
        r.comparisons.pop();
      },
    ],
    [
      'missing mean',
      (r: CarResult) => {
        r.latestMeans.pop();
      },
    ],
    [
      'missing anchor',
      (r: CarResult) => {
        r.anchor = null;
      },
    ],
    [
      'two anchors',
      (r: CarResult) => {
        r.anchorEvidence.candidateSessions.push('2026-11-19');
      },
    ],
    [
      'missing observations',
      (r: CarResult) => {
        r.counts.genuineAnchoredCloses = 9;
      },
    ],
    [
      'skipped prefix',
      (r: CarResult) => {
        r.latestMeans[0]!.observationCount = 2;
      },
    ],
    [
      'incorrect mean decimal',
      (r: CarResult) => {
        r.latestMeans[0]!.exactDecimal = '2';
      },
    ],
    [
      'duplicate mean date',
      (r: CarResult) => {
        r.latestMeans[1]!.sessionDate = r.latestMeans[0]!.sessionDate;
      },
    ],
    [
      'nonpositive mean',
      (r: CarResult) => {
        r.latestMeans[0]!.value = { numerator: '0', denominator: '1' };
      },
    ],
  ] as const)('rejects %s', (label, mutate) => {
    const dto = example();
    mutate(dto);
    expect(carResultSchema.safeParse(dto).success).toBe(false);
  });
  it.each([
    { numerator: 'x', denominator: '1' },
    { numerator: '1', denominator: '0' },
    { numerator: '2', denominator: '4' },
    { numerator: '1', denominator: 'x' },
    { numerator: '1'.repeat(513), denominator: '1' },
  ])('rejects malformed rational evidence without throwing native BigInt errors', (value) => {
    expect(
      carMeanSchema.safeParse({
        sessionDate: '2026-11-27',
        observationCount: 3,
        value,
        exactDecimal: null,
      }).success,
    ).toBe(false);
  });
  it('accepts a recurring rational with no fabricated decimal', () => {
    expect(
      carMeanSchema.safeParse({
        sessionDate: '2026-11-27',
        observationCount: 3,
        value: { numerator: '4', denominator: '3' },
        exactDecimal: null,
      }).success,
    ).toBe(true);
  });
  it('rejects an anchored count exceeding total HIGH coverage', () => {
    const dto = example();
    dto.counts.expectedHighSessions = dto.counts.observedHighSessions = 9;
    expect(carResultSchema.safeParse(dto).success).toBe(false);
  });
  it.each(['High', 'NaN', '1e3', '1,000', '-2', '0'])(
    'rejects malformed HIGH/header %s',
    (high) => {
      const dto = example();
      expect(
        carObservationSchema.safeParse({
          stockId: dto.context.stock.stockId,
          datasetRevision: 1,
          sessionDate: '2026-11-27',
          high,
          close: '1',
          priceBasis: 'ADJUSTED',
          adjustmentVersion: 'v1',
        }).success,
      ).toBe(false);
    },
  );
});
