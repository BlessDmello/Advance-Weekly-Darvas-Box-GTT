/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { publishedAnalysisResultSchema } from '@darvas/contracts';
import type { PublishedAnalysisBundle } from '@darvas/contracts';
import { syntheticPublishedBundle } from '../../tests/published-analysis-fixtures.js';
import {
  syntheticJointIndicatorInputs,
  syntheticEligibilityInput,
} from '../../tests/eligibility-fixtures.js';
import { calculateCar } from '../car/index.js';
import { calculateEligibility } from '../eligibility/index.js';
import { analyzePublishedSnapshot } from './index.js';

function diagnostic(bundle = syntheticPublishedBundle()) {
  const result = analyzePublishedSnapshot(bundle, bundle.time);
  expect(result.kind).toBe('DIAGNOSTIC');
  if (result.kind !== 'DIAGNOSTIC') throw Error('Expected diagnostic');
  expect(result.actionable).toBe(false);
  expect(result.eligibility.status).toBe('UNAVAILABLE');
  expect(result.eligibility.eligible).toBe(false);
  expect(result.derivedStatus).toBe('DEFERRED');
  expect(result.car.context.priceProvenanceVerified).toBe(false);
  expect(result.reasons).toContain('PROVENANCE_UNATTESTED');
  expect(result.reasons).toContain('DERIVED_PROCESSING_DEFERRED');
  return result;
}
it('calculates independently specified exact DMA while CAR respects its missing attestation', () => {
  const result = diagnostic();
  expect(result.dma.classification).toBe('BULL');
  expect([
    result.dma.sma50.value,
    result.dma.sma100.value,
    result.dma.sma200.value,
    result.dma.cmp,
  ]).toEqual(['100', '100', '100', '101']);
  expect(result.dma.distance200Pct).toEqual({ numerator: '1', denominator: '1' });
  expect(result.car.availability).toBe('UNAVAILABLE');
  expect(result.car.reasons).toContain('PRICE_PROVENANCE_UNVERIFIED');
  expect(result.eligibility.reasons).toContain('DERIVED_PROCESSING_DEFERRED');
});
it.each([
  ['BEAR', '99', '100.925'],
  ['UNCONFIRMED', '100', '100.9'],
] as const)('returns a non-actionable %s DMA diagnostic', (trend, cmp, balancer) => {
  const bundle = syntheticPublishedBundle();
  // Independently balanced last-50 total: 40*balancer + 864 + CMP = 5000.
  bundle.rows.slice(150, 190).forEach((row) => {
    row.adjusted!.open = row.adjusted!.low = row.adjusted!.close = balancer;
  });
  bundle.rows[199]!.adjusted!.open =
    bundle.rows[199]!.adjusted!.low =
    bundle.rows[199]!.adjusted!.close =
      cmp;
  expect(diagnostic(bundle).dma.classification).toBe(trend);
});
describe('evidence boundaries', () => {
  it.each([
    [
      'REFERENCE_UNVERIFIED',
      (b: PublishedAnalysisBundle) => {
        b.references.stockApproved = false;
      },
    ],
    [
      'CALENDAR_UNVERIFIED',
      (b: PublishedAnalysisBundle) => {
        b.references.calendar = null;
      },
    ],
    [
      'COMPLETION_UNVERIFIED',
      (b: PublishedAnalysisBundle) => {
        b.time.completionEvidenceId = null;
      },
    ],
    [
      'COMPLETION_CONFLICT',
      (b: PublishedAnalysisBundle) => {
        b.time.expectedCompletedSession = '2026-11-26';
        b.publication.asOfSession = '2026-11-26';
        b.rows.pop();
      },
    ],
    [
      'CALENDAR_INCOMPLETE',
      (b: PublishedAnalysisBundle) => {
        b.references.calendar!.days.splice(2, 1);
      },
    ],
    [
      'CALENDAR_INCOMPLETE',
      (b: PublishedAnalysisBundle) => {
        b.references.calendar!.days.shift();
        b.references.calendar!.from = b.references.calendar!.days[0]!.sessionDate;
      },
    ],
    [
      'SOURCE_METADATA_MISSING',
      (b: PublishedAnalysisBundle) => {
        b.sources = [];
        b.missingSourceBatchIds = ['f'.repeat(24)];
      },
    ],
    [
      'ADJUSTMENT_VERSION_CONFLICT',
      (b: PublishedAnalysisBundle) => {
        b.rows[3]!.provenance.adjustmentVersion = 'other';
      },
    ],
  ] as const)('retains %s', (reason, mutate) => {
    const b = syntheticPublishedBundle();
    mutate(b);
    expect(diagnostic(b).reasons).toContain(reason);
  });
  it('does not infer latest completion from the calendar when no D was supplied', () => {
    const b = syntheticPublishedBundle();
    b.time.expectedCompletedSession = null;
    const r = analyzePublishedSnapshot(b, b.time);
    expect(r.kind).toBe('ANALYSIS_UNAVAILABLE');
    expect(r.reasons).toContain('EVALUATION_UNVERIFIED');
  });
  it('rejects different time context rather than reinterpreting a snapshot', () => {
    const b = syntheticPublishedBundle();
    const r = analyzePublishedSnapshot(b, { ...b.time, asOf: '2026-11-27T13:00:00.000Z' });
    expect(r.reasons).toEqual(['CONTEXT_MISMATCH']);
  });
  it('does not hide future publication rows by filtering them', () => {
    const b = syntheticPublishedBundle();
    b.time.expectedCompletedSession = '2026-11-26';
    expect(analyzePublishedSnapshot(b, b.time).reasons).toContain('FUTURE_DATA');
  });
  it('reassesses stale prices instead of trusting a historical label', () => {
    const b = syntheticPublishedBundle();
    b.rows.pop();
    b.publication.asOfSession = '2026-11-26';
    const r = diagnostic(b);
    expect(r.reasons).toContain('STALE_DATA');
    expect(r.eligibility.readiness.quality.freshness).toBe('STALE');
  });
  it('leaves freshness unknown outside approved calendar coverage', () => {
    const b = syntheticPublishedBundle();
    b.time.asOf = '2026-11-28T12:00:00.000Z';
    expect(diagnostic(b).eligibility.readiness.quality.freshness).toBe('UNKNOWN');
  });
  it('retains insufficient 200-session DMA history and missing-session diagnostics', () => {
    const b = syntheticPublishedBundle();
    b.rows = b.rows.slice(-49);
    const r = diagnostic(b);
    expect(r.dma.availability).toBe('INSUFFICIENT_DATA');
    expect(r.dma.sma200.value).toBeNull();
    expect(r.reasons).toContain('MISSING_SESSIONS');
  });
  it('does not upgrade a stored VERIFIED string into a generation attestation', () => {
    const b = syntheticPublishedBundle();
    b.rows.forEach((row) => {
      row.provenance.verification = 'VERIFIED';
    });
    expect(diagnostic(b).car.availability).toBe('UNAVAILABLE');
  });
  it.each(['RAW', 'BOTH'] as const)('does not reinterpret %s as ADJUSTED', (basis) => {
    const b = syntheticPublishedBundle();
    b.rows.forEach((row) => {
      row.raw = { ...row.adjusted! };
      if (basis === 'RAW') row.adjusted = null;
      row.provenance.basis = basis;
      if (basis === 'RAW') row.provenance.adjustmentVersion = null;
    });
    const r = diagnostic(b);
    expect(r.dma.availability).toBe('INSUFFICIENT_DATA');
    expect(r.dma.reasons).toContain('UNSUPPORTED_PRICE_BASIS');
  });
  it('does not fabricate a source-policy approval', () => {
    const b = syntheticPublishedBundle();
    b.references.sourcePolicyApproved = false;
    expect(analyzePublishedSnapshot(b, b.time).reasons).toContain('SOURCE_POLICY_UNAPPROVED');
  });
});
it.each([
  [
    'duplicate',
    (b: PublishedAnalysisBundle) => {
      b.rows[1]!.sessionDate = b.rows[0]!.sessionDate;
    },
  ],
  [
    'mixed generation',
    (b: PublishedAnalysisBundle) => {
      b.rows[1]!.datasetRevision = 8;
    },
  ],
  [
    'wrong stock',
    (b: PublishedAnalysisBundle) => {
      b.rows[1]!.stockId = 'd'.repeat(24);
    },
  ],
  [
    'unknown basis',
    (b: PublishedAnalysisBundle) => {
      Object.assign(b.rows[0]!.provenance, { basis: 'UNKNOWN' });
    },
  ],
  [
    'fake READY',
    (b: PublishedAnalysisBundle) => {
      Object.assign(b.publication, { derivedStatus: 'READY' });
    },
  ],
  [
    'fake attestation',
    (b: PublishedAnalysisBundle) => {
      Object.assign(b, { provenanceAttestation: 'VERIFIED' });
    },
  ],
] as const)('rejects %s observations/evidence', (label, mutate) => {
  const b = syntheticPublishedBundle();
  mutate(b);
  expect(analyzePublishedSnapshot(b, b.time).reasons).toEqual(['INVALID_ANALYSIS_INPUT']);
});
it('keeps artificial CAR positive/negative/tie cases confined to direct engine fixtures', () => {
  const input = syntheticJointIndicatorInputs();
  const buy = calculateCar(input.car);
  expect(buy.classification).toBe('BUY_AVERAGE_OUT');
  const negative = structuredClone(input.car);
  negative.observations.slice(-10).forEach((row) => {
    row.close = '101';
  });
  expect(calculateCar(negative).classification).toBe('AVOID_HOLD');
  const tie = structuredClone(input.car);
  tie.observations[191]!.high = '200';
  expect(calculateCar(tie).reasons).toContain('ANCHOR_TIE_UNRESOLVED');
  const ready = syntheticEligibilityInput();
  ready.car = buy;
  ready.readiness.publication.derivedStatus = 'DEFERRED';
  expect(calculateEligibility(ready).status).toBe('UNAVAILABLE');
  const production = diagnostic();
  expect(production.car.context.priceProvenanceVerified).toBe(false);
  const forged = { ...production, car: buy };
  expect(publishedAnalysisResultSchema.safeParse(forged).success).toBe(false);
});
it('is frozen, deterministic and independent of time/random/network/logging', () => {
  const b = syntheticPublishedBundle();
  const before = JSON.stringify(b);
  const expected = analyzePublishedSnapshot(b, b.time);
  const now = vi.spyOn(Date, 'now').mockImplementation(() => {
    throw Error('Clock forbidden');
  });
  const random = vi.spyOn(Math, 'random').mockImplementation(() => {
    throw Error('Random forbidden');
  });
  const log = vi.spyOn(console, 'log').mockImplementation(() => {
    throw Error('Log forbidden');
  });
  const network = vi.fn(() => {
    throw Error('Network forbidden');
  });
  vi.stubGlobal('fetch', network);
  try {
    const r = analyzePublishedSnapshot(b, b.time);
    expect(r).toEqual(expected);
    expect(Object.isFrozen(r)).toBe(true);
    expect(JSON.stringify(b)).toBe(before);
    expect(network).not.toHaveBeenCalled();
  } finally {
    now.mockRestore();
    random.mockRestore();
    log.mockRestore();
    vi.unstubAllGlobals();
  }
});
it('runs compiled analysis with writes/network/subprocesses denied', () => {
  const root = fileURLToPath(new URL('../../../../', import.meta.url));
  const script =
    "import {readFileSync} from 'node:fs';import {analysis} from '@darvas/strategy-core';const b=JSON.parse(readFileSync(0,'utf8'));const r=analysis.analyzePublishedSnapshot(b,b.time);process.stdout.write(JSON.stringify({kind:r.kind,actionable:r.actionable}));";
  const output = execFileSync(
    process.execPath,
    ['--permission', `--allow-fs-read=${root}`, '--input-type=module', '-e', script],
    {
      cwd: fileURLToPath(new URL('../../', import.meta.url)),
      input: JSON.stringify(syntheticPublishedBundle()),
      encoding: 'utf8',
      env: {
        NODE_DISABLE_COMPILE_CACHE: '1',
        ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
      },
    },
  );
  expect(JSON.parse(output)).toEqual({ kind: 'DIAGNOSTIC', actionable: false });
}, 10_000);
