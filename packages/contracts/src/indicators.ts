import { z } from 'zod';
import {
  marketHashSchema,
  marketObjectIdSchema,
  priceTextSchema,
  sessionDateSchema,
  stockIdentitySchema,
  tradingSessionSchema,
} from './market-data.js';

export const DMA_POLICY_VERSION = 'dma-adjusted-exact-v1' as const;
export const EXACT_LIMITS = Object.freeze({
  decimalCharacters: 160,
  integerDigits: 512,
  rows: 20_000,
  decimalPlaces: 160,
});
/** Calculation text, distinct from the narrower, positive Decimal128 source-price contract. */
export const exactDecimalTextSchema = z
  .string()
  .max(EXACT_LIMITS.decimalCharacters)
  .regex(/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/);
const positiveCalculatedDecimal = exactDecimalTextSchema.refine(
  (text) => !text.startsWith('-') && /[1-9]/.test(text),
);
const integerText = z
  .string()
  .max(EXACT_LIMITS.integerDigits + 1)
  .regex(/^(?:0|-?[1-9]\d*)$/);
const positiveIntegerText = z
  .string()
  .max(EXACT_LIMITS.integerDigits)
  .regex(/^[1-9]\d*$/);
/** Canonical reduced fraction. JSON carries strings, never BigInt or rounded percentages. */
export const exactRationalSchema = z
  .object({ numerator: integerText, denominator: positiveIntegerText })
  .strict()
  .refine(({ numerator, denominator }) => {
    // String checks can report non-aborting Zod issues; guard before any BigInt work.
    if (
      numerator.replace('-', '').length > EXACT_LIMITS.integerDigits ||
      denominator.length > EXACT_LIMITS.integerDigits ||
      !/^(?:0|-?[1-9]\d*)$/.test(numerator) ||
      !/^[1-9]\d*$/.test(denominator)
    )
      return false;
    let a = BigInt(numerator);
    if (a < 0n) a = -a;
    let b = BigInt(denominator);
    while (b) {
      const remainder = a % b;
      a = b;
      b = remainder;
    }
    return a === 1n;
  }, 'A reduced fraction with positive denominator is required.');

const version = z
  .string()
  .min(1)
  .max(120)
  .refine((text) => text.trim() === text);
const basis = z.enum(['RAW', 'ADJUSTED', 'BOTH', 'UNKNOWN']);
export const dmaContextSchema = z
  .object({
    stock: stockIdentitySchema.safeExtend({ stockId: marketObjectIdSchema }),
    datasetRevision: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
    contentHash: marketHashSchema,
    calendarSource: tradingSessionSchema.shape.calendarSource.nullable(),
    calendarVersion: version.nullable(),
    referenceVersion: version.nullable(),
    priceBasis: basis,
    adjustmentVersion: version.nullable(),
    calculationPolicyVersion: z.literal(DMA_POLICY_VERSION),
  })
  .strict();
export const dmaCloseSchema = z
  .object({
    stockId: marketObjectIdSchema,
    datasetRevision: dmaContextSchema.shape.datasetRevision,
    sessionDate: sessionDateSchema,
    close: priceTextSchema,
    priceBasis: basis,
    adjustmentVersion: version.nullable(),
  })
  .strict();
export const dmaInputSchema = z
  .object({
    evaluationSession: sessionDateSchema,
    context: dmaContextSchema,
    calendar: z
      .object({
        verified: z.boolean(),
        coverage: z.object({ from: sessionDateSchema, to: sessionDateSchema }).strict().nullable(),
        completedThroughSession: sessionDateSchema.nullable(),
        days: z.array(tradingSessionSchema).max(EXACT_LIMITS.rows),
      })
      .strict(),
    observations: z.array(dmaCloseSchema).max(EXACT_LIMITS.rows),
  })
  .strict();
