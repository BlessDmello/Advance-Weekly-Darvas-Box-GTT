import { expect, it } from 'vitest';
import {
  analysisTimeContextSchema,
  publishedAnalysisBundleSchema,
  publishedAnalysisLoadResultSchema,
  publishedAnalysisResultSchema,
  freezeAnalysis,
} from './published-analysis.js';

it.each([
  'INVALID_REQUEST',
  'STORAGE_UNVERIFIED',
  'STOCK_NOT_FOUND',
  'NO_PUBLISHED_DATA',
  'PUBLICATION_INCONSISTENT',
  'REFERENCE_DATA_INVALID',
  'READ_FAILED',
])('represents sanitized load failure %s', (code) => {
  expect(
    publishedAnalysisLoadResultSchema.safeParse({ kind: 'LOAD_FAILURE', code, actionable: false })
      .success,
  ).toBe(true);
});
it('does not infer time, EOD evidence or a reference version', () => {
  const input = {
    asOf: '2026-11-27T12:00:00Z',
    expectedCompletedSession: null,
    completionEvidenceId: null,
    approvedReferenceBundleHash: null,
  };
  expect(analysisTimeContextSchema.parse(input)).toEqual(input);
  expect(analysisTimeContextSchema.safeParse({ asOf: input.asOf }).success).toBe(false);
  expect(analysisTimeContextSchema.safeParse({ ...input, ready: true }).success).toBe(false);
});
it('rejects publication READY, actionable flags and synthetic attestation variants', () => {
  expect(
    publishedAnalysisBundleSchema.safeParse({ actionable: true, provenanceAttestation: 'VERIFIED' })
      .success,
  ).toBe(false);
  expect(
    publishedAnalysisResultSchema.safeParse({
      kind: 'ANALYSIS_UNAVAILABLE',
      actionable: true,
      lineage: null,
      reasons: ['INVALID_ANALYSIS_INPUT'],
    }).success,
  ).toBe(false);
  expect(
    publishedAnalysisLoadResultSchema.safeParse({
      kind: 'LOAD_FAILURE',
      code: 'READ_FAILED',
      actionable: false,
      error: 'raw provider/driver details',
    }).success,
  ).toBe(false);
});
it('freezes nested plain data without adding or changing values', () => {
  const data = { items: [{ value: '1.00000000000000000000001' }] };
  const before = JSON.stringify(data);
  const frozen = freezeAnalysis(data);
  expect(Object.isFrozen(frozen)).toBe(true);
  expect(Object.isFrozen(frozen.items)).toBe(true);
  expect(Object.isFrozen(frozen.items[0])).toBe(true);
  expect(JSON.stringify(frozen)).toBe(before);
});
