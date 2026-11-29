import { z } from 'zod';
import {
  dmaContextSchema,
  dmaInputSchema,
  dmaReasonSchema,
  exactDecimalTextSchema,
  exactRationalSchema,
} from './indicators.js';
import { compareDecimalText, priceTextSchema, sessionDateSchema } from './market-data.js';

export const CAR_POLICY_VERSION = 'car-adjusted-exact-v1' as const;
export const carContextSchema = dmaContextSchema
  .omit({ calculationPolicyVersion: true })
  .extend({
    calculationPolicyVersion: z.literal(CAR_POLICY_VERSION),
    // Caller-bound evidence only. A boolean cannot authenticate operator approval.
    priceProvenanceVerified: z.boolean(),
  })
  .strict();
export const carObservationSchema = z
  .object({
    stockId: dmaContextSchema.shape.stock.shape.stockId,
    datasetRevision: dmaContextSchema.shape.datasetRevision,
    sessionDate: sessionDateSchema,
    high: priceTextSchema.nullable(),
    close: priceTextSchema.nullable(),
    priceBasis: dmaContextSchema.shape.priceBasis,
    adjustmentVersion: dmaContextSchema.shape.adjustmentVersion,
  })
  .strict()
  .refine((row) => {
    if (row.high === null || row.close === null) return true;
    if (
      !priceTextSchema.safeParse(row.high).success ||
      !priceTextSchema.safeParse(row.close).success
    )
      return false;
    return compareDecimalText(row.high, row.close) >= 0;
  }, 'HIGH must be at least CLOSE.');
export const carInputSchema = z
  .object({
    evaluationSession: sessionDateSchema,
    context: carContextSchema,
    calendar: dmaInputSchema.shape.calendar,
    observations: z.array(carObservationSchema).max(20_000),
  })
  .strict()
  .refine(
    (input) =>
      Date.parse(`${input.evaluationSession}T00:00:00Z`) - 364 * 86_400_000 >=
      Date.parse('0000-01-01T00:00:00Z'),
    'The lookback must be representable as YYYY-MM-DD.',
  );
export const carReasonSchema = z.enum([
  ...dmaReasonSchema.options.filter((reason) => !reason.startsWith('HISTORY_SHORT_')),
  'PRICE_PROVENANCE_UNVERIFIED',
  'LOOKBACK_COVERAGE_INCOMPLETE',
  'FUTURE_OBSERVATION',
  'MISSING_EXPECTED_HIGH',
  'ANCHOR_TIE_UNRESOLVED',
  'ANCHORED_HISTORY_SHORT',
]);
export const carMeanSchema = z
  .object({
    sessionDate: sessionDateSchema,
    observationCount: z.number().int().min(1).max(365),
    value: exactRationalSchema,
    exactDecimal: exactDecimalTextSchema.nullable(),
  })
  .strict()
  .superRefine((mean, ctx) => {
    const { numerator, denominator } = mean.value;
    if (!/^[1-9]\d*$/.test(numerator) || numerator.length > 512 || denominator.length > 512) {
      ctx.addIssue({ code: 'custom', message: 'A genuine positive mean is required.' });
      return;
    }
    if (
      mean.exactDecimal !== null &&
      exactDecimalTextSchema.safeParse(mean.exactDecimal).success &&
      /^[1-9]\d*$/.test(denominator)
    ) {
      const [whole, fraction = ''] = mean.exactDecimal.split('.');
      if (
        BigInt(whole! + fraction) * BigInt(denominator) !==
        BigInt(numerator) * 10n ** BigInt(fraction.length)
      )
        ctx.addIssue({ code: 'custom', message: 'Decimal and rational mean disagree.' });
    }
  });
