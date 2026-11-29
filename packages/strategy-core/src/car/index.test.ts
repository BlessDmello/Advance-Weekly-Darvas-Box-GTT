/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import type { CarInput, CarReason } from '@darvas/contracts';
import { calculateCar } from './index.js';
import { ascendingTenMeans, syntheticCarInput } from '../../tests/car-fixtures.js';

function unavailable(input: CarInput, reason: CarReason) {
  const result = calculateCar(input);
  expect(result.availability).toBe('UNAVAILABLE');
  expect(result.classification).toBe('UNAVAILABLE');
  expect(result.reasons).toContain(reason);
  expect(result.latestMeans).toEqual([]);
  expect(result.comparisons).toEqual([]);
  return result;
}
function open(input: CarInput, date: string) {
  const day = input.calendar.days.find((day) => day.sessionDate === date)!;
  day.isOpen = true;
  day.sessionType = 'SPECIAL';
  day.closeTimeLocal = '15:30';
}
describe('approved anchored CAR arithmetic', () => {
  it('uses the unique HIGH and ten exact prefix means with nine strict increases', () => {
    const input = syntheticCarInput();
    const result = calculateCar(input);
    expect(result.availability).toBe('AVAILABLE');
    expect(result.classification).toBe('BUY_AVERAGE_OUT');
    expect(result.anchor).toEqual({ sessionDate: '2026-11-18', high: '100' });
    expect(result.anchorEvidence).toEqual({
      highestHigh: '100',
      candidateSessions: ['2026-11-18'],
    });
    expect(
      result.latestMeans.map((mean) => [
        mean.value.numerator,
        mean.value.denominator,
        mean.exactDecimal,
      ]),
    ).toEqual(ascendingTenMeans);
    expect(result.latestMeans.map((mean) => mean.observationCount)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ]);
    expect(result.comparisons).toEqual(Array<boolean>(9).fill(true));
    expect(result.counts).toEqual({
      expectedHighSessions: 10,
      observedHighSessions: 10,
      expectedAnchoredCloses: 10,
      genuineAnchoredCloses: 10,
    });
  });
  it('retains the complete anchored prefix when selecting newest ten means', () => {
    const result = calculateCar(
      syntheticCarInput(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']),
    );
    expect(result.latestMeans.map((mean) => mean.exactDecimal)).toEqual([
      '1.5',
      '2',
      '2.5',
      '3',
      '3.5',
      '4',
      '4.5',
      '5',
      '5.5',
      '6',
    ]);
    expect(result.latestMeans.map((mean) => mean.observationCount)).toEqual([
      2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
  });
  it('selects HIGH rather than the session with highest CLOSE', () => {
    const input = syntheticCarInput();
    input.observations[9]!.close = '49';
    expect(calculateCar(input).anchor?.sessionDate).toBe('2026-11-18');
  });
  it('serializes repeating means as reduced fractions without inventing decimals', () => {
    const result = calculateCar(
      syntheticCarInput(['1', '1', '2', '3', '4', '5', '6', '7', '8', '9']),
    );
    expect(result.latestMeans[2]).toMatchObject({
      value: { numerator: '4', denominator: '3' },
      exactDecimal: null,
    });
    expect(result.latestMeans[6]).toMatchObject({
      value: { numerator: '22', denominator: '7' },
      exactDecimal: null,
    });
    expect(result.comparisons).toEqual([false, true, true, true, true, true, true, true, true]);
    expect(result.classification).toBe('AVOID_HOLD');
  });
  it.each([
    ['equal', ['2', '2', '2', '2', '2', '2', '2', '2', '2', '2']],
    ['decreasing', ['10', '9', '8', '7', '6', '5', '4', '3', '2', '1']],
  ])('rejects %s adjacent means', (label, closes) => {
    const result = calculateCar(syntheticCarInput(closes as string[]));
    expect(result.availability).toBe('AVAILABLE');
    expect(result.classification).toBe('AVOID_HOLD');
    expect(result.comparisons).toEqual(Array<boolean>(9).fill(false));
  });
  it('never rounds small genuine increases into equality', () => {
    const result = calculateCar(
      syntheticCarInput([
        '1',
        '1.000000000000000000000000000001',
        '1.000000000000000000000000000002',
        '1.000000000000000000000000000003',
        '1.000000000000000000000000000004',
        '1.000000000000000000000000000005',
        '1.000000000000000000000000000006',
        '1.000000000000000000000000000007',
        '1.000000000000000000000000000008',
        '1.000000000000000000000000000009',
      ]),
    );
    expect(result.classification).toBe('BUY_AVERAGE_OUT');
    expect(result.latestMeans[1]!.exactDecimal).toBe('1.0000000000000000000000000000005');
    expect(result.latestMeans[9]!.exactDecimal).toBe('1.0000000000000000000000000000045');
  });
  it('returns explicit short history for nine genuine closes', () => {
    const result = calculateCar(syntheticCarInput(['1', '2', '3', '4', '5', '6', '7', '8', '9']));
    expect(result.availability).toBe('INSUFFICIENT_DATA');
    expect(result.classification).toBe('INSUFFICIENT_DATA');
    expect(result.reasons).toEqual(['ANCHORED_HISTORY_SHORT']);
    expect(result.counts.genuineAnchoredCloses).toBe(9);
    expect(result.latestMeans).toEqual([]);
  });
  it('does not require CLOSE values before the selected anchor', () => {
    const input = syntheticCarInput();
    const date = '2026-11-17';
    open(input, date);
    input.observations.push({
      ...input.observations[0]!,
      sessionDate: date,
      high: '20',
      close: null,
    });
    expect(calculateCar(input).classification).toBe('BUY_AVERAGE_OUT');
  });
});
describe('calendar and anchor boundaries', () => {
  it('includes the earliest endpoint and excludes D-365 despite its higher HIGH', () => {
    const input = syntheticCarInput();
    const from = input.calendar.coverage!.from;
    open(input, from);
    input.observations.push({
      ...input.observations[0]!,
      sessionDate: from,
      high: '200',
      close: '1',
    });
    input.observations.push({
      ...input.observations[0]!,
      sessionDate: '2025-11-27',
      high: '999',
      close: '1',
    });
    const result = calculateCar(input);
    expect(result.lookback).toEqual({ from: '2025-11-28', to: '2026-11-27', inclusive: true });
    expect(result.anchor).toEqual({ sessionDate: '2025-11-28', high: '200' });
    expect(result.counts.genuineAnchoredCloses).toBe(11);
  });
  it('includes the evaluation endpoint for HIGH selection', () => {
    const input = syntheticCarInput();
    input.observations[9]!.high = '200';
    const result = calculateCar(input);
    expect(result.anchor).toEqual({ sessionDate: input.evaluationSession, high: '200' });
    expect(result.reasons).toEqual(['ANCHORED_HISTORY_SHORT']);
    expect(result.counts.genuineAnchoredCloses).toBe(1);
  });
  it('refuses numerically equal highest HIGHs despite different decimal scales', () => {
    const input = syntheticCarInput();
    input.observations[5]!.high = '100.00';
    const result = unavailable(input, 'ANCHOR_TIE_UNRESOLVED');
    expect(result.anchor).toBeNull();
    expect(result.anchorEvidence.candidateSessions).toEqual(['2026-11-18', '2026-11-23']);
    expect(result.counts.genuineAnchoredCloses).toBeNull();
  });
  it('accepts explicitly verified weekend sessions without weekday inference', () => {
    const input = syntheticCarInput(undefined, '2026-11-22');
    expect(calculateCar(input).classification).toBe('BUY_AVERAGE_OUT');
  });
  it('does not move a closed weekend evaluation to Friday', () => {
    const input = syntheticCarInput();
    input.evaluationSession = '2026-11-15';
    input.observations = [];
    unavailable(input, 'EVALUATION_SESSION_CLOSED');
  });
  it.each([
    [
      'CALENDAR_UNVERIFIED',
      (input: CarInput) => {
        input.calendar.verified = false;
      },
    ],
    [
      'CALENDAR_COVERAGE_UNKNOWN',
      (input: CarInput) => {
        input.calendar.coverage = null;
      },
    ],
    [
      'CALENDAR_INVALID',
      (input: CarInput) => {
        input.calendar.days.splice(5, 1);
      },
    ],
    [
      'CALENDAR_REFERENCE_MISMATCH',
      (input: CarInput) => {
        input.calendar.days[0]!.calendarVersion = 'other';
      },
    ],
    [
      'LOOKBACK_COVERAGE_INCOMPLETE',
      (input: CarInput) => {
        input.calendar.days.shift();
        input.calendar.coverage!.from = input.calendar.days[0]!.sessionDate;
      },
    ],
    [
      'COMPLETION_UNVERIFIED',
      (input: CarInput) => {
        input.calendar.completedThroughSession = null;
      },
    ],
    [
      'EVALUATION_SESSION_INCOMPLETE',
      (input: CarInput) => {
        input.calendar.completedThroughSession = '2026-11-26';
      },
    ],
  ] as const)('fails closed for %s', (reason, mutate) => {
    const input = syntheticCarInput();
    mutate(input);
    unavailable(input, reason);
  });
});
describe('input integrity and provenance', () => {
  it.each([
    [
      'MISSING_EXPECTED_HIGH',
      (input: CarInput) => {
        input.observations.splice(3, 1);
      },
    ],
    [
      'MISSING_EXPECTED_HIGH',
      (input: CarInput) => {
        input.observations[3]!.high = null;
      },
    ],
    [
      'MISSING_EXPECTED_CLOSE',
      (input: CarInput) => {
        input.observations[3]!.close = null;
      },
    ],
    [
      'DUPLICATE_SESSION',
      (input: CarInput) => {
        input.observations.push({ ...input.observations[0]! });
      },
    ],
    [
      'FUTURE_OBSERVATION',
      (input: CarInput) => {
        input.observations.push({ ...input.observations[0]!, sessionDate: '2026-11-28' });
      },
    ],
    [
      'UNEXPECTED_SESSION',
      (input: CarInput) => {
        input.observations.push({ ...input.observations[0]!, sessionDate: '2026-11-17' });
      },
    ],
    [
      'DATASET_IDENTITY_MISMATCH',
      (input: CarInput) => {
        input.observations[0]!.stockId = 'c'.repeat(24);
      },
    ],
    [
      'DATASET_IDENTITY_MISMATCH',
      (input: CarInput) => {
        input.observations[0]!.datasetRevision = 8;
      },
    ],
    [
      'ADJUSTMENT_VERSION_MISMATCH',
      (input: CarInput) => {
        input.observations[0]!.adjustmentVersion = 'different';
      },
    ],
    [
      'INCONSISTENT_PRICE_BASIS',
      (input: CarInput) => {
        input.observations[0]!.priceBasis = 'RAW';
      },
    ],
    [
      'PRICE_PROVENANCE_UNVERIFIED',
      (input: CarInput) => {
        input.context.priceProvenanceVerified = false;
      },
    ],
    [
      'REFERENCE_UNVERIFIED',
      (input: CarInput) => {
        input.context.referenceVersion = null;
      },
    ],
    [
      'ADJUSTMENT_VERSION_REQUIRED',
      (input: CarInput) => {
        input.context.adjustmentVersion = null;
      },
    ],
  ] as const)('fails closed for %s', (reason, mutate) => {
    const input = syntheticCarInput();
    mutate(input);
    unavailable(input, reason);
  });
  it.each(['RAW', 'BOTH', 'UNKNOWN'] as const)('does not qualify %s prices', (basis) => {
    const input = syntheticCarInput();
    input.context.priceBasis = basis;
    unavailable(input, 'UNSUPPORTED_PRICE_BASIS');
  });
  it.each(['Close', '', 'NaN', '1e2', '0', '-1', '1,000'])(
    'rejects a header or malformed financial cell %s',
    (close) => {
      const input = syntheticCarInput();
      input.observations[0]!.close = close;
      expect(() => calculateCar(input)).toThrow();
    },
  );
  it('rejects dates/header rows rather than counting them', () => {
    const input = syntheticCarInput();
    input.observations[0]!.sessionDate = 'Date';
    expect(() => calculateCar(input)).toThrow();
  });
  it('rejects HIGH below CLOSE', () => {
    const input = syntheticCarInput();
    input.observations[0]!.high = '0.5';
    expect(() => calculateCar(input)).toThrow();
  });
});
it('is deterministic, preserves inputs and does not read wall clock/random/network/logging', () => {
  const input = syntheticCarInput();
  const before = JSON.stringify(input);
  const result = calculateCar(input);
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
    for (const row of input.observations) Object.freeze(row);
    for (const day of input.calendar.days) Object.freeze(day);
    Object.freeze(input.observations);
    Object.freeze(input.calendar.days);
    Object.freeze(input.context);
    Object.freeze(input);
    expect(calculateCar(input)).toEqual(result);
    expect(calculateCar({ ...input, observations: [...input.observations].reverse() })).toEqual(
      result,
    );
    expect(JSON.stringify(input)).toBe(before);
    expect(network).not.toHaveBeenCalled();
  } finally {
    now.mockRestore();
    random.mockRestore();
    log.mockRestore();
    vi.unstubAllGlobals();
  }
});
it('executes compiled CAR with filesystem writes/network/child processes denied', () => {
  const root = fileURLToPath(new URL('../../../../', import.meta.url));
  const script =
    "import { readFileSync } from 'node:fs'; import { car } from '@darvas/strategy-core'; const r=car.calculateCar(JSON.parse(readFileSync(0,'utf8')));process.stdout.write(JSON.stringify({availability:r.availability,classification:r.classification}));";
  const output = execFileSync(
    process.execPath,
    ['--permission', `--allow-fs-read=${root}`, '--input-type=module', '-e', script],
    {
      cwd: fileURLToPath(new URL('../../', import.meta.url)),
      input: JSON.stringify(syntheticCarInput()),
      encoding: 'utf8',
      env: {
        NODE_DISABLE_COMPILE_CACHE: '1',
        ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
      },
    },
  );
  expect(JSON.parse(output)).toEqual({
    availability: 'AVAILABLE',
    classification: 'BUY_AVERAGE_OUT',
  });
}, 10_000);
