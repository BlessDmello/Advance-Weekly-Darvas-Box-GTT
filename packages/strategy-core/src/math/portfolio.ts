import { EXACT_LIMITS } from '@darvas/contracts';
import type { PositionExactAmount } from '@darvas/contracts';
import {
  ArithmeticError,
  add,
  compare,
  divide,
  exactDecimal,
  multiply,
  rational,
  serializeRational,
  subtract,
} from './exact.js';
import type { Rational } from './exact.js';

/** Arithmetic only: these helpers validate no execution, ownership, units or closure evidence. */
export function serializePortfolioAmount(value: Rational): PositionExactAmount {
  let text: string | null = null;
  try {
    text = exactDecimal(value);
  } catch (error) {
    if (
      !(error instanceof ArithmeticError) ||
      !['INVALID_FORMAT', 'ARITHMETIC_LIMIT'].includes(error.code)
    )
      throw error;
  }
  return {
    value: serializeRational(value),
    exactDecimal: text !== null && text.length <= EXACT_LIMITS.decimalCharacters ? text : null,
  };
}

/** Caller establishes compatible units and validated positive whole-share quantities/prices. */
export function purchaseArithmetic(
  previousQuantity: bigint,
  previousNotional: Rational,
  quantity: bigint,
  price: Rational,
) {
  if (
    typeof previousQuantity !== 'bigint' ||
    typeof quantity !== 'bigint' ||
    previousQuantity < 0n ||
    quantity <= 0n ||
    compare(previousNotional, rational(0n)) < 0 ||
    compare(price, rational(0n)) <= 0
  )
    throw new ArithmeticError('INVALID_RATIONAL');
  const totalQuantity = previousQuantity + quantity;
  const notional = add(previousNotional, multiply(rational(quantity), price));
  const average = divide(notional, rational(totalQuantity));
  return {
    quantity: totalQuantity,
    notional,
    average,
    target: multiply(average, rational(53n, 50n)),
  };
}

/** ADR 0015 arithmetic only. Does not finalize charges or authorize/apply a capital outcome. */
export function closedAccountingAmounts(
  purchaseNotional: Rational,
  saleQuantity: bigint,
  salePrice: Rational,
  buyCharges: Rational,
  sellCharges: Rational,
) {
  if (
    typeof saleQuantity !== 'bigint' ||
    saleQuantity <= 0n ||
    compare(purchaseNotional, rational(0n)) <= 0 ||
    compare(salePrice, rational(0n)) <= 0 ||
    compare(buyCharges, rational(0n)) < 0 ||
    compare(sellCharges, rational(0n)) < 0
  )
    throw new ArithmeticError('INVALID_RATIONAL');
  const proceeds = multiply(rational(saleQuantity), salePrice);
  const gross = subtract(proceeds, purchaseNotional);
  const net = subtract(subtract(gross, buyCharges), sellCharges);
  const sign = compare(net, rational(0n));
  return {
    proceeds,
    gross,
    net,
    gainClassification:
      sign > 0 ? ('POSITIVE' as const) : sign < 0 ? ('NEGATIVE' as const) : ('ZERO' as const),
  };
}

/** Existing capital posting boundary; declared net accounting does not call this helper. */
export function closedSequenceArithmetic(
  purchaseNotional: Rational,
  saleQuantity: bigint,
  salePrice: Rational,
  buyCharges: Rational,
  sellCharges: Rational,
) {
  const amounts = closedAccountingAmounts(
    purchaseNotional,
    saleQuantity,
    salePrice,
    buyCharges,
    sellCharges,
  );
  const { proceeds, gross, net, gainClassification } = amounts;
  const sign = compare(net, rational(0n));
  const increment = sign > 0 ? divide(net, rational(3n)) : rational(0n);
  // Positive increment only: exact HALF_UP at the sole approved capital posting boundary.
  const scaled = increment.numerator * 100n;
  const posted =
    scaled / increment.denominator +
    ((scaled % increment.denominator) * 2n >= increment.denominator ? 1n : 0n);
  return {
    proceeds,
    gross,
    net,
    increment,
    postedIncrementPaise: posted.toString(),
    roundingDifference: subtract(rational(posted, 100n), increment),
    gainClassification,
  };
}
