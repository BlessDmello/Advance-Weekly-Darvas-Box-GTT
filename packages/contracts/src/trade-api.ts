import {
  declaredThirdSequenceSaleSchema,
  declaredThirdSequenceClosedPositionSchema,
  declaredThirdSequenceSaleAuditSchema,
} from './declared-third-sequence-closures.js';
import {
  declaredThirdSequenceTradeRecordSchema,
  declaredThirdSequencePositionSchema,
  declaredThirdSequenceAuditSchema,
} from './declared-third-sequence-purchases.js';
import {
  declaredSuccessorSaleSchema,
  declaredSuccessorClosedPositionSchema,
  declaredSuccessorSaleAuditSchema,
} from './declared-successor-closures.js';
import {
  declaredSuccessorTradeRecordSchema,
  declaredSuccessorPositionSchema,
  declaredSuccessorAuditSchema,
} from './declared-successor-purchases.js';
import { declaredChargeViewSchema, declaredChargeAuditSchema } from './declared-accounting.js';
import { z } from 'zod';
import { marketObjectIdSchema as id } from './market-data.js';
import { portfolioListQuerySchema, portfolioCursorSchema } from './portfolio-api.js';
import {
  declaredTradeRecordSchema,
  declaredPositionSchema,
  declaredTradeAuditSchema,
} from './declared-purchases.js';
import {
  declaredSaleTradeSchema,
  declaredSaleAuditSchema,
  declaredClosedPositionSchema,
  declaredAccountingStatusSchema,
} from './declared-closures.js';
import { portfolioApiErrorCodeSchema } from './portfolio-api.js';
import { manualExpectedRevisionsSchema } from './manual-recording.js';

/** Explicit private DTOs. No source hashes, actor/family scope or authority receipts. */
export const declaredPurchaseTradeDtoSchema = z
  .object(declaredTradeRecordSchema.shape)
  .strict()
  .pick({
    tradeId: true,
    portfolioId: true,
    stockId: true,
    positionId: true,
    stock: true,
    policyVersion: true,
    assurance: true,
    side: true,
    status: true,
    revision: true,
    chargeRevision: true,
    executionRecordId: true,
    quantity: true,
    executionPrice: true,
    originalPriceText: true,
    executedAt: true,
    originalTimestampText: true,
    source: true,
    linkage: true,
  });
export const declaredOpenPositionDtoSchema = z
  .object(declaredPositionSchema.shape)
  .strict()
  .omit({ ownerId: true, familyId: true, basis: true, lastFinancialEventId: true });
export const declaredPurchaseAuditDtoSchema = z
  .object(declaredTradeAuditSchema.shape)
  .strict()
  .pick({
    auditEventId: true,
    tradeId: true,
    portfolioId: true,
    positionId: true,
    action: true,
    reason: true,
    fromRevision: true,
    toRevision: true,
    recordedAt: true,
    policyVersion: true,
  })
  .extend({ before: z.null(), after: declaredPurchaseTradeDtoSchema });
export const declaredSaleTradeDtoSchema = z
  .object(declaredSaleTradeSchema.shape)
  .strict()
  .pick(
    Object.fromEntries(Object.keys(declaredPurchaseTradeDtoSchema.shape).map((k) => [k, true])) as {
      [K in keyof typeof declaredPurchaseTradeDtoSchema.shape]: true;
    },
  );
export const declaredClosedPositionDtoSchema = z
  .object(declaredClosedPositionSchema.shape)
  .strict()
  .omit({
    ownerId: true,
    familyId: true,
    basis: true,
    lastFinancialEventId: true,
    saleEventId: true,
  });
export const declaredSaleAuditDtoSchema = z
  .object(declaredSaleAuditSchema.shape)
  .strict()
  .pick({
    auditEventId: true,
    tradeId: true,
    portfolioId: true,
    positionId: true,
    action: true,
    reason: true,
    fromRevision: true,
    toRevision: true,
    recordedAt: true,
    policyVersion: true,
  })
  .extend({ before: z.null(), after: declaredSaleTradeDtoSchema });
export const declaredSuccessorTradeDtoSchema = z
  .object(declaredSuccessorTradeRecordSchema.shape)
  .strict()
  .pick(
    Object.fromEntries(Object.keys(declaredPurchaseTradeDtoSchema.shape).map((k) => [k, true])) as {
      [K in keyof typeof declaredPurchaseTradeDtoSchema.shape]: true;
    },
  );
export const declaredSuccessorPositionDtoSchema = z
  .object(declaredSuccessorPositionSchema.shape)
  .strict()
  .omit({ ownerId: true, familyId: true, basis: true, lastFinancialEventId: true, origin: true });
