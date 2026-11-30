import { z } from 'zod';
import {
  darvasAcceptedReferenceSchema,
  darvasCandidateResultSchema,
  darvasMarketInputSchema,
  darvasContextSchema,
  darvasReasonSchema,
} from './darvas.js';
import { eligibilityResultSchema, eligibilityReasonSchema } from './eligibility.js';
import { priceTextSchema, sessionDateSchema } from './market-data.js';

export const DARVAS_LIFECYCLE_POLICY_VERSION = 'darvas-first-touch-exact-v1' as const;
export const DARVAS_EVENT_LIMIT = 256;
const objectId = z.string().regex(/^[a-f0-9]{24}$/);
const timestamp = z.iso.datetime();
const evidenceId = z.string().min(1).max(200);
export const triggerIdentitySchema = z
  .object({
    ownerId: objectId,
    portfolioId: objectId,
    stateId: objectId,
    stockId: objectId,
    policyVersion: z.literal(DARVAS_LIFECYCLE_POLICY_VERSION),
  })
  .strict();
export const triggerReasonSchema = z.enum([
  ...darvasReasonSchema.options,
  'IDENTITY_MISMATCH',
  'CANDIDATE_CONFLICT',
  'PRIOR_WEEK_NOT_TERMINAL',
  'DECISION_ORDER_INVALID',
  'CANDIDATE_TIMING_UNVERIFIED',
  'OBSERVATION_UNVERIFIED',
  'OBSERVATION_CONFLICT',
  'OBSERVATION_OUT_OF_ORDER',
  'PRIOR_TOUCH_UNPROCESSED',
  'ELIGIBILITY_MISSING',
  'ELIGIBILITY_UNTRUSTED',
  'ELIGIBILITY_NOT_ELIGIBLE',
  'ELIGIBILITY_LINEAGE_MISMATCH',
  'ELIGIBILITY_SESSION_MISMATCH',
  'ELIGIBILITY_EXPIRED',
  'CAUSALITY_UNESTABLISHED',
  'WEEK_STILL_ACTIVE',
  'EVENT_CAPACITY_EXCEEDED',
]);
/** Server-bound assertion only: JSON shape is not proof of authority. No runtime adapter exists. */
export const triggerEligibilitySchema = z
  .object({
    result: eligibilityResultSchema.nullable(),
    authorityVerified: z.boolean(),
    authorityEvidenceId: evidenceId.nullable(),
    establishedAt: timestamp.nullable(),
    validUntil: timestamp.nullable(),
  })
  .strict();
export const triggerObservationEvidenceSchema = z
  .object({
    observationId: evidenceId,
    verified: z.boolean(),
    completedAt: timestamp,
    availableAt: timestamp,
    firstTouchAt: timestamp.nullable(),
    firstTouchVerified: z.boolean(),
    touchEvidenceId: evidenceId.nullable(),
  })
  .strict();
export const triggerPhaseSchema = z.enum([
  'WATCHING',
  'IGNORED',
  'ACCEPTED',
  'BLOCKED_BY_GATE',
  'EXPIRED',
]);
export const triggerEventKindSchema = z.enum([
  'CREATED',
  'WATCHING',
  'IGNORED',
  'TOUCHED',
  'ACCEPTED',
  'BLOCKED_BY_GATE',
  'EXPIRED',
]);
const reasons = z.array(triggerReasonSchema).max(64);
export const triggerEventSchema = z
  .object({
    id: z.string().max(800),
    candidateId: z.string().max(700),
    kind: triggerEventKindSchema,
    weekStart: sessionDateSchema,
    candidatePrice: priceTextSchema,
    context: darvasContextSchema,
    sessionDate: sessionDateSchema,
    observedAt: timestamp.nullable(),
    decidedAt: timestamp,
    candidateKnownAt: timestamp,
    observation: triggerObservationEvidenceSchema.nullable(),
    gate: triggerEligibilitySchema.nullable(),
    referenceBefore: darvasAcceptedReferenceSchema,
    referenceAfter: darvasAcceptedReferenceSchema,
    reasons,
    eligibilityReasons: z.array(eligibilityReasonSchema).max(40),
  })
  .strict();
export const triggerStateSchema = z
  .object({
    identity: triggerIdentitySchema,
    candidateId: z.string().max(700),
    candidate: darvasCandidateResultSchema,
    candidateKnownAt: timestamp,
    phase: triggerPhaseSchema,
    reference: darvasAcceptedReferenceSchema,
    events: z.array(triggerEventSchema).min(2).max(DARVAS_EVENT_LIMIT),
    observations: z
      .array(
        z
          .object({
            sessionDate: sessionDateSchema,
            high: priceTextSchema,
            evidence: triggerObservationEvidenceSchema,
          })
          .strict(),
      )
      .max(7),
    // Preserve the original assessment and its validation/timing evidence on terminal touch.
    gate: triggerEligibilitySchema.nullable(),
    reasons,
    eligibilityReasons: z.array(eligibilityReasonSchema).max(40),
    lastDecisionAt: timestamp,
  })
  .strict()
  .superRefine((state, ctx) => {
    if (
      state.phase === 'ACCEPTED' &&
      (state.reference.state !== 'KNOWN' ||
        state.reference.price !== state.candidate.candidatePrice ||
        !state.gate?.authorityVerified ||
        state.gate.result?.status !== 'ELIGIBLE' ||
        state.reasons.length)
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Accepted state requires a qualifying assessment and exact candidate reference.',
      });
    if (state.phase === 'BLOCKED_BY_GATE' && (!state.reasons.length || state.gate === null))
      ctx.addIssue({
        code: 'custom',
        message: 'Blocked state must retain its original gate failure.',
      });
  });
