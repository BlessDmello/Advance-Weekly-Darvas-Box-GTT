import { describe, expect, it } from 'vitest';
import {
  ELIGIBILITY_POLICY_VERSION,
  eligibilityInputSchema,
  eligibilityResultSchema,
  eligibilityReadinessSchema,
  sameIndicatorLineage,
} from './eligibility.js';
import type { EligibilityResult } from './eligibility.js';

// Independent contract fixture: no indicator has been calculated, despite quality evidence.
function example(): EligibilityResult {
  const context = {
    stock: { stockId: 'a'.repeat(24), exchange: 'NSE' as const, symbol: 'SYNTH', series: 'EQ' },
    datasetRevision: 7,
    contentHash: 'b'.repeat(64),
    calendarSource: 'Synthetic',
    calendarVersion: 'v1',
    referenceVersion: 'ref-v1',
    priceBasis: 'ADJUSTED' as const,
    adjustmentVersion: 'adjusted-v1',
  };
  return {
    evaluationSession: '2026-11-27',
    context,
    policyVersions: { eligibility: ELIGIBILITY_POLICY_VERSION, dma: null, car: null },
    status: 'INSUFFICIENT_DATA',
    eligible: false,
    reasons: ['DMA_RESULT_MISSING', 'CAR_RESULT_MISSING'],
    dma: null,
    car: null,
    readiness: {
      evaluationSession: '2026-11-27',
      context: structuredClone(context),
      independentlyVerified: true,
      priceProvenanceVerified: true,
      completedThroughSession: '2026-11-27',
      quality: {
        valid: true,
        complete: true,
        freshness: 'FRESH',
        expectedSession: '2026-11-27',
        latestSession: '2026-11-27',
        calendarVersion: 'v1',
        missingSessions: [],
        missingSessionCount: 0,
        blockingErrorCount: 0,
        warningCount: 0,
      },
      publication: {
        verified: true,
        datasetRevision: 7,
        contentHash: 'b'.repeat(64),
        asOfSession: '2026-11-27',
        derivedStatus: 'READY',
      },
    },
  };
}
describe('additive eligibility evidence contracts', () => {
  it('preserves explicit missing results and exact JSON lineage', () => {
    const value = example();
    expect(eligibilityResultSchema.parse(JSON.parse(JSON.stringify(value)))).toEqual(value);
  });
  it('reuses input schemas and does not require a database publication mutation', () => {
    const value = example();
    expect(
      eligibilityInputSchema.parse({ readiness: value.readiness, dma: null, car: null }).readiness
        .publication.derivedStatus,
    ).toBe('READY');
  });
  it.each(['READY', 'DEFERRED', 'UNKNOWN'] as const)(
    'represents %s evidence without approving it',
    (derivedStatus) => {
      const value = example().readiness;
      value.publication.derivedStatus = derivedStatus;
      value.independentlyVerified = false;
      expect(eligibilityReadinessSchema.safeParse(value).success).toBe(true);
    },
  );
  it.each([
    [
      'false eligible flag',
      (r: EligibilityResult) => {
        r.eligible = true;
      },
    ],
    [
      'false positive without indicators',
      (r: EligibilityResult) => {
        r.status = 'ELIGIBLE';
        r.eligible = true;
        r.reasons = [];
      },
    ],
    [
      'negative without calculated indicators',
      (r: EligibilityResult) => {
        r.status = 'NOT_ELIGIBLE';
        r.reasons = ['DMA_NOT_BULL'];
      },
    ],
    [
      'unknown policy',
      (r: EligibilityResult) => {
        Object.assign(r.policyVersions, { eligibility: 'other' });
      },
    ],
    [
      'unknown reason',
      (r: EligibilityResult) => {
        Object.assign(r, { reasons: ['invented'] });
      },
    ],
    [
      'empty unavailable reason',
      (r: EligibilityResult) => {
        r.status = 'UNAVAILABLE';
        r.reasons = [];
      },
    ],
    [
      'duplicates',
      (r: EligibilityResult) => {
        r.reasons = ['DMA_RESULT_MISSING', 'DMA_RESULT_MISSING'];
      },
    ],
    [
      'wrong result stock',
      (r: EligibilityResult) => {
        r.context.stock.symbol = 'OTHER';
      },
    ],
    [
      'wrong result revision',
      (r: EligibilityResult) => {
        r.context.datasetRevision = 8;
      },
    ],
    [
      'wrong result evaluation',
      (r: EligibilityResult) => {
        r.evaluationSession = '2026-11-26';
      },
    ],
    [
      'fabricated present DMA version',
      (r: EligibilityResult) => {
        r.policyVersions.dma = 'dma-adjusted-exact-v1';
      },
    ],
    [
      'blocker disguised as missing data',
      (r: EligibilityResult) => {
        r.reasons = ['DERIVED_PROCESSING_DEFERRED'];
      },
    ],
    [
      'missing data disguised as unavailable',
      (r: EligibilityResult) => {
        r.status = 'UNAVAILABLE';
      },
    ],
  ] as const)('rejects %s', (label, mutate) => {
    const value = example();
    mutate(value);
    expect(eligibilityResultSchema.safeParse(value).success).toBe(false);
  });
  it('does not infer missing required readiness evidence', () => {
    const value = example().readiness;
    delete (value as Partial<typeof value>).independentlyVerified;
    expect(eligibilityReadinessSchema.safeParse(value).success).toBe(false);
  });
  it('rejects FRESH quality with unequal expected/latest sessions', () => {
    const value = example().readiness;
    value.quality.expectedSession = '2026-11-30';
    expect(eligibilityReadinessSchema.safeParse(value).success).toBe(false);
  });
  it('rejects complete quality with missing sessions', () => {
    const value = example().readiness;
    value.quality.missingSessions = ['2026-11-21'];
    value.quality.missingSessionCount = 1;
    expect(eligibilityReadinessSchema.safeParse(value).success).toBe(false);
  });
  it('compares identity independent of object insertion order', () => {
    const c = example().context;
    expect(
      sameIndicatorLineage(c, Object.fromEntries(Object.entries(c).reverse()) as typeof c),
    ).toBe(true);
    expect(sameIndicatorLineage(c, { ...c, stock: { ...c.stock, series: 'BE' } })).toBe(false);
  });
});
