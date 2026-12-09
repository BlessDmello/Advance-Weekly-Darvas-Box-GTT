import { z } from 'zod';
import { marketHashSchema as hash } from './market-data.js';
import { declaredSuccessorCloseInputSchema } from './declared-successor-closures.js';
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

export const DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION =
  'declared-successor-charge-accounting-v1' as const;
const policy = z.literal(DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION);
export const declaredSuccessorAccountingAssessmentSchema = z
  .object({
    ...declaredAccountingAssessmentSchema.shape,
    policyVersion: policy,
    sequenceNo: z.literal(2),
  })
  .strict()
  .refine(validDeclaredAccountingAvailability);
export const declaredSuccessorChargeAuditSchema = z
  .object({
    ...declaredChargeAuditSchema.shape,
    policyVersion: policy,
    originHash: hash,
  })
  .strict()
  .refine(validDeclaredChargeAuditBindings);
export const declaredSuccessorChargeResultSchema = z
  .object({
    ...declaredChargeResultSchema.shape,
    accounting: declaredSuccessorAccountingAssessmentSchema,
  })
  .strict();
export const declaredSuccessorChargeEventSchema = z
  .object({
    ...declaredChargeEventSchema.shape,
    policyVersion: policy,
    originHash: hash,
    result: declaredSuccessorChargeResultSchema,
  })
  .strict()
  .refine(validDeclaredChargeEventBindings);
export const declaredSuccessorChargeReceiptSchema = z
  .object({
    ...declaredChargeReceiptSchema.shape,
    policyVersion: policy,
    originHash: hash,
    originalEvidenceHash: hash,
    result: declaredSuccessorChargeResultSchema,
  })
  .strict()
  .refine(validDeclaredChargeReceiptBindings);
export const declaredSuccessorAccountingInputSchema = z
  .object({
    base: declaredSuccessorCloseInputSchema,
    amendments: z.array(declaredChargeCommandSchema).max(DECLARED_AMENDMENT_LIMIT),
  })
  .strict();
export type DeclaredSuccessorAccountingAssessment = z.infer<
  typeof declaredSuccessorAccountingAssessmentSchema
>;
export type DeclaredSuccessorChargeEvent = z.infer<typeof declaredSuccessorChargeEventSchema>;
export type DeclaredSuccessorChargeAudit = z.infer<typeof declaredSuccessorChargeAuditSchema>;
export type DeclaredSuccessorChargeResult = z.infer<typeof declaredSuccessorChargeResultSchema>;
