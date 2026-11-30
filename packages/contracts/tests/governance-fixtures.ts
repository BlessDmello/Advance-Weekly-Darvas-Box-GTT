import type { MarketEvidencePackage, MarketApprovalPolicy } from '../src/market-governance.js';
// Entirely artificial governance evidence. No real issuer, provider, approval or NSE calendar.
export function syntheticGovernanceEvidence(): MarketEvidencePackage {
  const value: MarketEvidencePackage = {
    packageHash: 'a'.repeat(64),
    content: {
      schemaVersion: 'market-provenance-v1',
      stockId: 'a'.repeat(24),
      security: { exchange: 'NSE', symbol: 'SYNTHETIC', series: 'EQ', isin: 'IN0000000001' },
      generation: {
        revision: 7,
        contentHash: 'b'.repeat(64),
        from: '2026-11-26',
        to: '2026-11-27',
        rowCount: 2,
      },
      sources: [
        {
          batchId: 'f'.repeat(24),
          originalArtifactId: 'synthetic-prices',
          sha256: 'c'.repeat(64),
          normalizedHash: 'd'.repeat(64),
          provider: 'Synthetic only',
          reference: 'Synthetic source',
          rowCount: 2,
          sessionsHash: 'e'.repeat(64),
        },
      ],
      adjustment: {
        basis: 'ADJUSTED',
        version: 'synthetic-v1',
        effectiveFrom: '2021-11-29',
        effectiveTo: '2026-11-27',
        methodology: [{ artifactId: 'synthetic-method', locator: 'Synthetic test paragraph' }],
      },
      artifacts: [
        {
          artifactId: 'synthetic-method',
          originalFilename: 'synthetic.txt',
          sha256: '0'.repeat(64),
          byteLength: 10,
          mediaType: 'HTML',
          source: {
            publisher: 'NSE',
            sourceUrl: 'https://www.nseindia.in/synthetic-test-only',
            acquiredAt: '2026-11-27T12:00:00.000Z',
            publishedOn: '2026-11-26',
            effectiveDate: '2021-11-29',
            verification: 'VERIFIED',
            verificationNotes: 'Synthetic test only; not real evidence',
            permittedUse: {
              status: 'REVIEWED',
              scope: 'PRIVATE_INTERNAL_USE',
              redistribution: 'NOT_PERMITTED',
              basis: 'Synthetic fixture',
            },
          },
        },
      ],
      identityEvidence: [
        { artifactId: 'synthetic-method', locator: 'Synthetic security identity' },
      ],
      usageEvidence: [{ artifactId: 'synthetic-method', locator: 'Synthetic usage review' }],
      references: {
        bundleHash: '1'.repeat(64),
        stockFingerprint: '2'.repeat(64),
        calendarSource: 'Synthetic test',
        calendarVersion: 'synthetic-v1',
        calendarFrom: '2021-11-29',
        calendarTo: '2026-11-27',
        calendarFingerprint: '3'.repeat(64),
        policyHash: '4'.repeat(64),
        dataHash: '5'.repeat(64),
      },
    },
  };
  value.content.artifacts.push({
    ...structuredClone(value.content.artifacts[0]!),
    artifactId: 'synthetic-prices',
    originalFilename: 'synthetic-prices.csv',
    sha256: 'c'.repeat(64),
    mediaType: 'CSV',
  });
  return value;
}
export function syntheticApprovalPolicy(): MarketApprovalPolicy {
  return {
    version: 'synthetic-policy-v1',
    authorizedBy: 'Synthetic operator',
    reason: 'Synthetic review only',
    effectiveAt: '2026-11-27T12:00:00.000Z',
    expiresAt: '2026-12-01T00:00:00.000Z',
    grants: [],
  };
}
