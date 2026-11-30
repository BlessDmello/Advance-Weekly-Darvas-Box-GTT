import { expect, it } from 'vitest';
import { nseCompletionEvidenceSchema, screeningAssessmentSchema } from './trusted-readiness.js';
import { syntheticCompletion } from '../../strategy-core/tests/readiness-fixtures.js';
it('represents explicit final EOD and separate session closing evidence', () => {
  expect(nseCompletionEvidenceSchema.parse(syntheticCompletion()).eod.state).toBe('FINAL');
});
it.each([
  'eodHash',
  'missingArtifact',
  'notFinal',
  'beforeSession',
  'futureReport',
  'wrongEffectiveDate',
  'backdatedCAS',
  'ambiguousCAS',
] as const)('rejects incomplete or conflicting %s evidence', (what) => {
  const e = syntheticCompletion();
  if (what === 'eodHash') e.eod.sha256 = '9'.repeat(64);
  if (what === 'missingArtifact') e.artifacts.pop();
  if (what === 'notFinal') (e.eod as { state: string }).state = 'PROVISIONAL';
  if (what === 'beforeSession') e.eod.availableAt = '2026-11-27T09:00:00.000Z';
  if (what === 'futureReport') e.eod.availableAt = '2026-11-30T12:00:00.000Z';
  if (what === 'wrongEffectiveDate') e.schedule.effectiveFrom = '2026-11-28';
  if (what === 'backdatedCAS') {
    e.schedule.casRegime = 'NSE_CAS_2026_12_07';
    e.schedule.auctionCompletedAt = e.schedule.dailyBarCompletedAt;
  }
  if (what === 'ambiguousCAS') e.schedule.casRegime = 'NSE_CAS_PHASE1';
  expect(nseCompletionEvidenceSchema.safeParse(e).success).toBe(false);
});
it('production output cannot represent READY or an actionable result', () => {
  const output = {
    schemaVersion: 'screening-assessment-v1',
    status: 'READY',
    reasons: [],
    evaluation: null,
    receipt: null,
    screeningEnabled: true,
    actionable: true,
    publicationDerivedStatus: 'READY',
  };
  expect(screeningAssessmentSchema.safeParse(output).success).toBe(false);
});
it('expired evidence is representable so assessment can return an explicit expiry reason', () => {
  const e = syntheticCompletion();
  e.validUntil = '2026-11-28T00:00:00.000Z';
  expect(nseCompletionEvidenceSchema.safeParse(e).success).toBe(true);
});
