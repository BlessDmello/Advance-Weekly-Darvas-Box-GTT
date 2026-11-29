import { z } from 'zod';
import {
  marketHashSchema,
  marketTimestampSchema,
  sessionDateSchema,
  stockIdentitySchema,
  tradingSessionSchema,
} from './market-data.js';

const text = (max: number) => z.string().trim().min(1).max(max);
const identifier = text(120).regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/);
const dayMs = 86_400_000;
const httpsUrl = z
  .url()
  .max(2000)
  .refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && !url.username && !url.password;
    } catch {
      return false;
    }
  }, 'Use an HTTPS source URL without embedded credentials.');

/** Metadata attests to an operator review; parsing performs no acquisition or hash computation. */
export const referenceSourceProvenanceSchema = z
  .object({
    publisher: z.enum(['NSE', 'NIFTY_INDICES']),
    sourceUrl: httpsUrl,
    acquiredAt: marketTimestampSchema,
    publishedOn: sessionDateSchema.nullable(),
    effectiveDate: sessionDateSchema,
    verification: z.literal('VERIFIED'),
    verificationNotes: text(2000),
    permittedUse: z
      .object({
        status: z.literal('REVIEWED'),
        scope: z.literal('PRIVATE_INTERNAL_USE'),
        redistribution: z.enum(['NOT_PERMITTED', 'PERMITTED']),
        basis: text(2000),
      })
      .strict(),
  })
  .strict()
  .superRefine((source, ctx) => {
    let hostname;
    try {
      hostname = new URL(source.sourceUrl).hostname;
    } catch {
      return;
    }
    const roots =
      source.publisher === 'NSE' ? ['nseindia.com', 'nseindia.in'] : ['niftyindices.com'];
    if (!roots.some((root) => hostname === root || hostname.endsWith(`.${root}`)))
      ctx.addIssue({
        code: 'custom',
        path: ['sourceUrl'],
        message: 'Official publisher URL required.',
      });
    if (
      source.publishedOn &&
      Date.parse(`${source.publishedOn}T00:00:00+05:30`) > Date.parse(source.acquiredAt)
    )
      ctx.addIssue({
        code: 'custom',
        path: ['publishedOn'],
        message: 'Publication cannot follow acquisition.',
      });
  });

export const sourceArtifactSchema = z
  .object({
    artifactId: identifier,
    originalFilename: z
      .string()
      .min(1)
      .max(160)
      .refine(
        (value) =>
          value.trim().length > 0 &&
          !/[\\/]/.test(value) &&
          !Array.from(value).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127),
      ),
    sha256: marketHashSchema,
    byteLength: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
    mediaType: z.enum(['CSV', 'XLSX', 'PDF', 'HTML', 'JSON']),
    source: referenceSourceProvenanceSchema,
  })
  .strict();
export const referenceEvidenceSchema = z
  .object({ artifactId: identifier, locator: text(500) })
  .strict();
const evidence = z.array(referenceEvidenceSchema).min(1).max(20);

export const referenceReviewerSchema = z
  .object({ reviewerId: identifier, displayName: text(160) })
  .strict();
export const referenceApprovalSchema = z
  .object({
    status: z.enum(['DRAFT', 'APPROVED', 'REJECTED']),
    reviewer: referenceReviewerSchema.nullable(),
    decidedAt: marketTimestampSchema.nullable(),
    reviewedContentSha256: marketHashSchema.nullable(),
    reason: text(2000).nullable(),
  })
  .strict()
  .superRefine((approval, ctx) => {
    const fields = [
      approval.reviewer,
      approval.decidedAt,
      approval.reviewedContentSha256,
      approval.reason,
    ];
    if (
      approval.status === 'DRAFT'
        ? fields.some((field) => field !== null)
        : fields.some((field) => field === null)
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Drafts are unsigned; decisions require reviewer, time, content hash and reason.',
      });
  });

export const nseSecurityIdentitySchema = stockIdentitySchema.extend({
  // ISIN syntax only. Matching the issued identifier to the security requires reviewed evidence.
  isin: z.string().regex(/^IN[A-Z0-9]{9}[0-9]$/),
});
export const membershipIntervalSchema = z
  .object({
    from: sessionDateSchema,
    to: sessionDateSchema,
    member: z.boolean(),
    evidence,
  })
  .strict()
  .refine(
    (value) => value.from <= value.to,
    'Membership intervals are finite, inclusive and ordered.',
  );
