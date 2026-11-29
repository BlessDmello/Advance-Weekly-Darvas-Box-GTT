import { describe, expect, it } from 'vitest';
import {
  approvedStockReferenceManifestSchema,
  approvedTradingCalendarManifestSchema,
  calendarCoverageSchema,
  initialReferencePilotSchema,
  membershipIntervalSchema,
  nseSecurityIdentitySchema,
  referenceApprovalSchema,
  referenceObservationSchema,
  referenceSourceProvenanceSchema,
  reviewedPriceSourceSchema,
  sourceArtifactSchema,
  stockReferenceManifestSchema,
  tradingCalendarManifestSchema,
  verifiedTradingSessionSchema,
  stockRecordSchema,
  tradingSessionSchema,
  marketReferencePolicySchema,
  importPreviewInputSchema,
  type SourceArtifact,
  type StockReferenceManifest,
  type TradingCalendarManifest,
} from './index.js';
import { syntheticStock } from '../../../tests/support/market-records.js';

// Entirely invented metadata and identity; URLs are syntax examples, never fetched.
const evidence = (artifactId = 'nse-synthetic') => [{ artifactId, locator: 'Synthetic row 1' }];
function artifact(publisher: SourceArtifact['source']['publisher'] = 'NSE'): SourceArtifact {
  return {
    artifactId: publisher === 'NSE' ? 'nse-synthetic' : 'index-synthetic',
    originalFilename: 'synthetic-reference.csv',
    sha256: 'a'.repeat(64),
    byteLength: 42,
    mediaType: 'CSV',
    source: {
      publisher,
      sourceUrl:
        publisher === 'NSE'
          ? 'https://www.nseindia.com/synthetic-not-a-real-artifact'
          : 'https://www.niftyindices.com/synthetic-not-a-real-artifact',
      acquiredAt: '2026-11-27T12:00:00.000Z',
      publishedOn: '2026-11-26',
      effectiveDate: '2026-11-26',
      verification: 'VERIFIED',
      verificationNotes: 'Synthetic assertion for contract tests only.',
      permittedUse: {
        status: 'REVIEWED',
        scope: 'PRIVATE_INTERNAL_USE',
        redistribution: 'NOT_PERMITTED',
        basis: 'Synthetic permission statement, not a real license.',
      },
    },
  };
}
const approval = () => ({
  status: 'APPROVED' as const,
  reviewer: { reviewerId: 'synthetic-reviewer', displayName: 'Synthetic Reviewer' },
  decidedAt: '2026-11-28T00:00:00.000Z',
  reviewedContentSha256: 'b'.repeat(64),
  reason: 'Synthetic approval, not authority to seed any database.',
});
function stocks(): StockReferenceManifest {
  return {
    schemaVersion: 'reference-manifest-v1',
    kind: 'STOCK_REFERENCES',
    bundleVersion: 'synthetic-v1',
    effectiveDate: '2026-11-26',
    supersedes: null,
    artifacts: [artifact(), artifact('NIFTY_INDICES')],
    approval: approval(),
    snapshot: {
      index: 'NIFTY_100',
      effectiveDate: '2026-11-26',
      outsideVerifiedPeriods: 'UNKNOWN',
      evidence: evidence('index-synthetic'),
    },
    securities: [
      {
        security: { exchange: 'NSE', symbol: 'SYNTHETIC', series: 'EQ', isin: 'IN0000000000' },
        companyName: 'Synthetic identity; not an NSE constituent',
        status: 'ACTIVE',
        evidence: evidence(),
        unresolvedAliases: [],
        membershipAtSnapshot: 'MEMBER',
        verifiedMembership: [],
      },
    ],
  };
}
function calendar(): TradingCalendarManifest {
  return {
    schemaVersion: 'reference-manifest-v1',
    kind: 'TRADING_CALENDAR',
    bundleVersion: 'synthetic-v1',
    effectiveDate: '2026-11-26',
    supersedes: null,
    artifacts: [artifact()],
    approval: approval(),
    exchange: 'NSE',
    timezone: 'Asia/Kolkata',
    calendarSource: 'Synthetic bundle, not an exchange calendar',
    calendarVersion: 'synthetic-v1',
    coverage: { from: '2026-11-26', to: '2026-11-28' },
    days: ['2026-11-26', '2026-11-27', '2026-11-28'].map((sessionDate, index) => ({
      record: {
        exchange: 'NSE',
        sessionDate,
        isOpen: index < 2,
        sessionType: index < 2 ? 'REGULAR' : 'CLOSED',
        closeTimeLocal: index < 2 ? '15:30' : null,
        timezone: 'Asia/Kolkata',
        calendarSource: 'Synthetic bundle, not an exchange calendar',
        calendarVersion: 'synthetic-v1',
      },
      verification: 'VERIFIED',
      classification: index < 2 ? 'REGULAR_SCHEDULE' : 'WEEKEND_CLOSURE',
      evidence: evidence(),
      exceptionEvidence: null,
    })),
  };
}
const priceSource = () => ({
  provider: 'Synthetic NSE source',
  reference: 'https://www.nseindia.com/synthetic-price-description',
  basis: 'RAW' as const,
  adjustmentVersion: null,
  methodology: 'Supplied raw OHLC only; no adjustment inference.',
  evidence: evidence(),
  approval: approval(),
});

