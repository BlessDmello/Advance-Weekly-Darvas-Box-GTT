import { z } from 'zod';
import { marketObjectIdSchema as id } from './market-data.js';
import {
  portfolioRecordSchema,
  portfolioRevisionSchema,
  portfolioCreateIntentSchema,
} from './portfolio.js';
import { capitalPaiseSchema, capitalPhaseSchema } from './capital-allocation.js';

export const portfolioCreateRequestSchema = portfolioCreateIntentSchema;
export const portfolioUpdateRequestSchema = z
  .object({ name: portfolioRecordSchema.shape.name })
  .strict();
/** Quoted strong integer ETag, never an implicit latest-version retry. */
export const portfolioIfMatchSchema = z
  .string()
  .max(12)
  .regex(/^"[1-9]\d{0,9}"$/)
  .transform((v) => Number(v.slice(1, -1)))
  .pipe(portfolioRevisionSchema.min(1));
export const portfolioCursorSchema = z.string().regex(/^p1_[a-f\d]{24}$/);
export const portfolioListQuerySchema = z
  .object({
    limit: z
      .string()
      .regex(/^[1-9]\d{0,2}$/)
      .transform(Number)
      .pipe(z.number().int().max(100))
      .optional()
      .default(25),
    cursor: portfolioCursorSchema.optional(),
  })
  .strict();
export const portfolioDtoSchema = z
  .object({
    id,
    ownerId: id,
    name: portfolioRecordSchema.shape.name,
    type: portfolioRecordSchema.shape.type,
    status: portfolioRecordSchema.shape.status,
    version: portfolioRevisionSchema.min(1),
  })
  .strict();
export const allocationInitializeRequestSchema = z
  .object({
    initialTarget: z
      .string()
      .max(41)
      .regex(/^(?:0|[1-9]\d{0,37})(?:\.\d{1,2})?$/)
      .refine((v) => /[1-9]/.test(v)),
    reason: z.string().trim().min(1).max(500),
    expectedStreamRevision: portfolioRevisionSchema,
    expectedFinancialCommandRevision: portfolioRevisionSchema,
  })
  .strict();
export const allocationDtoSchema = z
  .object({
    portfolioId: id,
    stockId: id,
    currency: z.literal('INR'),
    initialTargetPaise: capitalPaiseSchema.nullable(),
    currentTargetPaise: capitalPaiseSchema.nullable(),
    initialTarget: z
      .string()
      .regex(/^(?:0|[1-9]\d*)\.\d{2}$/)
      .nullable(),
    currentTarget: z
      .string()
      .regex(/^(?:0|[1-9]\d*)\.\d{2}$/)
      .nullable(),
    allocationRevision: portfolioRevisionSchema,
    streamRevision: portfolioRevisionSchema,
    financialCommandRevision: portfolioRevisionSchema,
    portfolioVersion: portfolioRevisionSchema.min(1),
    status: capitalPhaseSchema,
    planningOnly: z.literal(true),
    screeningReady: z.literal(false),
  })
  .strict();
const meta = z.object({ nextCursor: portfolioCursorSchema.nullable() }).strict();
export const portfolioResponseSchema = z.object({ data: portfolioDtoSchema }).strict();
export const portfolioListResponseSchema = z
  .object({ data: z.array(portfolioDtoSchema).max(100), meta })
  .strict();
export const allocationResponseSchema = z.object({ data: allocationDtoSchema }).strict();
export const allocationListResponseSchema = z
  .object({ data: z.array(allocationDtoSchema).max(100), meta })
  .strict();
export const portfolioApiErrorCodeSchema = z.enum([
  'UNAUTHORIZED',
  'NOT_FOUND',
  'VERSION_CONFLICT',
  'IDEMPOTENCY_CONFLICT',
  'ALREADY_EXISTS',
  'ALREADY_INITIALIZED',
  'STOCK_REFERENCE_UNAVAILABLE',
  'PORTFOLIO_STORAGE_UNAVAILABLE',
  'COMMAND_OUTCOME_UNCERTAIN',
  'PORTFOLIO_NOT_ACTIVE',
  'REVISION_CAPACITY',
  'VALIDATION_ERROR',
  'CSRF_INVALID',
  'RATE_LIMITED',
  'AUTH_UNAVAILABLE',
]);
export const portfolioApiErrorSchema = z
  .object({
    error: z
      .object({
        code: portfolioApiErrorCodeSchema,
        message: z.string().max(300),
        requestId: z.string().max(100),
        details: z
          .object({
            portfolioVersion: portfolioRevisionSchema.min(1),
            streamRevision: portfolioRevisionSchema.optional(),
            financialCommandRevision: portfolioRevisionSchema.optional(),
          })
          .strict()
          .optional(),
      })
      .strict(),
  })
  .strict();
export type PortfolioDto = z.infer<typeof portfolioDtoSchema>;
export type AllocationDto = z.infer<typeof allocationDtoSchema>;
export type AllocationInitializeRequest = z.infer<typeof allocationInitializeRequestSchema>;
export type PortfolioListQuery = z.infer<typeof portfolioListQuerySchema>;
