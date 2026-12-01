import { z } from 'zod';
import { marketTimestampSchema, sessionDateSchema, priceTextSchema } from './market-data.js';
import { dmaInputSchema, dmaResultSchema, DMA_POLICY_VERSION } from './indicators.js';
import { carObservationSchema, carResultSchema, CAR_POLICY_VERSION } from './car.js';
import {
  indicatorLineageSchema,
  eligibilityResultSchema,
  ELIGIBILITY_POLICY_VERSION,
} from './eligibility.js';
import {
  darvasContextSchema,
  darvasAcceptedReferenceSchema,
  DARVAS_WEEKLY_POLICY_VERSION,
} from './darvas.js';
import {
  triggerStateSchema,
  triggerIdentitySchema,
  triggerObservationEvidenceSchema,
  triggerEligibilitySchema,
  DARVAS_LIFECYCLE_POLICY_VERSION,
} from './darvas-lifecycle.js';
import {
  positionStateSchema,
  positionCommandSchema,
  createPositionInputSchema,
  positionBasisSchema,
  POSITION_POLICY_VERSION,
} from './positions.js';
import {
  capitalIdentitySchema,
  capitalStateSchema,
  capitalCommandSchema,
  CAPITAL_POLICY_VERSION,
} from './capital-allocation.js';

export const REPLAY_POLICY_VERSION = 'synthetic-revised-history-replay-v1' as const;
export const REPLAY_LIMITS = Object.freeze({
  events: 128,
  weeks: 32,
  inputCharacters: 4_194_304,
  resultCharacters: 16_777_216,
});
const label = z.string().trim().min(1).max(120);
export const replayManifestSchema = z
  .object({
    runId: z.uuid(),
    mode: z.literal('SYNTHETIC_REVISED_HISTORY'),
    policyVersion: z.literal(REPLAY_POLICY_VERSION),
    identity: capitalIdentitySchema,
    triggerIdentity: triggerIdentitySchema,
    basis: positionBasisSchema,
    fromSession: sessionDateSchema,
    toSession: sessionDateSchema,
    policyVersions: z
      .object({
        dma: z.literal(DMA_POLICY_VERSION),
        car: z.literal(CAR_POLICY_VERSION),
        eligibility: z.literal(ELIGIBILITY_POLICY_VERSION),
        weekly: z.literal(DARVAS_WEEKLY_POLICY_VERSION),
        trigger: z.literal(DARVAS_LIFECYCLE_POLICY_VERSION),
        position: z.literal(POSITION_POLICY_VERSION),
        capital: z.literal(CAPITAL_POLICY_VERSION),
      })
      .strict(),
  })
  .strict();
export const replayMarketSchema = z
  .object({
    context: darvasContextSchema,
    calendar: dmaInputSchema.shape.calendar,
    observations: z.array(carObservationSchema).max(20_000),
    raw: z
      .object({
        context: indicatorLineageSchema,
        observations: z
          .array(z.object({ sessionDate: sessionDateSchema, high: priceTextSchema }).strict())
          .max(20_000),
      })
      .strict(),
    unitBinding: z
      .object({
        evidenceId: label,
        verified: z.boolean(),
        corporateActionVersion: label,
        quoteUnitVersion: label,
      })
      .strict(),
  })
  .strict();
export const replayStateSchema = z
  .object({
    reference: darvasAcceptedReferenceSchema,
    trigger: triggerStateSchema.nullable(),
    position: positionStateSchema,
    capital: capitalStateSchema,
    closedSequences: z.array(positionStateSchema).max(REPLAY_LIMITS.events),
  })
  .strict();
const envelope = {
  id: z.uuid(),
  ordinal: z.number().int().nonnegative().max(1_000_000),
  eventAt: marketTimestampSchema,
  prerequisites: z.array(z.uuid()).max(32),
};
export const replayEventSchema = z.discriminatedUnion('type', [
  z
    .object({
      ...envelope,
      type: z.literal('WEEK_CANDIDATE'),
      evaluationSession: sessionDateSchema,
      candidateKnownAt: marketTimestampSchema,
    })
    .strict(),
  z
    .object({
      ...envelope,
      type: z.literal('TRIGGER_OBSERVATION'),
      evaluationSession: sessionDateSchema,
      evidence: triggerObservationEvidenceSchema,
      gate: triggerEligibilitySchema,
      expire: z.boolean(),
    })
    .strict(),
  z
    .object({
      ...envelope,
      type: z.literal('POSITION_COMMAND'),
      command: positionCommandSchema,
      capitalSync: z
        .object({
          commandId: z.uuid(),
          expectedRevision: z.number().int().nonnegative().max(128),
          recordedAt: marketTimestampSchema,
        })
        .strict()
        .nullable(),
    })
    .strict(),
  z
    .object({ ...envelope, type: z.literal('CAPITAL_COMMAND'), command: capitalCommandSchema })
    .strict(),
  z
    .object({ ...envelope, type: z.literal('START_POSITION'), input: createPositionInputSchema })
    .strict(),
]);
export const replayInputSchema = z
  .object({
    manifest: replayManifestSchema,
    market: replayMarketSchema,
    initial: replayStateSchema,
    events: z.array(replayEventSchema).max(REPLAY_LIMITS.events),
  })
  .strict();
