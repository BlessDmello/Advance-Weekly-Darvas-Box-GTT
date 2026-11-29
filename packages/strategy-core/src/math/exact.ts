import { EXACT_LIMITS, exactDecimalTextSchema, exactRationalSchema } from '@darvas/contracts';
import type { ExactRationalDto } from '@darvas/contracts';

export type ScaledDecimal = Readonly<{ magnitude: bigint; scale: number; negative: boolean }>;
export type Rational = Readonly<{ numerator: bigint; denominator: bigint }>;
export class ArithmeticError extends Error {
  constructor(
    public readonly code:
      | 'INVALID_DECIMAL'
      | 'INVALID_RATIONAL'
      | 'DIVISION_BY_ZERO'
      | 'EMPTY_SERIES'
      | 'ARITHMETIC_LIMIT'
      | 'INVALID_FORMAT',
  ) {
    super(code);
  }
}
const abs = (value: bigint) => (value < 0n ? -value : value);
function checkInteger(value: bigint): void {
  if (typeof value !== 'bigint') throw new ArithmeticError('INVALID_RATIONAL');
  if (abs(value).toString().length > EXACT_LIMITS.integerDigits)
    throw new ArithmeticError('ARITHMETIC_LIMIT');
}
function checkScale(scale: number): void {
  if (!Number.isSafeInteger(scale) || scale < 0 || scale > EXACT_LIMITS.decimalPlaces)
    throw new ArithmeticError('INVALID_FORMAT');
}
export function parseDecimal(text: string): ScaledDecimal {
  if (!exactDecimalTextSchema.safeParse(text).success) throw new ArithmeticError('INVALID_DECIMAL');
  const negative = text.startsWith('-');
  const [whole = '', fraction = ''] = (negative ? text.slice(1) : text).split('.');
  return Object.freeze({ magnitude: BigInt(whole + fraction), scale: fraction.length, negative });
}
/** Lossless source serialization, including trailing zeros and the sign of negative zero. */
export function serializeDecimal(value: ScaledDecimal): string {
  checkScale(value.scale);
  checkInteger(value.magnitude);
  if (value.magnitude < 0n || typeof value.negative !== 'boolean')
    throw new ArithmeticError('INVALID_DECIMAL');
  const digits = value.magnitude.toString().padStart(value.scale + 1, '0');
  return `${value.negative ? '-' : ''}${value.scale ? `${digits.slice(0, -value.scale)}.${digits.slice(-value.scale)}` : digits}`;
}
export function rational(numerator: bigint, denominator = 1n): Rational {
  checkInteger(numerator);
  checkInteger(denominator);
  if (denominator === 0n) throw new ArithmeticError('DIVISION_BY_ZERO');
  if (denominator < 0n) {
    numerator = -numerator;
    denominator = -denominator;
  }
  let a = abs(numerator),
    b = denominator;
  while (b) {
    const remainder = a % b;
    a = b;
    b = remainder;
  }
  return Object.freeze({ numerator: numerator / a, denominator: denominator / a });
}
export function decimalRational(text: string): Rational {
  const value = parseDecimal(text);
  return rational(value.negative ? -value.magnitude : value.magnitude, 10n ** BigInt(value.scale));
}
function checked(value: Rational): Rational {
  return rational(value.numerator, value.denominator);
}
export function add(left: Rational, right: Rational): Rational {
  const a = checked(left),
    b = checked(right);
  return rational(
    a.numerator * b.denominator + b.numerator * a.denominator,
    a.denominator * b.denominator,
  );
}
export function subtract(left: Rational, right: Rational): Rational {
  const b = checked(right);
  return add(left, { numerator: -b.numerator, denominator: b.denominator });
}
export function multiply(left: Rational, right: Rational): Rational {
  const a = checked(left),
    b = checked(right);
  return rational(a.numerator * b.numerator, a.denominator * b.denominator);
}
export function divide(left: Rational, right: Rational): Rational {
  const a = checked(left),
    b = checked(right);
  if (!b.numerator) throw new ArithmeticError('DIVISION_BY_ZERO');
  return rational(a.numerator * b.denominator, a.denominator * b.numerator);
}
export function compare(left: Rational, right: Rational): -1 | 0 | 1 {
  const a = checked(left),
    b = checked(right);
  const difference = a.numerator * b.denominator - b.numerator * a.denominator;
  return difference === 0n ? 0 : difference < 0n ? -1 : 1;
}
export function sum(values: readonly string[]): Rational {
  if (values.length > EXACT_LIMITS.rows) throw new ArithmeticError('ARITHMETIC_LIMIT');
  return values.reduce((total, value) => add(total, decimalRational(value)), rational(0n));
}
export function mean(values: readonly string[]): Rational {
  if (!values.length) throw new ArithmeticError('EMPTY_SERIES');
  return divide(sum(values), rational(BigInt(values.length)));
}
/** Canonical exact decimal when terminating; recurring fractions remain fractions, never approximations. */
export function exactDecimal(value: Rational): string | null {
  const result = checked(value);
  let denominator = result.denominator,
    twos = 0,
    fives = 0;
  while (denominator % 2n === 0n) {
    denominator /= 2n;
    twos++;
  }
  while (denominator % 5n === 0n) {
    denominator /= 5n;
    fives++;
  }
  if (denominator !== 1n) return null;
  const scale = Math.max(twos, fives);
  checkScale(scale);
  const magnitude = abs(result.numerator) * (10n ** BigInt(scale) / result.denominator);
  const text = serializeDecimal({ magnitude, scale, negative: result.numerator < 0n });
  return scale ? text.replace(/0+$/, '').replace(/\.$/, '') : text;
}
/** Explicit display-only policy. No formatter participates in DMA decisions. */
export function formatRational(
  value: Rational,
  options: { fractionDigits: number; rounding: 'TRUNCATE' | 'HALF_UP' | 'HALF_EVEN' },
): string {
  checkScale(options.fractionDigits);
  if (!['TRUNCATE', 'HALF_UP', 'HALF_EVEN'].includes(options.rounding))
    throw new ArithmeticError('INVALID_FORMAT');
  const result = checked(value),
    scaled = abs(result.numerator) * 10n ** BigInt(options.fractionDigits);
  let rounded = scaled / result.denominator;
  const twiceRemainder = (scaled % result.denominator) * 2n;
  if (
    options.rounding !== 'TRUNCATE' &&
    (twiceRemainder > result.denominator ||
      (twiceRemainder === result.denominator &&
        (options.rounding === 'HALF_UP' || rounded % 2n === 1n)))
  )
    rounded++;
  return serializeDecimal({
    magnitude: rounded,
    scale: options.fractionDigits,
    negative: result.numerator < 0n && rounded !== 0n,
  });
}
export function serializeRational(value: Rational): ExactRationalDto {
  const result = checked(value);
  return exactRationalSchema.parse({
    numerator: result.numerator.toString(),
    denominator: result.denominator.toString(),
  });
}