export const membershipSnapshotSchema = z
  .object({
    index: z.literal('NIFTY_100'),
    effectiveDate: sessionDateSchema,
    outsideVerifiedPeriods: z.literal('UNKNOWN'),
    evidence,
  })
  .strict();
export const stockReferenceEntrySchema = z
  .object({
    security: nseSecurityIdentitySchema,
    companyName: text(160),
    status: z.enum(['ACTIVE', 'INACTIVE']),
    evidence,
    unresolvedAliases: z.array(stockIdentitySchema).max(20),
    membershipAtSnapshot: z.enum(['MEMBER', 'NON_MEMBER']),
    verifiedMembership: z.array(membershipIntervalSchema).max(100),
  })
  .strict()
  .superRefine((entry, ctx) => {
    const ordered = [...entry.verifiedMembership].sort((a, b) => a.from.localeCompare(b.from));
    if (ordered.some((period, index) => index > 0 && period.from <= ordered[index - 1]!.to))
      ctx.addIssue({
        code: 'custom',
        path: ['verifiedMembership'],
        message: 'Membership periods must not overlap, including endpoints.',
      });
  });

const manifestFields = {
  schemaVersion: z.literal('reference-manifest-v1'),
  bundleVersion: identifier,
  effectiveDate: sessionDateSchema,
  supersedes: marketHashSchema.nullable(),
  artifacts: z.array(sourceArtifactSchema).min(1).max(1000),
  approval: referenceApprovalSchema,
};
type ManifestReview = {
  artifacts: z.infer<typeof sourceArtifactSchema>[];
  approval: z.infer<typeof referenceApprovalSchema>;
};
function reviewManifest(manifest: ManifestReview, ctx: z.RefinementCtx) {
  const publishers = new Map(
    manifest.artifacts.map((artifact) => [artifact.artifactId, artifact.source.publisher]),
  );
  if (
    new Set(manifest.artifacts.map((artifact) => artifact.artifactId)).size !==
    manifest.artifacts.length
  )
    ctx.addIssue({
      code: 'custom',
      path: ['artifacts'],
      message: 'Artifact identifiers must be unique.',
    });
  if (
    manifest.approval.decidedAt &&
    manifest.artifacts.some(
      (artifact) =>
        Date.parse(artifact.source.acquiredAt) > Date.parse(manifest.approval.decidedAt!),
    )
  )
    ctx.addIssue({
      code: 'custom',
      path: ['approval'],
      message: 'Review must follow source acquisition.',
    });
  return (
    entries: z.infer<typeof referenceEvidenceSchema>[],
    publisher: 'NSE' | 'NIFTY_INDICES',
  ) => {
    if (entries.some((entry) => publishers.get(entry.artifactId) !== publisher))
      ctx.addIssue({
        code: 'custom',
        message: `Evidence must resolve to a reviewed ${publisher} artifact.`,
      });
  };
}

export const stockReferenceManifestSchema = z
  .object({
    ...manifestFields,
    kind: z.literal('STOCK_REFERENCES'),
    snapshot: membershipSnapshotSchema,
    securities: z.array(stockReferenceEntrySchema).min(1).max(1000),
  })
  .strict()
  .superRefine((manifest, ctx) => {
    const checkEvidence = reviewManifest(manifest, ctx);
    checkEvidence(manifest.snapshot.evidence, 'NIFTY_INDICES');
    if (manifest.effectiveDate !== manifest.snapshot.effectiveDate)
      ctx.addIssue({
        code: 'custom',
        path: ['effectiveDate'],
        message: 'Manifest and snapshot effective dates must match.',
      });
    const identities = new Set<string>(),
      isins = new Set<string>();
    for (const entry of manifest.securities) {
      const { exchange, symbol, series, isin } = entry.security;
      const key = `${exchange}:${symbol}:${series}`;
      if (identities.has(key) || isins.has(isin))
        ctx.addIssue({
          code: 'custom',
          path: ['securities'],
          message: 'Duplicate security identity or ambiguous ISIN mapping.',
        });
      identities.add(key);
      isins.add(isin);
      checkEvidence(entry.evidence, 'NSE');
      for (const period of entry.verifiedMembership) {
        checkEvidence(period.evidence, 'NIFTY_INDICES');
        if (
          period.from <= manifest.effectiveDate &&
          period.to >= manifest.effectiveDate &&
          period.member !== (entry.membershipAtSnapshot === 'MEMBER')
        )
          ctx.addIssue({
            code: 'custom',
            message: 'Membership interval contradicts the dated snapshot.',
          });
      }
      if (manifest.approval.status === 'APPROVED' && entry.unresolvedAliases.length)
        ctx.addIssue({ code: 'custom', message: 'Unresolved aliases prevent approval.' });
    }
  });

