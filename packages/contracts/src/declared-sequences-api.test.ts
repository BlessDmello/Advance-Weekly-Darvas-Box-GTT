import { expect, it } from 'vitest';
import {
  declaredSequenceResponseSchema,
  declaredSequenceApiErrorSchema,
} from './declared-sequences-api.js';
it('requires a data envelope and does not accept caller identity as a response', () => {
  expect(
    declaredSequenceResponseSchema.safeParse({ data: { ownerId: '1'.repeat(24) } }).success,
  ).toBe(false);
  expect(declaredSequenceResponseSchema.safeParse({ success: true }).success).toBe(false);
});
it.each([
  'OUTCOME_NOT_APPLIED',
  'SEQUENCE_ALREADY_ADVANCED',
  'VERSION_CONFLICT',
  'COMMAND_OUTCOME_UNCERTAIN',
])('declares sanitized %s failures', (code) => {
  expect(
    declaredSequenceApiErrorSchema.safeParse({
      error: { code, message: 'Synthetic bounded failure', requestId: 'synthetic' },
    }).success,
  ).toBe(true);
});

it('exposes an explicit union without adding mutation authority to either request', async () => {
  const { declaredSequenceCommandRequestSchema } = await import('./declared-sequences-api.js');
  const base = {
    confirmed: true,
    reason: 'Artificial explicit advancement',
    priorPositionId: '1'.repeat(24),
    priorOutcomeId: '2'.repeat(24),
    expectedAccountingRevision: 0,
    expectedRevisions: {
      portfolioVersion: 1,
      streamRevision: 1,
      financialCommandRevision: 1,
      allocationRevision: 1,
      positionRevision: 2,
      targetRevision: 1,
    },
  };
  expect(
    declaredSequenceCommandRequestSchema.parse({ ...base, expectedSequenceNo: 1 })
      .expectedSequenceNo,
  ).toBe(1);
  expect(
    declaredSequenceCommandRequestSchema.parse({ ...base, expectedSequenceNo: 2 })
      .expectedSequenceNo,
  ).toBe(2);
  expect(
    declaredSequenceCommandRequestSchema.safeParse({ ...base, expectedSequenceNo: 3 }).success,
  ).toBe(false);
  expect(
    declaredSequenceCommandRequestSchema.safeParse({
      ...base,
      expectedSequenceNo: 2,
      currentTargetPaise: '99999',
    }).success,
  ).toBe(false);
});
