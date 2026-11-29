import { describe, expect, it } from 'vitest';
import {
  add,
  ArithmeticError,
  compare,
  decimalRational,
  divide,
  exactDecimal,
  formatRational,
  mean,
  multiply,
  parseDecimal,
  rational,
  serializeDecimal,
  serializeRational,
  subtract,
  sum,
} from './exact.js';

describe('lossless scaled decimal input', () => {
  it.each(['0', '-0', '-0.0000', '123.4500', '-123.4500', '9007199254740993.00000000000000000001'])(
    'preserves sign/scale and digits of %s',
    (text) => {
      expect(serializeDecimal(parseDecimal(text))).toBe(text);
    },
  );
  it.each([
    '',
    ' 1',
    '1 ',
    '+1',
    '01',
    '.1',
    '1.',
    '-01',
    '1e3',
    '1,000',
    'NaN',
    'Infinity',
    '--1',
    '1\n',
    '1'.repeat(161),
    1,
    null,
  ])('rejects invalid financial input %s', (text) => {
    expect(() => parseDecimal(text as string)).toThrow(ArithmeticError);
  });
  it('parses signed coefficients without any binary financial conversion', () => {
    expect(parseDecimal('-12.3400')).toEqual({ magnitude: 123400n, scale: 4, negative: true });
    expect(decimalRational('-12.3400')).toEqual({ numerator: -617n, denominator: 50n });
  });
});
describe('bounded exact rational arithmetic', () => {
  it('normalizes sign, gcd and zero deterministically', () => {
    expect(rational(12n, -18n)).toEqual({ numerator: -2n, denominator: 3n });
    expect(serializeRational(rational(0n, -99n))).toEqual({ numerator: '0', denominator: '1' });
  });
  it('sums signed decimals exactly, including values beyond binary integer precision', () => {
    expect(serializeRational(sum(['9007199254740993.01', '0.02', '-0.01']))).toEqual({
      numerator: '450359962737049651',
      denominator: '50',
    });
    expect(exactDecimal(sum(['-0.10', '0.20', '-0.10']))).toBe('0');
    expect(exactDecimal(sum([]))).toBe('0');
  });
  it('retains recurring means and compares them without formatting', () => {
    const third = mean(['0', '0', '1']);
    expect(serializeRational(third)).toEqual({ numerator: '1', denominator: '3' });
    expect(exactDecimal(third)).toBeNull();
    expect(compare(third, decimalRational('0.3333333333333333333333333333333333'))).toBe(1);
    expect(compare(rational(-1n, 3n), decimalRational('-0.3333'))).toBe(-1);
    expect(compare(rational(2n, 6n), third)).toBe(0);
  });
  it('supports exact operations and terminating means without source-price rounding', () => {
    expect(exactDecimal(mean(['0.10', '0.20']))).toBe('0.15');
    expect(serializeRational(add(rational(1n, 3n), rational(1n, 6n)))).toEqual({
      numerator: '1',
      denominator: '2',
    });
    expect(serializeRational(subtract(rational(1n, 3n), rational(1n, 2n)))).toEqual({
      numerator: '-1',
      denominator: '6',
    });
    expect(exactDecimal(multiply(decimalRational('-1.25'), decimalRational('4')))).toBe('-5');
    expect(serializeRational(divide(rational(2n, 3n), rational(4n, 9n)))).toEqual({
      numerator: '3',
      denominator: '2',
    });
  });
  it('rejects empty means, zero divisors, non-BigInt fractions and excessive work', () => {
    expect(() => mean([])).toThrow('EMPTY_SERIES');
    expect(() => rational(1n, 0n)).toThrow('DIVISION_BY_ZERO');
    expect(() => divide(rational(1n), rational(0n))).toThrow('DIVISION_BY_ZERO');
    expect(() => rational(1 as unknown as bigint)).toThrow('INVALID_RATIONAL');
    expect(() => sum(Array<string>(20_001).fill('1'))).toThrow('ARITHMETIC_LIMIT');
    expect(() => rational(10n ** 512n)).toThrow('ARITHMETIC_LIMIT');
  });
});
describe('explicit display-only formatting', () => {
  it.each([
    ['1.235', 'HALF_UP', '1.24'],
    ['-1.235', 'HALF_UP', '-1.24'],
    ['1.245', 'HALF_EVEN', '1.24'],
    ['1.255', 'HALF_EVEN', '1.26'],
    ['-1.245', 'HALF_EVEN', '-1.24'],
    ['1.239', 'TRUNCATE', '1.23'],
    ['-1.239', 'TRUNCATE', '-1.23'],
    ['-0.001', 'HALF_UP', '0.00'],
    ['9.999', 'HALF_UP', '10.00'],
  ] as const)('formats %s with %s only on explicit request', (text, rounding, expected) => {
    expect(formatRational(decimalRational(text), { fractionDigits: 2, rounding })).toBe(expected);
  });
  it('renders recurring fractions reproducibly while retaining the exact source', () => {
    const value = rational(2n, 3n);
    expect(formatRational(value, { fractionDigits: 6, rounding: 'TRUNCATE' })).toBe('0.666666');
    expect(formatRational(value, { fractionDigits: 6, rounding: 'HALF_UP' })).toBe('0.666667');
    expect(serializeRational(value)).toEqual({ numerator: '2', denominator: '3' });
  });
  it.each([-1, 0.5, 161, NaN, Infinity])(
    'refuses invalid display precision %s',
    (fractionDigits) => {
      expect(() => formatRational(rational(1n), { fractionDigits, rounding: 'TRUNCATE' })).toThrow(
        'INVALID_FORMAT',
      );
    },
  );
});
