import { marketEvidencePackageSchema } from '@darvas/contracts';
import type { MarketEvidencePackage } from '@darvas/contracts';
import { verifyOriginalArtifact } from '../imports/reference-artifacts.js';

/** Server-owned archive lookup only. Neither paths nor verification flags come from browsers. */
export function createGovernanceArtifactVerifier(archive: ReadonlyMap<string, string>) {
  const files = new Map(archive);
  return async (input: MarketEvidencePackage) => {
    const evidence = marketEvidencePackageSchema.parse(input);
    if (
      evidence.content.artifacts.reduce((sum, artifact) => sum + artifact.byteLength, 0) >
      128 * 1024 * 1024
    )
      throw new Error('ARTIFACT_CAPACITY');
    for (const artifact of evidence.content.artifacts) {
      const filename = files.get(artifact.sha256);
      if (!filename) throw new Error('ARTIFACT_MISSING');
      await verifyOriginalArtifact(filename, artifact);
    }
  };
}
