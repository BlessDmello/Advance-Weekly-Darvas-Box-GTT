import { afterEach, beforeEach, expect, it } from 'vitest';
import { writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import {
  referenceArchive,
  reviewerTrust,
  sealReferencePilot,
} from '../../../../../tests/support/reference-fixtures.js';
import { loadReviewedReferencePilot } from './reference-artifacts.js';

let archive: Awaited<ReturnType<typeof referenceArchive>>;
beforeEach(async () => {
  archive = await referenceArchive();
});
afterEach(async () => {
  await archive.close();
});
it('verifies real synthetic artifact bytes, byte counts and independently trusted review digests', async () => {
  expect(await loadReviewedReferencePilot(archive.manifest, reviewerTrust(archive.pilot))).toEqual(
    archive.pilot,
  );
});
it('rejects modified original bytes even when manifest hash claims remain valid', async () => {
  const file = path.join(archive.directory, 'nse.csv');
  await writeFile(file, 'X'.repeat(archive.pilot.stocks.artifacts[0]!.byteLength));
  await expect(
    loadReviewedReferencePilot(archive.manifest, reviewerTrust(archive.pilot)),
  ).rejects.toThrow('ARTIFACT_CHECKSUM_MISMATCH');
});
it('rejects missing source files without exposing filesystem paths', async () => {
  await unlink(path.join(archive.directory, 'nse.csv'));
  await expect(
    loadReviewedReferencePilot(archive.manifest, reviewerTrust(archive.pilot)),
  ).rejects.toThrow('INVALID_MANIFEST_OR_LOCAL_ARTIFACT');
});
it('refuses network/URL manifest locations before attempting acquisition', async () => {
  for (const manifest of [
    '\\\\not-a-real-host\\archive\\manifest.json',
    '//not-a-real-host/archive/manifest.json',
    'https://example.com/manifest.json',
  ])
    await expect(
      loadReviewedReferencePilot(manifest, reviewerTrust(archive.pilot)),
    ).rejects.toThrow('MANIFEST_PATH_REFUSED');
});
it.each([
  undefined,
  '[]',
  'not JSON',
  JSON.stringify([
    { reviewerId: 'other', displayName: 'Other', approvedContentHashes: ['a'.repeat(64)] },
  ]),
])('rejects absent, invalid or unapproved reviewer trust %#', async (trust) => {
  await expect(loadReviewedReferencePilot(archive.manifest, trust)).rejects.toThrow();
});
it('rejects a changed reviewer identity even with a matching content digest', async () => {
  archive.pilot.stocks.approval.reviewer!.displayName = 'Impersonated Reviewer';
  await archive.save();
  await expect(
    loadReviewedReferencePilot(archive.manifest, reviewerTrust(archive.pilot)),
  ).rejects.toThrow('REVIEW_NOT_AUTHORIZED');
});
it('rejects approved metadata with an incorrect content fingerprint', async () => {
  archive.pilot.stocks.securities[0]!.companyName = 'Changed after review';
  await archive.save();
  await expect(
    loadReviewedReferencePilot(archive.manifest, reviewerTrust(archive.pilot)),
  ).rejects.toThrow('APPROVAL_HASH_MISMATCH');
});
it.each(['../nse.csv', 'C:\\nse.csv', 'https://example.com/nse.csv', 'nse.csv:stream'])(
  'rejects unsafe artifact path %s',
  async (file) => {
    await archive.save(archive.pilot, [
      { artifactId: 'nse', path: file },
      { artifactId: 'index', path: 'index.csv' },
    ]);
    await expect(
      loadReviewedReferencePilot(archive.manifest, reviewerTrust(archive.pilot)),
    ).rejects.toThrow('ARTIFACT_PATH_REFUSED');
  },
);
it.each(['gap', 'special-evidence', 'duplicate-identity', 'draft', 'alias'])(
  'rejects invalid reviewed pilot %s',
  async (kind) => {
    if (kind === 'gap') archive.pilot.calendar.days.splice(1, 1);
    if (kind === 'special-evidence') archive.pilot.calendar.days[0]!.exceptionEvidence = null;
    if (kind === 'duplicate-identity')
      archive.pilot.stocks.securities.push(structuredClone(archive.pilot.stocks.securities[0]!));
    if (kind === 'draft') archive.pilot.stocks.approval.status = 'DRAFT';
    if (kind === 'alias')
      archive.pilot.stocks.securities[0]!.unresolvedAliases.push({
        exchange: 'NSE',
        symbol: 'OLD-SYNTH',
        series: 'EQ',
      });
    sealReferencePilot(archive.pilot);
    await archive.save();
    await expect(
      loadReviewedReferencePilot(archive.manifest, reviewerTrust(archive.pilot)),
    ).rejects.toThrow();
  },
);
it('rejects duplicate artifact paths/identifiers and misleading byte counts', async () => {
  await archive.save(archive.pilot, [
    { artifactId: 'nse', path: 'nse.csv' },
    { artifactId: 'nse', path: 'nse.csv' },
  ]);
  await expect(
    loadReviewedReferencePilot(archive.manifest, reviewerTrust(archive.pilot)),
  ).rejects.toThrow('ARTIFACT_MAP_INVALID');
  archive.pilot.stocks.artifacts[1]!.byteLength++;
  sealReferencePilot(archive.pilot);
  await archive.save();
  await expect(
    loadReviewedReferencePilot(archive.manifest, reviewerTrust(archive.pilot)),
  ).rejects.toThrow('ARTIFACT_SIZE_MISMATCH');
});
