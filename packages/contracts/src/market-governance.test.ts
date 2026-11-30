import { expect, it } from 'vitest';
import {
  marketEvidencePackageSchema,
  marketApprovalPolicySchema,
  marketDecisionRequestSchema,
  marketAuthorityReceiptSchema,
} from './market-governance.js';
import {
  syntheticGovernanceEvidence,
  syntheticApprovalPolicy,
} from '../tests/governance-fixtures.js';

it('accepts a complete synthetic package without establishing hash equality or authenticity', () => {
  const value = syntheticGovernanceEvidence();
  expect(marketEvidencePackageSchema.parse(value)).toEqual(value);
});
const invalidPackages: [string, (e: ReturnType<typeof syntheticGovernanceEvidence>) => void][] = [
  [
    'missing original source artifact',
    (e) => {
      e.content.artifacts.pop();
    },
  ],
  [
    'contradictory original source hash',
    (e) => {
      e.content.artifacts[1]!.sha256 = 'f'.repeat(64);
    },
  ],
  [
    'stock identity',
    (e: ReturnType<typeof syntheticGovernanceEvidence>) => {
      e.content.security.isin = '';
    },
  ],
  [
    'missing original hash',
    (e) => {
      e.content.sources[0]!.sha256 = '';
    },
  ],
  [
    'unknown adjustment',
    (e) => {
      (e.content.adjustment as { basis: string }).basis = 'UNKNOWN';
    },
  ],
  [
    'raw adjustment',
    (e) => {
      (e.content.adjustment as { basis: string }).basis = 'RAW';
    },
  ],
  [
    'missing adjustment version',
    (e) => {
      e.content.adjustment.version = '';
    },
  ],
  [
    'duplicate source',
    (e) => {
      e.content.sources.push(e.content.sources[0]!);
    },
  ],
  [
    'incomplete row accounting',
    (e) => {
      e.content.sources[0]!.rowCount = 1;
    },
  ],
  [
    'inverted generation range',
    (e) => {
      e.content.generation.from = '2026-11-28';
    },
  ],
  [
    'insufficient methodology range',
    (e) => {
      e.content.adjustment.effectiveFrom = '2026-11-27';
    },
  ],
  [
    'insufficient calendar range',
    (e) => {
      e.content.references.calendarTo = '2026-11-26';
    },
  ],
  [
    'dangling methodology artifact',
    (e) => {
      e.content.adjustment.methodology[0]!.artifactId = 'missing';
    },
  ],
  [
    'duplicate artifact',
    (e) => {
      e.content.artifacts.push(e.content.artifacts[0]!);
    },
  ],
  [
    'missing usage evidence',
    (e) => {
      e.content.usageEvidence = [];
    },
  ],
  [
    'unverified provenance',
    (e) => {
      (e.content.artifacts[0]!.source as { verification: string }).verification = 'DECLARED';
    },
  ],
  [
    'unofficial source',
    (e) => {
      e.content.artifacts[0]!.source.sourceUrl = 'https://example.com/forged';
    },
  ],
  [
    'invalid package hash',
    (e) => {
      e.packageHash = 'not-a-hash';
    },
  ],
];
it.each(invalidPackages)('rejects %s', (_name, mutate) => {
  const value = syntheticGovernanceEvidence();
  mutate(value);
  expect(marketEvidencePackageSchema.safeParse(value).success).toBe(false);
});
it('rejects browser-submitted reviewer identity', () => {
  expect(
    marketDecisionRequestSchema.safeParse({
      action: 'APPROVE',
      packageHash: 'a'.repeat(64),
      expectedHeadId: null,
      idempotencyKey: '00000000-0000-4000-8000-000000000001',
      reason: 'Synthetic',
      reviewerId: 'forged',
    }).success,
  ).toBe(false);
});
it('defaults to no policy grants and permits explicit empty-grant revocation policy', () => {
  expect(marketApprovalPolicySchema.parse(syntheticApprovalPolicy()).grants).toEqual([]);
});
it('rejects duplicate or expired-interval policy shapes', () => {
  const policy = syntheticApprovalPolicy();
  policy.effectiveAt = policy.expiresAt;
  expect(marketApprovalPolicySchema.safeParse(policy).success).toBe(false);
});
it('cannot represent READY or actionable authority evidence', () => {
  const receipt = {
    stockId: 'a'.repeat(24),
    packageHash: 'a'.repeat(64),
    headEventId: '00000000-0000-4000-8000-000000000001',
    stockFence: 1,
    authorityFence: 1,
    datasetRevision: 7,
    contentHash: 'b'.repeat(64),
    derivedStatus: 'READY',
    actionable: true,
  };
  expect(marketAuthorityReceiptSchema.safeParse(receipt).success).toBe(false);
});
