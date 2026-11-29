import { describe, expect, it } from 'vitest';
import {
  DMA_POLICY_VERSION,
  dmaInputSchema,
  dmaResultSchema,
  exactDecimalTextSchema,
  exactRationalSchema,
} from './indicators.js';

const context = {
  stock: { stockId: 'a'.repeat(24), exchange: 'NSE', symbol: 'SYNTH', series: 'EQ' },
  datasetRevision: 2,
  contentHash: 'b'.repeat(64),
  calendarSource: 'Synthetic only',
  calendarVersion: 'test-v1',
  referenceVersion: 'test-reference-v1',
  priceBasis: 'ADJUSTED',
  adjustmentVersion: 'test-adjustment-v1',
  calculationPolicyVersion: DMA_POLICY_VERSION,
};
const day = {
  exchange: 'NSE',
  sessionDate: '2025-01-01',
  isOpen: true,
  sessionType: 'REGULAR',
  closeTimeLocal: '15:30',
  timezone: 'Asia/Kolkata',
  calendarSource: 'Synthetic only',
  calendarVersion: 'test-v1',
};
const input = {
  evaluationSession: '2025-01-01',
  context,
  calendar: {
    verified: true,
    coverage: { from: '2025-01-01', to: '2025-01-01' },
    completedThroughSession: '2025-01-01',
    days: [day],
  },
  observations: [
    {
      stockId: context.stock.stockId,
      datasetRevision: 2,
      sessionDate: '2025-01-01',
      close: '100.00',
      priceBasis: 'ADJUSTED',
      adjustmentVersion: 'test-adjustment-v1',
    },
  ],
};
const window = (requiredSessions: number) => ({
  requiredSessions,
  expectedSessions: requiredSessions,
  availableSessions: requiredSessions,
  fromSession: '2024-01-01',
  missingSessions: [],
  value: '100',
});
const result = {
  evaluationSession: '2025-01-01',
  context,
  availability: 'AVAILABLE',
  reasons: [],
  cmp: '100.00',
  sma50: window(50),
  sma100: window(100),
  sma200: window(200),
  classification: 'UNCONFIRMED',
  distance200Pct: { numerator: '0', denominator: '1' },
  comparisons: {
    cmpToSma50: 0,
    cmpToSma100: 0,
    cmpToSma200: 0,
    distanceToBullLower: -1,
    distanceToBullUpper: -1,
    distanceToBearLower: 1,
    distanceToBearUpper: 1,
    bullBand: { lower: '0.01', upper: '10', inclusive: true },
    bearBand: { lower: '-10', upper: '-0.01', inclusive: true },
  },
};
describe('additive browser-safe indicator DTOs', () => {
  it('accepts explicit input identity, reference and decimal metadata without certifying its truth', () => {
    expect(dmaInputSchema.safeParse(input).success).toBe(true);
    expect(
      dmaInputSchema.safeParse({
        ...input,
        calendar: { ...input.calendar, verified: false, coverage: null },
      }).success,
    ).toBe(true);
  });
  it('requires complete context and an explicit supported policy version', () => {
    expect(dmaInputSchema.safeParse({ ...input, context: {} }).success).toBe(false);
    expect(
      dmaInputSchema.safeParse({
        ...input,
        context: { ...context, calculationPolicyVersion: 'automatic' },
      }).success,
    ).toBe(false);
    expect(
      dmaInputSchema.safeParse({ ...input, context: { ...context, contentHash: 'unverified' } })
        .success,
    ).toBe(false);
    expect(
      dmaInputSchema.safeParse({ ...input, context: { ...context, referenceVersion: ' ' } })
        .success,
    ).toBe(false);
  });
  it.each([1, '0', '-1', '1,000', '1e2'])(
    'rejects noncanonical/nonpositive source price %s',
    (close) => {
      expect(
        dmaInputSchema.safeParse({ ...input, observations: [{ ...input.observations[0], close }] })
          .success,
      ).toBe(false);
    },
  );
  it('preserves precise source text, and represents recurring results as JSON-safe reduced fractions', () => {
    expect(dmaInputSchema.parse(input).observations[0]?.close).toBe('100.00');
    expect(exactDecimalTextSchema.safeParse('-0.0000').success).toBe(true);
    expect(exactRationalSchema.parse({ numerator: '-1', denominator: '3' })).toEqual({
      numerator: '-1',
      denominator: '3',
    });
    expect(dmaResultSchema.parse(JSON.parse(JSON.stringify(result)))).toEqual(result);
  });
  it.each([
    { numerator: '1', denominator: '0' },
    { numerator: '1', denominator: '-3' },
    { numerator: '2', denominator: '4' },
    { numerator: '0', denominator: '3' },
    { numerator: '-0', denominator: '1' },
    { numerator: 1, denominator: '3' },
    { numerator: '1e3', denominator: '1' },
  ])('rejects invalid or nonreduced ratio %j', (ratio) => {
    expect(exactRationalSchema.safeParse(ratio).success).toBe(false);
  });
  it('does not apply the source Decimal128 precision limit to exact calculated means', () => {
    expect(
      dmaResultSchema.safeParse({
        ...result,
        sma50: { ...result.sma50, value: '1.000000000000000000000000000000000001' },
      }).success,
    ).toBe(true);
  });
  it('bounds ratio strings before BigInt refinement, including oversized otherwise-valid integers', () => {
    expect(
      exactRationalSchema.safeParse({ numerator: '1'.repeat(513), denominator: '1' }).success,
    ).toBe(false);
    expect(
      exactRationalSchema.safeParse({ numerator: '1', denominator: '9'.repeat(513) }).success,
    ).toBe(false);
  });
  it.each([
    { ...result, cmp: null },
    { ...result, distance200Pct: null },
    { ...result, comparisons: null },
    { ...result, classification: 'INSUFFICIENT_DATA' },
    { ...result, sma200: { ...result.sma200, value: null } },
    { ...result, context: { ...context, priceBasis: 'RAW' } },
    { ...result, context: { ...context, referenceVersion: null } },
    { ...result, reasons: ['CALENDAR_UNVERIFIED'] },
  ])('refuses an available result without complete required evidence', (value) => {
    expect(dmaResultSchema.safeParse(value).success).toBe(false);
  });
  it('retains partial averages without classifying unavailable history as Unconfirmed', () => {
    const partial = {
      ...result,
      availability: 'INSUFFICIENT_DATA',
      classification: 'INSUFFICIENT_DATA',
      reasons: ['HISTORY_SHORT_200'],
      distance200Pct: null,
      comparisons: null,
      sma200: { ...result.sma200, expectedSessions: 199, availableSessions: 199, value: null },
    };
    expect(dmaResultSchema.safeParse(partial).success).toBe(true);
    expect(dmaResultSchema.safeParse({ ...partial, classification: 'UNCONFIRMED' }).success).toBe(
      false,
    );
    expect(dmaResultSchema.safeParse({ ...partial, reasons: [] }).success).toBe(false);
    expect(
      dmaResultSchema.safeParse({ ...partial, reasons: ['HISTORY_SHORT_200', 'HISTORY_SHORT_200'] })
        .success,
    ).toBe(false);
  });
  it('distinguishes unknown counts from real missing sessions', () => {
    const bad = { ...result, sma200: { ...result.sma200, expectedSessions: null } };
    expect(dmaResultSchema.safeParse(bad).success).toBe(false);
    expect(
      dmaResultSchema.safeParse({
        ...result,
        sma50: { ...result.sma50, availableSessions: 49, value: null, missingSessions: [] },
      }).success,
    ).toBe(false);
  });
  it('rejects extra readiness/eligibility flags and excessive input bounds', () => {
    expect(dmaResultSchema.safeParse({ ...result, screeningEligible: true }).success).toBe(false);
    expect(
      dmaInputSchema.safeParse({
        ...input,
        observations: Array(20_001).fill(input.observations[0]),
      }).success,
    ).toBe(false);
  });
});
