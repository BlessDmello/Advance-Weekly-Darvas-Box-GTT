import { createHash } from 'node:crypto';
import { open, realpath, lstat } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import {
  initialReferencePilotSchema,
  marketHashSchema,
  referenceReviewerSchema,
  type InitialReferencePilot,
} from '@darvas/contracts';
import { marketFingerprint, referenceContentHash, ReferenceOperationError } from '@darvas/database';

const envelopeSchema = z
  .object({
    pilot: initialReferencePilotSchema,
    artifactFiles: z
      .array(
        z
          .object({ artifactId: z.string().min(1).max(120), path: z.string().min(1).max(500) })
          .strict(),
      )
      .min(1)
      .max(50),
  })
  .strict();
const reviewersSchema = z
  .array(
    referenceReviewerSchema
      .extend({ approvedContentHashes: z.array(marketHashSchema).min(1).max(100) })
      .strict(),
  )
  .min(1)
  .max(20);
const limits = {
  manifestBytes: 8 * 1024 * 1024,
  artifactBytes: 64 * 1024 * 1024,
  totalBytes: 128 * 1024 * 1024,
};

async function regularFile(filename: string, maxBytes: number) {
  if ((await lstat(filename)).isSymbolicLink())
    throw new ReferenceOperationError('LINKED_FILE_REFUSED');
  const handle = await open(filename, 'r');
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || !stat.size || stat.size > maxBytes)
      throw new ReferenceOperationError('FILE_CAPACITY_OR_TYPE');
    return { handle, stat };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

/** Shared bounded original-byte verification; paths are trusted operator archive configuration. */
export async function verifyOriginalArtifact(
  filename: string,
  expected: { sha256: string; byteLength: number; originalFilename: string },
) {
  if (
    !path.isAbsolute(filename) ||
    /^(?:\\\\|\/\/|[a-z][a-z0-9+.-]*:\/\/)/i.test(filename) ||
    path.basename(filename) !== expected.originalFilename
  )
    throw new ReferenceOperationError('ARTIFACT_PATH_REFUSED');
  const file = await regularFile(filename, limits.artifactBytes);
  try {
    const hash = createHash('sha256');
    let bytes = 0;
    for await (const chunk of file.handle.createReadStream({ autoClose: false })) {
      bytes += chunk.length;
      if (bytes > limits.artifactBytes) throw new ReferenceOperationError('ARTIFACT_CAPACITY');
      hash.update(chunk);
    }
    const after = await file.handle.stat();
    if (
      bytes !== expected.byteLength ||
      bytes !== file.stat.size ||
      after.mtimeMs !== file.stat.mtimeMs ||
      after.size !== file.stat.size ||
      hash.digest('hex') !== expected.sha256
    )
      throw new ReferenceOperationError('ARTIFACT_CHECKSUM_OR_CHANGE');
  } finally {
    await file.handle.close();
  }
}