const count = z.number().int().min(0).max(365).nullable();
export const carResultSchema = z
  .object({
    evaluationSession: sessionDateSchema,
    context: carContextSchema,
    lookback: z
      .object({ from: sessionDateSchema, to: sessionDateSchema, inclusive: z.literal(true) })
      .strict(),
    availability: z.enum(['AVAILABLE', 'INSUFFICIENT_DATA', 'UNAVAILABLE']),
    classification: z.enum(['BUY_AVERAGE_OUT', 'AVOID_HOLD', 'INSUFFICIENT_DATA', 'UNAVAILABLE']),
    reasons: z.array(carReasonSchema).max(32),
    anchor: z.object({ sessionDate: sessionDateSchema, high: priceTextSchema }).strict().nullable(),
    anchorEvidence: z
      .object({
        highestHigh: priceTextSchema.nullable(),
        candidateSessions: z.array(sessionDateSchema).max(365),
      })
      .strict(),
    counts: z
      .object({
        expectedHighSessions: count,
        observedHighSessions: count,
        expectedAnchoredCloses: count,
        genuineAnchoredCloses: count,
      })
      .strict(),
    missingHighSessions: z.array(sessionDateSchema).max(365),
    missingCloseSessions: z.array(sessionDateSchema).max(365),
    latestMeans: z.array(carMeanSchema).max(10),
    comparisons: z.array(z.boolean()).max(9),
  })
  .strict()
  .superRefine((result, ctx) => {
    const issue = () =>
      ctx.addIssue({ code: 'custom', message: 'CAR availability and evidence disagree.' });
    const { from, to } = result.lookback;
    if (
      to !== result.evaluationSession ||
      Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) !== 364 * 86_400_000
    )
      issue();
    const candidates = result.anchorEvidence.candidateSessions;
    if (
      new Set(candidates).size !== candidates.length ||
      candidates.some(
        (date, i) => date < from || date > to || (i > 0 && date <= candidates[i - 1]!),
      ) ||
      candidates.length > 0 !== (result.anchorEvidence.highestHigh !== null)
    )
      issue();
    if (
      result.anchor &&
      (candidates.length !== 1 ||
        candidates[0] !== result.anchor.sessionDate ||
        result.anchor.high !== result.anchorEvidence.highestHigh)
    )
      issue();
    if (candidates.length === 1 && !result.anchor) issue();
    if (
      candidates.length > 1 &&
      (!result.reasons.includes('ANCHOR_TIE_UNRESOLVED') || result.anchor !== null)
    )
      issue();
    if (new Set(result.reasons).size !== result.reasons.length) issue();
    for (const [expected, observed, missing] of [
      [
        result.counts.expectedHighSessions,
        result.counts.observedHighSessions,
        result.missingHighSessions,
      ],
      [
        result.counts.expectedAnchoredCloses,
        result.counts.genuineAnchoredCloses,
        result.missingCloseSessions,
      ],
    ] as const) {
      if (expected === null || observed === null) {
        if (expected !== null || observed !== null || missing.length) issue();
      } else if (
        observed > expected ||
        expected - observed !== missing.length ||
        new Set(missing).size !== missing.length
      )
        issue();
    }
    const ready = result.availability === 'AVAILABLE';
    if (
      result.counts.expectedAnchoredCloses !== null &&
      (result.counts.expectedHighSessions === null ||
        result.counts.expectedAnchoredCloses > result.counts.expectedHighSessions)
    )
      issue();
    if (
      result.missingHighSessions.some((date) => date < from || date > to) ||
      result.missingCloseSessions.some(
        (date) => !result.anchor || date < result.anchor.sessionDate || date > to,
      )
    )
      issue();
    if (
      result.reasons.includes('ANCHORED_HISTORY_SHORT') &&
      result.availability !== 'INSUFFICIENT_DATA'
    )
      issue();
    if (!ready) {
      if (
        !result.reasons.length ||
        result.latestMeans.length ||
        result.comparisons.length ||
        result.classification !== result.availability
      )
        issue();
      if (
        result.availability === 'INSUFFICIENT_DATA' &&
        (!result.anchor ||
          result.reasons.length !== 1 ||
          result.reasons[0] !== 'ANCHORED_HISTORY_SHORT' ||
          result.counts.genuineAnchoredCloses === null ||
          result.counts.genuineAnchoredCloses < 1 ||
          result.counts.genuineAnchoredCloses >= 10 ||
          result.missingCloseSessions.length ||
          result.missingHighSessions.length ||
          result.counts.expectedAnchoredCloses !== result.counts.genuineAnchoredCloses ||
          result.counts.expectedHighSessions !== result.counts.observedHighSessions)
      )
        issue();
      return;
    }
    if (
      result.reasons.length ||
      !result.anchor ||
      result.latestMeans.length !== 10 ||
      result.comparisons.length !== 9 ||
      !result.context.priceProvenanceVerified ||
      result.context.priceBasis !== 'ADJUSTED' ||
      !result.context.adjustmentVersion ||
      !result.context.referenceVersion ||
      !result.context.calendarSource ||
      !result.context.calendarVersion ||
      result.counts.genuineAnchoredCloses === null ||
      result.counts.genuineAnchoredCloses < 10 ||
      result.missingHighSessions.length ||
      result.missingCloseSessions.length ||
      result.counts.expectedHighSessions === null ||
      result.counts.expectedAnchoredCloses !== result.counts.genuineAnchoredCloses
    )
      issue();
    if (
      result.classification !==
      (result.comparisons.every(Boolean) ? 'BUY_AVERAGE_OUT' : 'AVOID_HOLD')
    )
      issue();
    result.latestMeans.forEach((mean, i) => {
      if (
        mean.observationCount !== result.counts.genuineAnchoredCloses! - 9 + i ||
        !result.anchor ||
        mean.sessionDate < result.anchor.sessionDate ||
        mean.sessionDate > to ||
        (i > 0 && mean.sessionDate <= result.latestMeans[i - 1]!.sessionDate)
      )
        issue();
      if (i > 0) {
        const previous = result.latestMeans[i - 1]!.value;
        if (
          exactRationalSchema.safeParse(previous).success &&
          exactRationalSchema.safeParse(mean.value).success &&
          result.comparisons[i - 1] !==
            BigInt(mean.value.numerator) * BigInt(previous.denominator) >
              BigInt(previous.numerator) * BigInt(mean.value.denominator)
        )
          issue();
      }
    });
    if (result.latestMeans.at(-1)?.sessionDate !== to) issue();
  });
export type CarInput = z.infer<typeof carInputSchema>;
export type CarResult = z.infer<typeof carResultSchema>;
export type CarReason = z.infer<typeof carReasonSchema>;