describe('reference source and approval evidence', () => {
  it('preserves original artifact metadata without adding observations or normalizing byte hashes', () => {
    expect(sourceArtifactSchema.parse(artifact())).toEqual(artifact());
    expect(
      sourceArtifactSchema.parse({ ...artifact(), originalFilename: ' original.csv ' })
        .originalFilename,
    ).toBe(' original.csv ');
    for (const originalFilename of ['\noriginal.csv', 'original.csv\t', '../original.csv', ' '])
      expect(sourceArtifactSchema.safeParse({ ...artifact(), originalFilename }).success).toBe(
        false,
      );
    expect(stockReferenceManifestSchema.parse(stocks())).toEqual(stocks());
  });
  it.each(['', 'abc', 'g'.repeat(64), 'A'.repeat(64), 'a'.repeat(63)])(
    'rejects an invalid artifact SHA-256 %s',
    (sha256) => {
      expect(sourceArtifactSchema.safeParse({ ...artifact(), sha256 }).success).toBe(false);
    },
  );
  it.each(['sha256', 'source', 'originalFilename', 'byteLength'])(
    'rejects missing required artifact field %s',
    (key) => {
      const value = { ...artifact() } as Record<string, unknown>;
      delete value[key];
      expect(sourceArtifactSchema.safeParse(value).success).toBe(false);
    },
  );
  it.each(['DECLARED', 'UNKNOWN', undefined])(
    'rejects unverified reference provenance %s',
    (verification) => {
      expect(
        referenceSourceProvenanceSchema.safeParse({ ...artifact().source, verification }).success,
      ).toBe(false);
    },
  );
  it.each([
    'not a URL',
    'http://www.nseindia.com/source',
    'https://nseindia.com.attacker.example/source',
    'https://user:password@www.nseindia.com/source',
    'https://www.niftyindices.com/source',
  ])('rejects invalid, unsafe or publisher-mismatched URLs %s', (sourceUrl) => {
    expect(() =>
      referenceSourceProvenanceSchema.safeParse({ ...artifact().source, sourceUrl }),
    ).not.toThrow();
    expect(
      referenceSourceProvenanceSchema.safeParse({ ...artifact().source, sourceUrl }).success,
    ).toBe(false);
  });
  it('requires reviewed permitted-use metadata and valid acquisition chronology', () => {
    const source = artifact().source;
    expect(
      referenceSourceProvenanceSchema.safeParse({ ...source, permittedUse: undefined }).success,
    ).toBe(false);
    expect(
      referenceSourceProvenanceSchema.safeParse({ ...source, publishedOn: '2026-11-29' }).success,
    ).toBe(false);
    expect(
      referenceSourceProvenanceSchema.safeParse({
        ...source,
        publishedOn: '2026-11-26',
        acquiredAt: '2026-11-25T20:00:00.000Z',
      }).success,
    ).toBe(true);
    const value = stocks();
    value.approval.decidedAt = '2026-11-20T00:00:00.000Z';
    expect(stockReferenceManifestSchema.safeParse(value).success).toBe(false);
  });
  it.each(['reviewer', 'decidedAt', 'reviewedContentSha256', 'reason'])(
    'requires approval field %s for a decision',
    (key) => {
      expect(referenceApprovalSchema.safeParse({ ...approval(), [key]: null }).success).toBe(false);
    },
  );
  it('distinguishes valid unsigned drafts and rejections from an approved manifest', () => {
    const value = stocks();
    value.approval = {
      status: 'DRAFT',
      reviewer: null,
      decidedAt: null,
      reviewedContentSha256: null,
      reason: null,
    };
    expect(stockReferenceManifestSchema.safeParse(value).success).toBe(true);
    expect(approvedStockReferenceManifestSchema.safeParse(value).success).toBe(false);
    expect(referenceApprovalSchema.safeParse({ ...approval(), status: 'DRAFT' }).success).toBe(
      false,
    );
    value.approval = { ...approval(), status: 'REJECTED' };
    expect(stockReferenceManifestSchema.safeParse(value).success).toBe(true);
    expect(approvedStockReferenceManifestSchema.safeParse(value).success).toBe(false);
    expect(
      approvedTradingCalendarManifestSchema.safeParse({ ...calendar(), approval: value.approval })
        .success,
    ).toBe(false);
  });
  it('rejects duplicate artifacts and dangling or wrong-publisher evidence', () => {
    const value = stocks();
    value.artifacts.push(artifact());
    expect(stockReferenceManifestSchema.safeParse(value).success).toBe(false);
    for (const artifactId of ['missing-artifact', 'nse-synthetic']) {
      const changed = stocks();
      changed.snapshot.evidence = evidence(artifactId);
      expect(stockReferenceManifestSchema.safeParse(changed).success).toBe(false);
    }
  });
  it('keeps application observations outside strict signed-off manifests', () => {
    const observation = {
      observedAt: '2026-11-29T00:00:00.000Z',
      manifestSha256: 'c'.repeat(64),
      artifactCheck: 'NOT_CHECKED',
      storageCheck: 'NOT_CHECKED',
      activeImports: 'UNKNOWN',
    };
    expect(referenceObservationSchema.safeParse(observation).success).toBe(true);
    expect(stockReferenceManifestSchema.safeParse({ ...stocks(), observation }).success).toBe(
      false,
    );
    expect(
      referenceObservationSchema.safeParse({ ...observation, approval: approval() }).success,
    ).toBe(false);
  });
});

