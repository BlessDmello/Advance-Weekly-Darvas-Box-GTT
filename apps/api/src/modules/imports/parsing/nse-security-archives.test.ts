import { describe, expect, it } from 'vitest';
import { importParseOptionsSchema, importParseResultSchema } from '@darvas/contracts';
import {
  nseCsvFile,
  nseHeaders,
  nseOptions,
  nseRow,
  nseRows,
} from '../../../../tests/nse-parsing-fixtures.js';
import {
  csvFile,
  parseOptions,
  syntheticCalendar,
  xlsxFile,
} from '../../../../tests/parsing-fixtures.js';
import { normalizeNseDate, normalizeNseNumber } from './nse-security-archives.js';
import { parseInProcess } from './parser-core.js';
import { parseMarketFile } from './parser.js';
import { PARSER_LIMITS, ParseBudget } from './limits.js';

const parse = (rows = nseRows, options = nseOptions) =>
  parseInProcess(nseCsvFile(rows), options, syntheticCalendar);
const codes = (result: Awaited<ReturnType<typeof parse>>) => result.diagnostics.map((d) => d.code);

describe('explicit NSE date and decimal text normalization', () => {
  it.each([
    ['31-Jan-2026', '2026-01-31'],
    ['29-Feb-2024', '2024-02-29'],
    ['31-Mar-2026', '2026-03-31'],
    ['30-Apr-2026', '2026-04-30'],
    ['31-May-2026', '2026-05-31'],
    ['30-Jun-2026', '2026-06-30'],
    ['31-Jul-2026', '2026-07-31'],
    ['31-Aug-2026', '2026-08-31'],
    ['30-Sep-2026', '2026-09-30'],
    ['31-Oct-2026', '2026-10-31'],
    ['27-Nov-2026', '2026-11-27'],
    ['31-Dec-2026', '2026-12-31'],
    ['29-Feb-2000', '2000-02-29'],
  ])('converts the date-only source %s exactly', (input, expected) => {
    expect(normalizeNseDate(input)).toBe(expected);
  });
  it.each([
    '29-Feb-2026',
    '29-Feb-1900',
    '31-Apr-2026',
    '00-Jan-2026',
    '32-Jan-2026',
    '01-Jax-2026',
    '1-Jan-2026',
    '01-JAN-2026',
    '01-jan-2026',
    '2026-01-01',
    '01/02/2026',
    '01-January-2026',
    '01-Jan-2026T00:00:00Z',
  ])('rejects invalid or unsupported dates: %s', (input) => {
    expect(normalizeNseDate(input)).toBeNull();
  });
  it.each([
    ['0', '0'],
    ['0.0000', '0.0000'],
    ['2629.90', '2629.90'],
    ['2,629.90', '2629.90'],
    ['12,345.0000', '12345.0000'],
    ['1,23,456.00', '123456.00'],
    ['32,72,501', '3272501'],
    ['9,00,71,99,25,47,40,993', '9007199254740993'],
    ['1.000000000000000000000000000000001', '1.000000000000000000000000000000001'],
  ])('preserves exact numeric text %s', (input, expected) => {
    expect(normalizeNseNumber(input)).toBe(expected);
  });
  it.each([
    '12,34',
    '1,,234',
    '1,234,56',
    '01,234',
    '0,123',
    '123,456',
    '1,234,567',
    '1.234,50',
    '1 234.50',
    '₹1,234',
    '+1,234',
    '-1,234',
    '1e3',
    'NaN',
    'Infinity',
    '1,234.',
  ])('rejects malformed or unapproved numeric conventions: %s', (input) => {
    expect(normalizeNseNumber(input)).toBeNull();
  });
});

