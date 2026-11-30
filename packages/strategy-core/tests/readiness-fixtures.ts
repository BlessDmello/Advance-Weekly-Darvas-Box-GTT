import {
  DMA_POLICY_VERSION,
  CAR_POLICY_VERSION,
  ELIGIBILITY_POLICY_VERSION,
  sourceArtifactSchema,
} from '@darvas/contracts';
import type {
  TrustedReadinessSnapshot,
  NseCompletionEvidence,
  PublishedAnalysisBundle,
  FrozenAnalysis,
} from '@darvas/contracts';
import { syntheticPublishedBundle } from './published-analysis-fixtures.js';
import { syntheticGovernanceEvidence } from '../../contracts/tests/governance-fixtures.js';

export const syntheticReadinessAsOf = '2026-11-29T06:30:00.000Z';
export const syntheticReadinessVersions = {
  dma: DMA_POLICY_VERSION,
  car: CAR_POLICY_VERSION,
  eligibility: ELIGIBILITY_POLICY_VERSION,
};
/** These two explicit closed dates are artificial test evidence, not a real NSE calendar. */
export function extendSyntheticCalendar(bundle: PublishedAnalysisBundle) {
  const cal = bundle.references.calendar!;
  for (const date of ['2026-11-28', '2026-11-29'])
    cal.days.push({
      exchange: 'NSE',
      sessionDate: date,
      isOpen: false,
      sessionType: 'CLOSED',
      closeTimeLocal: null,
      timezone: 'Asia/Kolkata',
      calendarSource: cal.source,
      calendarVersion: cal.version,
    });
  cal.to = '2026-11-29';
  bundle.time.asOf = syntheticReadinessAsOf;
}
export function syntheticReadinessSnapshot(): TrustedReadinessSnapshot {
  const bundle = syntheticPublishedBundle();
  extendSyntheticCalendar(bundle);
  const approval = syntheticGovernanceEvidence(),
    p = approval.content,
    cal = bundle.references.calendar!;
  p.stockId = bundle.stock.stockId;
  p.security = {
    exchange: 'NSE',
    symbol: bundle.stock.symbol,
    series: bundle.stock.series,
    isin: 'IN0000000001',
  };
  p.generation = {
    revision: bundle.datasetRevision,
    contentHash: bundle.contentHash,
    from: bundle.rows[0]!.sessionDate,
    to: bundle.rows.at(-1)!.sessionDate,
    rowCount: bundle.rows.length,
  };
  p.sources = bundle.sources.map((s) => ({
    batchId: s.batchId,
    originalArtifactId: 'synthetic-prices',
    sha256: s.sha256,
    normalizedHash: s.normalizedHash,
    provider: s.source.provider,
    reference: s.source.reference,
    rowCount: bundle.rows.length,
    sessionsHash: 'e'.repeat(64),
  }));
  p.artifacts[1]!.sha256 = p.sources[0]!.sha256;
  p.adjustment.version = bundle.rows[0]!.provenance.adjustmentVersion!;
  p.references = {
    ...p.references,
    bundleHash: bundle.references.referenceVersion!,
    calendarSource: cal.source,
    calendarVersion: cal.version,
    calendarFrom: cal.from,
    calendarTo: cal.to,
    policyHash: bundle.references.approvalHash,
    dataHash: bundle.references.dataHash,
  };
  return {
    bundle,
    approval,
    approvalAt: syntheticReadinessAsOf,
    authorityReason: null,
    authority: {
      stockId: bundle.stock.stockId,
      packageHash: approval.packageHash,
      headEventId: '00000000-0000-4000-8000-000000000001',
      stockFence: 1,
      authorityFence: 1,
      datasetRevision: bundle.datasetRevision,
      contentHash: bundle.contentHash,
      derivedStatus: 'DEFERRED',
      actionable: false,
    },
  };
}
export function syntheticCompletion(
  snapshot: FrozenAnalysis<TrustedReadinessSnapshot> = syntheticReadinessSnapshot(),
): NseCompletionEvidence {
  const p = snapshot.approval!.content,
    bundle = snapshot.bundle,
    d = bundle.publication.asOfSession!;
  const artifact = sourceArtifactSchema.parse(p.artifacts[0]!);
  artifact.artifactId = 'synthetic-eod';
  artifact.originalFilename = 'synthetic-eod.json';
  artifact.mediaType = 'JSON';
  artifact.sha256 = '8'.repeat(64);
  return {
    schemaVersion: 'nse-completion-v1',
    evidenceId: bundle.time.completionEvidenceId!,
    revision: 1,
    issuerId: 'synthetic-completion-only',
    authorityVersion: 'synthetic-v1',
    stockId: bundle.stock.stockId,
    security: p.security,
    evaluationSession: d,
    asOf: bundle.time.asOf,
    validUntil: '2026-11-30T00:00:00.000Z',
    referenceBundleHash: p.references.bundleHash,
    calendarSource: p.references.calendarSource,
    calendarVersion: p.references.calendarVersion,
    calendarFingerprint: p.references.calendarFingerprint,
    coverageThrough: '2026-11-29',
    schedule: {
      policyVersion: 'synthetic-no-CAS-v1',
      effectiveFrom: '2021-11-29',
      effectiveTo: '2026-11-29',
      sessionType: 'SPECIAL',
      casRegime: 'NONE',
      applicabilityArtifactId: p.artifacts[0]!.artifactId,
      scheduleArtifactId: p.artifacts[0]!.artifactId,
      continuousCloseAt: `${d}T10:00:00.000Z`,
      auctionCompletedAt: null,
      dailyBarCompletedAt: `${d}T10:00:00.000Z`,
      dailyBarConvention: 'Synthetic daily bar only',
    },
    eod: {
      session: d,
      reportId: 'synthetic-report',
      sha256: artifact.sha256,
      availableAt: `${d}T12:00:00.000Z`,
      state: 'FINAL',
      artifactId: artifact.artifactId,
      reportVersion: 'synthetic-final-v1',
    },
    artifacts: [structuredClone(p.artifacts[0]!), artifact],
  };
}
