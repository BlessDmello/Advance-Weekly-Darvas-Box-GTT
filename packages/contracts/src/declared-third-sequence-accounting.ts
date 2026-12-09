import { z } from 'zod';
import { marketHashSchema as hash } from './market-data.js';
import { declaredThirdSequenceCloseInputSchema } from './declared-third-sequence-closures.js';
import {
  declaredAccountingAssessmentSchema,
  declaredChargeAuditSchema,
  declaredChargeEventSchema,
  declaredChargeReceiptSchema,
  declaredChargeResultSchema,
  declaredChargeCommandSchema,
  DECLARED_AMENDMENT_LIMIT,
  validDeclaredAccountingAvailability,
  validDeclaredChargeAuditBindings,
  validDeclaredChargeEventBindings,
  validDeclaredChargeReceiptBindings,
} from './declared-accounting.js';

export const DECLARED_THIRD_SEQUENCE_ACCOUNTING_POLICY_VERSION =
  'declared-third-sequence-charge-accounting-v1' as const;
const policy = z.literal(DECLARED_THIRD_SEQUENCE_ACCOUNTING_POLICY_VERSION);
export const declaredThirdSequenceAccountingAssessmentSchema = z
  .object({
    ...declaredAccountingAssessmentSchema.shape,
    policyVersion: policy,
    sequenceNo: z.literal(3),
  })
  .strict()
  .refine(validDeclaredAccountingAvailability);
export const declaredThirdSequenceChargeAuditSchema = z
  .object({
    ...declaredChargeAuditSchema.shape,
    policyVersion: policy,
    originHash: hash,
  })
  .strict()
  .refine(validDeclaredChargeAuditBindings);
export const declaredThirdSequenceChargeResultSchema = z
  .object({
    ...declaredChargeResultSchema.shape,
    accounting: declaredThirdSequenceAccountingAssessmentSchema,
  })
  .strict();
export const declaredThirdSequenceChargeEventSchema = z
  .object({
    ...declaredChargeEventSchema.shape,
    policyVersion: policy,
    originHash: hash,
    result: declaredThirdSequenceChargeResultSchema,
  })
  .strict()
  .refine(validDeclaredChargeEventBindings);
export const declaredThirdSequenceChargeReceiptSchema = z
  .object({
    ...declaredChargeReceiptSchema.shape,
    policyVersion: policy,
    originHash: hash,
    originalEvidenceHash: hash,
    result: declaredThirdSequenceChargeResultSchema,
  })
  .strict()
  .refine(validDeclaredChargeReceiptBindings);
export const declaredThirdSequenceAccountingInputSchema = z
  .object({
    base: declaredThirdSequenceCloseInputSchema,
    amendments: z.array(declaredChargeCommandSchema).max(DECLARED_AMENDMENT_LIMIT),
  })
  .strict();
export type DeclaredThirdSequenceAccountingAssessment = z.infer<
  typeof declaredThirdSequenceAccountingAssessmentSchema
>;
export type DeclaredThirdSequenceChargeEvent = z.infer<
  typeof declaredThirdSequenceChargeEventSchema
>;
export type DeclaredThirdSequenceChargeAudit = z.infer<
  typeof declaredThirdSequenceChargeAuditSchema
>;
export type DeclaredThirdSequenceChargeResult = z.infer<
  typeof declaredThirdSequenceChargeResultSchema
>;
