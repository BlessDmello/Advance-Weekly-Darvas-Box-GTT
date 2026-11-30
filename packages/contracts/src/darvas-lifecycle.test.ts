import { expect, it } from 'vitest';
import { darvas } from '@darvas/strategy-core';
import {
  triggerIdentitySchema,
  triggerEligibilitySchema,
  triggerObservationEvidenceSchema,
  createTriggerInputSchema,
  reduceTriggerInputSchema,
  triggerTransitionSchema,
  breakoutObservationSchema,
} from './darvas-lifecycle.js';
import {
  triggerCreation,
  triggerCommand,
  triggerEvidence,
  triggerGate,
  syntheticTriggerIdentity,
} from '../../strategy-core/tests/trigger-fixtures.js';

it('roundtrips lifecycle evidence through browser-safe JSON without BigInt', () => {
  const created = darvas.createTriggerState(triggerCreation());
  const result = darvas.reduceTriggerState({
    identity: syntheticTriggerIdentity,
    state: created.state,
    command: triggerCommand(),
  });
  expect(triggerTransitionSchema.parse(JSON.parse(JSON.stringify(result)))).toEqual(result);
});
it.each(['ownerId', 'portfolioId', 'stateId', 'stockId', 'policyVersion'])(
  'requires explicit identity field %s',
  (field) => {
    const input: Record<string, unknown> = { ...syntheticTriggerIdentity };
    delete input[field];
    expect(triggerIdentitySchema.safeParse(input).success).toBe(false);
  },
);
it.each(['ownerId', 'portfolioId', 'stateId', 'stockId'])('rejects noncanonical %s', (field) => {
  expect(
    triggerIdentitySchema.safeParse({ ...syntheticTriggerIdentity, [field]: 'browser-role-admin' })
      .success,
  ).toBe(false);
});
it.each(['UNKNOWN', 'BUY', 'SELL'])('rejects unsupported lifecycle policy %s', (policyVersion) => {
  expect(
    triggerIdentitySchema.safeParse({ ...syntheticTriggerIdentity, policyVersion }).success,
  ).toBe(false);
});
it('does not add a default trusted gate or default observation verification', () => {
  expect(triggerEligibilitySchema.safeParse({ result: null }).success).toBe(false);
  expect(triggerObservationEvidenceSchema.safeParse({ observationId: 'id' }).success).toBe(false);
});
it.each(['firstTouchAt', 'completedAt', 'availableAt'])(
  'rejects ambiguous timestamp %s',
  (field) => {
    expect(
      triggerObservationEvidenceSchema.safeParse({
        ...triggerEvidence(),
        [field]: '23-Nov-2026 15:30',
      }).success,
    ).toBe(false);
  },
);
it('does not allow a client role or position flag to bypass the gate', () => {
  const state = darvas.createTriggerState(triggerCreation()).state;
  expect(
    reduceTriggerInputSchema.safeParse({
      identity: syntheticTriggerIdentity,
      state,
      command: { ...triggerCommand(), hasOpenPosition: true },
    }).success,
  ).toBe(false);
  expect(
    triggerIdentitySchema.safeParse({ ...syntheticTriggerIdentity, role: 'ADMIN' }).success,
  ).toBe(false);
});
it('requires explicit prior state and historical reference on creation', () => {
  const input: Record<string, unknown> = triggerCreation();
  delete input.previous;
  expect(createTriggerInputSchema.safeParse(input).success).toBe(false);
  delete input.reference;
  expect(createTriggerInputSchema.safeParse(input).success).toBe(false);
});
it('rejects unknown calculation policies in the supplied eligibility result', () => {
  const gate = triggerGate();
  const altered = JSON.parse(JSON.stringify(gate));
  altered.result.policyVersions.eligibility = 'unapproved-policy';
  expect(triggerEligibilitySchema.safeParse(altered).success).toBe(false);
});
it('rejects acceptance without reference-transition evidence', () => {
  const result = darvas.reduceTriggerState({
    identity: syntheticTriggerIdentity,
    state: darvas.createTriggerState(triggerCreation()).state,
    command: triggerCommand(),
  });
  expect(triggerTransitionSchema.safeParse({ ...result, referenceTransition: null }).success).toBe(
    false,
  );
});
it('rejects a changed reference-event binding', () => {
  const result = darvas.reduceTriggerState({
    identity: syntheticTriggerIdentity,
    state: darvas.createTriggerState(triggerCreation()).state,
    command: triggerCommand(),
  });
  expect(
    triggerTransitionSchema.safeParse({
      ...result,
      referenceTransition: { ...result.referenceTransition, eventId: 'wrong' },
    }).success,
  ).toBe(false);
});
it('rejects a false acceptance outcome without an accepted event', () => {
  const result = darvas.createTriggerState(triggerCreation());
  expect(triggerTransitionSchema.safeParse({ ...result, outcome: 'ACCEPTED' }).success).toBe(false);
});
it('rejects an unavailable observation that nevertheless claims a touch', () => {
  expect(
    breakoutObservationSchema.safeParse({
      availability: 'UNAVAILABLE',
      sessionDate: '2026-11-23',
      high: '110',
      touched: true,
      firstTouchSession: '2026-11-23',
      reasons: ['OBSERVATION_UNVERIFIED'],
      actionable: false,
    }).success,
  ).toBe(false);
});
it('rejects actionable output flags', () => {
  expect(
    triggerTransitionSchema.safeParse({
      ...darvas.createTriggerState(triggerCreation()),
      actionable: true,
    }).success,
  ).toBe(false);
});
