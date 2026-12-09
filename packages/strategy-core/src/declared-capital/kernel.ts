import { PORTFOLIO_REVISION_LIMIT } from '@darvas/contracts';
import type { PositionExactAmount } from '@darvas/contracts';
import { rational, decimalRational } from '../math/exact.js';
import { closedSequenceArithmetic, serializePortfolioAmount as amount } from '../math/portfolio.js';
import { DeclaredPurchaseError } from '../declared-purchases/index.js';
export const nextCapitalRevision = (v: number) =>
  v < PORTFOLIO_REVISION_LIMIT
    ? v + 1
    : (() => {
        throw new DeclaredPurchaseError('REVISION_CAPACITY');
      })();
/** Exact accounting/posting only; grants no history, identity or mutation authority. */
export function capitalAmounts(
  purchaseNotional: PositionExactAmount,
  quantity: string,
  price: string,
  buyCharges: PositionExactAmount,
  sellCharges: PositionExactAmount,
  previousTargetPaise: string,
) {
  const ratio = (x: PositionExactAmount) =>
    rational(BigInt(x.value.numerator), BigInt(x.value.denominator));
  const calculated = closedSequenceArithmetic(
    ratio(purchaseNotional),
    BigInt(quantity),
    decimalRational(price),
    ratio(buyCharges),
    ratio(sellCharges),
  );
  const newTargetPaise = (
    BigInt(previousTargetPaise) + BigInt(calculated.postedIncrementPaise)
  ).toString();
  if (newTargetPaise.length > 40) throw new DeclaredPurchaseError('ALLOCATION_LIMIT');
  return {
    exactIncrement: amount(calculated.increment),
    postedIncrementPaise: calculated.postedIncrementPaise,
    roundingDifference: amount(calculated.roundingDifference),
    newTargetPaise,
  };
}