describe('security identity and point-in-time membership', () => {
  it.each(['', '123456789012', 'US0000000000', 'IN000000000X'])(
    'rejects invalid India ISIN syntax %s',
    (isin) => {
      expect(
        nseSecurityIdentitySchema.safeParse({ ...stocks().securities[0]!.security, isin }).success,
      ).toBe(false);
    },
  );
  it('rejects duplicate security tuples and ambiguous duplicate ISINs', () => {
    const value = stocks();
    value.securities.push(structuredClone(value.securities[0]!));
    expect(stockReferenceManifestSchema.safeParse(value).success).toBe(false);
    value.securities[1]!.security.symbol = 'OTHER-SYNTHETIC';
    expect(stockReferenceManifestSchema.safeParse(value).success).toBe(false);
  });
  it('rejects empty manifests, unknown fields and inconsistent snapshot dates', () => {
    expect(stockReferenceManifestSchema.safeParse({}).success).toBe(false);
    expect(stockReferenceManifestSchema.safeParse({ ...stocks(), securities: [] }).success).toBe(
      false,
    );
    expect(
      stockReferenceManifestSchema.safeParse({ ...stocks(), effectiveDate: '2026-11-27' }).success,
    ).toBe(false);
    expect(
      stockReferenceManifestSchema.safeParse({ ...stocks(), familyId: 'f'.repeat(24) }).success,
    ).toBe(false);
  });
  it('never extends a snapshot into unverified historical membership', () => {
    const value = stocks();
    expect(stockReferenceManifestSchema.parse(value).securities[0]!.verifiedMembership).toEqual([]);
    expect(
      stockReferenceManifestSchema.safeParse({
        ...value,
        snapshot: { ...value.snapshot, outsideVerifiedPeriods: 'MEMBER' },
      }).success,
    ).toBe(false);
    expect(
      membershipIntervalSchema.safeParse({
        from: '2020-01-01',
        to: null,
        member: true,
        evidence: evidence('index-synthetic'),
      }).success,
    ).toBe(false);
  });
  it('rejects overlapping inclusive membership periods and snapshot contradictions', () => {
    const value = stocks();
    const period = {
      from: '2026-11-01',
      to: '2026-11-26',
      member: true,
      evidence: evidence('index-synthetic'),
    };
    value.securities[0]!.verifiedMembership = [
      period,
      { ...period, from: '2026-11-26', to: '2026-11-28', member: false },
    ];
    expect(stockReferenceManifestSchema.safeParse(value).success).toBe(false);
    value.securities[0]!.verifiedMembership = [{ ...period, member: false }];
    expect(stockReferenceManifestSchema.safeParse(value).success).toBe(false);
    value.securities[0]!.verifiedMembership = [
      period,
      { ...period, from: '2026-11-27', to: '2026-11-28', member: false },
    ];
    expect(stockReferenceManifestSchema.safeParse(value).success).toBe(true);
  });
  it('preserves unresolved aliases in drafts but refuses their approval', () => {
    const value = stocks();
    value.securities[0]!.unresolvedAliases = [
      { exchange: 'NSE', symbol: 'OLD-SYNTH', series: 'EQ' },
    ];
    expect(stockReferenceManifestSchema.safeParse(value).success).toBe(false);
    value.approval = {
      status: 'DRAFT',
      reviewer: null,
      decidedAt: null,
      reviewedContentSha256: null,
      reason: null,
    };
    expect(stockReferenceManifestSchema.safeParse(value).success).toBe(true);
  });
});

