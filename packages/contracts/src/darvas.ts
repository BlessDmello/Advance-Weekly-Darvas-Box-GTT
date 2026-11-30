import { z } from 'zod';
import { carContextSchema, carObservationSchema } from './car.js';
import {
  dmaInputSchema,
  dmaReasonSchema,
  exactRationalSchema,
  exactDecimalTextSchema,
} from './indicators.js';
import {
  compareDecimalText,
  priceTextSchema,
  sessionDateSchema,
  tradingSessionSchema,
} from './market-data.js';

export const DARVAS_WEEKLY_POLICY_VERSION = 'darvas-weekly-adjusted-exact-v1' as const;
export const DARVAS_MAX_WEEKS = 2857;
const dayMs = 86_400_000;
const dayNumber = (date: string) => Date.parse(`${date}T00:00:00.000Z`);
const mondaySchema = sessionDateSchema.refine(
  (date) => new Date(dayNumber(date)).getUTCDay() === 1,
  'A Monday week start is required.',
);
export const darvasWeekSchema = z
  .object({
    start: mondaySchema,
    end: sessionDateSchema,
    fridayLabel: sessionDateSchema,
    timezone: z.literal('Asia/Kolkata'),
  })
  .strict()
  .refine(
    (week) =>
      dayNumber(week.end) - dayNumber(week.start) === 6 * dayMs &&
      dayNumber(week.fridayLabel) - dayNumber(week.start) === 4 * dayMs,
    'Week identity must be Monday through Sunday with a Friday label.',
  );
export const darvasContextSchema = carContextSchema
  .omit({ calculationPolicyVersion: true })
  .extend({ calculationPolicyVersion: z.literal(DARVAS_WEEKLY_POLICY_VERSION) })
  .strict();
// Reuse field validators, not CAR's HIGH/CLOSE relation (this primitive has no CLOSE).
export const darvasHighObservationSchema = z
  .object({
    stockId: carObservationSchema.shape.stockId,
    datasetRevision: carObservationSchema.shape.datasetRevision,
    sessionDate: carObservationSchema.shape.sessionDate,
    high: carObservationSchema.shape.high,
    priceBasis: carObservationSchema.shape.priceBasis,
    adjustmentVersion: carObservationSchema.shape.adjustmentVersion,
  })
  .strict();
export const darvasMarketInputSchema = z
  .object({
    evaluationSession: sessionDateSchema,
    context: darvasContextSchema,
    calendar: dmaInputSchema.shape.calendar,
    observations: z.array(darvasHighObservationSchema).max(20_000),
  })
  .strict();
export const darvasWeeklyInputSchema = darvasMarketInputSchema
  .extend({
    weekStarts: z
      .array(mondaySchema)
      .min(1)
      .max(DARVAS_MAX_WEEKS)
      .refine((dates) => new Set(dates).size === dates.length, 'Requested weeks must be unique.'),
  })
  .strict();
export const darvasReasonSchema = z.enum([
  ...dmaReasonSchema.exclude([
    'MISSING_EXPECTED_CLOSE',
    'HISTORY_SHORT_50',
    'HISTORY_SHORT_100',
    'HISTORY_SHORT_200',
  ]).options,
  'PRICE_PROVENANCE_UNVERIFIED',
  'WEEK_COVERAGE_INCOMPLETE',
  'WEEK_NOT_COMPLETE',
  'MISSING_EXPECTED_HIGH',
  'NO_TRADING_SESSIONS',
  'REFERENCE_HISTORY_UNKNOWN',
  'REFERENCE_LINEAGE_INCOMPATIBLE',
  'REFERENCE_FROM_FUTURE',
]);
export const darvasAvailabilitySchema = z.enum(['AVAILABLE', 'INSUFFICIENT_DATA', 'UNAVAILABLE']);
const highEvidenceSchema = z
  .object({ sessionDate: sessionDateSchema, high: priceTextSchema })
  .strict();
