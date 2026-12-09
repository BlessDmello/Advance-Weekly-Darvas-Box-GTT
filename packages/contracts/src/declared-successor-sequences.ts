import { z } from 'zod';
import {
  declaredSequenceRequestSchema,
  declaredSequenceTransitionSchema,
  declaredSequenceResultSchema,
  declaredSequenceEventSchema,
  declaredSequenceReceiptSchema,
  declaredSequenceInputSchema,
  validDeclaredSequenceTransition,
  validDeclaredSequenceEvent,
  validDeclaredSequenceReceipt,
} from './declared-sequences.js';
import { declaredSuccessorCapitalOutcomeSchema } from './declared-successor-capital.js';

export const DECLARED_SUCCESSOR_SEQUENCE_POLICY_VERSION =
  'declared-successor-sequence-advancement-v1' as const;
const policy = z.literal(DECLARED_SUCCESSOR_SEQUENCE_POLICY_VERSION);
export const declaredSuccessorSequenceRequestSchema = z
  .object({
    ...declaredSequenceRequestSchema.shape,
    expectedSequenceNo: z.literal(2),
  })
  .strict();
export const declaredSuccessorSequenceTransitionSchema = z
  .object({
    ...declaredSequenceTransitionSchema.shape,
    policyVersion: policy,
    fromSequenceNo: z.literal(2),
    toSequenceNo: z.literal(3),
  })
  .strict()
  .refine(validDeclaredSequenceTransition);
export const declaredSuccessorSequenceResultSchema = z
  .object({
    ...declaredSequenceResultSchema.shape,
    transition: declaredSuccessorSequenceTransitionSchema,
  })
  .strict();
export const declaredSuccessorSequenceEventSchema = z
  .object({
    ...declaredSequenceEventSchema.shape,
    policyVersion: policy,
    request: declaredSuccessorSequenceRequestSchema,
    result: declaredSuccessorSequenceResultSchema,
  })
  .strict()
  .refine((v) => validDeclaredSequenceEvent(v, 2));
export const declaredSuccessorSequenceReceiptSchema = z
  .object({
    ...declaredSequenceReceiptSchema.shape,
    policyVersion: policy,
    result: declaredSuccessorSequenceResultSchema,
  })
  .strict()
  .refine(validDeclaredSequenceReceipt);
export const declaredSuccessorSequenceInputSchema = z
  .object({
    ...declaredSequenceInputSchema.shape,
    outcome: declaredSuccessorCapitalOutcomeSchema,
    request: declaredSuccessorSequenceRequestSchema,
  })
  .strict();
export type DeclaredSuccessorSequenceRequest = z.infer<
  typeof declaredSuccessorSequenceRequestSchema
>;
export type DeclaredSuccessorSequenceResult = z.infer<typeof declaredSuccessorSequenceResultSchema>;
