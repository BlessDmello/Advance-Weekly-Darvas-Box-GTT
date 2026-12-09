import { declaredSuccessorCapitalOutcomeSchema } from './declared-successor-capital.js';
import { declaredSuccessorAccountingAssessmentSchema } from './declared-successor-accounting.js';
import { z } from 'zod';
import { declaredCapitalOutcomeSchema } from './declared-capital.js';
import { declaredAccountingAssessmentSchema } from './declared-accounting.js';
import { marketObjectIdSchema } from './market-data.js';
import { manualExpectedRevisionsSchema } from './manual-recording.js';
import { declaredTradeApiErrorSchema } from './trade-api.js';

// Internal source fingerprints never cross the API boundary.
export const declaredCapitalOutcomeDtoSchema = z
  .object(declaredCapitalOutcomeSchema.shape)
  .strict()
  .omit({
    originalEvidenceHash: true,
    stockReferenceVersion: true,
  });
export const declaredSuccessorCapitalOutcomeDtoSchema = z
  .object(declaredSuccessorCapitalOutcomeSchema.shape)
  .strict()
  .omit({
    originalEvidenceHash: true,
    stockReferenceVersion: true,
    origin: true,
    originHash: true,
  });
export const declaredCapitalResponseSchema = z
  .object({
    data: z
      .object({
        outcome: z.union([
          declaredCapitalOutcomeDtoSchema,
          declaredSuccessorCapitalOutcomeDtoSchema,
        ]),
        revisions: manualExpectedRevisionsSchema,
      })
      .strict(),
  })
  .strict();
// This is a current read projection only. Historical assessments keep capitalApplied:false.
export const appliedAccountingViewSchema = z
  .object(declaredAccountingAssessmentSchema.shape)
  .strict()
  .extend({
    availability: z.literal('AVAILABLE'),
    phase: z.literal('CAPITAL_OUTCOME_APPLIED'),
    capitalApplied: z.literal(true),
    outcomeId: marketObjectIdSchema,
  })
  .refine(
    (v) =>
      v.incompleteChargeCount === 0 &&
      v.finalChargeCount === v.executionCount &&
      [v.buyCharges, v.sellCharges, v.netRealizedGain, v.gainClassification].every(
        (x) => x !== null,
      ),
    'Applied views require complete FINAL accounting.',
  );
export const appliedSuccessorAccountingViewSchema = z
  .object(declaredSuccessorAccountingAssessmentSchema.shape)
  .strict()
  .extend({
    availability: z.literal('AVAILABLE'),
    phase: z.literal('CAPITAL_OUTCOME_APPLIED'),
    capitalApplied: z.literal(true),
    outcomeId: marketObjectIdSchema,
  })
  .refine(
    (v) =>
      v.incompleteChargeCount === 0 &&
      v.finalChargeCount === v.executionCount &&
      [v.buyCharges, v.sellCharges, v.netRealizedGain, v.gainClassification].every(
        (x) => x !== null,
      ),
  );
export const declaredCapitalApiErrorSchema = z
  .object({
    error: declaredTradeApiErrorSchema.shape.error.extend({
      code: z.enum([
        ...declaredTradeApiErrorSchema.shape.error.shape.code.options,
        'SEQUENCE_NOT_SUPPORTED',
        'SEQUENCE_ALREADY_APPLIED',
        'INCOMPLETE_ACTUAL_CHARGES',
        'ALLOCATION_HISTORY_UNAVAILABLE',
        'ALLOCATION_LIMIT',
      ]),
    }),
  })
  .strict();
