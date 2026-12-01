import { expect, it } from 'vitest';
import { replay } from '@darvas/strategy-core';
import {
  replayInputSchema,
  replayEventSchema,
  replayManifestSchema,
  replayResultSchema,
  REPLAY_LIMITS,
} from './replay.js';
import { goldenReplay, replayFixture } from '../../strategy-core/tests/replay-fixtures.js';

it('round-trips immutable synthetic inputs/results as browser-safe JSON', () => {
  const input = goldenReplay(),
    result = replay.runReplay(input);
  expect(replayInputSchema.parse(JSON.parse(JSON.stringify(input)))).toEqual(input);
  expect(replayResultSchema.parse(JSON.parse(JSON.stringify(result)))).toEqual(result);
});
it.each([
  'runId',
  'mode',
  'policyVersion',
  'identity',
  'triggerIdentity',
  'basis',
  'fromSession',
  'toSession',
  'policyVersions',
])('requires manifest field %s', (field) => {
  const manifest: Record<string, unknown> = replayFixture().manifest;
  delete manifest[field];
  expect(replayManifestSchema.safeParse(manifest).success).toBe(false);
});
it.each(['id', 'ordinal', 'eventAt', 'prerequisites', 'type'])(
  'requires explicit event envelope %s',
  (field) => {
    const event: Record<string, unknown> = goldenReplay().events[0]!;
    delete event[field];
    expect(replayEventSchema.safeParse(event).success).toBe(false);
  },
);
it.each(['executedAt', 'verified', 'evidenceId', 'quantity', 'price', 'sessionOpenedAt'])(
  'never invents missing execution field %s',
  (field) => {
    const event = goldenReplay().events.find(
      (e) => e.type === 'POSITION_COMMAND' && e.command.type === 'CONFIRM_PURCHASE',
    )!;
    if (event.type !== 'POSITION_COMMAND' || event.command.type === 'OBSERVE_TARGET')
      throw new Error('Fixture');
    delete (event.command.execution as Record<string, unknown>)[field];
    expect(replayEventSchema.safeParse(event).success).toBe(false);
    expect(() => replay.runReplay({ ...replayFixture(), events: [event] })).toThrow();
  },
);
it.each(['pointInTimeVerified', 'actionable', 'productionScreeningEnabled'])(
  'rejects true production-result flag %s',
  (field) => {
    const output = replay.runReplay(replayFixture());
    expect(replayResultSchema.safeParse({ ...output, [field]: true }).success).toBe(false);
  },
);
it.each(['REAL_TRADING', 'POINT_IN_TIME', 'PRODUCTION_READY'])(
  'rejects unsupported mode %s',
  (mode) => {
    expect(replayManifestSchema.safeParse({ ...replayFixture().manifest, mode }).success).toBe(
      false,
    );
  },
);
it.each(['cashBalance', 'allowSyntheticAuthority', 'executeOrders', 'persist', 'live'])(
  'rejects runtime control %s',
  (field) => {
    expect(replayInputSchema.safeParse({ ...replayFixture(), [field]: true }).success).toBe(false);
  },
);
it('rejects unknown policy versions without weakening existing engine contracts', () => {
  const input = replayFixture();
  expect(
    replayManifestSchema.safeParse({
      ...input.manifest,
      policyVersions: { ...input.manifest.policyVersions, capital: 'unapproved' },
    }).success,
  ).toBe(false);
});
it('bounds envelope admission and prerequisite lists', () => {
  const input = goldenReplay();
  expect(
    replayInputSchema.safeParse({
      ...input,
      events: Array(REPLAY_LIMITS.events + 1).fill(input.events[0]),
    }).success,
  ).toBe(false);
  expect(
    replayEventSchema.safeParse({
      ...input.events[0],
      prerequisites: Array(33).fill(input.events[0]!.id),
    }).success,
  ).toBe(false);
});
it('does not equate consumed inputs with complete accounting or independently trusted evidence', () => {
  const input = goldenReplay(),
    index = input.events.findIndex(
      (e) => e.type === 'POSITION_COMMAND' && e.command.type === 'CONFIRM_FULL_SALE',
    );
  input.events = input.events.slice(0, index + 1);
  expect(replayResultSchema.parse(replay.runReplay(input))).toMatchObject({
    completion: 'COMPLETED',
    accountingCompletion: 'PENDING',
    pointInTimeVerified: false,
  });
});
it('rejects a stopped result that loses its failed-event index or processed trace', () => {
  const input = goldenReplay();
  input.events[3]!.ordinal = 0;
  const output = replay.runReplay(input);
  expect(replayResultSchema.safeParse({ ...output, stoppedIndex: null }).success).toBe(false);
  expect(replayResultSchema.safeParse({ ...output, steps: [] }).success).toBe(false);
});