export const createTriggerInputSchema = z
  .object({
    identity: triggerIdentitySchema,
    candidate: darvasCandidateResultSchema,
    candidateKnownAt: timestamp,
    reference: darvasAcceptedReferenceSchema,
    decisionAt: timestamp,
    previous: triggerStateSchema.nullable(),
  })
  .strict();
export const breakoutObservationInputSchema = z
  .object({
    candidate: darvasCandidateResultSchema,
    market: darvasMarketInputSchema,
    evidence: triggerObservationEvidenceSchema,
    decisionAt: timestamp,
  })
  .strict();
export const breakoutObservationSchema = z
  .object({
    availability: z.enum(['AVAILABLE', 'UNAVAILABLE']),
    sessionDate: sessionDateSchema,
    high: priceTextSchema.nullable(),
    touched: z.boolean().nullable(),
    firstTouchSession: sessionDateSchema.nullable(),
    reasons,
    actionable: z.literal(false),
  })
  .strict()
  .refine(
    (result) =>
      result.availability === 'AVAILABLE'
        ? result.high !== null &&
          result.touched !== null &&
          result.reasons.length === 0 &&
          result.touched === (result.firstTouchSession !== null) &&
          (result.firstTouchSession === null || result.firstTouchSession <= result.sessionDate)
        : result.high === null &&
          result.touched === null &&
          result.firstTouchSession === null &&
          result.reasons.length > 0,
    'Observation availability and evidence disagree.',
  );
export const reduceTriggerInputSchema = z
  .object({
    identity: triggerIdentitySchema,
    state: triggerStateSchema,
    command: z.discriminatedUnion('type', [
      breakoutObservationInputSchema
        .extend({ type: z.literal('OBSERVE'), gate: triggerEligibilitySchema })
        .strict(),
      breakoutObservationInputSchema.extend({ type: z.literal('EXPIRE') }).strict(),
    ]),
  })
  .strict();
export const triggerTransitionSchema = z
  .object({
    state: triggerStateSchema.nullable(),
    outcome: z.enum([
      'CREATED',
      'WATCHING',
      'IGNORED',
      'ACCEPTED',
      'BLOCKED_BY_GATE',
      'EXPIRED',
      'DUPLICATE',
      'TERMINAL',
      'UNAVAILABLE',
    ]),
    proposedEvents: z.array(triggerEventSchema).max(2),
    reasons,
    eligibilityReasons: z.array(eligibilityReasonSchema).max(40),
    referenceTransition: z
      .object({
        eventId: z.string().max(800),
        before: darvasAcceptedReferenceSchema,
        after: darvasAcceptedReferenceSchema,
      })
      .strict()
      .nullable(),
    actionable: z.literal(false),
  })
  .strict()
  .superRefine((result, ctx) => {
    const accepted = result.proposedEvents.filter((event) => event.kind === 'ACCEPTED');
    if (
      (result.outcome === 'ACCEPTED') !== (accepted.length === 1) ||
      (result.outcome === 'ACCEPTED') !== (result.referenceTransition !== null) ||
      (result.outcome === 'ACCEPTED' &&
        (result.state?.phase !== 'ACCEPTED' || result.reasons.length)) ||
      (['DUPLICATE', 'TERMINAL', 'UNAVAILABLE', 'WATCHING'].includes(result.outcome) &&
        result.proposedEvents.length)
    )
      ctx.addIssue({ code: 'custom', message: 'Transition outcome and proposed events disagree.' });
    if (
      accepted.length === 1 &&
      (!result.referenceTransition ||
        result.referenceTransition.eventId !== accepted[0]!.id ||
        JSON.stringify(result.referenceTransition.after) !==
          JSON.stringify(result.state?.reference) ||
        JSON.stringify(result.referenceTransition.after) !==
          JSON.stringify(accepted[0]!.referenceAfter) ||
        JSON.stringify(result.referenceTransition.before) !==
          JSON.stringify(accepted[0]!.referenceBefore))
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Reference transition must bind the accepted event.',
      });
  });
export type TriggerIdentity = z.infer<typeof triggerIdentitySchema>;
export type TriggerReason = z.infer<typeof triggerReasonSchema>;
export type TriggerEligibility = z.infer<typeof triggerEligibilitySchema>;
export type TriggerObservationEvidence = z.infer<typeof triggerObservationEvidenceSchema>;
export type TriggerState = z.infer<typeof triggerStateSchema>;
export type TriggerEvent = z.infer<typeof triggerEventSchema>;
export type TriggerTransition = z.infer<typeof triggerTransitionSchema>;
export type BreakoutObservation = z.infer<typeof breakoutObservationSchema>;