export const verifiedTradingSessionSchema = z
  .object({
    record: tradingSessionSchema,
    verification: z.literal('VERIFIED'),
    classification: z.enum([
      'REGULAR_SCHEDULE',
      'WEEKEND_CLOSURE',
      'HOLIDAY',
      'SPECIAL_SESSION',
      'PARTIAL_SESSION',
      'EXCEPTIONAL_CLOSURE',
    ]),
    evidence,
    exceptionEvidence: evidence.nullable(),
  })
  .strict()
  .superRefine((session, ctx) => {
    const weekday = new Date(`${session.record.sessionDate}T00:00:00.000Z`).getUTCDay();
    if (session.classification === 'WEEKEND_CLOSURE' && ![0, 6].includes(weekday))
      ctx.addIssue({
        code: 'custom',
        message: 'A weekend closure must name a weekend date; this check never infers closures.',
      });
    const exceptional = ['SPECIAL_SESSION', 'PARTIAL_SESSION', 'EXCEPTIONAL_CLOSURE'].includes(
      session.classification,
    );
    const expectedType =
      session.classification === 'REGULAR_SCHEDULE'
        ? 'REGULAR'
        : ['SPECIAL_SESSION', 'PARTIAL_SESSION'].includes(session.classification)
          ? 'SPECIAL'
          : 'CLOSED';
    if (
      session.record.sessionType !== expectedType ||
      (exceptional ? session.exceptionEvidence === null : session.exceptionEvidence !== null)
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Classification, session type and explicit exception evidence must agree.',
      });
  });
export const calendarCoverageSchema = z
  .object({ from: sessionDateSchema, to: sessionDateSchema })
  .strict()
  .refine(
    (value) =>
      value.from <= value.to && Date.parse(value.to) - Date.parse(value.from) < 20_000 * dayMs,
    'Coverage must contain between one and 20,000 calendar dates.',
  );
export const tradingCalendarManifestSchema = z
  .object({
    ...manifestFields,
    kind: z.literal('TRADING_CALENDAR'),
    exchange: z.literal('NSE'),
    timezone: z.literal('Asia/Kolkata'),
    calendarSource: tradingSessionSchema.shape.calendarSource,
    calendarVersion: tradingSessionSchema.shape.calendarVersion,
    coverage: calendarCoverageSchema,
    days: z.array(verifiedTradingSessionSchema).min(1).max(20_000),
  })
  .strict()
  .superRefine((manifest, ctx) => {
    const checkEvidence = reviewManifest(manifest, ctx);
    const start = Date.parse(manifest.coverage.from);
    if (!Number.isFinite(start)) return;
    if (
      manifest.days.length !== (Date.parse(manifest.coverage.to) - start) / dayMs + 1 ||
      manifest.days.some(
        (day, index) =>
          day.record.sessionDate !== new Date(start + index * dayMs).toISOString().slice(0, 10),
      )
    )
      ctx.addIssue({
        code: 'custom',
        path: ['days'],
        message: 'Supply every date exactly once in ascending order, including closed dates.',
      });
    for (const day of manifest.days) {
      checkEvidence(day.evidence, 'NSE');
      if (day.exceptionEvidence) checkEvidence(day.exceptionEvidence, 'NSE');
      if (
        day.record.calendarSource !== manifest.calendarSource ||
        day.record.calendarVersion !== manifest.calendarVersion
      )
        ctx.addIssue({
          code: 'custom',
          path: ['days'],
          message: 'All records must use the frozen source and calendar version.',
        });
    }
  });