describe('NSE CSV profile in the bounded parser pipeline', () => {
  it('handles BOM/header whitespace, descending order and the exact Close/Quantity mapping', async () => {
    const result = await parse();
    expect(result.eligibleForConfirmation).toBe(true);
    expect(result.sourceProfile).toBe(nseOptions.sourceProfile);
    expect(result.records.map((r) => r.sessionDate)).toEqual([
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
    ]);
    expect(result.records[0]).toMatchObject({
      ohlc: { open: '1234.5000', high: '1240.0000', low: '1200.0000', close: '1230.0000' },
      volume: '3272501',
    });
    expect(result.source).toEqual(nseOptions.source);
    expect(importParseResultSchema.safeParse(result).success).toBe(true);
  });
  it('does not detect the profile from headers, filename, source label or grouped values', async () => {
    for (const profile of [undefined, 'GENERIC'] as const) {
      const result = await parse(nseRows, { ...nseOptions, sourceProfile: profile });
      expect(result.records).toHaveLength(0);
      expect(codes(result)).toContain('INVALID_DATE');
      expect(result.diagnostics.every((d) => d.sourceDate === undefined)).toBe(true);
    }
  });
  it('leaves generic ISO/grouped-number validation unchanged', async () => {
    const rows = nseRows.map((r, i) => r.map((v, j) => (j === 2 ? `2026-01-0${3 - i}` : v)));
    const result = await parse(rows, { ...nseOptions, sourceProfile: 'GENERIC' });
    expect(result.counts.invalid).toBe(3);
    expect(codes(result)).toContain('INVALID_OHLCV');
  });
  it.each([
    { ...nseOptions, mapping: { ...nseOptions.mapping, close: 'Last Price' } },
    { ...nseOptions, mapping: { ...nseOptions.mapping, volume: 'Deliverable Qty' } },
    { ...nseOptions, mapping: { ...nseOptions.mapping, symbol: null } },
    { ...nseOptions, dateMode: 'EXCEL_SERIAL' },
    { ...nseOptions, sourceProfile: 'AUTOMATIC' },
  ])('rejects an incompatible profile selection or mapping', (options) => {
    expect(importParseOptionsSchema.safeParse(options).success).toBe(false);
  });
  it.each([
    [{ Symbol: 'ANOTHER' }, 'SYMBOL_MISMATCH'],
    [{ Series: 'BE' }, 'SERIES_MISMATCH'],
    [{ Series: '' }, 'SERIES_MISMATCH'],
    [{ Date: '31-Feb-2026' }, 'INVALID_DATE'],
    [{ 'Open Price': '12,34' }, 'INVALID_NSE_NUMBER'],
    [{ 'Total Traded Quantity': '1,234.50' }, 'INVALID_OHLCV'],
    [{ 'Open Price': '0' }, 'INVALID_OHLCV'],
    [{ 'High Price': '100' }, 'INVALID_OHLCV'],
    [{ 'Close Price': '' }, 'MISSING_VALUE'],
  ] as const)(
    'rejects an invalid source row without discarding valid rows',
    async (changes, code) => {
      const result = await parse([nseRow(changes), ...nseRows.slice(1)]);
      expect(result.counts).toMatchObject({ original: 3, normalized: 2, invalid: 1 });
      expect(codes(result)).toContain(code);
      expect(result.eligibleForConfirmation).toBe(false);
    },
  );
  it('requires an explicit Series header and rejects duplicate trimmed headers', async () => {
    const missing = await parseInProcess(
      nseCsvFile(
        nseRows,
        nseHeaders.map((h) => (h === 'Series' ? 'Other' : h)),
      ),
      nseOptions,
      syntheticCalendar,
    );
    expect(codes(missing)).toContain('MISSING_COLUMNS');
    const duplicate = await parseInProcess(
      nseCsvFile(
        nseRows,
        nseHeaders.map((h) => (h === 'Last Price' ? 'Close Price' : h)),
      ),
      nseOptions,
      syntheticCalendar,
    );
    expect(codes(duplicate)).toContain('INVALID_HEADERS');
  });
  it('preserves the original invalid date in a bounded date diagnostic, not its message', async () => {
    const raw = ' 31-Feb-2026\t';
    const result = await parse([nseRow({ Date: raw }), ...nseRows.slice(1)]);
    const diagnostic = result.diagnostics.find((d) => d.code === 'INVALID_DATE');
    expect(diagnostic).toMatchObject({ row: 2, field: 'date', sourceDate: raw });
    expect(diagnostic?.message).not.toContain(raw);
  });
  it('retains source dates for requested-range errors', async () => {
    const result = await parse(nseRows, {
      ...nseOptions,
      requestedRange: { from: '2026-01-01', to: '2026-01-02' },
    });
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'DATE_OUTSIDE_RANGE', sourceDate: '03-Jan-2026' }),
    );
  });
  it('retains exact decimal and integer values beyond binary floating-point precision', async () => {
    const result = await parse([
      nseRow({
        'Open Price': '1.000000000000000000000000000000001',
        'High Price': '2.0000',
        'Low Price': '1',
        'Close Price': '1.1000',
        'Total Traded Quantity': '9,00,71,99,25,47,40,993',
      }),
      ...nseRows.slice(1),
    ]);
    expect(result.records[2]).toMatchObject({
      ohlc: { open: '1.000000000000000000000000000000001', close: '1.1000' },
      volume: '9007199254740993',
    });
    const tooPrecise = await parse([
      nseRow({ 'Open Price': '1.0000000000000000000000000000000001' }),
      ...nseRows.slice(1),
    ]);
    expect(codes(tooPrecise)).toContain('INVALID_OHLCV');
  });
  it('preserves unknown volume as null rather than inventing zero', async () => {
    const result = await parse([nseRow({ 'Total Traded Quantity': '' }), ...nseRows.slice(1)]);
    expect(result.records[2]?.volume).toBeNull();
  });
  it('uses existing exact duplicate/conflict handling after source normalization', async () => {
    const identical = await parse([...nseRows, nseRow({ 'Open Price': '1234.5000' })]);
    expect(identical.counts.identicalDuplicates).toBe(1);
    const conflict = await parse([...nseRows, nseRow({ 'Close Price': '1,231.00' })]);
    expect(conflict.counts.conflictingDuplicates).toBe(1);
    expect(conflict.records.some((r) => r.sessionDate === '2026-01-03')).toBe(false);
  });
  it('blocks UNKNOWN provenance even with a complete synthetic calendar', async () => {
    const result = await parse(nseRows, {
      ...nseOptions,
      source: { ...nseOptions.source, basis: 'UNKNOWN' },
    });
    expect(result.counts.normalized).toBe(3);
    expect(codes(result)).toContain('UNKNOWN_PRICE_BASIS');
    expect(result.eligibleForConfirmation).toBe(false);
  });
  it('blocks absent calendar coverage and keeps freshness unknown', async () => {
    const result = await parseInProcess(
      nseCsvFile(),
      { ...nseOptions, expectedCompletedSession: null },
      null,
    );
    expect(result.counts.normalized).toBe(3);
    expect(codes(result)).toContain('CALENDAR_UNAVAILABLE');
    expect(result.sessions.freshness).toBe('UNKNOWN');
    expect(result.eligibleForConfirmation).toBe(false);
  });
  it('does not let observed rows certify a closed calendar date', async () => {
    const calendar = {
      ...syntheticCalendar,
      days: syntheticCalendar.days.map((d, i) =>
        i === 1 ? { ...d, isOpen: false, sessionType: 'CLOSED' as const, closeTimeLocal: null } : d,
      ),
    };
    const result = await parseInProcess(nseCsvFile(), nseOptions, calendar);
    expect(codes(result)).toContain('NON_TRADING_SESSION');
    expect(result.eligibleForConfirmation).toBe(false);
  });
  it('rejects XLSX for this CSV-only profile while retaining generic XLSX support', async () => {
    expect(codes(await parseInProcess(xlsxFile(), nseOptions, null))).toContain(
      'SOURCE_PROFILE_FORMAT',
    );
    expect(
      (await parseInProcess(xlsxFile(), parseOptions, syntheticCalendar)).eligibleForConfirmation,
    ).toBe(true);
  });
  it.each([
    [
      'file size',
      () => ({ ...nseCsvFile(), bytes: Buffer.alloc(PARSER_LIMITS.fileBytes + 1) }),
      'FILE_SIZE',
    ],
    ['row count', () => nseCsvFile(Array.from({ length: 5001 }, () => nseRows[0]!)), 'ROW_LIMIT'],
    [
      'column count',
      () =>
        nseCsvFile(
          [Array(33).fill('1')],
          Array.from({ length: 33 }, (_, i) => `H${i}`),
        ),
      'COLUMN_LIMIT',
    ],
    ['cell size', () => nseCsvFile([nseRow({ Date: 'x'.repeat(1025) })]), 'CELL_LIMIT'],
    ['unmapped formula', () => nseCsvFile([nseRow({ 'Last Price': '=1+1' })]), 'FORMULA_FORBIDDEN'],
  ] as const)('retains the %s safeguard', async (_label, file, code) => {
    expect(codes(await parseInProcess(file(), nseOptions, null))).toContain(code);
  });
  it('retains diagnostic bounds and timeout enforcement', async () => {
    const result = await parse(Array.from({ length: 150 }, () => nseRow({ Date: 'invalid' })));
    expect(result.diagnostics).toHaveLength(100);
    expect(result.diagnosticsTruncated).toBe(true);
    expect(
      codes(await parseInProcess(nseCsvFile(), nseOptions, null, new ParseBudget(-1))),
    ).toContain('PARSER_TIMEOUT');
  });
  it('carries opt-in selection and original-date diagnostics through the owned worker', async () => {
    const result = await parseMarketFile(
      nseCsvFile([nseRow({ Date: '31-Feb-2026' }), ...nseRows.slice(1)]),
      nseOptions,
      syntheticCalendar,
    );
    expect(result.counts).toMatchObject({ normalized: 2, invalid: 1 });
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({ code: 'INVALID_DATE', sourceDate: '31-Feb-2026' }),
    );
    expect(importParseResultSchema.safeParse(result).success).toBe(true);
  });
  it('does not alter the canonical generic profile', async () => {
    const result = await parseInProcess(csvFile(), parseOptions, syntheticCalendar);
    expect(result.eligibleForConfirmation).toBe(true);
    expect(result.sourceProfile).toBeUndefined();
  });
});