describe('explicit complete NSE calendar', () => {
  it('preserves sourced open and closed records and nullable closed-day time', () => {
    expect(approvedTradingCalendarManifestSchema.parse(calendar())).toEqual(calendar());
    for (const day of calendar().days)
      expect(tradingSessionSchema.safeParse(day.record).success).toBe(true);
  });
  it.each(['missing', 'duplicate', 'out-of-order', 'outside'])(
    'rejects %s calendar dates',
    (kind) => {
      const value = calendar();
      if (kind === 'missing') value.days.splice(1, 1);
      if (kind === 'duplicate') value.days[1] = structuredClone(value.days[0]!);
      if (kind === 'out-of-order') value.days.reverse();
      if (kind === 'outside') value.days[0]!.record.sessionDate = '2026-11-25';
      expect(tradingCalendarManifestSchema.safeParse(value).success).toBe(false);
    },
  );
  it.each(['2026-02-30', '2026-13-01', '26/11/2026'])(
    'rejects invalid calendar date %s without throwing',
    (from) => {
      expect(() =>
        tradingCalendarManifestSchema.safeParse({
          ...calendar(),
          coverage: { from, to: '2026-11-28' },
        }),
      ).not.toThrow();
      expect(calendarCoverageSchema.safeParse({ from, to: '2026-11-28' }).success).toBe(false);
    },
  );
  it('rejects oversized or reversed coverage, missing provenance and mixed calendar versions', () => {
    expect(calendarCoverageSchema.safeParse({ from: '1900-01-01', to: '2026-11-28' }).success).toBe(
      false,
    );
    expect(calendarCoverageSchema.safeParse({ from: '2026-11-28', to: '2026-11-26' }).success).toBe(
      false,
    );
    const value = calendar();
    value.days[0]!.record.calendarVersion = 'different';
    expect(tradingCalendarManifestSchema.safeParse(value).success).toBe(false);
    expect(tradingCalendarManifestSchema.safeParse({ ...calendar(), artifacts: [] }).success).toBe(
      false,
    );
  });
  it('rejects contradictory classification, closed-day time and unverified classifications', () => {
    const day = calendar().days[0]!;
    expect(
      verifiedTradingSessionSchema.safeParse({ ...day, classification: 'HOLIDAY' }).success,
    ).toBe(false);
    expect(
      verifiedTradingSessionSchema.safeParse({ ...day, verification: 'INFERRED' }).success,
    ).toBe(false);
    const closed = calendar().days[2]!;
    expect(
      verifiedTradingSessionSchema.safeParse({
        ...closed,
        record: { ...closed.record, sessionDate: '2026-11-26' },
      }).success,
    ).toBe(false);
    expect(
      verifiedTradingSessionSchema.safeParse({
        ...closed,
        record: { ...closed.record, closeTimeLocal: '15:30' },
      }).success,
    ).toBe(false);
  });
  it.each(['SPECIAL_SESSION', 'PARTIAL_SESSION', 'EXCEPTIONAL_CLOSURE'] as const)(
    'requires explicit evidence for %s',
    (classification) => {
      const day = calendar().days[0]!;
      const open = classification !== 'EXCEPTIONAL_CLOSURE';
      const value = {
        ...day,
        classification,
        record: {
          ...day.record,
          isOpen: open,
          sessionType: open ? 'SPECIAL' : 'CLOSED',
          closeTimeLocal: open ? '13:00' : null,
        },
      };
      expect(verifiedTradingSessionSchema.safeParse(value).success).toBe(false);
      expect(
        verifiedTradingSessionSchema.safeParse({ ...value, exceptionEvidence: evidence() }).success,
      ).toBe(true);
    },
  );
});

