import {
  declaredThirdSequenceAccountingAssessmentSchema,
  declaredThirdSequenceChargeAuditSchema,
  declaredThirdSequenceChargeResultSchema,
} from './declared-third-sequence-accounting.js';
import { declaredThirdSequenceSaleDtoSchema } from './trade-api.js';
import { declaredThirdSequenceTradeDtoSchema } from './trade-api.js';
import { z } from 'zod';
import {
  declaredSuccessorAccountingAssessmentSchema,
  declaredSuccessorChargeAuditSchema,
  declaredSuccessorChargeResultSchema,
} from './declared-successor-accounting.js';
import {
  appliedAccountingViewSchema,
  appliedSuccessorAccountingViewSchema,
} from './declared-capital-api.js';
import {
  declaredChargeViewSchema,
  declaredChargeAuditSchema,
  declaredChargeResultSchema,
  declaredAccountingAssessmentSchema,
} from './declared-accounting.js';
import {
  declaredSuccessorTradeDtoSchema,
  declaredSuccessorSaleDtoSchema,
  declaredPurchaseTradeDtoSchema,
  declaredSaleTradeDtoSchema,
  declaredTradeAuditDtoSchema,
} from './trade-api.js';
import { portfolioCursorSchema } from './portfolio-api.js';
import { manualExpectedRevisionsSchema } from './manual-recording.js';
const current = {
  revision: declaredChargeViewSchema.shape.revision,
  chargeRevision: declaredChargeViewSchema.shape.chargeRevision,
  currentCharges: declaredChargeViewSchema.shape.currentCharges,
  accountingRevision: declaredAccountingAssessmentSchema.shape.accountingRevision.nullable(),
};
export const currentDeclaredTradeDtoSchema = z.union([
  declaredThirdSequenceSaleDtoSchema.extend(current),
  declaredThirdSequenceTradeDtoSchema.extend(current),
  declaredSuccessorSaleDtoSchema.extend(current),
  declaredSuccessorTradeDtoSchema.extend(current),
  declaredPurchaseTradeDtoSchema.extend(current),
  declaredSaleTradeDtoSchema.extend(current),
]);
export const chargeAuditDtoSchema = z.object(declaredChargeAuditSchema.shape).strict().pick({
  policyVersion: true,
  tradeId: true,
  portfolioId: true,
  positionId: true,
  auditEventId: true,
  action: true,
  reason: true,
  fromRevision: true,
  toRevision: true,
  before: true,
  after: true,
  accountingRevision: true,
  recordedAt: true,
});
export const successorChargeAuditDtoSchema = z
  .object(declaredSuccessorChargeAuditSchema.shape)
  .strict()
  .pick({
    policyVersion: true,
    tradeId: true,
    portfolioId: true,
    positionId: true,
    auditEventId: true,
    action: true,
    reason: true,
    fromRevision: true,
    toRevision: true,
    before: true,
    after: true,
    accountingRevision: true,
    recordedAt: true,
  });
export const thirdSequenceChargeAuditDtoSchema = z
  .object(declaredThirdSequenceChargeAuditSchema.shape)
  .strict()
  .pick({
    policyVersion: true,
    tradeId: true,
    portfolioId: true,
    positionId: true,
    auditEventId: true,
    action: true,
    reason: true,
    fromRevision: true,
    toRevision: true,
    before: true,
    after: true,
    accountingRevision: true,
    recordedAt: true,
  });
export const currentTradeAuditDtoSchema = z.union([
  thirdSequenceChargeAuditDtoSchema,
  declaredTradeAuditDtoSchema,
  chargeAuditDtoSchema,
  successorChargeAuditDtoSchema,
]);
export const currentTradeResponseSchema = z
  .object({ data: currentDeclaredTradeDtoSchema })
  .strict();
const meta = z.object({ nextCursor: portfolioCursorSchema.nullable() }).strict();
export const currentTradeListResponseSchema = z
  .object({ data: z.array(currentDeclaredTradeDtoSchema).max(100), meta })
  .strict();
export const currentTradeAuditResponseSchema = z
  .object({ data: z.array(currentTradeAuditDtoSchema).max(100), meta })
  .strict();
export const chargeAmendmentResponseSchema = z
  .object({
    data: z.union([
      declaredChargeResultSchema.omit({ operation: true, eventId: true }),
      declaredSuccessorChargeResultSchema.omit({ operation: true, eventId: true }),
      declaredThirdSequenceChargeResultSchema.omit({ operation: true, eventId: true }),
    ]),
  })
  .strict();
export const accountingResponseSchema = z
  .object({
    data: z
      .object({
        accounting: z.union([
          declaredAccountingAssessmentSchema,
          declaredSuccessorAccountingAssessmentSchema,
          declaredThirdSequenceAccountingAssessmentSchema,
          appliedAccountingViewSchema,
          appliedSuccessorAccountingViewSchema,
        ]),
        charges: z.array(declaredChargeViewSchema).min(2).max(257),
        revisions: manualExpectedRevisionsSchema,
      })
      .strict(),
  })
  .strict();
export const accountingAuditRowSchema = z
  .object({
    accounting: z.union([
      declaredAccountingAssessmentSchema,
      declaredSuccessorAccountingAssessmentSchema,
      declaredThirdSequenceAccountingAssessmentSchema,
    ]),
    trade: declaredChargeViewSchema,
    reason: z.string().max(500),
    recordedAt: z.iso.datetime(),
  })
  .strict();
export const accountingAuditQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(25),
    cursor: z
      .string()
      .regex(/^a1_(?:0|[1-9]\d{0,3})$/)
      .refine((v) => Number(v.slice(3)) <= 1024)
      .optional(),
  })
  .strict();
export const accountingPageSchema = z
  .object({
    limit: z.number().int().min(1).max(100).default(25),
    afterRevision: z.number().int().min(0).max(1024).optional(),
  })
  .strict();
export const accountingAuditResponseSchema = z
  .object({
    data: z.array(accountingAuditRowSchema).max(100),
    meta: z
      .object({
        nextCursor: z
          .string()
          .regex(/^a1_\d+$/)
          .nullable(),
        initialAssessment: z.union([
          declaredAccountingAssessmentSchema,
          declaredSuccessorAccountingAssessmentSchema,
          declaredThirdSequenceAccountingAssessmentSchema,
        ]),
      })
      .strict(),
  })
  .strict();