/** Local archive only. No URL fetching, .env loading, file writes or database access. */
export async function loadReviewedReferencePilot(
  manifestPath: string,
  trustedReviewers: string | undefined,
): Promise<InitialReferencePilot> {
  try {
    if (/^(?:\\\\|\/\/|[a-z][a-z0-9+.-]*:\/\/)/i.test(manifestPath))
      throw new ReferenceOperationError('MANIFEST_PATH_REFUSED');
    if (!trustedReviewers || trustedReviewers.length > 256_000)
      throw new ReferenceOperationError('REVIEW_TRUST_REQUIRED');
    const reviewers = reviewersSchema.parse(JSON.parse(trustedReviewers));
    if (new Set(reviewers.map((reviewer) => reviewer.reviewerId)).size !== reviewers.length)
      throw new ReferenceOperationError('AMBIGUOUS_REVIEW_TRUST');
    const archiveRoot = await realpath(path.dirname(path.resolve(manifestPath)));
    if (archiveRoot.startsWith('\\\\')) throw new ReferenceOperationError('MANIFEST_PATH_REFUSED');
    const manifest = await regularFile(manifestPath, limits.manifestBytes);
    let raw: unknown;
    try {
      const chunks: Buffer[] = [];
      let length = 0;
      for await (const chunk of manifest.handle.createReadStream({ autoClose: false })) {
        length += chunk.length;
        if (length > limits.manifestBytes) throw new ReferenceOperationError('MANIFEST_CAPACITY');
        chunks.push(chunk);
      }
      const after = await manifest.handle.stat();
      if (length !== manifest.stat.size || after.mtimeMs !== manifest.stat.mtimeMs)
        throw new ReferenceOperationError('MANIFEST_CHANGED');
      raw = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } finally {
      await manifest.handle.close();
    }
    const { pilot, artifactFiles } = envelopeSchema.parse(raw);
    if (pilot.calendar.days.length > 3660) throw new ReferenceOperationError('CALENDAR_CAPACITY');
    for (const part of [pilot.stocks, pilot.calendar, pilot.priceSource]) {
      if (Date.parse(part.approval.decidedAt!) > Date.now())
        throw new ReferenceOperationError('APPROVAL_NOT_EFFECTIVE');
      const digest = referenceContentHash(part);
      if (part.approval.reviewedContentSha256 !== digest)
        throw new ReferenceOperationError('APPROVAL_HASH_MISMATCH');
      if (
        !reviewers.some(
          (reviewer) =>
            reviewer.reviewerId === part.approval.reviewer?.reviewerId &&
            reviewer.displayName === part.approval.reviewer.displayName &&
            reviewer.approvedContentHashes.includes(digest),
        )
      )
        throw new ReferenceOperationError('REVIEW_NOT_AUTHORIZED');
    }
    const artifacts = new Map(
      pilot.stocks.artifacts.map((artifact) => [artifact.artifactId, artifact]),
    );
    for (const artifact of pilot.calendar.artifacts) {
      if (
        artifacts.has(artifact.artifactId) &&
        marketFingerprint(artifacts.get(artifact.artifactId)) !== marketFingerprint(artifact)
      )
        throw new ReferenceOperationError('ARTIFACT_ID_CONFLICT');
      artifacts.set(artifact.artifactId, artifact);
    }
    if (
      artifacts.size > 50 ||
      artifactFiles.length !== artifacts.size ||
      new Set(artifactFiles.map((file) => file.artifactId)).size !== artifacts.size
    )
      throw new ReferenceOperationError('ARTIFACT_MAP_INVALID');
    const root = archiveRoot;
    let total = 0;
    for (const file of artifactFiles) {
      const artifact = artifacts.get(file.artifactId);
      if (
        !artifact ||
        path.isAbsolute(file.path) ||
        path.win32.isAbsolute(file.path) ||
        file.path.includes(':') ||
        file.path.split(/[\\/]/).includes('..')
      )
        throw new ReferenceOperationError('ARTIFACT_PATH_REFUSED');
      const candidate = path.resolve(root, file.path);
      const resolved = await realpath(candidate);
      const relative = path.relative(root, resolved);
      if (
        relative.startsWith(`..${path.sep}`) ||
        path.isAbsolute(relative) ||
        relative === '..' ||
        path.basename(candidate) !== artifact.originalFilename ||
        resolved !== candidate
      )
        throw new ReferenceOperationError('ARTIFACT_PATH_REFUSED');
      const { handle, stat } = await regularFile(candidate, limits.artifactBytes);
      try {
        if (stat.size !== artifact.byteLength || (total += stat.size) > limits.totalBytes)
          throw new ReferenceOperationError('ARTIFACT_SIZE_MISMATCH');
        const hash = createHash('sha256');
        let bytes = 0;
        for await (const chunk of handle.createReadStream({ autoClose: false })) {
          bytes += chunk.length;
          if (bytes > artifact.byteLength) throw new ReferenceOperationError('ARTIFACT_CHANGED');
          hash.update(chunk);
        }
        const after = await handle.stat();
        if (
          bytes !== stat.size ||
          stat.mtimeMs !== after.mtimeMs ||
          hash.digest('hex') !== artifact.sha256
        )
          throw new ReferenceOperationError('ARTIFACT_CHECKSUM_MISMATCH');
      } finally {
        await handle.close();
      }
    }
    return pilot;
  } catch (error) {
    if (error instanceof ReferenceOperationError) throw error;
    throw new ReferenceOperationError('INVALID_MANIFEST_OR_LOCAL_ARTIFACT');
  }
}
