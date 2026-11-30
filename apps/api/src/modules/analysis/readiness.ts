import {
  marketObjectIdSchema,
  marketReferencePolicySchema,
  analysisTimeContextSchema,
  nseCompletionEvidenceSchema,
  screeningAssessmentSchema,
  screeningAssessmentReceiptSchema,
  readinessPolicyVersionsSchema,
  freezeAnalysis,
} from '@darvas/contracts';
import type {
  NseCompletionEvidence,
  ReadinessReason,
  ScreeningAssessment,
  ScreeningAssessmentReceipt,
  FrozenAnalysis,
} from '@darvas/contracts';
import { readiness } from '@darvas/strategy-core';
import { marketFingerprint } from '@darvas/database';
import type { createMarketGovernanceRepository } from '@darvas/database';

/** Interface only: no live NSE provider is implemented or registered. */
export interface CompletionAuthorityProvider {
  readonly issuerId: string;
  readonly authorityVersion: string;
  resolve(request: { stockId: string; asOf: string }): Promise<unknown | null>;
  isCurrent(evidence: FrozenAnalysis<NseCompletionEvidence>): Promise<boolean>;
}
type Repository = Pick<
  ReturnType<typeof createMarketGovernanceRepository>,
  'captureReadiness' | 'validateAuthority'
>;
/** Internal composition; callers select a stock only, never context, roles, providers or READY flags. */
export function createTrustedReadinessService(dependencies: {
  repository(): Promise<Repository>;
  context(): { time: unknown; policy: unknown; versions: unknown };
  completionProvider?: CompletionAuthorityProvider;
}) {
  const unavailable = (
    reason: ReadinessReason,
    evaluation: unknown = null,
  ): FrozenAnalysis<ScreeningAssessment> =>
    freezeAnalysis(
      screeningAssessmentSchema.parse({
        schemaVersion: 'screening-assessment-v1',
        status: 'UNAVAILABLE',
        reasons: [reason],
        evaluation,
        receipt: null,
        screeningEnabled: false,
        actionable: false,
        publicationDerivedStatus: 'DEFERRED',
      }),
    );
  return {
    async assess(stockId: string): Promise<FrozenAnalysis<ScreeningAssessment>> {
      if (!marketObjectIdSchema.safeParse(stockId).success) return unavailable('INVALID_REQUEST');
      let trusted;
      try {
        const context = dependencies.context();
        trusted = freezeAnalysis({
          time: analysisTimeContextSchema.parse(context.time),
          policy: marketReferencePolicySchema.parse(context.policy),
          versions: readinessPolicyVersionsSchema.parse(context.versions),
        });
      } catch {
        return unavailable('TRUSTED_CONTEXT_UNAVAILABLE');
      }
      const provider = dependencies.completionProvider;
      if (!provider) return unavailable('COMPLETION_PROVIDER_UNAVAILABLE');
      try {
        const providerIdentity = marketFingerprint({
          issuerId: provider.issuerId,
          authorityVersion: provider.authorityVersion,
        });
        const raw = await provider.resolve({ stockId, asOf: trusted.time.asOf });
        if (!raw) return unavailable('EOD_EVIDENCE_MISSING');
        const parsed = nseCompletionEvidenceSchema.safeParse(raw);
        if (!parsed.success) return unavailable('COMPLETION_EVIDENCE_INVALID');
        const completion = freezeAnalysis(parsed.data);
        if (
          completion.issuerId !== provider.issuerId ||
          completion.authorityVersion !== provider.authorityVersion ||
          completion.stockId !== stockId ||
          completion.asOf !== trusted.time.asOf
        )
          return unavailable('COMPLETION_CONTEXT_MISMATCH');
        if (!(await provider.isCurrent(completion)))
          return unavailable('COMPLETION_AUTHORITY_CHANGED');
        const time = {
          ...trusted.time,
          expectedCompletedSession: completion.evaluationSession,
          completionEvidenceId: completion.evidenceId,
        };
        const repository = await dependencies.repository();
        const snapshot = await repository.captureReadiness({
          stockId,
          policy: trusted.policy,
          time,
        });
        const evaluation = readiness.evaluateReadiness(snapshot, completion, trusted.versions);
        // A single bounded fresh authority/provider check after calculation. No writes or blind retries.
        if (snapshot.authority && !(await repository.validateAuthority(snapshot.authority)))
          return unavailable('AUTHORITY_CHANGED');
        if (!(await provider.isCurrent(completion)))
          return unavailable('COMPLETION_AUTHORITY_CHANGED');
        if (
          providerIdentity !==
            marketFingerprint({
              issuerId: provider.issuerId,
              authorityVersion: provider.authorityVersion,
            }) ||
          marketFingerprint(dependencies.context()) !==
            marketFingerprint({
              time: trusted.time,
              policy: trusted.policy,
              versions: trusted.versions,
            })
        )
          return unavailable('AUTHORITY_CHANGED');
        const receipt: ScreeningAssessmentReceipt | null =
          snapshot.authority && evaluation.outcome === 'PREREQUISITES_SATISFIED'
            ? screeningAssessmentReceiptSchema.parse({
                authority: snapshot.authority,
                asOf: time.asOf,
                contextHash: marketFingerprint(trusted),
                completionHash: marketFingerprint(completion),
                completionId: completion.evidenceId,
                completionRevision: completion.revision,
                policyVersions: trusted.versions,
              })
            : null;
        // Hard safety boundary. There is no environment flag, caller option or READY/ELIGIBLE branch.
        return freezeAnalysis(
          screeningAssessmentSchema.parse({
            schemaVersion: 'screening-assessment-v1',
            status:
              evaluation.outcome === 'INSUFFICIENT_DATA' ? 'INSUFFICIENT_DATA' : 'UNAVAILABLE',
            reasons: [...new Set([...evaluation.reasons, 'SCREENING_DISABLED'])],
            evaluation,
            receipt,
            screeningEnabled: false,
            actionable: false,
            publicationDerivedStatus: 'DEFERRED',
          }),
        );
      } catch (error) {
        const code: ReadinessReason =
          error instanceof Error && error.message === 'NO_PUBLISHED_DATA'
            ? 'NO_PUBLISHED_DATA'
            : error instanceof Error && /storage|PREPARATION/.test(error.message)
              ? 'STORAGE_UNVERIFIED'
              : 'READ_FAILED';
        return unavailable(code);
      }
    },
    /** Receipts never authorize action; same-instant replay is checked against newly resolved evidence. */
    async validateReceipt(stockId: string, previous: unknown) {
      const parsed = screeningAssessmentReceiptSchema.safeParse(previous);
      if (!parsed.success || parsed.data.authority.stockId !== stockId) return false;
      const current = await this.assess(stockId);
      return (
        current.receipt !== null &&
        marketFingerprint(current.receipt) === marketFingerprint(parsed.data)
      );
    },
  };
}