export const declaredSuccessorAuditDtoSchema = z
  .object(declaredSuccessorAuditSchema.shape)
  .strict()
  .pick(
    Object.fromEntries(Object.keys(declaredPurchaseAuditDtoSchema.shape).map((k) => [k, true])) as {
      [K in keyof typeof declaredPurchaseAuditDtoSchema.shape]: true;
    },
  )
  .extend({ before: z.null(), after: declaredSuccessorTradeDtoSchema });
export const declaredThirdSequenceTradeDtoSchema = z
  .object(declaredThirdSequenceTradeRecordSchema.shape)
  .strict()
  .pick(
    Object.fromEntries(Object.keys(declaredPurchaseTradeDtoSchema.shape).map((k) => [k, true])) as {
      [K in keyof typeof declaredPurchaseTradeDtoSchema.shape]: true;
    },
  );
export const declaredThirdSequencePositionDtoSchema = z
  .object(declaredThirdSequencePositionSchema.shape)
  .strict()
  .omit({ ownerId: true, familyId: true, basis: true, lastFinancialEventId: true, origin: true });
export const declaredThirdSequenceAuditDtoSchema = z
  .object(declaredThirdSequenceAuditSchema.shape)
  .strict()
  .pick(
    Object.fromEntries(Object.keys(declaredPurchaseAuditDtoSchema.shape).map((k) => [k, true])) as {
      [K in keyof typeof declaredPurchaseAuditDtoSchema.shape]: true;
    },
  )
  .extend({ before: z.null(), after: declaredThirdSequenceTradeDtoSchema });
export const declaredSuccessorSaleDtoSchema = z
  .object(declaredSuccessorSaleSchema.shape)
  .strict()
  .pick(
    Object.fromEntries(Object.keys(declaredPurchaseTradeDtoSchema.shape).map((k) => [k, true])) as {
      [K in keyof typeof declaredPurchaseTradeDtoSchema.shape]: true;
    },
  );
export const declaredSuccessorClosedDtoSchema = z
  .object(declaredSuccessorClosedPositionSchema.shape)
  .strict()
  .omit({
    ownerId: true,
    familyId: true,
    basis: true,
    lastFinancialEventId: true,
    saleEventId: true,
    origin: true,
  });
export const declaredSuccessorSaleAuditDtoSchema = z
  .object(declaredSuccessorSaleAuditSchema.shape)
  .strict()
  .pick(
    Object.fromEntries(Object.keys(declaredPurchaseAuditDtoSchema.shape).map((k) => [k, true])) as {
      [K in keyof typeof declaredPurchaseAuditDtoSchema.shape]: true;
    },
  )
  .extend({ before: z.null(), after: declaredSuccessorSaleDtoSchema });
export const declaredThirdSequenceSaleDtoSchema = z
  .object(declaredThirdSequenceSaleSchema.shape)
  .strict()
  .pick(
    Object.fromEntries(Object.keys(declaredPurchaseTradeDtoSchema.shape).map((k) => [k, true])) as {
      [K in keyof typeof declaredPurchaseTradeDtoSchema.shape]: true;
    },
  );
export const declaredThirdSequenceClosedDtoSchema = z
  .object(declaredThirdSequenceClosedPositionSchema.shape)
  .strict()
  .omit({
    ownerId: true,
    familyId: true,
    basis: true,
    lastFinancialEventId: true,
    saleEventId: true,
    origin: true,
  });
export const declaredThirdSequenceSaleAuditDtoSchema = z
  .object(declaredThirdSequenceSaleAuditSchema.shape)
  .strict()
  .pick(
    Object.fromEntries(Object.keys(declaredPurchaseAuditDtoSchema.shape).map((k) => [k, true])) as {
      [K in keyof typeof declaredPurchaseAuditDtoSchema.shape]: true;
    },
  )
  .extend({ before: z.null(), after: declaredThirdSequenceSaleDtoSchema });