export const dmaReasonSchema = z.enum([
  'REFERENCE_UNVERIFIED',
  'CALENDAR_UNVERIFIED',
  'CALENDAR_COVERAGE_UNKNOWN',
  'CALENDAR_INVALID',
  'CALENDAR_REFERENCE_MISMATCH',
  'EVALUATION_SESSION_UNVERIFIED',
  'EVALUATION_SESSION_CLOSED',
  'COMPLETION_UNVERIFIED',
  'EVALUATION_SESSION_INCOMPLETE',
  'UNSUPPORTED_PRICE_BASIS',
  'ADJUSTMENT_VERSION_REQUIRED',
  'DATASET_IDENTITY_MISMATCH',
  'INCONSISTENT_PRICE_BASIS',
  'ADJUSTMENT_VERSION_MISMATCH',
  'DUPLICATE_SESSION',
  'UNEXPECTED_SESSION',
  'MISSING_EXPECTED_CLOSE',
  'HISTORY_SHORT_50',
  'HISTORY_SHORT_100',
  'HISTORY_SHORT_200',
]);
function windowSchema(required: 50 | 100 | 200) {
  return z
    .object({
      requiredSessions: z.literal(required),
      expectedSessions: z.number().int().min(0).max(required).nullable(),
      availableSessions: z.number().int().min(0).max(required).nullable(),
      fromSession: sessionDateSchema.nullable(),
      missingSessions: z.array(sessionDateSchema).max(required),
      value: positiveCalculatedDecimal.nullable(),
    })
    .strict()
    .superRefine((value, ctx) => {
      const { expectedSessions: expected, availableSessions: available } = value;
      if (expected === null || available === null) {
        if (
          expected !== null ||
          available !== null ||
          value.value !== null ||
          value.fromSession !== null ||
          value.missingSessions.length
        )
          ctx.addIssue({
            code: 'custom',
            message: 'Unknown coverage cannot describe calculated values or counts.',
          });
        return;
      }
      if (
        available > expected ||
        expected - available !== value.missingSessions.length ||
        new Set(value.missingSessions).size !== value.missingSessions.length ||
        expected > 0 !== (value.fromSession !== null) ||
        (value.value !== null) !== (expected === required && available === required)
      )
        ctx.addIssue({ code: 'custom', message: 'DMA window counts and availability disagree.' });
    });
}
const comparison = z.union([z.literal(-1), z.literal(0), z.literal(1)]);
export const dmaComparisonSchema = z
  .object({
    cmpToSma50: comparison,
    cmpToSma100: comparison,
    cmpToSma200: comparison,
    distanceToBullLower: comparison,
    distanceToBullUpper: comparison,
    distanceToBearLower: comparison,
    distanceToBearUpper: comparison,
    bullBand: z
      .object({ lower: z.literal('0.01'), upper: z.literal('10'), inclusive: z.literal(true) })
      .strict(),
    bearBand: z
      .object({ lower: z.literal('-10'), upper: z.literal('-0.01'), inclusive: z.literal(true) })
      .strict(),
  })
  .strict();
export const dmaResultSchema = z
  .object({
    evaluationSession: sessionDateSchema,
    context: dmaContextSchema,
    availability: z.enum(['AVAILABLE', 'INSUFFICIENT_DATA']),
    reasons: z.array(dmaReasonSchema).max(24),
    cmp: priceTextSchema.nullable(),
    sma50: windowSchema(50),
    sma100: windowSchema(100),
    sma200: windowSchema(200),
    classification: z.enum(['BULL', 'BEAR', 'UNCONFIRMED', 'INSUFFICIENT_DATA']),
    distance200Pct: exactRationalSchema.nullable(),
    comparisons: dmaComparisonSchema.nullable(),
  })
  .strict()
  .superRefine((value, ctx) => {
    const ready = value.availability === 'AVAILABLE';
    if (
      new Set(value.reasons).size !== value.reasons.length ||
      (ready
        ? value.reasons.length !== 0 ||
          value.classification === 'INSUFFICIENT_DATA' ||
          !value.cmp ||
          !value.sma50.value ||
          !value.sma100.value ||
          !value.sma200.value ||
          !value.distance200Pct ||
          !value.comparisons ||
          value.context.priceBasis !== 'ADJUSTED' ||
          !value.context.adjustmentVersion ||
          !value.context.calendarVersion ||
          !value.context.calendarSource ||
          !value.context.referenceVersion
        : value.reasons.length === 0 ||
          value.classification !== 'INSUFFICIENT_DATA' ||
          value.distance200Pct !== null ||
          value.comparisons !== null)
    )
      ctx.addIssue({
        code: 'custom',
        message: 'DMA availability and classification evidence disagree.',
      });
  });
export type ExactRationalDto = z.infer<typeof exactRationalSchema>;
export type DmaInput = z.infer<typeof dmaInputSchema>;
export type DmaResult = z.infer<typeof dmaResultSchema>;
export type DmaReason = z.infer<typeof dmaReasonSchema>;
export type DmaWindow = DmaResult['sma50'] | DmaResult['sma100'] | DmaResult['sma200'];
