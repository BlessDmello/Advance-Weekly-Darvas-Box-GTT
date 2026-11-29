import { describe, expect, it } from 'vitest';
import {
  importColumnMappingSchema,
  importParseOptionsSchema,
  importParseDiagnosticSchema,
  importParseResultSchema,
  NSE_SECURITY_ARCHIVES_CSV_PROFILE,
  NSE_SECURITY_ARCHIVES_MAPPING,
  importSessionAssessmentSchema,
  parsedOhlcvSchema,
} from './import-parsing.js';
import { importDiagnosticSchema } from './imports.js';

describe('additive browser-safe parsing contracts', () => {
  it('requires explicit, distinct column mappings and allows optional columns to be absent', () => {
    const mapping = {
      date: 'Date',
      open: 'Open',
      high: 'High',
      low: 'Low',
      close: 'Close',
      volume: null,
      symbol: null,
    };
    expect(importColumnMappingSchema.safeParse(mapping).success).toBe(true);
    expect(importColumnMappingSchema.safeParse({ ...mapping, high: 'Open' }).success).toBe(false);
    expect(importColumnMappingSchema.safeParse({ ...mapping, date: '' }).success).toBe(false);
  });
  it('rejects input without source, range, selected stock and explicit date handling', () => {
    expect(importParseOptionsSchema.safeParse({}).success).toBe(false);
  });
  it('reuses OHLC decimal validation without numeric coercion', () => {
    const row = {
      sessionDate: '2026-01-01',
      ohlc: { open: '1.000000000000000000000000000000001', high: '2', low: '1', close: '2' },
      volume: null,
    };
    expect(parsedOhlcvSchema.safeParse(row).success).toBe(true);
    expect(parsedOhlcvSchema.safeParse({ ...row, ohlc: { ...row.ohlc, open: 1 } }).success).toBe(
      false,
    );
  });
  it('cannot describe missing calendar coverage as complete or fresh', () => {
    const unavailable = {
      coverage: 'UNAVAILABLE',
      calendarVersion: null,
      complete: false,
      expectedSessionCount: 0,
      missingSessions: [],
      missingSessionCount: 0,
      latestSession: '2026-01-01',
      freshness: 'UNKNOWN',
    };
    expect(importSessionAssessmentSchema.safeParse(unavailable).success).toBe(true);
    expect(
      importSessionAssessmentSchema.safeParse({ ...unavailable, complete: true }).success,
    ).toBe(false);
    expect(
      importSessionAssessmentSchema.safeParse({ ...unavailable, freshness: 'FRESH' }).success,
    ).toBe(false);
  });
});

describe('opt-in NSE profile contracts', () => {
  const options = {
    stock: { stockId: 'a'.repeat(24), exchange: 'NSE', symbol: 'SYNTH', series: 'EQ' },
    mapping: { ...NSE_SECURITY_ARCHIVES_MAPPING },
    source: {
      provider: 'Synthetic',
      reference: 'Tests only',
      basis: 'UNKNOWN',
      adjustmentVersion: null,
      declaredAt: '2026-01-04T00:00:00.000Z',
      verification: 'DECLARED',
    },
    dateMode: 'ISO',
    requestedRange: { from: '2026-01-01', to: '2026-01-03' },
    minimumHistorySessions: 3,
    expectedCompletedSession: null,
  };
  it('keeps existing options valid and requires explicit versioned profile selection', () => {
    expect(importParseOptionsSchema.safeParse(options).success).toBe(true);
    expect(
      importParseOptionsSchema.safeParse({
        ...options,
        sourceProfile: NSE_SECURITY_ARCHIVES_CSV_PROFILE,
      }).success,
    ).toBe(true);
    expect(
      importParseOptionsSchema.safeParse({ ...options, sourceProfile: 'NSE_AUTO' }).success,
    ).toBe(false);
  });
  it('does not extend public import diagnostics with raw date values', () => {
    const diagnostic = {
      code: 'INVALID_DATE',
      severity: 'ERROR',
      row: 2,
      field: 'date',
      message: 'Invalid source date.',
      sourceDate: '31-Feb-2026',
    };
    expect(importParseDiagnosticSchema.safeParse(diagnostic).success).toBe(true);
    expect(importDiagnosticSchema.safeParse(diagnostic).success).toBe(false);
    expect(
      importParseDiagnosticSchema.safeParse({ ...diagnostic, sourceDate: 'x'.repeat(1025) })
        .success,
    ).toBe(false);
  });
  it('allows original date evidence only for NSE date diagnostics', () => {
    const result = {
      parserVersion: 'market-parser-v1',
      sourceProfile: NSE_SECURITY_ARCHIVES_CSV_PROFILE,
      stock: options.stock,
      source: options.source,
      format: 'CSV',
      records: [],
      counts: {
        original: 1,
        normalized: 0,
        invalid: 1,
        identicalDuplicates: 0,
        conflictingDuplicates: 0,
      },
      diagnostics: [
        {
          code: 'INVALID_DATE',
          severity: 'ERROR',
          row: 2,
          field: 'date',
          message: 'Invalid source date.',
          sourceDate: '31-Feb-2026',
        },
      ],
      errorCount: 1,
      warningCount: 0,
      diagnosticsTruncated: false,
      eligibleForConfirmation: false,
      sessions: {
        coverage: 'UNAVAILABLE',
        calendarVersion: null,
        complete: false,
        expectedSessionCount: 0,
        missingSessions: [],
        missingSessionCount: 0,
        latestSession: null,
        freshness: 'UNKNOWN',
      },
    };
    expect(importParseResultSchema.safeParse(result).success).toBe(true);
    expect(importParseResultSchema.safeParse({ ...result, sourceProfile: 'GENERIC' }).success).toBe(
      false,
    );
    expect(
      importParseResultSchema.safeParse({
        ...result,
        diagnostics: [{ ...result.diagnostics[0], field: 'open' }],
      }).success,
    ).toBe(false);
  });
});
