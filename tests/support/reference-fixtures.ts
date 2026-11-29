import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, rm, lstat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  initialReferencePilotSchema,
  type InitialReferencePilot,
  type SourceArtifact,
} from '@darvas/contracts';
import { referenceContentHash } from '@darvas/database';

export function sealReferencePilot(pilot: InitialReferencePilot) {
  for (const part of [pilot.stocks, pilot.calendar, pilot.priceSource])
    part.approval.reviewedContentSha256 = referenceContentHash(part);
  return pilot;
}
export function syntheticReferencePilot(): InitialReferencePilot {
  const evidence = (artifactId = 'nse') => [
    { artifactId, locator: 'Synthetic fixture only, no real NSE assertions' },
  ];
  const artifact = (publisher: 'NSE' | 'NIFTY_INDICES'): SourceArtifact => {
    const id = publisher === 'NSE' ? 'nse' : 'index';
    const bytes = Buffer.from(`Synthetic ${id} artifact only. Not market/reference data.\n`);
    return {
      artifactId: id,
      originalFilename: `${id}.csv`,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      byteLength: bytes.length,
      mediaType: 'CSV',
      source: {
        publisher,
        sourceUrl:
          publisher === 'NSE'
            ? 'https://www.nseindia.com/synthetic-not-real'
            : 'https://www.niftyindices.com/synthetic-not-real',
        acquiredAt: '2026-11-27T00:00:00.000Z',
        publishedOn: '2026-11-26',
        effectiveDate: '2026-11-26',
        verification: 'VERIFIED',
        verificationNotes: 'Invented fixture, not a verified source.',
        permittedUse: {
          status: 'REVIEWED',
          scope: 'PRIVATE_INTERNAL_USE',
          redistribution: 'NOT_PERMITTED',
          basis: 'Synthetic test-only statement.',
        },
      },
    };
  };
  const approval = () => ({
    status: 'APPROVED',
    reviewer: { reviewerId: 'test-reviewer', displayName: 'Synthetic Reviewer' },
    decidedAt: '2026-11-28T00:00:00.000Z',
    reviewedContentSha256: 'a'.repeat(64),
    reason: 'Synthetic decision only.',
  });
  const fields = {
    schemaVersion: 'reference-manifest-v1',
    bundleVersion: 'synthetic-pilot-v1',
    effectiveDate: '2026-11-26',
    supersedes: null,
  };
  return sealReferencePilot(
    initialReferencePilotSchema.parse({
      stocks: {
        ...fields,
        kind: 'STOCK_REFERENCES',
        artifacts: [artifact('NSE'), artifact('NIFTY_INDICES')],
        approval: approval(),
        snapshot: {
          index: 'NIFTY_100',
          effectiveDate: '2026-11-26',
          outsideVerifiedPeriods: 'UNKNOWN',
          evidence: evidence('index'),
        },
        securities: [
          {
            security: {
              exchange: 'NSE',
              symbol: 'SYNTH-REFERENCE',
              series: 'EQ',
              isin: 'IN0000000000',
            },
            companyName: 'Synthetic reference company',
            status: 'ACTIVE',
            evidence: evidence(),
            unresolvedAliases: [],
            membershipAtSnapshot: 'MEMBER',
            verifiedMembership: [],
          },
        ],
      },
      calendar: {
        ...fields,
        kind: 'TRADING_CALENDAR',
        artifacts: [artifact('NSE')],
        approval: approval(),
        exchange: 'NSE',
        timezone: 'Asia/Kolkata',
        calendarSource: 'Synthetic reference calendar',
        calendarVersion: 'synthetic-pilot-v1',
        coverage: { from: '2026-11-26', to: '2026-11-28' },
        days: ['2026-11-26', '2026-11-27', '2026-11-28'].map((sessionDate, index) => ({
          record: {
            exchange: 'NSE',
            sessionDate,
            isOpen: index !== 2,
            sessionType: index === 0 ? 'SPECIAL' : index === 1 ? 'REGULAR' : 'CLOSED',
            closeTimeLocal: index === 2 ? null : '15:30',
            timezone: 'Asia/Kolkata',
            calendarSource: 'Synthetic reference calendar',
            calendarVersion: 'synthetic-pilot-v1',
          },
          verification: 'VERIFIED',
          classification:
            index === 0 ? 'SPECIAL_SESSION' : index === 1 ? 'REGULAR_SCHEDULE' : 'WEEKEND_CLOSURE',
          evidence: evidence(),
          exceptionEvidence: index === 0 ? evidence() : null,
        })),
      },
      priceSource: {
        provider: 'Synthetic NSE price policy',
        reference: 'https://www.nseindia.com/synthetic-raw',
        basis: 'RAW',
        adjustmentVersion: null,
        methodology: 'Raw values only; not actual price data.',
        evidence: evidence(),
        approval: approval(),
      },
    }),
  );
}
export function reviewerTrust(pilot: InitialReferencePilot) {
  return JSON.stringify([
    {
      reviewerId: 'test-reviewer',
      displayName: 'Synthetic Reviewer',
      approvedContentHashes: [pilot.stocks, pilot.calendar, pilot.priceSource].map(
        referenceContentHash,
      ),
    },
  ]);
}
export async function referenceArchive() {
  const directory = await mkdtemp(path.join(tmpdir(), 'darvas-reference-test-'));
  const manifest = path.join(directory, 'manifest.json');
  const pilot = syntheticReferencePilot();
  for (const id of ['nse', 'index'])
    await writeFile(
      path.join(directory, `${id}.csv`),
      `Synthetic ${id} artifact only. Not market/reference data.\n`,
    );
  async function save(
    value: InitialReferencePilot = pilot,
    files = [
      { artifactId: 'nse', path: 'nse.csv' },
      { artifactId: 'index', path: 'index.csv' },
    ],
  ) {
    await writeFile(manifest, JSON.stringify({ pilot: value, artifactFiles: files }));
  }
  await save();
  return {
    directory,
    manifest,
    pilot,
    save,
    async close() {
      const stat = await lstat(directory);
      if (
        path.dirname(directory) !== path.resolve(tmpdir()) ||
        !path.basename(directory).startsWith('darvas-reference-test-') ||
        !stat.isDirectory() ||
        stat.isSymbolicLink()
      )
        throw new Error('Refusing unowned archive cleanup.');
      await rm(directory, { recursive: true, force: true });
    },
  };
}
