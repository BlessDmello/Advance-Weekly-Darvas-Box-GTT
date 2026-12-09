import { describe, expect, it } from 'vitest';
import {
  arithmetic as exact,
  portfolioArithmetic as math,
  positions,
  capitalAllocation,
} from '@darvas/strategy-core';
import {
  emptyPosition,
  purchaseCommand,
  purchasedPosition,
  saleCommand,
} from '../../tests/position-fixtures.js';
import {
  ready,
  sequence,
  sync,
  initialized,
  mutablePosition,
} from '../../tests/capital-fixtures.js';

const r = exact.rational;
const d = exact.decimalRational;
const amount = math.serializePortfolioAmount;

describe('independently specified artificial portfolio arithmetic', () => {
  it('calculates quantity-weighted notional, average and exact 6% target', () => {
    const result = math.purchaseArithmetic(2n, r(200n), 1n, d('110.0000'));
    expect(result.quantity).toBe(3n);
    expect(amount(result.notional)).toEqual({
      value: { numerator: '310', denominator: '1' },
      exactDecimal: '310',
    });
    expect(amount(result.average)).toEqual({
      value: { numerator: '310', denominator: '3' },
      exactDecimal: null,
    });
    expect(amount(result.target)).toEqual({
      value: { numerator: '1643', denominator: '15' },
      exactDecimal: null,
    });
  });
  it('keeps quantities beyond the safe Number range exact', () => {
    const result = math.purchaseArithmetic(0n, r(0n), 9007199254740993n, d('0.01'));
    expect(result.quantity).toBe(9007199254740993n);
    expect(amount(result.notional).exactDecimal).toBe('90071992547409.93');
    expect(amount(result.target).exactDecimal).toBe('0.0106');
  });
  it.each([
    [0n, 0n, 0n, '1'],
    [-1n, 0n, 1n, '1'],
    [0n, -1n, 1n, '1'],
    [0n, 0n, 1n, '0'],
  ])(
    'rejects invalid arithmetic quantities or signs (%s/%s/%s/%s)',
    (prior, notional, quantity, price) => {
      expect(() => math.purchaseArithmetic(prior, r(notional), quantity, d(price))).toThrow();
    },
  );
  it('serializes terminating values canonically and recurring values without approximation', () => {
    expect(amount(d('100.0100'))).toEqual({
      value: { numerator: '10001', denominator: '100' },
      exactDecimal: '100.01',
    });
    expect(amount(r(-1n, 3n))).toEqual({
      value: { numerator: '-1', denominator: '3' },
      exactDecimal: null,
    });
    expect(amount(r(1n, 2n ** 161n)).exactDecimal).toBeNull();
    expect(amount(r(10n ** 200n)).exactDecimal).toBeNull();
  });
  it('retains exact sale, charge, net-gain and one-third evidence', () => {
    const value = math.closedSequenceArithmetic(r(310n), 3n, d('110'), d('3'), d('2'));
    expect(value).toEqual({
      proceeds: r(330n),
      gross: r(20n),
      net: r(15n),
      increment: r(5n),
      postedIncrementPaise: '500',
      roundingDifference: r(0n),
      gainClassification: 'POSITIVE',
    });
  });
  it.each([
    ['200', '0', '100', '100', '3', '3333', '-1', '300', 'POSITIVE'],
    ['106', '6', '0', '0', '1', '0', '0', '1', 'ZERO'],
    ['106', '7', '-1', '0', '1', '0', '0', '1', 'NEGATIVE'],
    ['106', '5.985', '0.015', '1', '200', '1', '1', '200', 'POSITIVE'],
    ['106', '5.9850001', '0.0149999', '149999', '30000000', '0', '-149999', '30000000', 'POSITIVE'],
  ])(
    'uses exact net sign and approved HALF_UP for sale %s / fees %s',
    (sale, fees, net, incrementN, incrementD, posted, roundingN, roundingD, sign) => {
      const value = math.closedSequenceArithmetic(r(100n), 1n, d(sale), d('0'), d(fees));
      expect(value.net).toEqual(d(net));
      expect(value.increment).toEqual(r(BigInt(incrementN), BigInt(incrementD)));
      expect(value.postedIncrementPaise).toBe(posted);
      expect(value.roundingDifference).toEqual(r(BigInt(roundingN), BigInt(roundingD)));
      expect(value.gainClassification).toBe(sign);
    },
  );
  it.each(['-1', '-0.0001'])('rejects negative actual charges %s', (charge) => {
    expect(() => math.closedSequenceArithmetic(r(100n), 1n, r(106n), d(charge), r(0n))).toThrow();
    expect(() => math.closedSequenceArithmetic(r(100n), 1n, r(106n), r(0n), d(charge))).toThrow();
  });
  it('has deterministic output without mutating supplied rationals', () => {
    const input = r(200n);
    const before = { ...input };
    expect(math.purchaseArithmetic(2n, input, 1n, r(110n))).toEqual(
      math.purchaseArithmetic(2n, input, 1n, r(110n)),
    );
    expect(input).toEqual(before);
  });
});