const dates = z.array(sessionDateSchema).max(7);
export const darvasWeeklyBarSchema = z
  .object({
    week: darvasWeekSchema,
    availability: darvasAvailabilitySchema,
    completion: z.enum(['COMPLETE', 'INCOMPLETE', 'UNKNOWN']),
    reasons: z.array(darvasReasonSchema).max(32),
    verifiedSessions: z.array(tradingSessionSchema).max(7).nullable(),
    supportingHighs: z.array(highEvidenceSchema).max(7),
    missingSessions: dates,
    pendingSessions: dates,
    weeklyHigh: priceTextSchema.nullable(),
    highestSessions: dates,
  })
  .strict()
  .superRefine((bar, ctx) => {
    const issue = () =>
      ctx.addIssue({
        code: 'custom',
        message: 'Weekly availability and supporting evidence disagree.',
      });
    const observed = bar.supportingHighs.map((row) => row.sessionDate);
    const expected = bar.verifiedSessions?.map((day) => day.sessionDate) ?? [];
    const ordered = (values: string[]) =>
      new Set(values).size === values.length &&
      values.every((v, i) => i === 0 || v > values[i - 1]!);
    if (
      ![observed, expected, bar.missingSessions, bar.pendingSessions, bar.highestSessions].every(
        ordered,
      ) ||
      [
        ...observed,
        ...expected,
        ...bar.missingSessions,
        ...bar.pendingSessions,
        ...bar.highestSessions,
      ].some((date) => date < bar.week.start || date > bar.week.end) ||
      bar.verifiedSessions?.some((day) => !day.isOpen) ||
      observed.some((date) => !expected.includes(date)) ||
      bar.missingSessions.some(
        (date) =>
          !expected.includes(date) || observed.includes(date) || bar.pendingSessions.includes(date),
      ) ||
      bar.pendingSessions.some((date) => !expected.includes(date) || observed.includes(date))
    )
      issue();
    if (
      bar.completion === 'UNKNOWN' &&
      (bar.verifiedSessions !== null ||
        observed.length ||
        bar.missingSessions.length ||
        bar.pendingSessions.length ||
        bar.availability !== 'UNAVAILABLE')
    )
      issue();
    if (
      bar.completion !== 'UNKNOWN' &&
      (bar.verifiedSessions === null ||
        observed.length + bar.missingSessions.length + bar.pendingSessions.length !==
          expected.length)
    )
      issue();
    if (
      bar.completion === 'COMPLETE' &&
      bar.availability !== 'AVAILABLE' &&
      (bar.availability !== 'INSUFFICIENT_DATA' ||
        expected.length ||
        !bar.reasons.includes('NO_TRADING_SESSIONS'))
    )
      issue();
    if (bar.availability === 'AVAILABLE') {
      if (
        bar.completion !== 'COMPLETE' ||
        bar.reasons.length ||
        !bar.weeklyHigh ||
        !expected.length ||
        expected.length !== observed.length ||
        bar.missingSessions.length ||
        bar.pendingSessions.length
      ) {
        issue();
        return;
      }
      if (
        !priceTextSchema.safeParse(bar.weeklyHigh).success ||
        !bar.supportingHighs.every((row) => priceTextSchema.safeParse(row.high).success)
      )
        return;
      const maxima = bar.supportingHighs
        .filter((row) => compareDecimalText(row.high, bar.weeklyHigh!) === 0)
        .map((row) => row.sessionDate);
      if (
        !maxima.length ||
        maxima.join() !== bar.highestSessions.join() ||
        bar.supportingHighs.some((row) => compareDecimalText(row.high, bar.weeklyHigh!) > 0)
      )
        issue();
    } else if (!bar.reasons.length || bar.weeklyHigh !== null || bar.highestSessions.length)
      issue();
  });
