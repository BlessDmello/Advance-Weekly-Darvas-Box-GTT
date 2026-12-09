import {
  declaredSuccessorSequenceRequestSchema,
  declaredSuccessorSequenceResultSchema,
} from './declared-successor-sequences.js';
import { z } from 'zod';
import {
  declaredSequenceRequestSchema,
  declaredSequenceResultSchema,
} from './declared-sequences.js';
import { declaredCapitalApiErrorSchema } from './declared-capital-api.js';
export const declaredSequenceResponseSchema = z
  .object({ data: z.union([declaredSequenceResultSchema, declaredSuccessorSequenceResultSchema]) })
  .strict();
export const declaredSequenceApiErrorSchema = z
  .object({
    error: declaredCapitalApiErrorSchema.shape.error.extend({
      code: z.enum([
        ...declaredCapitalApiErrorSchema.shape.error.shape.code.options,
        'OUTCOME_NOT_APPLIED',
        'SEQUENCE_ALREADY_ADVANCED',
      ]),
    }),
  })
  .strict();

export const declaredSequenceCommandRequestSchema = z.union([
  declaredSequenceRequestSchema,
  declaredSuccessorSequenceRequestSchema,
]);
