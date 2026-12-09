import { PortfolioError } from '@darvas/database';
import type { createPortfolioRepository } from '@darvas/database';
import { allocationDtoSchema, portfolioDtoSchema } from '@darvas/contracts';
import type {
  AllocationTargetRecord,
  PortfolioRecord,
  MarketReferencePolicy,
} from '@darvas/contracts';

export interface PortfolioDependencies {
  repository(): Promise<ReturnType<typeof createPortfolioRepository>>;
  policy(): MarketReferencePolicy;
}
export class PortfolioApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: {
      portfolioVersion: number;
      streamRevision?: number;
      financialCommandRevision?: number;
      allocationRevision?: number;
      positionRevision?: number;
      targetRevision?: number;
      tradeRevision?: number;
      chargeRevision?: number;
      accountingRevision?: number;
    },
  ) {
    super(message);
  }
}
export async function portfolioOperation<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof PortfolioApiError) throw error;
    if (error instanceof PortfolioError) {
      const errors: Record<string, [number, string]> = {
        OUTCOME_NOT_APPLIED: [
          409,
          'A validated applied capital outcome is required before advancement.',
        ],
        SEQUENCE_ALREADY_ADVANCED: [409, 'The sequence has already been advanced.'],
        SEQUENCE_NOT_SUPPORTED: [
          409,
          'This operation is not supported for this declared sequence.',
        ],
        SEQUENCE_ALREADY_APPLIED: [
          409,
          'This closed position already has an applied capital outcome.',
        ],
        INCOMPLETE_ACTUAL_CHARGES: [
          409,
          'Every execution requires FINAL actual charges before capital application.',
        ],
        ALLOCATION_HISTORY_UNAVAILABLE: [409, 'The complete allocation origin requires review.'],
        ALLOCATION_LIMIT: [409, 'The updated allocation exceeds the supported monetary bound.'],
        POSITION_NOT_CLOSED: [409, 'This operation requires a closed position.'],
        POSITION_CLOSED: [409, 'This position is already closed.'],
        NO_OPEN_POSITION: [409, 'An open position is required.'],
        PARTIAL_SALE_NOT_SUPPORTED: [
          409,
          'Only the complete open quantity can be recorded as a sale.',
        ],
        SALE_QUANTITY_MISMATCH: [409, 'Sale quantity must equal the complete open quantity.'],
        SALE_BELOW_TARGET: [409, 'The declared sale price is below the exact current target.'],
        REFERENCE_REVIEW_REQUIRED: [409, 'The stock reference or execution units require review.'],
        ALLOCATION_UNINITIALIZED: [
          409,
          'Initialize an explicit stock allocation before recording a purchase.',
        ],
        UNIT_COMPATIBILITY_UNKNOWN: [
          409,
          'Unit compatibility requires review. Nothing was recorded.',
        ],
        TRIGGER_LINK_UNAVAILABLE: [
          409,
          'Trusted trigger linking is unavailable. Use an explicitly unlinked manual record.',
        ],
        DUPLICATE_EXECUTION: [409, 'This execution identifier has already been recorded.'],
        RECORD_POLICY_UNSUPPORTED: [
          409,
          'This record uses an incompatible policy and requires review.',
        ],
        RECONCILIATION_REQUIRED: [
          409,
          'The financial history requires a separately reviewed reconciliation before further changes.',
        ],
        PREVIOUS_ACCOUNTING_INCOMPLETE: [409, 'Previous sequence accounting requires review.'],
        HISTORY_CAPACITY_EXCEEDED: [
          409,
          'The complete position history exceeds the supported bound. Review is required.',
        ],
        FUTURE_EXECUTION: [422, 'The declared execution cannot be in the future.'],
        EXECUTION_ORDER_UNKNOWN: [
          409,
          'A later, strictly ordered execution timestamp is required.',
        ],
        RECORDED_TIME_OUT_OF_ORDER: [409, 'Recorded time conflicts with existing history.'],
        QUANTITY_LIMIT: [422, 'The total quantity exceeds the supported bound.'],
        UNAUTHORIZED: [401, 'Please sign in to continue.'],
        NOT_FOUND: [404, 'The requested resource was not found.'],
        PORTFOLIO_VALIDATION_FAILED: [422, 'Request validation failed.'],
        VERSION_CONFLICT: [409, 'The resource changed. Refresh before submitting a new command.'],
        IDEMPOTENCY_CONFLICT: [409, 'This idempotency key was used for a different request.'],
        ALREADY_EXISTS: [409, 'A matching portfolio or allocation already exists.'],
        ALREADY_INITIALIZED: [
          409,
          'This stock allocation is already initialized. Rebasing is unavailable.',
        ],
        PORTFOLIO_NOT_ACTIVE: [409, 'This portfolio is not active.'],
        REVISION_CAPACITY: [409, 'This resource requires operator review before further changes.'],
        STOCK_REFERENCE_UNAVAILABLE: [
          503,
          'The active stock reference is unavailable or is not approved.',
        ],
        COMMAND_OUTCOME_UNCERTAIN: [
          503,
          'The outcome is uncertain. Retain the same idempotency key and payload when retrying.',
        ],
      };
      const mapped = errors[error.code];
      if (mapped)
        throw new PortfolioApiError(
          mapped[0],
          error.code === 'PORTFOLIO_VALIDATION_FAILED' ? 'VALIDATION_ERROR' : error.code,
          mapped[1],
          error.code === 'VERSION_CONFLICT' ? error.versions : undefined,
        );
    }
    throw new PortfolioApiError(
      503,
      'PORTFOLIO_STORAGE_UNAVAILABLE',
      'Private portfolio storage is unavailable or requires explicit operator preparation.',
    );
  }
}
export const portfolioDto = (p: PortfolioRecord) =>
  portfolioDtoSchema.parse({
    id: p.portfolioId,
    ownerId: p.ownerId,
    name: p.name,
    type: p.type,
    status: p.status,
    version: p.version,
  });
export function paiseToRupees(value: string | null) {
  if (value === null) return null;
  const text = value.padStart(3, '0');
  return `${text.slice(0, -2)}.${text.slice(-2)}`;
}
/** Validated decimal text only; exact conversion to the existing integer-paise contract. */
export function rupeesToPaise(value: string) {
  const [whole = '', fraction = ''] = value.split('.');
  return BigInt(whole + fraction.padEnd(2, '0')).toString();
}
export const allocationDto = (a: AllocationTargetRecord, portfolioVersion: number) =>
  allocationDtoSchema.parse({
    portfolioId: a.portfolioId,
    stockId: a.stockId,
    currency: 'INR',
    initialTargetPaise: a.initialTargetPaise,
    currentTargetPaise: a.currentTargetPaise,
    initialTarget: paiseToRupees(a.initialTargetPaise),
    currentTarget: paiseToRupees(a.currentTargetPaise),
    allocationRevision: a.allocationRevision,
    streamRevision: a.streamRevision,
    financialCommandRevision: a.financialCommandRevision,
    portfolioVersion,
    status: a.capitalPhase,
    planningOnly: true,
    screeningReady: false,
  });
