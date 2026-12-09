import { expect, it } from 'vitest';
import { closePosition } from './index.js';
import { successorClosureFixture } from '../../../contracts/tests/declared-successor-closure-fixtures.js';
it('closes exactly at the target, retains origin and never calculates or applies capital', () => {
  const x = successorClosureFixture(),
    before = JSON.stringify(x),
    r = closePosition(x);
  expect(r.position).toMatchObject({
    sequenceNo: 2,
    policyVersion: 'declared-successor-closure-v1',
    status: 'CLOSED',
    openQuantity: '0',
    purchasedQuantity: '2',
    positionRevision: 2,
    targetRevision: 1,
    purchaseNotional: { exactDecimal: '180.2' },
    averagePurchasePrice: { exactDecimal: '90.1' },
    targetPrice: { exactDecimal: '95.506' },
    origin: x.purchases.origin,
    accounting: { capitalApplied: false, netGainAvailability: 'NOT_CALCULATED', executionCount: 2 },
    assurance: {
      evidenceKind: 'USER_DECLARED',
      brokerVerification: 'UNVERIFIED',
      screeningReady: false,
      actionable: false,
    },
  });
  expect(closePosition(x)).toEqual(r);
  expect(JSON.stringify(x)).toBe(before);
  expect(Object.isFrozen(r.position)).toBe(true);
});
it.each([
  ['95.505999', 'SALE_BELOW_TARGET'],
  ['95.506', null],
  ['95.506001', null],
])('uses exact terminating target boundary %s', (price, error) => {
  const x = successorClosureFixture();
  x.command.request.execution.executionPrice = price!;
  if (error) expect(() => closePosition(x)).toThrow(error);
  else expect(closePosition(x).position.status).toBe('CLOSED');
});
it.each([
  ['102.643333333', 'SALE_BELOW_TARGET'],
  ['102.643333334', null],
])('does not round a recurring target at %s', (price, error) => {
  const x = successorClosureFixture(true);
  x.command.request.execution.executionPrice = price!;
  if (error) expect(() => closePosition(x)).toThrow(error);
  else
    expect(closePosition(x).position.targetPrice).toEqual({
      value: { numerator: '30793', denominator: '300' },
      exactDecimal: null,
    });
});
it.each([
  ['1', 'PARTIAL_SALE_NOT_SUPPORTED'],
  ['3', 'SALE_QUANTITY_MISMATCH'],
])('rejects quantity %s', (quantity, error) => {
  const x = successorClosureFixture();
  x.command.request.execution.quantity = quantity!;
  expect(() => closePosition(x)).toThrow(error);
});
it.each(['positionRevision', 'targetRevision', 'financialCommandRevision'] as const)(
  'rejects stale %s',
  (field) => {
    const x = successorClosureFixture();
    x.command.request.expectedRevisions[field]++;
    expect(() => closePosition(x)).toThrow('VERSION_CONFLICT');
  },
);
it.each(['2026-01-07T10:00:00+05:30', '2026-01-07T04:30:00Z', '2026-01-06T10:00:00+05:30'])(
  'rejects ambiguous or earlier execution %s',
  (at) => {
    const x = successorClosureFixture();
    x.command.request.execution.executedAt = at;
    expect(() => closePosition(x)).toThrow('EXECUTION_ORDER_UNKNOWN');
  },
);
it('rejects future execution, backwards recording and unknown units', () => {
  const x = successorClosureFixture();
  x.command.request.execution.executedAt = '2099-01-10T10:00:00+05:30';
  expect(() => closePosition(x)).toThrow('FUTURE_EXECUTION');
  x.command.request.execution.executedAt = '2026-01-10T10:00:00+05:30';
  x.command.recordedAt = '2026-01-11T00:00:00Z';
  expect(() => closePosition(x)).toThrow('RECORDED_TIME_OUT_OF_ORDER');
  x.command.recordedAt = '2026-01-15T00:00:00Z';
  x.command.request.execution.unitDeclaration.compatibility = 'UNKNOWN';
  expect(() => closePosition(x)).toThrow('UNIT_COMPATIBILITY_UNKNOWN');
});
it('rejects duplicate execution, identity substitution and missing origin proof', () => {
  const x = successorClosureFixture();
  x.command.request.execution.executionRecordId =
    x.purchases.commands[0]!.request.execution.executionRecordId;
  expect(() => closePosition(x)).toThrow('DUPLICATE_EXECUTION');
  x.command.request.execution.executionRecordId = '00000000-0000-4000-8000-000000000099';
  x.command.request.stockId = '000000000000000000000099';
  expect(() => closePosition(x)).toThrow('IDENTITY_MISMATCH');
  expect(() => closePosition({ ...x, purchases: { ...x.purchases, origin: undefined } })).toThrow();
});
it('distinguishes finalized zero charges from incomplete initial declarations', () => {
  const x = successorClosureFixture();
  x.purchases.commands[0]!.request.execution.charges = {
    completeness: 'FINAL',
    amount: '0',
    evidenceReference: 'Artificial actual zero',
  };
  expect(closePosition(x).position.accounting).toMatchObject({
    phase: 'READY_TO_FINALIZE',
    finalChargeCount: 2,
    netGainAvailability: 'NOT_CALCULATED',
    capitalApplied: false,
  });
  x.command.request.execution.charges = {
    completeness: 'INCOMPLETE',
    amount: '0',
    evidenceReference: null,
  };
  expect(closePosition(x).position.accounting).toMatchObject({
    phase: 'CLOSED_AWAITING_CHARGES',
    incompleteChargeCount: 1,
    netGainAvailability: 'NOT_CALCULATED',
  });
});