/** Reviewed source policy is separate from uploaded DECLARED price provenance. */
export const reviewedPriceSourceSchema = z
  .object({
    provider: text(120),
    reference: httpsUrl,
    basis: z.enum(['RAW', 'ADJUSTED']),
    adjustmentVersion: text(120).nullable(),
    methodology: text(2000),
    evidence,
    approval: referenceApprovalSchema,
  })
  .strict()
  .refine(
    (value) =>
      value.basis === 'RAW' ? value.adjustmentVersion === null : value.adjustmentVersion !== null,
    'Raw prices have no adjustment version; adjusted OHLC requires a documented version.',
  );

export const approvedStockReferenceManifestSchema = stockReferenceManifestSchema.refine(
  (value) => value.approval.status === 'APPROVED',
  'An explicit approval is required.',
);
export const approvedTradingCalendarManifestSchema = tradingCalendarManifestSchema.refine(
  (value) => value.approval.status === 'APPROVED',
  'An explicit approval is required.',
);
export const initialReferencePilotSchema = z
  .object({
    stocks: approvedStockReferenceManifestSchema,
    calendar: approvedTradingCalendarManifestSchema,
    priceSource: reviewedPriceSourceSchema,
  })
  .strict()
  .superRefine((pilot, ctx) => {
    if (
      pilot.stocks.securities.length > 3 ||
      pilot.stocks.securities.some(
        (entry) =>
          entry.status !== 'ACTIVE' ||
          entry.security.series !== 'EQ' ||
          entry.membershipAtSnapshot !== 'MEMBER',
      ) ||
      pilot.priceSource.basis !== 'RAW' ||
      pilot.priceSource.approval.status !== 'APPROVED' ||
      pilot.stocks.bundleVersion !== pilot.calendar.bundleVersion
    )
      ctx.addIssue({
        code: 'custom',
        message:
          'The initial pilot requires one bundle, 1–3 active EQ snapshot members and raw prices.',
      });
    const checkEvidence = reviewManifest(
      { artifacts: pilot.stocks.artifacts, approval: pilot.priceSource.approval },
      ctx,
    );
    checkEvidence(pilot.priceSource.evidence, 'NSE');
  });

/** Runtime observations are not signed source metadata, approval or activation authority. */
export const referenceObservationSchema = z
  .object({
    observedAt: marketTimestampSchema,
    manifestSha256: marketHashSchema,
    artifactCheck: z.enum(['NOT_CHECKED', 'MATCH', 'MISMATCH']),
    storageCheck: z.enum(['NOT_CHECKED', 'MATCH', 'CONFLICT']),
    activeImports: z.enum(['UNKNOWN', 'PRESENT', 'NONE']),
  })
  .strict();

export type ReferenceSourceProvenance = z.infer<typeof referenceSourceProvenanceSchema>;
export type SourceArtifact = z.infer<typeof sourceArtifactSchema>;
export type ReferenceEvidence = z.infer<typeof referenceEvidenceSchema>;
export type ReferenceReviewer = z.infer<typeof referenceReviewerSchema>;
export type ReferenceApproval = z.infer<typeof referenceApprovalSchema>;
export type NseSecurityIdentity = z.infer<typeof nseSecurityIdentitySchema>;
export type MembershipInterval = z.infer<typeof membershipIntervalSchema>;
export type MembershipSnapshot = z.infer<typeof membershipSnapshotSchema>;
export type StockReferenceEntry = z.infer<typeof stockReferenceEntrySchema>;
export type StockReferenceManifest = z.infer<typeof stockReferenceManifestSchema>;
export type VerifiedTradingSession = z.infer<typeof verifiedTradingSessionSchema>;
export type CalendarCoverage = z.infer<typeof calendarCoverageSchema>;
export type TradingCalendarManifest = z.infer<typeof tradingCalendarManifestSchema>;
export type ReviewedPriceSource = z.infer<typeof reviewedPriceSourceSchema>;
export type InitialReferencePilot = z.infer<typeof initialReferencePilotSchema>;
export type ReferenceObservation = z.infer<typeof referenceObservationSchema>;
