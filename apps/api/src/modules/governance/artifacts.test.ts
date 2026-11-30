import { createHash } from 'node:crypto';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { createGovernanceArtifactVerifier } from './artifacts.js';
import { syntheticGovernanceEvidence } from '../../../../../packages/contracts/tests/governance-fixtures.js';
let directory: string | undefined;
afterEach(async () => {
  if (directory) await rm(directory, { recursive: true });
  directory = undefined;
});
it('independently hashes original synthetic bytes using the existing bounded verifier', async () => {
  directory = await mkdtemp(path.join(tmpdir(), 'darvas-governance-test-'));
  const content = Buffer.from('Artificial evidence only'),
    filename = path.join(directory, 'synthetic.txt');
  await writeFile(filename, content);
  const evidence = syntheticGovernanceEvidence(),
    artifact = evidence.content.artifacts[0]!;
  artifact.sha256 = createHash('sha256').update(content).digest('hex');
  artifact.byteLength = content.length;
  const original = evidence.content.artifacts[1]!,
    prices = Buffer.from('Synthetic original price bytes');
  const sourcePath = path.join(directory, original.originalFilename);
  await writeFile(sourcePath, prices);
  original.sha256 = createHash('sha256').update(prices).digest('hex');
  original.byteLength = prices.length;
  evidence.content.sources[0]!.sha256 = original.sha256;
  const verify = createGovernanceArtifactVerifier(
    new Map([
      [artifact.sha256, filename],
      [original.sha256, sourcePath],
    ]),
  );
  await expect(verify(evidence)).resolves.toBeUndefined();
  await writeFile(filename, Buffer.from('Changed synthetic bytes'));
  await expect(verify(evidence)).rejects.toThrow();
});
it('refuses absent original artifacts', async () => {
  await expect(
    createGovernanceArtifactVerifier(new Map())(syntheticGovernanceEvidence()),
  ).rejects.toThrow('ARTIFACT_MISSING');
});
it('refuses remote archive paths without fetching them', async () => {
  const evidence = syntheticGovernanceEvidence();
  await expect(
    createGovernanceArtifactVerifier(
      new Map([[evidence.content.artifacts[0]!.sha256, 'https://example.test/synthetic.txt']]),
    )(evidence),
  ).rejects.toThrow('ARTIFACT_PATH_REFUSED');
});
