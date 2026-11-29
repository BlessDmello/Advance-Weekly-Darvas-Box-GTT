/// <reference types="node" />
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { dmaResultSchema } from '@darvas/contracts';
import type { DmaInput } from '@darvas/contracts';
import { dmaBoundaryCases, syntheticDmaInput } from '../../tests/dma-fixtures.js';
import { calculateDma } from './index.js';
import { decimalRational, formatRational } from '../math/exact.js';

describe('independently specified exact DMA boundaries', () => {
  it.each(dmaBoundaryCases)(
    'classifies CMP $cmp as $trend with exact SMA200=10000',
    ({ cmp, first, trend, pct }) => {
      const result = calculateDma(
        syntheticDmaInput([first, ...Array<string>(198).fill('10000'), cmp]),
      );
      expect(result.availability).toBe('AVAILABLE');
      expect(result.sma200.value).toBe('10000');
      expect(result.cmp).toBe(cmp);
      expect(result.classification).toBe(trend);
      expect(result.distance200Pct).toEqual({ numerator: pct[0], denominator: pct[1] });
      expect(result.reasons).toEqual([]);
    },
  );
  it('records exact equality at all four inclusive percentage boundaries', () => {
    const evidence = (cmp: string, first: string) =>
      calculateDma(syntheticDmaInput([first, ...Array<string>(198).fill('10000'), cmp]))
        .comparisons!;
    expect(evidence('10001', '9999').distanceToBullLower).toBe(0);
    expect(evidence('11000', '9000').distanceToBullUpper).toBe(0);
    expect(evidence('9999', '10001').distanceToBearUpper).toBe(0);
    expect(evidence('9000', '11000').distanceToBearLower).toBe(0);
  });
  it('does not round a 34-significant-digit value into the lower band', () => {
    const cmp = '10000.99999999999999999999999999999',
      first = '9999.00000000000000000000000000001';
    const result = calculateDma(
      syntheticDmaInput([first, ...Array<string>(198).fill('10000'), cmp]),
    );
    expect(result.classification).toBe('UNCONFIRMED');
    expect(result.comparisons?.distanceToBullLower).toBe(-1);
    expect(formatRational(decimalRational(cmp), { fractionDigits: 2, rounding: 'HALF_UP' })).toBe(
      '10001.00',
    );
    expect(result.sma200.value).toBe('10000');
  });
  it.each([
    {
      closes: [
        ...Array<string>(100).fill('100'),
        ...Array<string>(50).fill('104'),
        ...Array<string>(49).fill('100'),
        '105',
      ],
      sma50: '100.1',
      sma100: '102.05',
      sma200: '101.025',
      trend: 'BULL',
      pct: ['5300', '1347'],
    },
    {
      closes: [
        ...Array<string>(100).fill('100'),
        ...Array<string>(50).fill('96'),
        ...Array<string>(49).fill('100'),
        '95',
      ],
      sma50: '99.9',
      sma100: '97.95',
      sma200: '98.975',
      trend: 'BEAR',
      pct: ['-15900', '3959'],
    },
  ])('permits mixed SMA ordering for $trend', ({ closes, sma50, sma100, sma200, trend, pct }) => {
    const result = calculateDma(syntheticDmaInput(closes));
    expect([result.sma50.value, result.sma100.value, result.sma200.value]).toEqual([
      sma50,
      sma100,
      sma200,
    ]);
    expect(result.classification).toBe(trend);
    expect(result.distance200Pct).toEqual({ numerator: pct[0], denominator: pct[1] });
  });
  it.each([
    {
      closes: [
        ...Array<string>(100).fill('98'),
        ...Array<string>(50).fill('99'),
        ...Array<string>(50).fill('100'),
      ],
      field: 'cmpToSma50',
    },
    {
      closes: [
        ...Array<string>(100).fill('98'),
        ...Array<string>(50).fill('100.98'),
        ...Array<string>(49).fill('99'),
        '100',
      ],
      field: 'cmpToSma100',
    },
    {
      closes: [...Array<string>(100).fill('102'), ...Array<string>(98).fill('98'), '96', '100'],
      field: 'cmpToSma200',
    },
  ] as const)('requires strict CMP inequality for $field', ({ closes, field }) => {
    const result = calculateDma(syntheticDmaInput(closes));
    expect(result.comparisons?.[field]).toBe(0);
    expect(result.classification).toBe('UNCONFIRMED');
  });
});
describe('completed consecutive expected session windows', () => {
  it.each([
    [49, null, null, null],
    [50, '100', null, null],
    [99, '100', null, null],
    [100, '100', '100', null],
    [199, '100', '100', null],
    [200, '100', '100', '100'],
  ])('requires genuine history at %s observations', (count, a, b, c) => {
    const result = calculateDma(syntheticDmaInput(Array<string>(count as number).fill('100')));
    expect([result.sma50.value, result.sma100.value, result.sma200.value]).toEqual([a, b, c]);
    expect(result.classification).toBe(count === 200 ? 'UNCONFIRMED' : 'INSUFFICIENT_DATA');
    expect(result.availability).toBe(count === 200 ? 'AVAILABLE' : 'INSUFFICIENT_DATA');
  });
  it('does not bridge a missing expected session or silently choose an older close', () => {
    const input = syntheticDmaInput(Array<string>(201).fill('100'));
    const missing = input.observations.splice(100, 1)[0]!;
    const result = calculateDma(input);
    expect(result.sma50.value).toBe('100');
    expect(result.sma100.value).toBe('100');
    expect(result.sma200.value).toBeNull();
    expect(result.sma200.missingSessions).toEqual([missing.sessionDate]);
    expect(result.reasons).toEqual(['MISSING_EXPECTED_CLOSE']);
    expect(result.classification).toBe('INSUFFICIENT_DATA');
  });
  it('requires the evaluation close as CMP and preserves its source precision', () => {
    const input = syntheticDmaInput(Array<string>(200).fill('100.0000'));
    expect(calculateDma(input).cmp).toBe('100.0000');
    input.observations.pop();
    const result = calculateDma(input);
    expect(result.cmp).toBeNull();
    expect(result.reasons).toContain('MISSING_EXPECTED_CLOSE');
    expect(result.classification).toBe('INSUFFICIENT_DATA');
  });
  it('counts explicitly supplied special sessions and excludes verified closed dates', () => {
    const input = syntheticDmaInput(Array<string>(201).fill('100'));
    Object.assign(input.calendar.days[100]!, {
      isOpen: false,
      sessionType: 'CLOSED',
      closeTimeLocal: null,
    });
    input.observations.splice(100, 1);
    input.calendar.days[101]!.sessionType = 'SPECIAL';
    expect(calculateDma(input).availability).toBe('AVAILABLE');
    input.observations.push({
      ...input.observations[0]!,
      sessionDate: input.calendar.days[100]!.sessionDate,
    });
    expect(calculateDma(input).reasons).toContain('UNEXPECTED_SESSION');
  });
  it('excludes future observations and uses only the latest 200 expected sessions', () => {
    const input = syntheticDmaInput(['1', ...Array<string>(200).fill('100')]);
    const baseline = calculateDma(input);
    const future = new Date(Date.parse(input.evaluationSession) + 86_400_000)
      .toISOString()
      .slice(0, 10);
    input.calendar.coverage!.to = future;
    input.calendar.days.push({ ...input.calendar.days[0]!, sessionDate: future });
    input.observations.push({
      ...input.observations[0]!,
      sessionDate: future,
      close: '999999',
      priceBasis: 'RAW',
      adjustmentVersion: null,
    });
    expect(calculateDma(input)).toEqual(baseline);
    expect(baseline.sma200.value).toBe('100');
  });
});
describe('fail-closed input and reference validation', () => {
  it('rejects duplicate or mixed-basis supplied past history even outside the selected window', () => {
    const input = syntheticDmaInput(Array<string>(201).fill('100'));
    input.observations.push({ ...input.observations[0]! });
    expect(calculateDma(input).reasons).toContain('DUPLICATE_SESSION');
    input.observations.pop();
    input.observations[0]!.priceBasis = 'RAW';
    expect(calculateDma(input).reasons).toContain('INCONSISTENT_PRICE_BASIS');
  });
  const cases: [string, (input: DmaInput) => void, string][] = [
    [
      'duplicate prices',
      (x) => x.observations.push({ ...x.observations[100]! }),
      'DUPLICATE_SESSION',
    ],
    [
      'unknown calendar',
      (x) => {
        x.calendar.verified = false;
      },
      'CALENDAR_UNVERIFIED',
    ],
    [
      'missing coverage',
      (x) => {
        x.calendar.coverage = null;
      },
      'CALENDAR_COVERAGE_UNKNOWN',
    ],
    [
      'unknown reference',
      (x) => {
        x.context.referenceVersion = null;
      },
      'REFERENCE_UNVERIFIED',
    ],
    [
      'calendar gap',
      (x) => {
        x.calendar.days.splice(20, 1);
      },
      'CALENDAR_INVALID',
    ],
    [
      'duplicate calendar date',
      (x) => {
        x.calendar.days[20] = { ...x.calendar.days[19]! };
      },
      'CALENDAR_INVALID',
    ],
    [
      'unsorted calendar',
      (x) => {
        x.calendar.days.reverse();
      },
      'CALENDAR_INVALID',
    ],
    [
      'conflicting calendar identity',
      (x) => {
        x.calendar.days[10]!.calendarVersion = 'another';
      },
      'CALENDAR_REFERENCE_MISMATCH',
    ],
    [
      'unverified evaluation',
      (x) => {
        x.evaluationSession = '2026-01-01';
      },
      'EVALUATION_SESSION_UNVERIFIED',
    ],
    [
      'closed evaluation',
      (x) => {
        Object.assign(x.calendar.days.at(-1)!, {
          isOpen: false,
          sessionType: 'CLOSED',
          closeTimeLocal: null,
        });
      },
      'EVALUATION_SESSION_CLOSED',
    ],
    [
      'unknown completion',
      (x) => {
        x.calendar.completedThroughSession = null;
      },
      'COMPLETION_UNVERIFIED',
    ],
    [
      'incomplete evaluation',
      (x) => {
        x.calendar.completedThroughSession = x.calendar.days.at(-2)!.sessionDate;
      },
      'EVALUATION_SESSION_INCOMPLETE',
    ],
    [
      'raw prices',
      (x) => {
        x.context.priceBasis = 'RAW';
      },
      'UNSUPPORTED_PRICE_BASIS',
    ],
    [
      'unknown price basis',
      (x) => {
        x.context.priceBasis = 'UNKNOWN';
      },
      'UNSUPPORTED_PRICE_BASIS',
    ],
    [
      'missing adjustment version',
      (x) => {
        x.context.adjustmentVersion = null;
      },
      'ADJUSTMENT_VERSION_REQUIRED',
    ],
    [
      'mixed basis',
      (x) => {
        x.observations[100]!.priceBasis = 'RAW';
      },
      'INCONSISTENT_PRICE_BASIS',
    ],
    [
      'mixed adjustment versions',
      (x) => {
        x.observations[100]!.adjustmentVersion = 'different';
      },
      'ADJUSTMENT_VERSION_MISMATCH',
    ],
    [
      'wrong stock',
      (x) => {
        x.observations[100]!.stockId = 'c'.repeat(24);
      },
      'DATASET_IDENTITY_MISMATCH',
    ],
    [
      'wrong generation',
      (x) => {
        x.observations[100]!.datasetRevision++;
      },
      'DATASET_IDENTITY_MISMATCH',
    ],
  ];
  it.each(cases)('rejects %s without calling it Unconfirmed', (_name, change, reason) => {
    const input = syntheticDmaInput();
    change(input);
    const result = calculateDma(input);
    expect(result.reasons).toContain(reason);
    expect(result.classification).toBe('INSUFFICIENT_DATA');
    expect(result.availability).toBe('INSUFFICIENT_DATA');
    expect(result.distance200Pct).toBeNull();
    expect(result.comparisons).toBeNull();
    expect(dmaResultSchema.safeParse(result).success).toBe(true);
  });
  it.each(['0', '-1', 'NaN', '1e3', '1,000', '01', '1.0000000000000000000000000000000001', 100])(
    'rejects invalid source close %s',
    (close) => {
      const input = syntheticDmaInput();
      expect(() =>
        calculateDma({ ...input, observations: [{ ...input.observations[0], close }] }),
      ).toThrow();
    },
  );
});
it('is deterministic, input-immutable and independent of clock/random/network/logging', () => {
  const input = syntheticDmaInput();
  const before = JSON.stringify(input);
  const first = calculateDma(input);
  const now = vi.spyOn(Date, 'now').mockImplementation(() => {
    throw new Error('Clock forbidden');
  });
  const random = vi.spyOn(Math, 'random').mockImplementation(() => {
    throw new Error('Random forbidden');
  });
  const log = vi.spyOn(console, 'log').mockImplementation(() => {
    throw new Error('Logging forbidden');
  });
  const network = vi.fn(() => {
    throw new Error('Network forbidden');
  });
  vi.stubGlobal('fetch', network);
  try {
    for (const row of input.observations) Object.freeze(row);
    for (const day of input.calendar.days) Object.freeze(day);
    Object.freeze(input.observations);
    Object.freeze(input.calendar.days);
    Object.freeze(input.context);
    Object.freeze(input);
    expect(calculateDma(input)).toEqual(first);
    expect(calculateDma({ ...input, observations: [...input.observations].reverse() })).toEqual(
      first,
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
it('runs the compiled package under Node permissions denying writes, network and child processes', () => {
  const packageRoot = fileURLToPath(new URL('../../', import.meta.url));
  const workspaceRoot = fileURLToPath(new URL('../../../../', import.meta.url));
  const script = `import { readFileSync } from 'node:fs'; import { dma } from '@darvas/strategy-core'; const result=dma.calculateDma(JSON.parse(readFileSync(0,'utf8'))); process.stdout.write(JSON.stringify({availability:result.availability,classification:result.classification,sma200:result.sma200.value}));`;
  const output = execFileSync(
    process.execPath,
    ['--permission', `--allow-fs-read=${workspaceRoot}`, '--input-type=module', '-e', script],
    {
      cwd: packageRoot,
      input: JSON.stringify(syntheticDmaInput()),
      encoding: 'utf8',
      env: {
        NODE_DISABLE_COMPILE_CACHE: '1',
        ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
      },
    },
  );
  expect(JSON.parse(output)).toEqual({
    availability: 'AVAILABLE',
    classification: 'UNCONFIRMED',
    sma200: '10000',
  });
}, 10_000);
