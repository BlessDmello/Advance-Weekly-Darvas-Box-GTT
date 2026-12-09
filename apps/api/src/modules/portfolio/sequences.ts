import { declaredSequenceResponseSchema } from '@darvas/contracts';
export function sequenceResponse(value: unknown) {
  return declaredSequenceResponseSchema.parse({ data: value });
}