describe('strict evidence regression after shared arithmetic extraction', () => {
  it('keeps a user-confirmed but unverified execution rejected', () => {
    const command = purchaseCommand();
    command.execution.verified = false;
    const before = emptyPosition();
    const result = positions.reducePositionState({ state: before, command });
    expect(result.status).toBe('REJECTED');
    expect(result.reasons).toContain('EXECUTION_UNVERIFIED');
    expect(result.state).toEqual(before);
    expect(result.proposedEvents).toEqual([]);
  });
  it('still requires target-touch evidence even for a verified full sale above target', () => {
    const state = purchasedPosition();
    const command = saleCommand(state, '110', '1', '2026-11-25');
    const result = positions.reducePositionState({ state, command });
    expect(result.status).toBe('REJECTED');
    expect(result.reasons).toContain('TARGET_EVIDENCE_MISSING');
    expect(result.state).toEqual(state);
  });
  it('cannot supply a forged unverified position history to the strict capital reducer', () => {
    const position = mutablePosition(sequence().closed);
    const buy = position.events[0]!.command;
    if (buy.type !== 'CONFIRM_PURCHASE') throw new Error('Invalid synthetic fixture');
    buy.execution.verified = false;
    expect(() => sync(initialized(), position)).toThrow();
  });
  it('preserves strict accounting output and performs no automatic capital application', () => {
    const state = ready('0', '0', 0, '1', '100', '200');
    const before = JSON.stringify(state);
    const result = capitalAllocation.assessClosedSequence(state);
    expect(result.accounting).toMatchObject({
      purchaseNotional: { exactDecimal: '100' },
      saleProceeds: { exactDecimal: '200' },
      netRealizedGain: { exactDecimal: '100' },
      exactIncrement: { value: { numerator: '100', denominator: '3' }, exactDecimal: null },
      postedIncrementPaise: '3333',
      roundingDifference: { value: { numerator: '-1', denominator: '300' }, exactDecimal: null },
    });
    expect(state.outcomes).toEqual([]);
    expect(state.currentTargetPaise).toBe('5000000');
    expect(JSON.stringify(state)).toBe(before);
  });
});

it('reuses exact net-only amounts without posting or exposing reinvestment', () => {
  const a = math.closedAccountingAmounts(d('200'), 2n, d('106'), d('1'), d('2'));
  expect(amount(a.net).exactDecimal).toBe('9');
  expect(Object.keys(a).sort()).toEqual(['gainClassification', 'gross', 'net', 'proceeds']);
  const full = math.closedSequenceArithmetic(d('200'), 2n, d('106'), d('1'), d('2'));
  expect(full.postedIncrementPaise).toBe('300');
  expect(full.net).toEqual(a.net);
});