export const darvasWeeklyResultSchema = z
  .object({
    evaluationSession: sessionDateSchema,
    context: darvasContextSchema,
    availability: darvasAvailabilitySchema,
    reasons: z.array(darvasReasonSchema).max(32),
    bars: z.array(darvasWeeklyBarSchema).min(1).max(DARVAS_MAX_WEEKS),
    actionable: z.literal(false),
  })
  .strict()
  .superRefine((result, ctx) => {
    const availability = result.bars.some((bar) => bar.availability === 'UNAVAILABLE')
      ? 'UNAVAILABLE'
      : result.bars.some((bar) => bar.availability === 'INSUFFICIENT_DATA')
        ? 'INSUFFICIENT_DATA'
        : 'AVAILABLE';
    if (
      result.availability !== availability ||
      (result.availability === 'AVAILABLE' ? result.reasons.length > 0 : !result.reasons.length) ||
      result.bars.some((bar, i) => i > 0 && bar.week.start <= result.bars[i - 1]!.week.start) ||
      result.bars.some(
        (bar) =>
          bar.supportingHighs.some((row) => row.sessionDate > result.evaluationSession) ||
          bar.missingSessions.some((date) => date > result.evaluationSession) ||
          bar.pendingSessions.some((date) => date <= result.evaluationSession) ||
          bar.verifiedSessions?.some(
            (day) =>
              day.calendarVersion !== result.context.calendarVersion ||
              day.calendarSource !== result.context.calendarSource,
          ),
      )
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Weekly aggregate availability or ordering disagrees.',
      });
  });
export const darvasCandidateResultSchema = z
  .object({
    evaluationSession: sessionDateSchema,
    context: darvasContextSchema,
    evaluationWeek: darvasWeekSchema,
    sourceWeek: darvasWeekSchema,
    availability: darvasAvailabilitySchema,
    reasons: z.array(darvasReasonSchema).max(32),
    source: darvasWeeklyBarSchema,
    candidatePrice: priceTextSchema.nullable(),
    actionable: z.literal(false),
  })
  .strict()
  .superRefine((result, ctx) => {
    if (
      dayNumber(result.evaluationWeek.start) - dayNumber(result.sourceWeek.start) !== 7 * dayMs ||
      result.sourceWeek.start !== result.source.week.start ||
      result.evaluationSession < result.evaluationWeek.start ||
      result.evaluationSession > result.evaluationWeek.end ||
      result.availability !== result.source.availability ||
      result.candidatePrice !== result.source.weeklyHigh ||
      result.reasons.join() !== result.source.reasons.join()
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Candidate must use the immediate previous week, with matching source evidence.',
      });
  });
export const darvasAcceptedReferenceSchema = z.discriminatedUnion('state', [
  z.object({ state: z.literal('UNINITIALIZED') }).strict(),
  z.object({ state: z.literal('UNKNOWN') }).strict(),
  z
    .object({
      state: z.literal('KNOWN'),
      price: priceTextSchema,
      acceptedSession: sessionDateSchema,
      context: darvasContextSchema,
    })
    .strict(),
]);
export const darvasIgnoreInputSchema = z
  .object({
    evaluationSession: sessionDateSchema,
    context: darvasContextSchema,
    candidatePrice: priceTextSchema,
    reference: darvasAcceptedReferenceSchema,
  })
  .strict();