describe('pilot policy and existing-contract compatibility', () => {
  it('requires an approved price policy and review after its cited evidence was acquired', () => {
    const source = priceSource();
    source.approval.decidedAt = '2026-11-20T00:00:00.000Z';
    expect(
      initialReferencePilotSchema.safeParse({
        stocks: stocks(),
        calendar: calendar(),
        priceSource: source,
      }).success,
    ).toBe(false);
    const unsigned = {
      ...priceSource(),
      approval: {
        status: 'DRAFT',
        reviewer: null,
        decidedAt: null,
        reviewedContentSha256: null,
        reason: null,
      },
    };
    expect(reviewedPriceSourceSchema.safeParse(unsigned).success).toBe(true);
    expect(
      initialReferencePilotSchema.safeParse({
        stocks: stocks(),
        calendar: calendar(),
        priceSource: unsigned,
      }).success,
    ).toBe(false);
  });
  it('accepts the frozen raw pilot without creating runtime approval or publication state', () => {
    expect(
      initialReferencePilotSchema.safeParse({
        stocks: stocks(),
        calendar: calendar(),
        priceSource: priceSource(),
      }).success,
    ).toBe(true);
  });
  it.each(['UNKNOWN', 'BOTH', undefined])(
    'rejects unknown/unsupported adjustment basis %s',
    (basis) => {
      expect(reviewedPriceSourceSchema.safeParse({ ...priceSource(), basis }).success).toBe(false);
    },
  );
  it('requires adjustment methodology/version and keeps adjusted prices outside the raw pilot', () => {
    expect(
      reviewedPriceSourceSchema.safeParse({ ...priceSource(), basis: 'ADJUSTED' }).success,
    ).toBe(false);
    const adjusted = { ...priceSource(), basis: 'ADJUSTED', adjustmentVersion: 'synthetic-v1' };
    expect(reviewedPriceSourceSchema.safeParse(adjusted).success).toBe(true);
    expect(
      initialReferencePilotSchema.safeParse({
        stocks: stocks(),
        calendar: calendar(),
        priceSource: adjusted,
      }).success,
    ).toBe(false);
    expect(
      reviewedPriceSourceSchema.safeParse({ ...priceSource(), adjustmentVersion: 'unexpected' })
        .success,
    ).toBe(false);
  });
  it('rejects inactive/non-EQ/non-member securities, oversized pilots and mismatched bundles', () => {
    for (const patch of [
      { status: 'INACTIVE' },
      { membershipAtSnapshot: 'NON_MEMBER' },
      { security: { ...stocks().securities[0]!.security, series: 'BE' } },
    ]) {
      const value = stocks();
      Object.assign(value.securities[0]!, patch);
      expect(
        initialReferencePilotSchema.safeParse({
          stocks: value,
          calendar: calendar(),
          priceSource: priceSource(),
        }).success,
      ).toBe(false);
    }
    const value = stocks();
    value.securities = Array.from({ length: 4 }, (_, index) => ({
      ...value.securities[0]!,
      security: {
        ...value.securities[0]!.security,
        symbol: `SYNTH${index}`,
        isin: `IN000000000${index}`,
      },
    }));
    expect(stockReferenceManifestSchema.safeParse(value).success).toBe(true);
    expect(
      initialReferencePilotSchema.safeParse({
        stocks: value,
        calendar: calendar(),
        priceSource: priceSource(),
      }).success,
    ).toBe(false);
    expect(
      initialReferencePilotSchema.safeParse({
        stocks: stocks(),
        calendar: { ...calendar(), bundleVersion: 'other' },
        priceSource: priceSource(),
      }).success,
    ).toBe(false);
  });
  it('retains existing stock, session, policy and preview contracts without new required fields', () => {
    expect(stockRecordSchema.parse(syntheticStock())).toEqual(syntheticStock());
    expect(
      marketReferencePolicySchema.parse({ stocks: [], calendars: [], priceSources: [] }),
    ).toEqual({ stocks: [], calendars: [], priceSources: [] });
    const input = {
      stockSymbol: 'SYNTHETIC',
      adjustmentBasis: 'RAW',
      mapping: {
        date: 'Date',
        open: 'Open',
        high: 'High',
        low: 'Low',
        close: 'Close',
        volume: null,
        symbol: null,
      },
      source: { provider: 'Synthetic', reference: 'Synthetic source', adjustmentVersion: null },
      dateMode: 'ISO',
      requestedRange: { from: '2026-11-26', to: '2026-11-27' },
      minimumHistorySessions: 200,
      expectedCompletedSession: null,
    };
    expect(importPreviewInputSchema.safeParse(input).success).toBe(true);
    expect(stockRecordSchema.safeParse({ ...syntheticStock(), isin: 'IN0000000000' }).success).toBe(
      false,
    );
  });
});
