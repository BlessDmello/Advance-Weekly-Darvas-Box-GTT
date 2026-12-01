import { expect, it } from 'vitest';
import {
  positionCommandSchema,
  positionExecutionSchema,
  positionStateSchema,
  positionTransitionSchema,
  wholeShareQuantitySchema,
  createPositionInputSchema,
} from './positions.js';
import { positions } from '@darvas/strategy-core';
import {
  emptyPosition,
  purchaseCommand,
  purchasedPosition,
  observationCommand,
} from '../../strategy-core/tests/position-fixtures.js';

it('serializes exact position state as browser-safe JSON without BigInt', () => {
  const result = positions.reducePositionState({
    state: emptyPosition(),
    command: purchaseCommand(),
  });
  expect(positionTransitionSchema.parse(JSON.parse(JSON.stringify(result)))).toEqual(result);
});
it.each([1, 1.5, 0, -1, '0', '-1', '1.0', '01', '1e2', '1,000', ' 1', '1'.repeat(31)])(
  'rejects noncanonical quantity %s',
  (quantity) => {
    expect(wholeShareQuantitySchema.safeParse(quantity).success).toBe(false);
  },
);
it.each(['1', '9007199254740993', '9'.repeat(30)])(
  'accepts exact whole-share text %s',
  (quantity) => {
    expect(wholeShareQuantitySchema.parse(quantity)).toBe(quantity);
  },
);
it.each([
  'commandId',
  'identity',
  'basis',
  'expectedRevision',
  'manuallyConfirmed',
  'recordedAt',
  'execution',
  'policyVersion',
])('requires explicit command field %s', (field) => {
  const command: Record<string, unknown> = purchaseCommand();
  delete command[field];
  expect(positionCommandSchema.safeParse(command).success).toBe(false);
});
it.each([
  'quantity',
  'price',
  'executedAt',
  'verified',
  'evidenceId',
  'session',
  'sessionOpenedAt',
])('requires execution evidence %s', (field) => {
  const execution: Record<string, unknown> = purchaseCommand().execution;
  delete execution[field];
  expect(positionExecutionSchema.safeParse(execution).success).toBe(false);
});
it('rejects a floating-point execution price', () => {
  expect(
    positionExecutionSchema.safeParse({ ...purchaseCommand().execution, price: 100.01 }).success,
  ).toBe(false);
});
it('preserves exact execution price text including trailing zeros', () => {
  const command = purchaseCommand();
  command.execution.price = '100.0100';
  const parsed = positionCommandSchema.parse(command);
  expect(parsed.type === 'CONFIRM_PURCHASE' && parsed.execution.price).toBe('100.0100');
});
it.each([
  'fees',
  'cashBalance',
  'triggerState',
  'acceptedTriggerPrice',
  'automaticExecution',
  'role',
  'reinvestment',
])('rejects out-of-scope field %s', (field) => {
  expect(
    positionCommandSchema.safeParse({ ...purchaseCommand(), [field]: 'unapproved' }).success,
  ).toBe(false);
});
it.each(['ACCEPT_TRIGGER', 'PARTIAL_SALE', 'STOP_LOSS', 'REINVEST', 'CORPORATE_ACTION'])(
  'rejects unapproved command %s',
  (type) => {
    expect(positionCommandSchema.safeParse({ ...purchaseCommand(), type }).success).toBe(false);
  },
);
it('requires a recognized versioned policy', () => {
  expect(
    positionCommandSchema.safeParse({ ...purchaseCommand(), policyVersion: 'unreviewed' }).success,
  ).toBe(false);
});
it('does not initialize with a fabricated quantity or supplied trigger reference', () => {
  const state = emptyPosition();
  expect(
    createPositionInputSchema.safeParse({
      identity: state.identity,
      basis: state.basis,
      openQuantity: '1',
    }).success,
  ).toBe(false);
  expect(
    createPositionInputSchema.safeParse({
      identity: state.identity,
      basis: state.basis,
      reference: '100',
    }).success,
  ).toBe(false);
});
it('requires observed target revision instead of assuming current evidence', () => {
  const command: Record<string, unknown> = observationCommand();
  delete command.targetRevision;
  expect(positionCommandSchema.safeParse(command).success).toBe(false);
});
it('rejects negative or fractional position revisions', () => {
  expect(
    positionCommandSchema.safeParse({ ...purchaseCommand(), expectedRevision: -1 }).success,
  ).toBe(false);
  expect(
    positionCommandSchema.safeParse({ ...purchaseCommand(), expectedRevision: 0.5 }).success,
  ).toBe(false);
});
it('rejects ambiguous execution timestamp text', () => {
  expect(
    positionExecutionSchema.safeParse({
      ...purchaseCommand().execution,
      executedAt: '23-Nov-2026 09:30',
    }).success,
  ).toBe(false);
});
it('rejects nonreduced average-price evidence', () => {
  const state = purchasedPosition();
  expect(
    positionStateSchema.safeParse({
      ...state,
      averagePurchasePrice: { value: { numerator: '200', denominator: '2' }, exactDecimal: '100' },
    }).success,
  ).toBe(false);
});
it('rejects an applied result without a corresponding event', () => {
  const result = positions.reducePositionState({
    state: emptyPosition(),
    command: purchaseCommand(),
  });
  expect(positionTransitionSchema.safeParse({ ...result, proposedEvents: [] }).success).toBe(false);
});
it('rejects rejected results without reasons', () => {
  const result = positions.reducePositionState({
    state: emptyPosition(),
    command: purchaseCommand(),
  });
  expect(
    positionTransitionSchema.safeParse({
      ...result,
      status: 'REJECTED',
      proposedEvents: [],
      reasons: [],
    }).success,
  ).toBe(false);
});
it('rejects actionable output', () => {
  const result = positions.reducePositionState({
    state: emptyPosition(),
    command: purchaseCommand(),
  });
  expect(positionTransitionSchema.safeParse({ ...result, actionable: true }).success).toBe(false);
});
