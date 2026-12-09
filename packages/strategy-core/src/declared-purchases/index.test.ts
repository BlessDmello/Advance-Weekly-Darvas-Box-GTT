import { expect, it } from 'vitest';
import { foldPurchases } from './index.js';
import { declaredFixture, uuid } from '../../../contracts/tests/declared-fixtures.js';
function two() {
  const f = declaredFixture(),
    r = structuredClone(f.commands[0]!.request);
  r.positionId = f.identity.positionId;
  r.execution.executionRecordId = uuid(4);
  r.execution.executedAt = '2026-01-06T10:00:00+05:30';
  r.execution.quantity = '1';
  r.execution.executionPrice = '101.00';
  r.expectedRevisions = {
    portfolioVersion: 1,
    streamRevision: 2,
    financialCommandRevision: 1,
    allocationRevision: 2,
    positionRevision: 1,
    targetRevision: 1,
  };
  f.commands.push({
    eventId: uuid(5),
    tradeId: '7'.repeat(24),
    request: r,
    recordedAt: '2026-01-07T00:00:00.000Z',
    financialCommandRevision: 2,
  });
  return f;
}
it('folds initial purchase using exact shared arithmetic and no authority claims', () => {
  const p = foldPurchases(declaredFixture()).position!;
  expect(p.openQuantity).toBe('2');
  expect(p.purchaseNotional).toEqual({
    value: { numerator: '200', denominator: '1' },
    exactDecimal: '200',
  });
  expect(p.targetPrice.exactDecimal).toBe('106');
  expect(p.assurance).toMatchObject({
    evidenceKind: 'USER_DECLARED',
    brokerVerification: 'UNVERIFIED',
    strategyCompliance: 'UNASSESSED',
    actionable: false,
    screeningReady: false,
  });
  expect(p.activeTargetTouchId).toBe(null);
});
it('replays a complete additional purchase with independently specified recurring average and target', () => {
  const f = two(),
    p = foldPurchases(f).position!;
  expect(p.openQuantity).toBe('3');
  expect(p.purchaseNotional.exactDecimal).toBe('301');
  expect(p.averagePurchasePrice).toEqual({
    value: { numerator: '301', denominator: '3' },
    exactDecimal: null,
  });
  expect(p.targetPrice).toEqual({
    value: { numerator: '15953', denominator: '150' },
    exactDecimal: null,
  });
  expect(p.positionRevision).toBe(2);
  expect(p.targetRevision).toBe(2);
});
it.each(['INCOMPLETE', 'FINAL'] as const)(
  'does not include %s charges in price average/target',
  (completeness) => {
    const f = declaredFixture();
    f.commands[0]!.request.execution.charges = {
      completeness,
      amount: '50',
      evidenceReference: 'Artificial charge declaration',
    };
    expect(foldPurchases(f).position!.targetPrice.exactDecimal).toBe('106');
  },
);
it.each(['same', 'earlier'])('rejects %s execution ordering', (mode) => {
  const f = two();
  f.commands[1]!.request.execution.executedAt =
    mode === 'same' ? f.commands[0]!.request.execution.executedAt : '2026-01-04T10:00:00+05:30';
  expect(() => foldPurchases(f)).toThrow('EXECUTION_ORDER_UNKNOWN');
});
it('rejects future executions', () => {
  const f = declaredFixture();
  f.commands[0]!.recordedAt = '2026-01-04T00:00:00.000Z';
  expect(() => foldPurchases(f)).toThrow('FUTURE_EXECUTION');
});
it('rejects unknown units without assuming independent verification', () => {
  const f = declaredFixture();
  f.basis.compatibility = 'UNKNOWN';
  expect(() => foldPurchases(f)).toThrow('UNIT_COMPATIBILITY_UNKNOWN');
});
it('rejects arbitrary trigger linkage', () => {
  const f = declaredFixture();
  f.commands[0]!.request.triggerEventId = 'untrusted';
  expect(() => foldPurchases(f)).toThrow('TRIGGER_LINK_UNAVAILABLE');
});
it.each(['event', 'trade', 'execution'])('rejects duplicate %s identity', (field) => {
  const f = two();
  if (field === 'event') f.commands[1]!.eventId = f.commands[0]!.eventId;
  if (field === 'trade') f.commands[1]!.tradeId = f.commands[0]!.tradeId;
  if (field === 'execution')
    f.commands[1]!.request.execution.executionRecordId =
      f.commands[0]!.request.execution.executionRecordId;
  expect(() => foldPurchases(f)).toThrow('DUPLICATE_EXECUTION');
});
it('rejects discontinuous position and financial revisions', () => {
  const f = two();
  f.commands[1]!.request.expectedRevisions.positionRevision = 4;
  expect(() => foldPurchases(f)).toThrow('VERSION_CONFLICT');
});
it('rejects cross-stock commands', () => {
  const f = declaredFixture();
  f.commands[0]!.request.stockId = '9'.repeat(24);
  expect(() => foldPurchases(f)).toThrow('IDENTITY_MISMATCH');
});
it('is deterministic, immutable and leaves caller input untouched', () => {
  const f = two(),
    before = structuredClone(f),
    a = foldPurchases(f);
  expect(foldPurchases(f)).toEqual(a);
  expect(f).toEqual(before);
  expect(Object.isFrozen(a.position)).toBe(true);
});
