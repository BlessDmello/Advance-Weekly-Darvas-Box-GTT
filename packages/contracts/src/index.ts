import { z } from 'zod';
export * from './auth.js';
export * from './invitations.js';
export * from './market-data.js';
export * from './imports.js';
export * from './import-parsing.js';
export * from './market-api.js';
export * from './market-generations.js';
export * from './import-execution.js';
export * from './market-references.js';
export * from './indicators.js';
export * from './car.js';
export * from './eligibility.js';
export * from './published-analysis.js';
export * from './market-governance.js';
export * from './trusted-readiness.js';
export * from './darvas.js';
export * from './darvas-lifecycle.js';
export * from './positions.js';
export * from './capital-allocation.js';
export * from './replay.js';

export const nonEmptyStringSchema = z.string().trim().min(1);
export const portSchema = z.coerce.number().int().min(1).max(65535);

export function createSuccessSchema<T extends z.ZodType>(dataSchema: T) {
  return z.object({ success: z.literal(true), data: dataSchema });
}

export const apiErrorCodeSchema = z.enum([
  'VALIDATION_ERROR',
  'NOT_FOUND',
  'INTERNAL_ERROR',
  'RATE_LIMITED',
]);

export const apiErrorSchema = z.object({
  success: z.literal(false),
  error: z.object({
    code: apiErrorCodeSchema,
    message: nonEmptyStringSchema,
    requestId: z.string().uuid(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});

export const healthResponseSchema = createSuccessSchema(
  z.object({ status: z.literal('ok'), service: z.literal('advanced-darvas-api') }),
);

export type ApiSuccess<T> = { success: true; data: T };
export type ApiError = z.infer<typeof apiErrorSchema>;
export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;
export type HealthResponse = z.infer<typeof healthResponseSchema>;
export * from './portfolio.js';
export * from './portfolio-api.js';
export * from './manual-recording.js';
export * from './declared-purchases.js';

export * from './trade-api.js';

export * from './declared-closures.js';

export * from './declared-accounting.js';
export * from './declared-accounting-api.js';
export * from './declared-capital.js';
export * from './declared-capital-api.js';

export * from './declared-sequences.js';
export * from './declared-sequences-api.js';

export * from './declared-successor-purchases.js';
export * from './declared-successor-closures.js';
export * from './declared-third-sequence-closures.js';

export * from './declared-successor-accounting.js';
export * from './declared-third-sequence-accounting.js';

export * from './declared-successor-capital.js';

export * from './declared-successor-sequences.js';

export * from './declared-third-sequence-purchases.js';
