import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { positions, darvas } from '@darvas/strategy-core';
import { positionStateSchema, POSITION_POLICY_VERSION } from '@darvas/contracts';
import type { PositionCommand, PositionState, FrozenAnalysis } from '@darvas/contracts';
import {
  syntheticPositionIdentity,
  syntheticPositionBasis,
  emptyPosition,
  purchaseCommand,
  observationCommand,
  saleCommand,
  applyPosition,
  purchasedPosition,
  touchedPosition,
  capacityPosition,
} from '../../tests/position-fixtures.js';
import {
  triggerCreation,
  triggerCommand,
  syntheticTriggerIdentity,
} from '../../tests/trigger-fixtures.js';

type State = PositionState | FrozenAnalysis<PositionState>;
function expectRejected(state: State, command: PositionCommand, reason: string) {
  const result = applyPosition(state, command);
  expect(result.status).toBe('REJECTED');
  expect(result.reasons).toContain(reason);
  expect(result.state).toEqual(state);
  expect(result.proposedEvents).toEqual([]);
  return result;
}
function sameDayTouched() {
  const command = observationCommand(1, 1, '2026-11-23', '108');
  command.observation.touchTiming = {
    at: '2026-11-23T05:00:00Z',
    verified: true,
    evidenceId: 'artificial-intraday-target-proof',
  };
  return applyPosition(purchasedPosition(), command).state;
}
describe('artificial manual positions and exact targets', () => {
  it('starts with explicitly no position and no assumed purchase', () => {
    expect(emptyPosition()).toMatchObject({
      status: 'NO_POSITION',
      revision: 0,
      openQuantity: '0',
      target: null,
      averagePurchasePrice: null,
      events: [],
      activeTargetTouchId: null,
    });
  });
  it('opens only on a manually confirmed, evidenced purchase', () => {
    const result = applyPosition(emptyPosition(), purchaseCommand());
    expect(result.status).toBe('APPLIED');
    expect(result.actionable).toBe(false);
    expect(result.state).toMatchObject({
      status: 'OPEN',
      revision: 1,
      openQuantity: '1',
      purchasedQuantity: '1',
      purchaseNotional: { value: { numerator: '100', denominator: '1' }, exactDecimal: '100' },
      averagePurchasePrice: { value: { numerator: '100', denominator: '1' }, exactDecimal: '100' },
      target: {
        revision: 1,
        createdPositionRevision: 1,
        quantity: '1',
        price: { value: { numerator: '106', denominator: '1' }, exactDecimal: '106' },
      },
    });
    expect(result.proposedEvents[0]?.kind).toBe('PURCHASE_CONFIRMED');
  });
  it('preserves the exact original execution text while calculations are canonical', () => {
    const state = purchasedPosition('100.0100');
    expect(state.events[0]?.command).toMatchObject({ execution: { price: '100.0100' } });
    expect(state.averagePurchasePrice?.exactDecimal).toBe('100.01');
    expect(state.target?.price.exactDecimal).toBe('106.0106');
  });
  it('matches the approved independent 3338 + 3500 example', () => {
    const state = purchasedPosition('3338');
    const result = applyPosition(state, purchaseCommand(2, 1, '2026-11-24', '1', '3500'));
    expect(result.state).toMatchObject({
      openQuantity: '2',
      averagePurchasePrice: { exactDecimal: '3419' },
      purchaseNotional: { exactDecimal: '6838' },
      target: { revision: 2, price: { exactDecimal: '3624.14' } },
    });
  });
  it('weights by whole-share quantities and preserves recurring fractions', () => {
    let state = purchasedPosition('100');
    state = applyPosition(state, purchaseCommand(2, 1, '2026-11-24', '2', '101')).state;
    expect(state).toMatchObject({
      openQuantity: '3',
      purchaseNotional: { exactDecimal: '302' },
      averagePurchasePrice: { value: { numerator: '302', denominator: '3' }, exactDecimal: null },
      target: {
        revision: 2,
        price: { value: { numerator: '8003', denominator: '75' }, exactDecimal: null },
      },
    });
    state = applyPosition(state, purchaseCommand(3, 2, '2026-11-25', '3', '102')).state;
    expect(state).toMatchObject({
      openQuantity: '6',
      purchaseNotional: { exactDecimal: '608' },
      averagePurchasePrice: { value: { numerator: '304', denominator: '3' }, exactDecimal: null },
      target: {
        revision: 3,
        price: { value: { numerator: '8056', denominator: '75' }, exactDecimal: null },
      },
    });
  });
  it('supports explicitly ordered additional purchases on the same day', () => {
    const result = applyPosition(
      purchasedPosition(),
      purchaseCommand(2, 1, '2026-11-23', '2', '101', '05:00:00'),
    );
    expect(result.status).toBe('APPLIED');
    expect(result.state.openQuantity).toBe('3');
  });
  it('creates a new target revision even when another purchase leaves the price unchanged', () => {
    const result = applyPosition(purchasedPosition(), purchaseCommand(2, 1, '2026-11-24'));
    expect(result.state.target).toMatchObject({
      revision: 2,
      createdPositionRevision: 2,
      price: { exactDecimal: '106' },
    });
  });
  it('does not initialize from an accepted trigger or invent its fill price', () => {
    expect(() =>
      positions.reducePositionState({
        state: emptyPosition(),
        command: { type: 'TRIGGER_ACCEPTED', price: '100', quantity: '1' },
      }),
    ).toThrow();
    expect(emptyPosition().openQuantity).toBe('0');
  });
  it.each(['0', '-1', '1.5', '01', '1e2', ' 1', '1,000', '9'.repeat(31)])(
    'rejects invalid whole-share quantity %s',
    (quantity) => {
      const command = purchaseCommand();
      command.execution.quantity = quantity;
      expect(() => applyPosition(emptyPosition(), command)).toThrow();
    },
  );
  it.each(['0', '-100', 'NaN', 'Infinity', '1e2', ' 100', '1,000'])(
    'rejects invalid execution price %s',
    (price) => {
      const command = purchaseCommand();
      command.execution.price = price;
      expect(() => applyPosition(emptyPosition(), command)).toThrow();
    },
  );
  it.each(['CONFIRM_PURCHASE', 'CONFIRM_FULL_SALE'] as const)(
    'requires manual confirmation for %s',
    (type) => {
      const state = type === 'CONFIRM_PURCHASE' ? emptyPosition() : touchedPosition();
      const command = type === 'CONFIRM_PURCHASE' ? purchaseCommand() : saleCommand();
      command.manuallyConfirmed = false;
      expectRejected(state, command, 'MANUAL_CONFIRMATION_REQUIRED');
    },
  );
  it('requires verified execution evidence', () => {
    const command = purchaseCommand();
    command.execution.verified = false;
    expectRejected(emptyPosition(), command, 'EXECUTION_UNVERIFIED');
  });
  it.each(['ownerId', 'portfolioId', 'positionId'] as const)('denies another %s', (field) => {
    const command = purchaseCommand();
    command.identity[field] = 'f'.repeat(24);
    expectRejected(emptyPosition(), command, 'IDENTITY_MISMATCH');
  });
  it.each(['stockId', 'symbol', 'series'] as const)('denies another stock %s', (field) => {
    const command = purchaseCommand();
    command.identity.stock[field] = field === 'stockId' ? 'f'.repeat(24) : 'OTHER';
    expectRejected(emptyPosition(), command, 'IDENTITY_MISMATCH');
  });
  it.each([
    'corporateActionVersion',
    'quoteUnitVersion',
    'referenceVersion',
    'calendarVersion',
  ] as const)('rejects changed position basis %s', (field) => {
    const command = purchaseCommand();
    command.basis[field] = 'unreviewed-other-epoch';
    expectRejected(emptyPosition(), command, 'BASIS_MISMATCH');
  });
  it('rejects stale revisions without changing quantities', () => {
    expectRejected(
      purchasedPosition(),
      purchaseCommand(2, 0, '2026-11-24'),
      'STALE_POSITION_REVISION',
    );
  });
  it('deduplicates identical purchases after later updates', () => {
    let state = purchasedPosition();
    state = applyPosition(state, purchaseCommand(2, 1, '2026-11-24')).state;
    const result = applyPosition(state, purchaseCommand());
    expect(result.status).toBe('DUPLICATE');
    expect(result.state).toEqual(state);
    expect(result.proposedEvents).toEqual([]);
  });
  it.each(['price', 'quantity', 'executedAt'] as const)(
    'rejects conflicting duplicate payload %s',
    (field) => {
      const command = purchaseCommand();
      command.execution[field] =
        field === 'price' ? '101' : field === 'quantity' ? '2' : '2026-11-23T05:00:00Z';
      expectRejected(purchasedPosition(), command, 'COMMAND_ID_CONFLICT');
    },
  );
  it('does not book the same execution twice under a fresh command ID', () => {
    const command = purchaseCommand(2, 1, '2026-11-24');
    command.execution.evidenceId = 'synthetic-fill-1';
    expectRejected(purchasedPosition(), command, 'EXECUTION_ALREADY_RECORDED');
  });
  it('rejects backwards execution chronology', () => {
    const command = purchaseCommand(2, 1, '2026-11-23', '1', '100', '03:59:59');
    command.recordedAt = '2026-11-23T10:11:00Z';
    expectRejected(purchasedPosition(), command, 'EXECUTION_OUT_OF_ORDER');
  });
  it('rejects equal execution timestamps without inventing an ordering', () => {
    expectRejected(purchasedPosition(), purchaseCommand(2, 1), 'EXECUTION_ORDER_AMBIGUOUS');
  });
  it('rejects future executions relative to the explicit recording instant', () => {
    const command = purchaseCommand();
    command.recordedAt = '2026-11-23T03:59:59Z';
    expectRejected(emptyPosition(), command, 'FUTURE_EXECUTION');
  });
  it('does not backdate a new recorded command before existing records', () => {
    const command = purchaseCommand(2, 1, '2026-11-23', '1', '100', '05:00:00');
    command.recordedAt = '2026-11-23T10:09:59Z';
    expectRejected(purchasedPosition(), command, 'RECORDED_TIME_OUT_OF_ORDER');
  });
  it.each(['03:44:59', '10:00:01'])('rejects execution outside explicit session at %s', (at) => {
    expectRejected(
      emptyPosition(),
      purchaseCommand(1, 0, '2026-11-23', '1', '100', at),
      'EXECUTION_OUTSIDE_SESSION',
    );
  });
  it('rejects execution on another Kolkata session date', () => {
    const command = purchaseCommand();
    command.execution.executedAt = '2026-11-22T23:59:59Z';
    expectRejected(emptyPosition(), command, 'EXECUTION_OUTSIDE_SESSION');
  });
  it('rejects an unverified closed session without fabricating an exchange day', () => {
    const command = purchaseCommand();
    Object.assign(command.execution.session, {
      isOpen: false,
      sessionType: 'CLOSED',
      closeTimeLocal: null,
    });
    expectRejected(emptyPosition(), command, 'SESSION_UNVERIFIED');
  });
  it('does not silently adopt changed calendar versions on execution evidence', () => {
    const command = purchaseCommand();
    command.execution.session.calendarVersion = 'unreviewed';
    expectRejected(emptyPosition(), command, 'SESSION_LINEAGE_MISMATCH');
  });
  it.each([
    ['105.9999999999999999999999999999999', 'TARGET_NOT_TOUCHED', -1],
    ['106', 'TARGET_TOUCHED', 0],
    ['106.0000000000000000000000000000001', 'TARGET_TOUCHED', 1],
  ] as const)('compares exact HIGH %s without rounding', (high, kind, comparison) => {
    const result = applyPosition(purchasedPosition(), observationCommand(1, 1, '2026-11-24', high));
    expect(result.status).toBe('APPLIED');
    expect(result.proposedEvents[0]).toMatchObject({ kind, priceToTarget: comparison });
    expect(result.state.openQuantity).toBe('1');
    expect(result.state.closedAt).toBeNull();
  });
  it.each([
    ['106.7066666666666666666666666666666', 'TARGET_NOT_TOUCHED'],
    ['106.7066666666666666666666666666667', 'TARGET_TOUCHED'],
  ] as const)('compares HIGH %s against exact recurring 8003/75', (high, expected) => {
    const state = applyPosition(
      purchasedPosition(),
      purchaseCommand(2, 1, '2026-11-24', '2', '101'),
    ).state;
    const result = applyPosition(state, observationCommand(2, 2, '2026-11-25', high, 3));
    expect(result.proposedEvents[0]?.kind).toBe(expected);
  });
  it('keeps a touched target open and never assumes a fill or sale', () => {
    const state = touchedPosition();
    expect(state).toMatchObject({ status: 'TARGET_TOUCHED', openQuantity: '1', closedAt: null });
    expect(state.events.map((event) => event.kind)).toEqual([
      'PURCHASE_CONFIRMED',
      'TARGET_TOUCHED',
    ]);
  });
  it('does not force an exit after a losing day or reset an earlier valid touch', () => {
    const result = applyPosition(
      touchedPosition(),
      observationCommand(2, 1, '2026-11-25', '80', 3),
    );
    expect(result.state.status).toBe('TARGET_TOUCHED');
    expect(result.state.openQuantity).toBe('1');
    expect(result.proposedEvents[0]?.kind).toBe('TARGET_NOT_TOUCHED');
    expect(result.state.activeTargetTouchId).toEqual(touchedPosition().activeTargetTouchId);
  });
  it('does not force an exit from an untouched loss-making position', () => {
    const result = applyPosition(purchasedPosition(), observationCommand(1, 1, '2026-11-24', '80'));
    expect(result.state).toMatchObject({ status: 'OPEN', openQuantity: '1', closedAt: null });
  });
  it('invalidates prior touch evidence on an additional purchase', () => {
    const old = touchedPosition();
    const state = applyPosition(old, purchaseCommand(3, 2, '2026-11-25', '1', '200')).state;
    expect(state).toMatchObject({
      status: 'OPEN',
      openQuantity: '2',
      activeTargetTouchId: null,
      averagePurchasePrice: { exactDecimal: '150' },
      target: { revision: 2, price: { exactDecimal: '159' } },
    });
    const command = saleCommand(state, '160', '2', '2026-11-26', 4);
    command.targetTouchEventId = old.activeTargetTouchId;
    expectRejected(state, command, 'TARGET_EVIDENCE_STALE');
    expect(state.events[1]?.kind).toBe('TARGET_TOUCHED');
  });
  it('can establish a new revised touch and then manually close all shares', () => {
    let state = applyPosition(
      touchedPosition(),
      purchaseCommand(3, 2, '2026-11-25', '1', '200'),
    ).state;
    state = applyPosition(state, observationCommand(3, 2, '2026-11-26', '159', 4)).state;
    const result = applyPosition(state, saleCommand(state, '160', '2', '2026-11-27', 5));
    expect(result.state).toMatchObject({
      status: 'CLOSED',
      revision: 5,
      openQuantity: '0',
      purchasedQuantity: '2',
      target: { revision: 2, price: { exactDecimal: '159' } },
    });
  });
  it('rejects an old target revision even when a later target has the same value', () => {
    const state = applyPosition(touchedPosition(), purchaseCommand(3, 2, '2026-11-25')).state;
    expectRejected(
      state,
      observationCommand(3, 1, '2026-11-26', '106', 4),
      'TARGET_REVISION_MISMATCH',
    );
  });
  it('rejects unverified market evidence', () => {
    const command = observationCommand();
    command.observation.verified = false;
    expectRejected(purchasedPosition(), command, 'OBSERVATION_UNVERIFIED');
  });
  it('requires an independent match to actual execution units', () => {
    const command = observationCommand();
    command.observation.executionUnitsVerified = false;
    expectRejected(purchasedPosition(), command, 'OBSERVATION_UNVERIFIED');
  });
  it.each(['corporateActionVersion', 'quoteUnitVersion'] as const)(
    'rejects observation unit mismatch %s',
    (field) => {
      const command = observationCommand();
      command.observation[field] = 'different-epoch';
      expectRejected(purchasedPosition(), command, 'OBSERVATION_LINEAGE_MISMATCH');
    },
  );
  it.each(['RAW', 'ADJUSTED', 'BOTH', 'UNKNOWN'] as const)(
    'checks target price provenance %s',
    (basis) => {
      const command = observationCommand();
      command.observation.context.priceBasis = basis;
      if (basis === 'ADJUSTED' || basis === 'BOTH')
        command.observation.context.adjustmentVersion = 'adjusted-history';
      const result = applyPosition(purchasedPosition(), command);
      expect(result.status).toBe(basis === 'RAW' ? 'APPLIED' : 'REJECTED');
      if (basis !== 'RAW') expect(result.reasons).toContain('UNSUPPORTED_PRICE_BASIS');
    },
  );
  it.each(['stock', 'referenceVersion', 'calendarVersion', 'calendarSource'] as const)(
    'rejects observation lineage %s mismatch',
    (field) => {
      const command = observationCommand();
      if (field === 'stock') command.observation.context.stock.stockId = 'f'.repeat(24);
      else command.observation.context[field] = 'other';
      expectRejected(purchasedPosition(), command, 'OBSERVATION_LINEAGE_MISMATCH');
    },
  );
  it('rejects raw observations with an adjustment version instead of guessing a conversion', () => {
    const command = observationCommand();
    command.observation.context.adjustmentVersion = 'mismatched-adjustment';
    expectRejected(purchasedPosition(), command, 'UNSUPPORTED_PRICE_BASIS');
  });
  it('rejects future or incomplete observations at the explicit as-of recording time', () => {
    const command = observationCommand();
    command.recordedAt = '2026-11-24T09:59:59Z';
    expectRejected(purchasedPosition(), command, 'OBSERVATION_INCOMPLETE_OR_FUTURE');
  });
  it('uses the actual special-session close instead of assuming 15:30', () => {
    const command = observationCommand(1, 1, '2026-11-28');
    Object.assign(command.observation.session, { sessionType: 'SPECIAL', closeTimeLocal: '18:00' });
    expectRejected(purchasedPosition(), command, 'OBSERVATION_INCOMPLETE_OR_FUTURE');
    command.observation.completedAt = '2026-11-28T12:30:00Z';
    command.observation.availableAt = '2026-11-28T12:31:00Z';
    command.recordedAt = '2026-11-28T12:32:00Z';
    expect(applyPosition(purchasedPosition(), command).status).toBe('APPLIED');
  });
  it('does not apply observations from before the position target existed', () => {
    const command = observationCommand(1, 1, '2026-11-22');
    command.recordedAt = '2026-11-23T10:20:00Z';
    expectRejected(purchasedPosition(), command, 'OBSERVATION_BEFORE_TARGET');
  });
  it('does not infer that a same-day HIGH occurred after a purchase', () => {
    expectRejected(
      purchasedPosition(),
      observationCommand(1, 1, '2026-11-23'),
      'TARGET_ORDER_AMBIGUOUS',
    );
  });
  it('rejects a changed opening frame that would bypass same-day ordering', () => {
    const command = observationCommand(1, 1, '2026-11-23');
    command.observation.sessionOpenedAt = '2026-11-23T05:00:00Z';
    expectRejected(purchasedPosition(), command, 'SESSION_EVIDENCE_CONFLICT');
  });
  it('rejects contradictory close-time evidence that would permit an after-close sale', () => {
    const state = touchedPosition(),
      command = saleCommand(state, '106', '1', '2026-11-24');
    command.execution.session.closeTimeLocal = '18:00';
    command.execution.executedAt = '2026-11-24T11:00:00Z';
    command.recordedAt = '2026-11-24T13:00:00Z';
    expectRejected(state, command, 'SESSION_EVIDENCE_CONFLICT');
  });
  it('rejects contradictory same-session frames on additional purchases', () => {
    const command = purchaseCommand(2, 1, '2026-11-23', '1', '100', '05:00:00');
    command.execution.sessionOpenedAt = '2026-11-23T04:30:00Z';
    expectRejected(purchasedPosition(), command, 'SESSION_EVIDENCE_CONFLICT');
  });
  it('compares compatible opening instants without requiring identical ISO formatting', () => {
    const command = purchaseCommand(2, 1, '2026-11-23', '1', '100', '05:00:00');
    command.execution.sessionOpenedAt = '2026-11-23T03:45:00.000Z';
    expect(applyPosition(purchasedPosition(), command).status).toBe('APPLIED');
  });
  it('permits a same-day historical touch only with independent later timing', () => {
    expect(sameDayTouched().status).toBe('TARGET_TOUCHED');
  });
  it.each(['03:59:59', '04:00:00'])(
    'rejects touch at %s before or tied with the purchase',
    (at) => {
      const command = observationCommand(1, 1, '2026-11-23');
      command.observation.touchTiming = {
        at: `2026-11-23T${at}Z`,
        verified: true,
        evidenceId: 'artificial-timing',
      };
      expectRejected(purchasedPosition(), command, 'TARGET_ORDER_AMBIGUOUS');
    },
  );
  it('still permits a genuine below-target same-day observation with no ordering assumption', () => {
    expect(
      applyPosition(purchasedPosition(), observationCommand(1, 1, '2026-11-23', '105')).status,
    ).toBe('APPLIED');
  });
  it('rejects an intraday proof inconsistent with a below-target HIGH', () => {
    const command = observationCommand(1, 1, '2026-11-24', '105');
    command.observation.touchTiming = {
      at: '2026-11-24T05:00:00Z',
      verified: true,
      evidenceId: 'artificial-timing',
    };
    expectRejected(purchasedPosition(), command, 'TOUCH_EVIDENCE_CONFLICT');
  });
  it('rejects unverified intraday timing', () => {
    const command = observationCommand(1, 1, '2026-11-23');
    command.observation.touchTiming = {
      at: '2026-11-23T05:00:00Z',
      verified: false,
      evidenceId: 'unverified',
    };
    expectRejected(purchasedPosition(), command, 'TOUCH_TIMING_UNVERIFIED');
  });
  it('rejects a HIGH inconsistent with a confirmed same-session purchase', () => {
    expectRejected(
      purchasedPosition(),
      observationCommand(1, 1, '2026-11-23', '99'),
      'OBSERVATION_EXECUTION_CONFLICT',
    );
  });
  it('does not retroactively insert an additional purchase into an assessed daily interval', () => {
    const command = purchaseCommand(3, 2, '2026-11-24', '1', '100', '05:00:00');
    command.recordedAt = '2026-11-24T10:20:00Z';
    expectRejected(touchedPosition(), command, 'EXECUTION_BEFORE_OBSERVATION_HORIZON');
  });
  it('idempotently repeats observations without incrementing revisions', () => {
    const state = touchedPosition(),
      result = applyPosition(state, observationCommand());
    expect(result.status).toBe('DUPLICATE');
    expect(result.state).toEqual(state);
  });
  it('refuses changed evidence for an already evaluated session', () => {
    const command = observationCommand(2, 1, '2026-11-24', '108', 3);
    expectRejected(touchedPosition(), command, 'OBSERVATION_CONFLICT');
  });
  it('does not apply an observation ID to another session', () => {
    const command = observationCommand(2, 1, '2026-11-25', '108', 3);
    command.observation.observationId = 'synthetic-bar-2026-11-24';
    expectRejected(touchedPosition(), command, 'OBSERVATION_CONFLICT');
  });
  it('rejects historical observations out of chronological order', () => {
    const command = observationCommand(2, 1, '2026-11-23', '105', 3);
    command.recordedAt = '2026-11-24T10:20:00Z';
    expectRejected(touchedPosition(), command, 'OBSERVATION_OUT_OF_ORDER');
  });
  it('closes only through a separately confirmed full sale at the actual fill', () => {
    const state = touchedPosition(),
      command = saleCommand(state, '107.2500');
    const result = applyPosition(state, command);
    expect(result.state).toMatchObject({
      status: 'CLOSED',
      revision: 3,
      openQuantity: '0',
      purchasedQuantity: '1',
      averagePurchasePrice: { exactDecimal: '100' },
      target: { revision: 1, price: { exactDecimal: '106' } },
    });
    expect(result.proposedEvents[0]).toMatchObject({
      kind: 'FULL_SALE_CONFIRMED',
      command: { execution: { price: '107.2500' } },
      priceToTarget: 1,
    });
    expect(Object.keys(result.state)).not.toContain('netRealizedGain');
  });
  it('permits an actual fill exactly at the exact target', () => {
    const result = applyPosition(touchedPosition(), saleCommand());
    expect(result.status).toBe('APPLIED');
    expect(result.proposedEvents[0]?.priceToTarget).toBe(0);
  });
  it.each(['105.9999999999999999999999999999999', '80'])(
    'rejects below-target standard sale %s',
    (price) => {
      expectRejected(touchedPosition(), saleCommand(touchedPosition(), price), 'SALE_BELOW_TARGET');
    },
  );
  it('rejects a partial sale instead of silently changing the position', () => {
    const bought = purchasedPosition('100', '2');
    const touched = applyPosition(bought, observationCommand()).state;
    expectRejected(touched, saleCommand(touched, '106', '1'), 'PARTIAL_SALE_NOT_SUPPORTED');
  });
  it('rejects overselling the current quantity', () => {
    expectRejected(
      touchedPosition(),
      saleCommand(touchedPosition(), '106', '2'),
      'SALE_QUANTITY_MISMATCH',
    );
  });
  it('requires recorded target evidence under the standard flow', () => {
    expectRejected(
      purchasedPosition(),
      saleCommand(purchasedPosition()),
      'TARGET_EVIDENCE_MISSING',
    );
  });
  it('does not use a trigger event as target evidence', () => {
    const command = saleCommand();
    command.targetTouchEventId = 'arbitrary-accepted-buying-trigger';
    expectRejected(touchedPosition(), command, 'TARGET_EVIDENCE_MISSING');
  });
  it('does not infer that a completed same-day HIGH preceded an earlier sale', () => {
    const state = touchedPosition(),
      command = saleCommand(state, '107', '1', '2026-11-24');
    command.recordedAt = '2026-11-24T10:20:00Z';
    command.execution.executedAt = '2026-11-24T08:00:00Z';
    expectRejected(state, command, 'TARGET_EVIDENCE_AFTER_SALE');
  });
  it('can record a historical same-day full sale with independent ordered touch evidence', () => {
    const state = sameDayTouched(),
      command = saleCommand(state, '107', '1', '2026-11-23');
    command.execution.executedAt = '2026-11-23T06:00:00Z';
    command.recordedAt = '2026-11-23T10:20:00Z';
    expect(applyPosition(state, command).state.status).toBe('CLOSED');
  });
  it('rejects a sale tied with the independently observed touch instant', () => {
    const state = sameDayTouched(),
      command = saleCommand(state, '107', '1', '2026-11-23');
    command.execution.executedAt = '2026-11-23T05:00:00Z';
    command.recordedAt = '2026-11-23T10:20:00Z';
    expectRejected(state, command, 'TARGET_EVIDENCE_AFTER_SALE');
  });
  it('rejects a same-day executed price above the verified daily HIGH', () => {
    const state = sameDayTouched(),
      command = saleCommand(state, '109', '1', '2026-11-23');
    command.execution.executedAt = '2026-11-23T06:00:00Z';
    command.recordedAt = '2026-11-23T10:20:00Z';
    expectRejected(state, command, 'SALE_PRICE_OBSERVATION_CONFLICT');
  });
  it('requires reconciliation before closing ahead of already observed later sessions', () => {
    const state = applyPosition(
      touchedPosition(),
      observationCommand(2, 1, '2026-11-26', '107', 3),
    ).state;
    const command = saleCommand(state, '107', '1', '2026-11-25', 4);
    command.recordedAt = '2026-11-26T10:20:00Z';
    expectRejected(state, command, 'EXECUTION_BEFORE_OBSERVATION_HORIZON');
  });
  it('deduplicates a full sale after closure', () => {
    const command = saleCommand(),
      state = applyPosition(touchedPosition(), command).state;
    const result = applyPosition(state, command);
    expect(result.status).toBe('DUPLICATE');
    expect(result.state).toEqual(state);
    expect(result.proposedEvents).toEqual([]);
  });
  it('rejects conflicting reuse of the completed sale command', () => {
    const command = saleCommand(),
      state = applyPosition(touchedPosition(), command).state;
    command.execution.price = '107';
    expectRejected(state, command, 'COMMAND_ID_CONFLICT');
  });
  it('requires a new position identity for a new sequence after full closure', () => {
    const state = applyPosition(touchedPosition(), saleCommand()).state;
    expectRejected(state, purchaseCommand(4, 3, '2026-11-26'), 'POSITION_CLOSED');
    const identity = { ...syntheticPositionIdentity, positionId: '5'.repeat(24) };
    expect(positions.createPositionState({ identity, basis: syntheticPositionBasis }).status).toBe(
      'NO_POSITION',
    );
  });
  it('rejects target observations and sales without an open position', () => {
    expectRejected(emptyPosition(), observationCommand(0), 'NO_OPEN_POSITION');
    const sale = saleCommand();
    sale.expectedRevision = 0;
    expectRejected(emptyPosition(), sale, 'NO_OPEN_POSITION');
  });
  it('preserves the separately held accepted trigger after full position exit', () => {
    const created = darvas.createTriggerState(triggerCreation());
    const trigger = darvas.reduceTriggerState({
      identity: syntheticTriggerIdentity,
      state: created.state,
      command: triggerCommand(),
    });
    const before = JSON.stringify(trigger),
      closed = applyPosition(touchedPosition(), saleCommand());
    expect(closed.state.status).toBe('CLOSED');
    expect(JSON.stringify(trigger)).toBe(before);
    expect(trigger.state?.reference).toMatchObject({ state: 'KNOWN', price: '110' });
    expect(Object.keys(closed.state)).not.toContain('reference');
  });
  it('rejects a forged quantity snapshot rather than calculating a sale from it', () => {
    const state = positionStateSchema.parse(touchedPosition());
    state.openQuantity = '999';
    expect(() => applyPosition(state, saleCommand())).toThrow('Inconsistent position accounting');
  });
  it('rejects forged financial display values even when fractions remain unchanged', () => {
    const state = positionStateSchema.parse(purchasedPosition());
    state.target!.price.exactDecimal = '1';
    expect(() => applyPosition(state, observationCommand())).toThrow(
      'Inconsistent position accounting',
    );
  });
  it('rejects a changed immutable execution in the existing event history', () => {
    const state = positionStateSchema.parse(purchasedPosition());
    const command = state.events[0]!.command;
    if (command.type === 'CONFIRM_PURCHASE') command.execution.price = '200';
    expect(() => applyPosition(state, observationCommand())).toThrow();
  });
  it('rejects repeated command identities inside the supplied event history', () => {
    const state = positionStateSchema.parse(purchasedPosition());
    state.events.push(state.events[0]!);
    expect(() => applyPosition(state, observationCommand())).toThrow(
      'Duplicate position command history',
    );
  });
  it('keeps tiny exact targets without paise or tick rounding', () => {
    const state = purchasedPosition('0.00000000000000000001');
    expect(state.target?.price).toEqual({
      value: { numerator: '53', denominator: '5000000000000000000000' },
      exactDecimal: '0.0000000000000000000106',
    });
  });
  it('retains exact large whole-share quantities beyond JavaScript safe integers', () => {
    const state = purchasedPosition('100', '9007199254740993');
    expect(state.openQuantity).toBe('9007199254740993');
    expect(state.target?.price.exactDecimal).toBe('106');
    expect(state.purchaseNotional.exactDecimal).toBe('900719925474099300');
  });
  it('preserves an exact rational when its terminating decimal exceeds serialization limits', () => {
    const tiny = `0.${'0'.repeat(77)}`;
    const initial = purchasedPosition(`${tiny}1`, '1237940039285380274899124223');
    const result = applyPosition(initial, purchaseCommand(2, 1, '2026-11-24', '1', `${tiny}2`));
    expect(result.status).toBe('APPLIED');
    // (2^90 + 1)/(2^90 * 10^78), reduced by 25; 168 decimal places are required.
    expect(result.state.averagePurchasePrice).toEqual({
      value: {
        numerator: '49517601571415210995964969',
        denominator: `4951760157141521099596496896${'0'.repeat(76)}`,
      },
      exactDecimal: null,
    });
  });
  it('rejects aggregate quantity capacity instead of truncating or overflowing', () => {
    const state = purchasedPosition('100', '9'.repeat(30));
    expectRejected(state, purchaseCommand(2, 1, '2026-11-24'), 'QUANTITY_LIMIT');
  });
  it('fails closed at 256 events without pruning executions or changing the accounting', () => {
    expectRejected(capacityPosition(), purchaseCommand(257, 256), 'EVENT_CAPACITY_EXCEEDED');
  }, 15_000);
  it('is deterministic and returns immutable copies without clock, random or network access', () => {
    const input = { state: emptyPosition(), command: purchaseCommand() };
    const before = JSON.stringify(input),
      expected = positions.reducePositionState(input);
    const clock = vi.spyOn(Date, 'now').mockImplementation(() => {
      throw Error('clock');
    });
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw Error('random');
    });
    vi.stubGlobal('fetch', () => {
      throw Error('network');
    });
    try {
      expect(positions.reducePositionState(input)).toEqual(expected);
      expect(JSON.stringify(input)).toBe(before);
      expect(Object.isFrozen(expected.state.events[0]?.command)).toBe(true);
      expect(Reflect.set(expected.state, 'openQuantity', '999')).toBe(false);
      expect(Object.isFrozen(input.command)).toBe(false);
    } finally {
      clock.mockRestore();
      random.mockRestore();
      vi.unstubAllGlobals();
    }
  });
  it('executes the compiled reducer with writes, network and subprocesses denied', () => {
    const root = fileURLToPath(new URL('../../../../', import.meta.url));
    const output = execFileSync(
      process.execPath,
      [
        '--permission',
        `--allow-fs-read=${root}`,
        '--input-type=module',
        '-e',
        "import{readFileSync}from'node:fs';import{positions}from'@darvas/strategy-core';const i=JSON.parse(readFileSync(0,'utf8'));process.stdout.write(JSON.stringify(positions.reducePositionState(i).state.target.price));",
      ],
      {
        cwd: fileURLToPath(new URL('../../', import.meta.url)),
        input: JSON.stringify({ state: emptyPosition(), command: purchaseCommand() }),
        encoding: 'utf8',
        env: {
          NODE_DISABLE_COMPILE_CACHE: '1',
          ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
        },
      },
    );
    expect(JSON.parse(output)).toEqual({
      value: { numerator: '106', denominator: '1' },
      exactDecimal: '106',
    });
  }, 10_000);
  it('exports only explicitly approved pure position APIs', () => {
    expect(Object.keys(positions).sort()).toEqual([
      'createPositionState',
      'reducePositionState',
      'status',
      'validatePositionAccounting',
    ]);
    expect(emptyPosition().policyVersion).toBe(POSITION_POLICY_VERSION);
  });
});
