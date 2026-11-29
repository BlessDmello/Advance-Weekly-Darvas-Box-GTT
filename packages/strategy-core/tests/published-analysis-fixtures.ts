import type { PublishedAnalysisBundle } from '@darvas/contracts';
import { syntheticJointIndicatorInputs } from './eligibility-fixtures.js';

// Artificial prices/calendar/evidence only. No real NSE data or attestation authority.
export function syntheticPublishedBundle(): PublishedAnalysisBundle {
  const input = syntheticJointIndicatorInputs().car;
  const provenance = {
    provider: 'Synthetic diagnostic fixture',
    reference: 'Artificial values; not a verified provider',
    basis: 'ADJUSTED' as const,
    adjustmentVersion: input.context.adjustmentVersion,
    declaredAt: '2026-11-27T11:00:00.000Z',
    verification: 'DECLARED' as const,
  };
  return {
    schemaVersion: 'published-analysis-v1',
    stock: {
      ...input.context.stock,
      companyName: 'Synthetic diagnostic security',
      status: 'ACTIVE',
      nifty100Membership: [],
    },
    publication: {
      state: 'PUBLISHED',
      revision: 7,
      publishedRevision: 7,
      activeJobId: null,
      asOfSession: input.evaluationSession,
      sourceRevisionKey: 'b'.repeat(64),
      derivedStatus: 'DEFERRED',
    },
    datasetRevision: 7,
    contentHash: 'b'.repeat(64),
    rows: input.observations.map((row) => ({
      stockId: row.stockId,
      datasetRevision: 7,
      sessionDate: row.sessionDate,
      revision: 1,
      sourceImportBatchId: 'f'.repeat(24),
      raw: null,
      adjusted: { open: row.close!, high: row.high!, low: row.close!, close: row.close! },
      volume: '100',
      provenance: { ...provenance },
      qualityFlags: [],
    })),
    references: {
      stockApproved: true,
      bundleMatched: true,
      referenceVersion: 'c'.repeat(64),
      approvalHash: 'd'.repeat(64),
      dataHash: 'e'.repeat(64),
      sourcePolicyApproved: true,
      calendar: {
        source: input.context.calendarSource!,
        version: input.context.calendarVersion!,
        from: input.calendar.coverage!.from,
        to: input.calendar.coverage!.to,
        days: input.calendar.days,
      },
    },
    sources: [
      {
        batchId: 'f'.repeat(24),
        sha256: 'a'.repeat(64),
        normalizedHash: 'd'.repeat(64),
        source: provenance,
      },
    ],
    missingSourceBatchIds: [],
    time: {
      asOf: '2026-11-27T12:00:00.000Z',
      expectedCompletedSession: input.evaluationSession,
      completionEvidenceId: 'SYNTHETIC-EOD-ONLY',
      approvedReferenceBundleHash: 'c'.repeat(64),
    },
    provenanceAttestation: 'UNATTESTED',
    actionable: false,
  };
}