const currentRead = {
  revision: declaredChargeViewSchema.shape.revision,
  chargeRevision: declaredChargeViewSchema.shape.chargeRevision,
  currentCharges: declaredChargeViewSchema.shape.currentCharges.optional(),
  accountingRevision: z.number().int().min(0).max(1024).nullable().optional(),
};
export const declaredTradeDtoSchema = z.union([
  declaredThirdSequenceSaleDtoSchema.extend(currentRead),
  declaredThirdSequenceTradeDtoSchema.extend(currentRead),
  declaredSuccessorSaleDtoSchema.extend(currentRead),
  declaredSuccessorTradeDtoSchema.extend(currentRead),
  declaredPurchaseTradeDtoSchema.extend(currentRead),
  declaredSaleTradeDtoSchema.extend(currentRead),
]);
export const declaredPositionDtoSchema = z.union([
  declaredThirdSequenceClosedDtoSchema,
  declaredThirdSequencePositionDtoSchema,
  declaredSuccessorClosedDtoSchema,
  declaredSuccessorPositionDtoSchema,
  declaredOpenPositionDtoSchema,
  declaredClosedPositionDtoSchema,
]);
export const declaredChargeAuditDtoSchema = z
  .object(declaredChargeAuditSchema.shape)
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
export const declaredTradeAuditDtoSchema = z.union([
  declaredThirdSequenceSaleAuditDtoSchema,
  declaredThirdSequenceAuditDtoSchema,
  declaredSuccessorSaleAuditDtoSchema,
  declaredSuccessorAuditDtoSchema,
  declaredChargeAuditDtoSchema,
  declaredPurchaseAuditDtoSchema,
  declaredSaleAuditDtoSchema,
]);
export const tradeListQuerySchema = portfolioListQuerySchema.extend({
  portfolioId: id,
  stockId: id.optional(),
  symbol: z
    .string()
    .regex(/^[A-Z0-9][A-Z0-9&.-]{0,29}$/)
    .optional(),
});
const meta = z.object({ nextCursor: portfolioCursorSchema.nullable() }).strict();
const purchaseData = z
  .object({
    trade: declaredPurchaseTradeDtoSchema,
    position: declaredOpenPositionDtoSchema,
    revisions: manualExpectedRevisionsSchema,
  })
  .strict();
const successorData = z
  .object({
    trade: declaredSuccessorTradeDtoSchema,
    position: declaredSuccessorPositionDtoSchema,
    revisions: manualExpectedRevisionsSchema,
  })
  .strict();
export const declaredPurchaseResponseSchema = z
  .object({
    data: z.union([
      purchaseData,
      successorData,
      z
        .object({
          trade: declaredThirdSequenceTradeDtoSchema,
          position: declaredThirdSequencePositionDtoSchema,
          revisions: manualExpectedRevisionsSchema,
        })
        .strict(),
    ]),
  })
  .strict();
export const declaredTradeResponseSchema = z.object({ data: declaredTradeDtoSchema }).strict();
export const declaredTradeListResponseSchema = z
  .object({ data: z.array(declaredTradeDtoSchema).max(100), meta })
  .strict();
export const declaredPositionListResponseSchema = z
  .object({ data: z.array(declaredPositionDtoSchema).max(100), meta })
  .strict();
export const declaredTradeAuditResponseSchema = z
  .object({ data: z.array(declaredTradeAuditDtoSchema).max(100), meta })
  .strict();

export const declaredSaleResponseSchema = z
  .object({
    data: z.union([
      z
        .object({
          trade: declaredThirdSequenceSaleDtoSchema,
          position: declaredThirdSequenceClosedDtoSchema,
          accounting: declaredAccountingStatusSchema,
          revisions: manualExpectedRevisionsSchema,
        })
        .strict(),
      z
        .object({
          trade: declaredSaleTradeDtoSchema,
          position: declaredClosedPositionDtoSchema,
          accounting: declaredAccountingStatusSchema,
          revisions: manualExpectedRevisionsSchema,
        })
        .strict(),
      z
        .object({
          trade: declaredSuccessorSaleDtoSchema,
          position: declaredSuccessorClosedDtoSchema,
          accounting: declaredAccountingStatusSchema,
          revisions: manualExpectedRevisionsSchema,
        })
        .strict(),
    ]),
  })
  .strict();
export const declaredTradeApiErrorSchema = z
  .object({
    error: z
      .object({
        code: z.enum([
          ...portfolioApiErrorCodeSchema.options,
          'ALLOCATION_UNINITIALIZED',
          'UNIT_COMPATIBILITY_UNKNOWN',
          'TRIGGER_LINK_UNAVAILABLE',
          'DUPLICATE_EXECUTION',
          'RECORD_POLICY_UNSUPPORTED',
          'SEQUENCE_NOT_SUPPORTED',
          'RECONCILIATION_REQUIRED',
          'PREVIOUS_ACCOUNTING_INCOMPLETE',
          'HISTORY_CAPACITY_EXCEEDED',
          'FUTURE_EXECUTION',
          'EXECUTION_ORDER_UNKNOWN',
          'RECORDED_TIME_OUT_OF_ORDER',
          'QUANTITY_LIMIT',
          'POSITION_NOT_CLOSED',
          'POSITION_CLOSED',
          'NO_OPEN_POSITION',
          'PARTIAL_SALE_NOT_SUPPORTED',
          'SALE_QUANTITY_MISMATCH',
          'SALE_BELOW_TARGET',
          'REFERENCE_REVIEW_REQUIRED',
        ]),
        message: z.string().max(300),
        requestId: z.string().max(100),
        details: manualExpectedRevisionsSchema
          .extend({
            tradeRevision: z.number().int().positive().optional(),
            chargeRevision: z.number().int().positive().optional(),
            accountingRevision: z.number().int().nonnegative().optional(),
          })
          .partial()
          .required({ portfolioVersion: true })
          .optional(),
      })
      .strict(),
  })
  .strict();