const calculatedPrice = exactDecimalTextSchema.refine(
  (value) => !value.startsWith('-') && /[1-9]/.test(value),
  'A positive exact calculated bound is required.',
);
export const darvasIgnoreResultSchema = darvasIgnoreInputSchema
  .extend({
    availability: z.enum(['AVAILABLE', 'UNAVAILABLE']),
    outcome: z.enum(['IGNORED', 'OUTSIDE_BAND', 'FIRST_REFERENCE', 'UNAVAILABLE']),
    reasons: z.array(darvasReasonSchema).max(32),
    bounds: z
      .object({
        lower: exactRationalSchema,
        upper: exactRationalSchema,
        lowerDecimal: calculatedPrice,
        upperDecimal: calculatedPrice,
        inclusive: z.literal(true),
      })
      .strict()
      .nullable(),
    comparisons: z
      .object({
        candidateToLower: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
        candidateToUpper: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
      })
      .strict()
      .nullable(),
    actionable: z.literal(false),
  })
  .strict()
  .superRefine((result, ctx) => {
    const fail = () =>
      ctx.addIssue({
        code: 'custom',
        message: 'Ignore-band outcome and reference state disagree.',
      });
    if (result.availability === 'UNAVAILABLE') {
      if (
        result.outcome !== 'UNAVAILABLE' ||
        !result.reasons.length ||
        result.bounds ||
        result.comparisons
      )
        fail();
      return;
    }
    if (
      result.reasons.length ||
      result.outcome === 'UNAVAILABLE' ||
      result.reference.state === 'UNKNOWN'
    ) {
      fail();
      return;
    }
    if (result.reference.state === 'UNINITIALIZED') {
      if (result.outcome !== 'FIRST_REFERENCE' || result.bounds || result.comparisons) fail();
      return;
    }
    if (!result.bounds || !result.comparisons || result.reference.state !== 'KNOWN') {
      fail();
      return;
    }
    if (
      !['IGNORED', 'OUTSIDE_BAND'].includes(result.outcome) ||
      (result.outcome === 'IGNORED') !==
        (result.comparisons.candidateToLower >= 0 && result.comparisons.candidateToUpper <= 0)
    )
      fail();
    if (
      result.availability === 'AVAILABLE' &&
      result.reference.state === 'KNOWN' &&
      result.bounds &&
      result.comparisons
    ) {
      const { bounds, comparisons, reference } = result;
      if (
        ![reference.price, result.candidatePrice].every(
          (value) => priceTextSchema.safeParse(value).success,
        ) ||
        ![bounds.lowerDecimal, bounds.upperDecimal].every(
          (value) => calculatedPrice.safeParse(value).success,
        ) ||
        !exactRationalSchema.safeParse(bounds.lower).success ||
        !exactRationalSchema.safeParse(bounds.upper).success
      )
        return;
      const fraction = (text: string) => {
        const [whole, part = ''] = text.split('.');
        return { n: BigInt(whole! + part), d: 10n ** BigInt(part.length) };
      };
      const last = fraction(reference.price);
      for (const [ratio, text, factor] of [
        [bounds.lower, bounds.lowerDecimal, 389n],
        [bounds.upper, bounds.upperDecimal, 411n],
      ] as const) {
        const decimal = fraction(text),
          n = BigInt(ratio.numerator),
          d = BigInt(ratio.denominator);
        if (n * decimal.d !== decimal.n * d || n * last.d * 400n !== last.n * factor * d) fail();
      }
      if (
        comparisons.candidateToLower !==
          compareDecimalText(result.candidatePrice, bounds.lowerDecimal) ||
        comparisons.candidateToUpper !==
          compareDecimalText(result.candidatePrice, bounds.upperDecimal)
      )
        fail();
    }
  });
export type DarvasContext = z.infer<typeof darvasContextSchema>;
export type DarvasMarketInput = z.infer<typeof darvasMarketInputSchema>;
export type DarvasWeeklyInput = z.infer<typeof darvasWeeklyInputSchema>;
export type DarvasWeek = z.infer<typeof darvasWeekSchema>;
export type DarvasWeeklyBar = z.infer<typeof darvasWeeklyBarSchema>;
export type DarvasWeeklyResult = z.infer<typeof darvasWeeklyResultSchema>;
export type DarvasCandidateResult = z.infer<typeof darvasCandidateResultSchema>;
export type DarvasIgnoreResult = z.infer<typeof darvasIgnoreResultSchema>;
export type DarvasIgnoreInput = z.infer<typeof darvasIgnoreInputSchema>;
export type DarvasReason = z.infer<typeof darvasReasonSchema>;
