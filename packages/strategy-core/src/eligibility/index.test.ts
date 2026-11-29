/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import type {
  EligibilityInput,
  EligibilityReason,
  CarResult,
  DmaResult,
  IndicatorLineage,
} from '@darvas/contracts';
import { calculateEligibility } from './index.js';
import { calculateDma } from '../dma/index.js';
import { calculateCar } from '../car/index.js';
import {
  syntheticEligibilityInput,
  syntheticJointIndicatorInputs,
} from '../../tests/eligibility-fixtures.js';

function negativeDma(input: EligibilityInput, classification: 'BEAR' | 'UNCONFIRMED') {
  const dma = input.dma!;
  dma.classification = classification;
  if (classification === 'BEAR') {
    dma.sma50.value = dma.sma100.value = dma.sma200.value = '102';
    dma.distance200Pct = { numerator: '-50', denominator: '51' };
    Object.assign(dma.comparisons!, {
      cmpToSma50: -1,
      cmpToSma100: -1,
      cmpToSma200: -1,
      distanceToBullLower: -1,
      distanceToBullUpper: -1,
      distanceToBearLower: 1,
      distanceToBearUpper: -1,
    });
  } else {
    dma.sma50.value = dma.sma100.value = dma.sma200.value = '101';
    dma.distance200Pct = { numerator: '0', denominator: '1' };
    Object.assign(dma.comparisons!, {
      cmpToSma50: 0,
      cmpToSma100: 0,
      cmpToSma200: 0,
      distanceToBullLower: -1,
      distanceToBullUpper: -1,
      distanceToBearLower: 1,
      distanceToBearUpper: 1,
    });
  }
}
function negativeCar(input: EligibilityInput) {
  const car = input.car!;
  car.classification = 'AVOID_HOLD';
  car.comparisons.fill(false);
  car.latestMeans.forEach((mean) => {
    mean.value = { numerator: '101', denominator: '1' };
    mean.exactDecimal = '101';
  });
}
function dmaUnavailable(input: EligibilityInput, reasons: DmaResult['reasons']) {
  Object.assign(input.dma!, {
    availability: 'INSUFFICIENT_DATA',
    classification: 'INSUFFICIENT_DATA',
    reasons,
    distance200Pct: null,
    comparisons: null,
  });
  if (reasons.includes('HISTORY_SHORT_200'))
    Object.assign(input.dma!.sma200, {
      expectedSessions: 199,
      availableSessions: 199,
      value: null,
    });
  if (reasons.includes('MISSING_EXPECTED_CLOSE'))
    Object.assign(input.dma!.sma200, {
      availableSessions: 199,
      missingSessions: [input.dma!.sma200.fromSession!],
      value: null,
    });
}
function carUnavailable(input: EligibilityInput, reasons: CarResult['reasons']) {
  Object.assign(input.car!, {
    availability: 'UNAVAILABLE',
    classification: 'UNAVAILABLE',
    reasons,
    latestMeans: [],
    comparisons: [],
  });
}
function fails(input: EligibilityInput, reason: EligibilityReason, status = 'UNAVAILABLE') {
  const result = calculateEligibility(input);
  expect(result.eligible).toBe(false);
  expect(result.status).toBe(status);
  expect(result.reasons).toContain(reason);
  return result;
}
describe('independently specified combined eligibility truth table', () => {
  it.each([
    ['BULL', 'BUY_AVERAGE_OUT', true, 'ELIGIBLE'],
    ['BULL', 'AVOID_HOLD', true, 'NOT_ELIGIBLE'],
    ['BEAR', 'BUY_AVERAGE_OUT', true, 'NOT_ELIGIBLE'],
    ['BEAR', 'AVOID_HOLD', true, 'NOT_ELIGIBLE'],
    ['UNCONFIRMED', 'BUY_AVERAGE_OUT', true, 'NOT_ELIGIBLE'],
    ['UNCONFIRMED', 'AVOID_HOLD', true, 'NOT_ELIGIBLE'],
    ['BULL', 'BUY_AVERAGE_OUT', false, 'UNAVAILABLE'],
    ['BULL', 'AVOID_HOLD', false, 'UNAVAILABLE'],
    ['BEAR', 'BUY_AVERAGE_OUT', false, 'UNAVAILABLE'],
    ['BEAR', 'AVOID_HOLD', false, 'UNAVAILABLE'],
    ['UNCONFIRMED', 'BUY_AVERAGE_OUT', false, 'UNAVAILABLE'],
    ['UNCONFIRMED', 'AVOID_HOLD', false, 'UNAVAILABLE'],
  ] as const)('%s + %s + fresh=%s => %s', (dma, car, fresh, status) => {
    const input = syntheticEligibilityInput();
    if (dma !== 'BULL') negativeDma(input, dma);
    if (car === 'AVOID_HOLD') negativeCar(input);
    if (!fresh) {
      input.readiness.quality.freshness = 'STALE';
      input.readiness.quality.expectedSession = '2026-11-30';
    }
    const result = calculateEligibility(input);
    expect(result.status).toBe(status);
    expect(result.eligible).toBe(status === 'ELIGIBLE');
    expect(result.dma).toEqual(input.dma);
    expect(result.car).toEqual(input.car);
  });
  it('keeps both valid negative reasons', () => {
    const input = syntheticEligibilityInput();
    negativeDma(input, 'BEAR');
    negativeCar(input);
    expect(calculateEligibility(input).reasons).toEqual(['DMA_NOT_BULL', 'CAR_NOT_CONFIRMED']);
  });
  it('does not require SMA ordering', () => {
    const input = syntheticEligibilityInput();
    input.dma!.sma50.value = '100.5';
    input.dma!.sma100.value = '100.75';
    expect(calculateEligibility(input).status).toBe('ELIGIBLE');
  });
  it('composes the actual engines over one synthetic series without recalculating either', () => {
    const source = syntheticJointIndicatorInputs();
    const input = syntheticEligibilityInput();
    input.dma = calculateDma(source.dma);
    input.car = calculateCar(source.car);
    const result = calculateEligibility(input);
    expect(result.status).toBe('ELIGIBLE');
    expect(result.dma!.classification).toBe('BULL');
    expect(result.car!.classification).toBe('BUY_AVERAGE_OUT');
  });
});
describe('independent readiness and precedence', () => {
  it.each([
    [
      'READINESS_UNVERIFIED',
      (i: EligibilityInput) => {
        i.readiness.independentlyVerified = false;
      },
    ],
    [
      'PRICE_PROVENANCE_UNVERIFIED',
      (i: EligibilityInput) => {
        i.readiness.priceProvenanceVerified = false;
      },
    ],
    [
      'COMPLETION_UNVERIFIED',
      (i: EligibilityInput) => {
        i.readiness.completedThroughSession = null;
      },
    ],
    [
      'EVALUATION_SESSION_INCOMPLETE',
      (i: EligibilityInput) => {
        i.readiness.completedThroughSession = '2026-11-26';
      },
    ],
    [
      'REFERENCE_UNVERIFIED',
      (i: EligibilityInput) => {
        i.readiness.context.referenceVersion = null;
      },
    ],
    [
      'ADJUSTMENT_VERSION_REQUIRED',
      (i: EligibilityInput) => {
        i.readiness.context.adjustmentVersion = null;
      },
    ],
    [
      'FRESHNESS_UNKNOWN',
      (i: EligibilityInput) => {
        i.readiness.quality.freshness = 'UNKNOWN';
        i.readiness.quality.expectedSession = null;
      },
    ],
    [
      'INVALID_MARKET_DATA',
      (i: EligibilityInput) => {
        i.readiness.quality.valid = false;
        i.readiness.quality.complete = false;
        i.readiness.quality.blockingErrorCount = 1;
      },
    ],
    [
      'QUALITY_CALENDAR_MISMATCH',
      (i: EligibilityInput) => {
        i.readiness.quality.calendarVersion = 'other';
      },
    ],
    [
      'EVALUATION_DATA_MISMATCH',
      (i: EligibilityInput) => {
        i.readiness.quality.expectedSession = i.readiness.quality.latestSession = '2026-11-26';
      },
    ],
    [
      'PUBLICATION_UNVERIFIED',
      (i: EligibilityInput) => {
        i.readiness.publication.verified = false;
      },
    ],
    [
      'PUBLISHED_DATASET_MISMATCH',
      (i: EligibilityInput) => {
        i.readiness.publication.datasetRevision = 8;
      },
    ],
    [
      'PUBLISHED_DATASET_MISMATCH',
      (i: EligibilityInput) => {
        i.readiness.publication.contentHash = 'c'.repeat(64);
      },
    ],
    [
      'PUBLICATION_SESSION_MISMATCH',
      (i: EligibilityInput) => {
        i.readiness.publication.asOfSession = '2026-11-26';
      },
    ],
    [
      'DERIVED_PROCESSING_DEFERRED',
      (i: EligibilityInput) => {
        i.readiness.publication.derivedStatus = 'DEFERRED';
      },
    ],
    [
      'DERIVED_PROCESSING_UNKNOWN',
      (i: EligibilityInput) => {
        i.readiness.publication.derivedStatus = 'UNKNOWN';
      },
    ],
  ] as const)('blocks %s', (reason, mutate) => {
    const input = syntheticEligibilityInput();
    mutate(input);
    fails(input, reason);
  });
  it('classifies known missing sessions as insufficient and preserves diagnostic dates', () => {
    const input = syntheticEligibilityInput();
    Object.assign(input.readiness.quality, {
      complete: false,
      missingSessions: ['2026-11-20'],
      missingSessionCount: 1,
    });
    const result = fails(input, 'INCOMPLETE_MARKET_DATA', 'INSUFFICIENT_DATA');
    expect(result.readiness.quality.missingSessions).toEqual(['2026-11-20']);
  });
  it('gives unavailable context precedence over short history and calculated negatives', () => {
    const input = syntheticEligibilityInput();
    input.readiness.publication.derivedStatus = 'DEFERRED';
    input.car = null;
    negativeDma(input, 'BEAR');
    const result = fails(input, 'DERIVED_PROCESSING_DEFERRED');
    expect(result.reasons).toContain('CAR_RESULT_MISSING');
    expect(result.reasons).not.toContain('DMA_NOT_BULL');
  });
  it.each(['RAW', 'UNKNOWN', 'BOTH'] as const)('rejects %s readiness provenance', (basis) => {
    const input = syntheticEligibilityInput();
    input.readiness.context.priceBasis = basis;
    fails(input, 'UNSUPPORTED_PRICE_BASIS');
  });
});
describe('lineage isolation for each indicator', () => {
  for (const indicator of ['dma', 'car'] as const) {
    it.each([
      [
        'STOCK_IDENTITY_MISMATCH',
        (c: IndicatorContext) => {
          c.stock.stockId = 'c'.repeat(24);
        },
      ],
      [
        'STOCK_IDENTITY_MISMATCH',
        (c: IndicatorContext) => {
          c.stock.symbol = 'OTHER';
        },
      ],
      [
        'STOCK_IDENTITY_MISMATCH',
        (c: IndicatorContext) => {
          c.stock.series = 'BE';
        },
      ],
      [
        'DATASET_REVISION_MISMATCH',
        (c: IndicatorContext) => {
          c.datasetRevision = 8;
        },
      ],
      [
        'CONTENT_IDENTITY_MISMATCH',
        (c: IndicatorContext) => {
          c.contentHash = 'c'.repeat(64);
        },
      ],
      [
        'CALENDAR_REFERENCE_MISMATCH',
        (c: IndicatorContext) => {
          c.calendarVersion = 'other';
        },
      ],
      [
        'CALENDAR_REFERENCE_MISMATCH',
        (c: IndicatorContext) => {
          c.calendarSource = 'other';
        },
      ],
      [
        'REFERENCE_VERSION_MISMATCH',
        (c: IndicatorContext) => {
          c.referenceVersion = 'other';
        },
      ],
      [
        'ADJUSTMENT_VERSION_MISMATCH',
        (c: IndicatorContext) => {
          c.adjustmentVersion = 'other';
        },
      ],
    ] as const)(`${indicator} rejects %s`, (reason, mutate) => {
      const input = syntheticEligibilityInput();
      mutate(input[indicator]!.context);
      fails(input, reason);
    });
  }
  it('rejects a different DMA evaluation session', () => {
    const input = syntheticEligibilityInput();
    input.dma!.evaluationSession = '2026-11-26';
    fails(input, 'EVALUATION_SESSION_MISMATCH');
  });
  it('rejects a different CAR evaluation with its internally consistent lookback', () => {
    const source = syntheticJointIndicatorInputs();
    const input = syntheticEligibilityInput();
    source.car.evaluationSession = '2026-11-26';
    source.car.observations.pop();
    input.car = calculateCar(source.car);
    fails(input, 'EVALUATION_SESSION_MISMATCH');
  });
  it.each(['dma', 'car'] as const)(
    'rejects unrecognized %s policy instead of accepting a classification label',
    (indicator) => {
      const input = syntheticEligibilityInput();
      Object.assign(input[indicator]!.context, { calculationPolicyVersion: 'unsupported-v99' });
      expect(() => calculateEligibility(input)).toThrow();
    },
  );
});
type IndicatorContext = IndicatorLineage;
describe('unavailable and insufficient indicator evidence', () => {
  it.each(['dma', 'car'] as const)('reports missing %s', (indicator) => {
    const input = syntheticEligibilityInput();
    input[indicator] = null;
    fails(
      input,
      indicator === 'dma' ? 'DMA_RESULT_MISSING' : 'CAR_RESULT_MISSING',
      'INSUFFICIENT_DATA',
    );
  });
  it('retains DMA short-history reasons', () => {
    const input = syntheticEligibilityInput();
    dmaUnavailable(input, ['HISTORY_SHORT_200']);
    const result = fails(input, 'DMA_INSUFFICIENT_DATA', 'INSUFFICIENT_DATA');
    expect(result.dma!.reasons).toEqual(['HISTORY_SHORT_200']);
  });
  it('retains missing DMA-close evidence', () => {
    const input = syntheticEligibilityInput();
    dmaUnavailable(input, ['MISSING_EXPECTED_CLOSE']);
    fails(input, 'DMA_INSUFFICIENT_DATA', 'INSUFFICIENT_DATA');
  });
  it('does not interpret unverified DMA calendar as short history', () => {
    const input = syntheticEligibilityInput();
    dmaUnavailable(input, ['CALENDAR_UNVERIFIED']);
    fails(input, 'DMA_UNAVAILABLE');
  });
  it('preserves both DMA gap and unavailability reasons', () => {
    const input = syntheticEligibilityInput();
    dmaUnavailable(input, ['MISSING_EXPECTED_CLOSE', 'CALENDAR_UNVERIFIED']);
    const result = fails(input, 'DMA_UNAVAILABLE');
    expect(result.reasons).toContain('DMA_INSUFFICIENT_DATA');
  });
  it('rejects CAR anchor ties even with 200 complete DMA rows', () => {
    const input = syntheticEligibilityInput();
    carUnavailable(input, ['ANCHOR_TIE_UNRESOLVED']);
    input.car!.anchor = null;
    input.car!.anchorEvidence.candidateSessions.push('2026-11-19');
    input.car!.counts.expectedAnchoredCloses = input.car!.counts.genuineAnchoredCloses = null;
    const result = fails(input, 'ANCHOR_TIE_UNRESOLVED');
    expect(result.car!.reasons).toEqual(['ANCHOR_TIE_UNRESOLVED']);
  });
  it('requires CAR calendar lookback, independently of 200 DMA rows', () => {
    const input = syntheticEligibilityInput();
    carUnavailable(input, ['LOOKBACK_COVERAGE_INCOMPLETE']);
    fails(input, 'CAR_INSUFFICIENT_DATA', 'INSUFFICIENT_DATA');
  });
  it('preserves missing anchored CLOSE diagnostics', () => {
    const input = syntheticEligibilityInput();
    carUnavailable(input, ['MISSING_EXPECTED_CLOSE']);
    input.car!.missingCloseSessions = ['2026-11-21'];
    input.car!.counts.genuineAnchoredCloses = 9;
    const result = fails(input, 'CAR_INSUFFICIENT_DATA', 'INSUFFICIENT_DATA');
    expect(result.car!.missingCloseSessions).toEqual(['2026-11-21']);
  });
  it('composes actual nine-observation CAR without substituting DMA row counts', () => {
    const source = syntheticJointIndicatorInputs();
    source.car.observations[191]!.high = '201';
    const input = syntheticEligibilityInput();
    input.car = calculateCar(source.car);
    expect(input.car.availability).toBe('INSUFFICIENT_DATA');
    fails(input, 'CAR_INSUFFICIENT_DATA', 'INSUFFICIENT_DATA');
  });
  it.each(['RAW', 'UNKNOWN'] as const)('rejects unsupported %s indicator contexts', (basis) => {
    const input = syntheticEligibilityInput();
    dmaUnavailable(input, ['UNSUPPORTED_PRICE_BASIS']);
    carUnavailable(input, ['UNSUPPORTED_PRICE_BASIS']);
    input.dma!.context.priceBasis = input.car!.context.priceBasis = basis;
    const result = fails(input, 'UNSUPPORTED_PRICE_BASIS');
    expect(result.reasons).toContain('PRICE_BASIS_MISMATCH');
  });
  it('rejects CAR unverified provenance', () => {
    const input = syntheticEligibilityInput();
    carUnavailable(input, ['PRICE_PROVENANCE_UNVERIFIED']);
    input.car!.context.priceProvenanceVerified = false;
    fails(input, 'PRICE_PROVENANCE_UNVERIFIED');
  });
  it('does not use complete DMA rows to fill a missing CAR HIGH', () => {
    const source = syntheticJointIndicatorInputs();
    source.car.observations[0]!.high = null;
    const input = syntheticEligibilityInput();
    input.car = calculateCar(source.car);
    const result = fails(input, 'CAR_INSUFFICIENT_DATA', 'INSUFFICIENT_DATA');
    expect(result.car!.reasons).toEqual(['MISSING_EXPECTED_HIGH']);
    expect(result.car!.missingHighSessions).toHaveLength(1);
  });
  it('keeps stale-data unavailability ahead of missing indicators', () => {
    const input = syntheticEligibilityInput();
    input.dma = null;
    input.readiness.quality.freshness = 'STALE';
    input.readiness.quality.expectedSession = '2026-11-30';
    const result = fails(input, 'STALE_MARKET_DATA');
    expect(result.reasons).toContain('DMA_RESULT_MISSING');
  });
});
it('is deterministic, input-immutable and independent of clock/random/network/logging', () => {
  const input = syntheticEligibilityInput();
  const before = JSON.stringify(input);
  const expected = calculateEligibility(input);
  const now = vi.spyOn(Date, 'now').mockImplementation(() => {
    throw Error('Clock forbidden');
  });
  const random = vi.spyOn(Math, 'random').mockImplementation(() => {
    throw Error('Random forbidden');
  });
  const log = vi.spyOn(console, 'log').mockImplementation(() => {
    throw Error('Logging forbidden');
  });
  const network = vi.fn(() => {
    throw Error('Network forbidden');
  });
  vi.stubGlobal('fetch', network);
  function freeze(value: unknown) {
    if (value && typeof value === 'object') {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
  }
  try {
    freeze(input);
    expect(calculateEligibility(input)).toEqual(expected);
    expect(calculateEligibility(input)).toEqual(expected);
    expect(JSON.stringify(input)).toBe(before);
    expect(network).not.toHaveBeenCalled();
  } finally {
    now.mockRestore();
    random.mockRestore();
    log.mockRestore();
    vi.unstubAllGlobals();
  }
});
it('composes compiled results with writes, network and child processes denied', () => {
  const root = fileURLToPath(new URL('../../../../', import.meta.url));
  const script =
    "import { readFileSync } from 'node:fs'; import { eligibility } from '@darvas/strategy-core'; const r=eligibility.calculateEligibility(JSON.parse(readFileSync(0,'utf8')));process.stdout.write(JSON.stringify({status:r.status,eligible:r.eligible}));";
  const output = execFileSync(
    process.execPath,
    ['--permission', `--allow-fs-read=${root}`, '--input-type=module', '-e', script],
    {
      cwd: fileURLToPath(new URL('../../', import.meta.url)),
      input: JSON.stringify(syntheticEligibilityInput()),
      encoding: 'utf8',
      env: {
        NODE_DISABLE_COMPILE_CACHE: '1',
        ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
      },
    },
  );
  expect(JSON.parse(output)).toEqual({ status: 'ELIGIBLE', eligible: true });
}, 10_000);