export const replayReasonSchema = z.enum([
  'INITIAL_STATE_INVALID',
  'IDENTITY_MISMATCH',
  'FROZEN_LINEAGE_CONFLICT',
  'CALENDAR_UNVERIFIED',
  'CALENDAR_INCOMPLETE',
  'UNIT_COMPATIBILITY_UNVERIFIED',
  'REFERENCE_HISTORY_UNKNOWN',
  'EVENT_ID_CONFLICT',
  'EVENT_ORDER_INVALID',
  'PREREQUISITE_MISSING',
  'EVENT_TIME_CONFLICT',
  'EVENT_OUTSIDE_INTERVAL',
  'WEEK_LIMIT',
  'MISSING_MARKET_OBSERVATION',
  'EVIDENCE_CONFLICT',
  'CANDIDATE_UNAVAILABLE',
  'TRIGGER_UNAVAILABLE',
  'ELIGIBILITY_CALCULATION_CONFLICT',
  'POSITION_REJECTED',
  'CAPITAL_REJECTED',
  'COMPOSITE_CONFLICT',
  'NEW_SEQUENCE_BLOCKED',
  'CAPACITY_EXCEEDED',
  'UNSUPPORTED_COMMAND',
]);
export const replayCalculationSchema = z
  .object({ dma: dmaResultSchema, car: carResultSchema, eligibility: eligibilityResultSchema })
  .strict();
export const replayStepSchema = z
  .object({
    eventId: z.uuid(),
    ordinal: z.number().int().nonnegative(),
    status: z.enum(['APPLIED', 'DUPLICATE']),
    triggerOutcome: z.string().max(80).nullable(),
    positionStatus: z.string().max(80).nullable(),
    capitalStatus: z.string().max(80).nullable(),
    proposedEvents: z
      .object({
        trigger: z.array(z.string().max(800)).max(2),
        position: z.array(z.string().max(800)).max(1),
        capital: z.array(z.string().max(800)).max(1),
      })
      .strict(),
    positionRevision: z.number().int().nonnegative().max(256),
    capitalRevision: z.number().int().nonnegative().max(128),
    reasons: z.array(z.string().max(120)).max(128),
    calculations: replayCalculationSchema.nullable(),
  })
  .strict();
export const replayResultSchema = z
  .object({
    policyVersion: z.literal(REPLAY_POLICY_VERSION),
    mode: z.literal('SYNTHETIC_REVISED_HISTORY'),
    runId: z.uuid(),
    pointInTimeVerified: z.literal(false),
    actionable: z.literal(false),
    productionScreeningEnabled: z.literal(false),
    manifest: replayManifestSchema,
    dataLineage: z
      .object({
        adjusted: indicatorLineageSchema,
        raw: indicatorLineageSchema,
        unitBinding: replayMarketSchema.shape.unitBinding,
      })
      .strict(),
    completion: z.enum(['COMPLETED', 'STOPPED']),
    evidenceAvailability: z.enum(['AVAILABLE', 'UNAVAILABLE']),
    accountingCompletion: z.enum(['NOT_DUE', 'PENDING', 'COMPLETE']),
    lastConsistentState: replayStateSchema.nullable(),
    steps: z.array(replayStepSchema).max(REPLAY_LIMITS.events),
    processedEvents: z.array(replayEventSchema).max(REPLAY_LIMITS.events),
    unprocessedEvents: z.array(replayEventSchema).max(REPLAY_LIMITS.events),
    stoppedIndex: z.number().int().nonnegative().max(REPLAY_LIMITS.events).nullable(),
    reason: replayReasonSchema.nullable(),
    underlyingReasons: z.array(z.string().max(120)).max(80),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (
      (v.completion === 'STOPPED') !== (v.reason !== null) ||
      (v.completion === 'STOPPED') !== (v.stoppedIndex !== null) ||
      (v.completion === 'COMPLETED' && v.unprocessedEvents.length > 0) ||
      v.processedEvents.length !== v.steps.length ||
      (v.completion === 'STOPPED' && v.stoppedIndex !== v.processedEvents.length)
    )
      ctx.addIssue({ code: 'custom', message: 'Replay consumption and diagnostics disagree.' });
  });
export type ReplayInput = z.infer<typeof replayInputSchema>;
export type ReplayManifest = z.infer<typeof replayManifestSchema>;
export type ReplayMarket = z.infer<typeof replayMarketSchema>;
export type ReplayState = z.infer<typeof replayStateSchema>;
export type ReplayEvent = z.infer<typeof replayEventSchema>;
export type ReplayStep = z.infer<typeof replayStepSchema>;
export type ReplayReason = z.infer<typeof replayReasonSchema>;
export type ReplayResult = z.infer<typeof replayResultSchema>;
