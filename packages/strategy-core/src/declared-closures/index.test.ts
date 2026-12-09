import { expect, it } from 'vitest';
import { closePosition } from './index.js';
import { declaredClosureFixture, uuid } from '../../../contracts/tests/declared-fixtures.js';
it.each(['106.00', '106.0001', '110.00'])(
  'closes full quantity at exact/above-target %s without verified target evidence',
  (price) => {
    const f = declaredClosureFixture();
    f.command.request.execution.executionPrice = price;
    const p = closePosition(f).position;
    expect(p.status).toBe('CLOSED');
    expect(p.openQuantity).toBe('0');
    expect(p.purchasedQuantity).toBe('2');
    expect(p.positionRevision).toBe(2);
    expect(p.targetRevision).toBe(1);
    expect(p.targetPrice.exactDecimal).toBe('106');
    expect(p.activeTargetTouchId).toBe(null);
    expect(p.assurance).toMatchObject({
      evidenceKind: 'USER_DECLARED',
      brokerVerification: 'UNVERIFIED',
      strategyCompliance: 'UNASSESSED',
      screeningReady: false,
      actionable: false,
    });
  },
);
it.each(['105.999999999999999999', '105.99'])(
  'rejects below-target %s without rounding',
  (price) => {
    const f = declaredClosureFixture();
    f.command.request.execution.executionPrice = price;
    expect(() => closePosition(f)).toThrow('SALE_BELOW_TARGET');
  },
);
it.each(['1', '3'])('rejects non-full quantity %s', (quantity) => {
  const f = declaredClosureFixture();
  f.command.request.execution.quantity = quantity;
  expect(() => closePosition(f)).toThrow(
    quantity === '1' ? 'PARTIAL_SALE_NOT_SUPPORTED' : 'SALE_QUANTITY_MISMATCH',
  );
});
it.each(['same', 'earlier', 'future'])('rejects %s execution order', (mode) => {
  const f = declaredClosureFixture();
  f.command.request.execution.executedAt =
    mode === 'same'
      ? f.purchases.commands[0]!.request.execution.executedAt
      : mode === 'earlier'
        ? '2026-01-04T10:00:00+05:30'
        : '2026-01-08T10:00:00+05:30';
  expect(() => closePosition(f)).toThrow(
    mode === 'future' ? 'FUTURE_EXECUTION' : 'EXECUTION_ORDER_UNKNOWN',
  );
});
it('accepts ordered same-day explicit timestamps without fabricating a session or touch', () => {
  const f = declaredClosureFixture();
  f.command.request.execution.executedAt = '2026-01-05T10:01:00+05:30';
  expect(closePosition(f).position.status).toBe('CLOSED');
});
it('rejects an equal instant expressed in a different offset', () => {
  const f = declaredClosureFixture();
  f.command.request.execution.executedAt = '2026-01-05T04:30:00Z';
  expect(() => closePosition(f)).toThrow('EXECUTION_ORDER_UNKNOWN');
});
it('rejects unknown units', () => {
  const f = declaredClosureFixture();
  f.command.request.execution.unitDeclaration.compatibility = 'UNKNOWN';
  expect(() => closePosition(f)).toThrow('UNIT_COMPATIBILITY_UNKNOWN');
});
it.each(['positionRevision', 'targetRevision', 'financialCommandRevision'] as const)(
  'rejects stale %s',
  (field) => {
    const f = declaredClosureFixture();
    f.command.request.expectedRevisions[field] = 9;
    expect(() => closePosition(f)).toThrow('VERSION_CONFLICT');
  },
);
it('rejects foreign stock/position identity', () => {
  const f = declaredClosureFixture();
  f.command.request.positionId = '9'.repeat(24);
  expect(() => closePosition(f)).toThrow('IDENTITY_MISMATCH');
});
it('rejects repeated individual execution identity', () => {
  const f = declaredClosureFixture();
  f.command.request.execution.executionRecordId =
    f.purchases.commands[0]!.request.execution.executionRecordId;
  expect(() => closePosition(f)).toThrow('DUPLICATE_EXECUTION');
});
it('keeps provisional zero incomplete and never computes a fake net gain', () => {
  const f = declaredClosureFixture();
  f.command.request.execution.charges = {
    completeness: 'INCOMPLETE',
    amount: '0',
    evidenceReference: null,
  };
  const a = closePosition(f).position.accounting;
  expect(a).toMatchObject({
    phase: 'CLOSED_AWAITING_CHARGES',
    finalChargeCount: 0,
    incompleteChargeCount: 2,
    capitalApplied: false,
    netGainAvailability: 'NOT_CALCULATED',
  });
});
it('recognizes explicit final zero charges without applying capital', () => {
  const f = declaredClosureFixture();
  for (const e of [f.purchases.commands[0]!.request.execution, f.command.request.execution])
    e.charges = {
      completeness: 'FINAL',
      amount: '0',
      evidenceReference: 'Artificial zero fee statement',
    };
  expect(closePosition(f).position.accounting).toMatchObject({
    phase: 'READY_TO_FINALIZE',
    finalChargeCount: 2,
    incompleteChargeCount: 0,
    capitalApplied: false,
    netGainAvailability: 'NOT_CALCULATED',
  });
});
it('supports 256 purchases plus a separate 257th sale without pruning', () => {
  const f = declaredClosureFixture(),
    base = f.purchases.commands[0]!;
  f.purchases.commands = Array.from({ length: 256 }, (_, i) => {
    const v = structuredClone(base);
    v.eventId = uuid(1000 + i);
    v.tradeId = (10000 + i).toString(16).padStart(24, '0');
    v.financialCommandRevision = i + 1;
    v.request.positionId = i ? f.purchases.identity.positionId : null;
    v.request.expectedRevisions = {
      portfolioVersion: 1,
      streamRevision: i + 1,
      financialCommandRevision: i,
      allocationRevision: i + 1,
      positionRevision: i,
      targetRevision: i,
    };
    v.request.execution.executionRecordId = uuid(2000 + i);
    v.request.execution.quantity = '1';
    v.request.execution.executedAt = new Date(Date.UTC(2026, 0, 5, 0, i)).toISOString();
    return v;
  });
  f.command.request.execution.quantity = '256';
  f.command.request.expectedRevisions = {
    portfolioVersion: 1,
    streamRevision: 257,
    financialCommandRevision: 256,
    allocationRevision: 257,
    positionRevision: 256,
    targetRevision: 256,
  };
  f.command.financialCommandRevision = 257;
  const result = closePosition(f);
  expect(result.purchases.commands).toHaveLength(256);
  expect(result.position).toMatchObject({
    positionRevision: 257,
    targetRevision: 256,
    openQuantity: '0',
    purchasedQuantity: '256',
    accounting: { executionCount: 257 },
  });
});
it('is deterministic and does not mutate its inputs', () => {
  const f = declaredClosureFixture(),
    before = structuredClone(f),
    result = closePosition(f);
  expect(closePosition(f)).toEqual(result);
  expect(f).toEqual(before);
  expect(Object.isFrozen(result.position)).toBe(true);
});
