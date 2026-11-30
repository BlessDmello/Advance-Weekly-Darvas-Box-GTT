import { expect, it } from 'vitest';
import { evaluateReadiness } from './index.js';
import {
  syntheticReadinessSnapshot,
  syntheticCompletion,
  syntheticReadinessVersions,
} from '../../tests/readiness-fixtures.js';
import { assessSyntheticReadiness } from '../../../../tests/support/synthetic-readiness.js';
import type { TrustedReadinessSnapshot, NseCompletionEvidence } from '@darvas/contracts';

it('verifies independent exact synthetic means and produces READY only through the excluded test adapter', () => {
  const snapshot = syntheticReadinessSnapshot(),
    completion = syntheticCompletion(snapshot);
  const result = assessSyntheticReadiness(snapshot, completion);
  expect(result.status).toBe('READY');
  expect(result.eligibility?.status).toBe('ELIGIBLE');
  expect(result.evaluated.dma?.cmp).toBe('101');
  expect(result.evaluated.dma?.sma200.value).toBe('100');
  expect(result.evaluated.car?.latestMeans.at(-1)?.value).toEqual({
    numerator: '193',
    denominator: '2',
  });
  expect(result.actionable).toBe(false);
  expect(result.scope).toBe('SYNTHETIC_TEST_ONLY');
});
it('a valid negative DMA/CAR classification is complete data rather than a data failure', () => {
  const snapshot = syntheticReadinessSnapshot();
  snapshot.bundle.rows.forEach((row) => {
    row.adjusted!.open = row.adjusted!.close = row.adjusted!.low = '100';
  });
  const result = assessSyntheticReadiness(snapshot, syntheticCompletion(snapshot));
  expect(result.status).toBe('READY');
  expect(result.eligibility?.status).toBe('NOT_ELIGIBLE');
  expect(result.evaluated.dma?.classification).toBe('UNCONFIRMED');
  expect(result.evaluated.car?.classification).toBe('AVOID_HOLD');
});
const cases: [string, (s: TrustedReadinessSnapshot) => void, string][] = [
  [
    'missing approval',
    (s) => {
      s.authority = null;
      s.approval = null;
      s.authorityReason = 'APPROVAL_MISSING';
    },
    'APPROVAL_MISSING',
  ],
  [
    'revoked approval',
    (s) => {
      s.authority = null;
      s.authorityReason = 'APPROVAL_REVOKED';
    },
    'APPROVAL_REVOKED',
  ],
  [
    'superseded authority',
    (s) => {
      s.authorityReason = 'APPROVAL_SUPERSEDED';
    },
    'APPROVAL_SUPERSEDED',
  ],
  [
    'unknown authority',
    (s) => {
      s.authority = null;
      s.authorityReason = 'AUTHORITY_UNKNOWN';
    },
    'AUTHORITY_UNKNOWN',
  ],
  [
    'prior revision',
    (s) => {
      s.authority!.datasetRevision--;
    },
    'GENERATION_MISMATCH',
  ],
  [
    'changed content',
    (s) => {
      s.authority!.contentHash = '9'.repeat(64);
    },
    'GENERATION_MISMATCH',
  ],
  [
    'adjustment version',
    (s) => {
      s.bundle.rows[0]!.provenance.adjustmentVersion = 'different';
    },
    'ADJUSTMENT_VERSION_MISMATCH',
  ],
  [
    'calendar gap',
    (s) => {
      s.bundle.references.calendar!.days.splice(10, 1);
    },
    'CALENDAR_INVALID',
  ],
  [
    'duplicate calendar day',
    (s) => {
      s.bundle.references.calendar!.days.push(s.bundle.references.calendar!.days[0]!);
    },
    'CALENDAR_INVALID',
  ],
  [
    'unknown current coverage',
    (s) => {
      s.bundle.references.calendar!.to = '2026-11-27';
      s.bundle.references.calendar!.days.splice(-2);
    },
    'FRESHNESS_UNKNOWN',
  ],
  [
    'calendar version conflict',
    (s) => {
      s.bundle.references.calendar!.days[0]!.calendarVersion = 'other';
    },
    'CALENDAR_INVALID',
  ],
  [
    'missing reference approval',
    (s) => {
      s.bundle.references.stockApproved = false;
    },
    'REFERENCE_MISMATCH',
  ],
  [
    'original source hash conflict',
    (s) => {
      s.approval!.content.sources[0]!.normalizedHash = '9'.repeat(64);
    },
    'SOURCE_BINDING_CHANGED',
  ],
];
it.each(cases)('fails closed for %s', (_name, mutate, reason) => {
  const s = syntheticReadinessSnapshot(),
    e = syntheticCompletion(s);
  mutate(s);
  const result = evaluateReadiness(s, e, syntheticReadinessVersions);
  expect(result.outcome).toBe('UNAVAILABLE');
  expect(result.reasons).toContain(reason);
});
it.each(['RAW', 'UNKNOWN', 'BOTH'] as const)(
  'never treats %s as approved adjusted input',
  (basis) => {
    const s = syntheticReadinessSnapshot(),
      e = syntheticCompletion(s);
    s.bundle.rows.forEach((r) => {
      if (basis === 'UNKNOWN') {
        r.provenance.basis = 'RAW';
        r.raw = r.adjusted;
        r.adjusted = null;
        r.provenance.adjustmentVersion = null;
      } else if (basis === 'RAW') {
        r.provenance.basis = basis;
        r.raw = r.adjusted;
        r.adjusted = null;
        r.provenance.adjustmentVersion = null;
      } else {
        r.provenance.basis = basis;
        r.raw = r.adjusted;
      }
    });
    expect(evaluateReadiness(s, e, syntheticReadinessVersions).reasons).toContain(
      'UNSUPPORTED_PRICE_BASIS',
    );
  },
);
it('distinguishes a known missing expected price from untrusted calendar coverage', () => {
  const s = syntheticReadinessSnapshot(),
    e = syntheticCompletion(s),
    removed = s.bundle.rows.splice(80, 1)[0]!;
  s.approval!.content.generation.rowCount--;
  s.approval!.content.sources[0]!.rowCount--;
  const result = evaluateReadiness(s, e, syntheticReadinessVersions);
  expect(result.outcome).toBe('INSUFFICIENT_DATA');
  expect(result.missingSessions).toContain(removed.sessionDate);
});
it('preserves the unresolved CAR anchor-tie failure', () => {
  const s = syntheticReadinessSnapshot();
  s.bundle.rows[0]!.adjusted!.high = '200';
  expect(
    evaluateReadiness(s, syntheticCompletion(s), syntheticReadinessVersions).reasons,
  ).toContain('ANCHOR_TIE_UNRESOLVED');
});
it('reports short genuine anchored history', () => {
  const s = syntheticReadinessSnapshot();
  s.bundle.rows[190]!.adjusted!.high = '150';
  s.bundle.rows[195]!.adjusted!.high = '200';
  expect(evaluateReadiness(s, syntheticCompletion(s), syntheticReadinessVersions).outcome).toBe(
    'INSUFFICIENT_DATA',
  );
});
it.each(['dma', 'car', 'eligibility'] as const)('rejects unsupported %s policy', (key) => {
  const s = syntheticReadinessSnapshot();
  expect(
    evaluateReadiness(s, syntheticCompletion(s), {
      ...syntheticReadinessVersions,
      [key]: 'unsupported-v2',
    }).reasons,
  ).toContain('POLICY_VERSION_UNSUPPORTED');
});
it('requires a completion provider instead of CSV dates or an evidence ID alone', () => {
  expect(
    evaluateReadiness(syntheticReadinessSnapshot(), null, syntheticReadinessVersions).reasons,
  ).toContain('COMPLETION_PROVIDER_UNAVAILABLE');
});
it('retains stale and outdated EOD reasons rather than falling back to a stored bar', () => {
  const s = syntheticReadinessSnapshot(),
    e = syntheticCompletion(s);
  e.evaluationSession = e.eod.session = '2026-11-26';
  s.bundle.time.expectedCompletedSession = e.evaluationSession;
  e.schedule.continuousCloseAt = e.schedule.dailyBarCompletedAt = '2026-11-26T10:00:00.000Z';
  expect(evaluateReadiness(s, e, syntheticReadinessVersions).reasons).toContain(
    'COMPLETION_OUTDATED',
  );
});
it('identifies a stale publication independently of EOD completion', () => {
  const s = syntheticReadinessSnapshot(),
    e = syntheticCompletion(s);
  s.bundle.rows.pop();
  s.bundle.publication.asOfSession = s.bundle.rows.at(-1)!.sessionDate;
  Object.assign(s.approval!.content.generation, {
    to: s.bundle.publication.asOfSession,
    rowCount: 199,
  });
  s.approval!.content.sources[0]!.rowCount = 199;
  expect(evaluateReadiness(s, e, syntheticReadinessVersions).reasons).toContain('STALE_DATA');
});
const completionCases: [string, (e: NseCompletionEvidence) => void, string][] = [
  [
    'expired evidence',
    (e) => {
      e.validUntil = '2026-11-28T00:00:00.000Z';
    },
    'COMPLETION_EXPIRED',
  ],
  [
    'future final report',
    (e) => {
      e.eod.availableAt = '2026-11-30T00:00:00.000Z';
    },
    'COMPLETION_EVIDENCE_INVALID',
  ],
  [
    'wrong stock',
    (e) => {
      e.stockId = '9'.repeat(24);
    },
    'COMPLETION_CONTEXT_MISMATCH',
  ],
  [
    'wrong CAS close',
    (e) => {
      e.schedule.dailyBarCompletedAt = '2026-11-27T10:05:00.000Z';
    },
    'CAS_POLICY_MISMATCH',
  ],
  [
    'December CAS backdating',
    (e) => {
      e.schedule.casRegime = 'NSE_CAS_2026_12_07';
      e.schedule.auctionCompletedAt = e.schedule.dailyBarCompletedAt;
    },
    'CAS_POLICY_MISMATCH',
  ],
  [
    'changed reference fingerprint',
    (e) => {
      e.calendarFingerprint = '9'.repeat(64);
    },
    'REFERENCE_MISMATCH',
  ],
];
it.each(completionCases)('rejects %s', (_name, mutate, reason) => {
  const s = syntheticReadinessSnapshot(),
    e = syntheticCompletion(s);
  mutate(e);
  expect(evaluateReadiness(s, e, syntheticReadinessVersions).reasons).toContain(reason);
});
it('supports an explicitly evidenced synthetic evening session without defaulting to 15:30', () => {
  const s = syntheticReadinessSnapshot(),
    e = syntheticCompletion(s);
  s.bundle.references.calendar!.days.find(
    (day) => day.sessionDate === e.evaluationSession,
  )!.closeTimeLocal = '18:00';
  e.schedule.sessionType = 'MUHURAT';
  e.schedule.continuousCloseAt = e.schedule.dailyBarCompletedAt = '2026-11-27T12:30:00.000Z';
  e.eod.availableAt = '2026-11-27T13:00:00.000Z';
  expect(evaluateReadiness(s, e, syntheticReadinessVersions).outcome).toBe(
    'PREREQUISITES_SATISFIED',
  );
});
it('is deterministic, does not mutate inputs and never emits READY itself', () => {
  const s = syntheticReadinessSnapshot(),
    e = syntheticCompletion(s),
    before = JSON.stringify([s, e]);
  const first = evaluateReadiness(s, e, syntheticReadinessVersions);
  expect(evaluateReadiness(s, e, syntheticReadinessVersions)).toEqual(first);
  expect(JSON.stringify([s, e])).toBe(before);
  expect(Object.isFrozen(first.dma)).toBe(true);
  expect(first.outcome).toBe('PREREQUISITES_SATISFIED');
  expect(first.actionable).toBe(false);
});
it('accepts a fully accounted synthetic mixed-batch generation and rejects a contradictory receipt', () => {
  const s = syntheticReadinessSnapshot(),
    e = syntheticCompletion(s),
    secondId = 'e'.repeat(24);
  s.bundle.rows.slice(0, 100).forEach((r) => {
    r.sourceImportBatchId = secondId;
  });
  s.bundle.sources.push({ ...s.bundle.sources[0]!, batchId: secondId });
  const original = s.approval!.content.sources[0]!;
  s.approval!.content.sources = [
    { ...original, batchId: secondId, rowCount: 100 },
    { ...original, rowCount: 100 },
  ];
  expect(evaluateReadiness(s, e, syntheticReadinessVersions).outcome).toBe(
    'PREREQUISITES_SATISFIED',
  );
  s.bundle.sources[1]!.sha256 = '9'.repeat(64);
  expect(evaluateReadiness(s, e, syntheticReadinessVersions).reasons).toContain(
    'SOURCE_BINDING_CHANGED',
  );
});
it('rejects an approval decision made after the explicitly assessed instant', () => {
  const s = syntheticReadinessSnapshot();
  s.approvalAt = '2026-11-29T07:00:00.000Z';
  expect(
    evaluateReadiness(s, syntheticCompletion(s), syntheticReadinessVersions).reasons,
  ).toContain('APPROVAL_NOT_EFFECTIVE');
});
it('rejects known published-history gaps outside both calculation windows', () => {
  const s = syntheticReadinessSnapshot(),
    e = syntheticCompletion(s),
    cal = s.bundle.references.calendar!;
  const first = Date.parse(`${cal.from}T00:00:00Z`);
  // Twenty artificial open dates preceding the CAR window; one deliberately absent price.
  const days = Array.from({ length: 20 }, (_, i) => ({
    ...cal.days.at(-3)!,
    sessionDate: new Date(first - (20 - i) * 86_400_000).toISOString().slice(0, 10),
  }));
  cal.days.unshift(...days);
  cal.from = days[0]!.sessionDate;
  const prices = days
    .filter((_, i) => i !== 5)
    .map((day) => ({ ...structuredClone(s.bundle.rows[0]!), sessionDate: day.sessionDate }));
  s.bundle.rows.unshift(...prices);
  Object.assign(s.approval!.content.generation, {
    from: prices[0]!.sessionDate,
    rowCount: s.bundle.rows.length,
  });
  s.approval!.content.sources[0]!.rowCount = s.bundle.rows.length;
  s.approval!.content.references.calendarFrom = cal.from;
  const result = evaluateReadiness(s, e, syntheticReadinessVersions);
  expect(result.dma?.availability).toBe('AVAILABLE');
  expect(result.car?.availability).toBe('AVAILABLE');
  expect(result.outcome).toBe('INSUFFICIENT_DATA');
  expect(result.missingSessions).toContain(days[5]!.sessionDate);
});
