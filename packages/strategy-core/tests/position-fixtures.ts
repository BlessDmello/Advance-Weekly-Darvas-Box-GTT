import { POSITION_POLICY_VERSION, positionStateSchema } from '@darvas/contracts';
import type {
  PositionIdentity,
  PositionBasis,
  PositionCommand,
  PositionState,
  FrozenAnalysis,
  TradingSession,
} from '@darvas/contracts';
import { positions } from '@darvas/strategy-core';

// Entirely artificial identities, evidence, sessions and prices. No NSE approval or broker records.
export const syntheticPositionIdentity: PositionIdentity = {
  ownerId: '1'.repeat(24),
  portfolioId: '2'.repeat(24),
  positionId: '4'.repeat(24),
  stock: { stockId: 'a'.repeat(24), exchange: 'NSE', symbol: 'SYNTH&TEST', series: 'EQ' },
};
export const syntheticPositionBasis: PositionBasis = {
  currency: 'INR',
  executionPriceBasis: 'AS_EXECUTED',
  corporateActionVersion: 'artificial-no-action-epoch-v1',
  quoteUnitVersion: 'synthetic-quote-units-v1',
  referenceVersion: 'synthetic-position-reference-v1',
  calendarSource: 'ARTIFICIAL position calendar',
  calendarVersion: 'synthetic-position-calendar-v1',
};
export const positionCommandId = (n: number) =>
  `00000000-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
export function positionSession(date: string): TradingSession {
  return {
    exchange: 'NSE',
    sessionDate: date,
    isOpen: true,
    sessionType: 'REGULAR',
    closeTimeLocal: '15:30',
    timezone: 'Asia/Kolkata',
    calendarSource: syntheticPositionBasis.calendarSource,
    calendarVersion: syntheticPositionBasis.calendarVersion,
  };
}
export function emptyPosition() {
  return positions.createPositionState({
    identity: syntheticPositionIdentity,
    basis: syntheticPositionBasis,
  });
}
export function purchaseCommand(
  n = 1,
  revision = 0,
  date = '2026-11-23',
  quantity = '1',
  price = '100.00',
  at = '04:00:00',
): Extract<PositionCommand, { type: 'CONFIRM_PURCHASE' }> {
  return {
    policyVersion: POSITION_POLICY_VERSION,
    commandId: positionCommandId(n),
    identity: structuredClone(syntheticPositionIdentity),
    basis: { ...syntheticPositionBasis },
    expectedRevision: revision,
    recordedAt: `${date}T10:10:00Z`,
    type: 'CONFIRM_PURCHASE',
    manuallyConfirmed: true,
    execution: {
      quantity,
      price,
      executedAt: `${date}T${at}Z`,
      verified: true,
      evidenceId: `synthetic-fill-${n}`,
      session: positionSession(date),
      sessionOpenedAt: `${date}T03:45:00Z`,
    },
  };
}
export function observationCommand(
  revision = 1,
  targetRevision = 1,
  date = '2026-11-24',
  high = '106',
  n = 2,
): Extract<PositionCommand, { type: 'OBSERVE_TARGET' }> {
  return {
    policyVersion: POSITION_POLICY_VERSION,
    commandId: positionCommandId(n),
    identity: structuredClone(syntheticPositionIdentity),
    basis: { ...syntheticPositionBasis },
    expectedRevision: revision,
    recordedAt: `${date}T10:10:00Z`,
    type: 'OBSERVE_TARGET',
    targetRevision,
    observation: {
      observationId: `synthetic-bar-${date}`,
      corporateActionVersion: syntheticPositionBasis.corporateActionVersion,
      quoteUnitVersion: syntheticPositionBasis.quoteUnitVersion,
      high,
      verified: true,
      executionUnitsVerified: true,
      context: {
        stock: structuredClone(syntheticPositionIdentity.stock),
        datasetRevision: 7,
        contentHash: 'b'.repeat(64),
        calendarSource: syntheticPositionBasis.calendarSource,
        calendarVersion: syntheticPositionBasis.calendarVersion,
        referenceVersion: syntheticPositionBasis.referenceVersion,
        priceBasis: 'RAW',
        adjustmentVersion: null,
      },
      session: positionSession(date),
      sessionOpenedAt: `${date}T03:45:00Z`,
      completedAt: `${date}T10:00:00Z`,
      availableAt: `${date}T10:05:00Z`,
      touchTiming: null,
    },
  };
}
type SuppliedState = PositionState | FrozenAnalysis<PositionState>;
export function applyPosition(state: SuppliedState, command: PositionCommand) {
  return positions.reducePositionState({ state, command });
}
export function purchasedPosition(price = '100.00', quantity = '1') {
  return applyPosition(emptyPosition(), purchaseCommand(1, 0, '2026-11-23', quantity, price)).state;
}
export function touchedPosition() {
  return applyPosition(purchasedPosition(), observationCommand()).state;
}
export function saleCommand(
  state = touchedPosition(),
  price = '106',
  quantity = state.openQuantity,
  date = '2026-11-25',
  n = 3,
): Extract<PositionCommand, { type: 'CONFIRM_FULL_SALE' }> {
  const source = purchaseCommand(n, state.revision, date, quantity, price);
  return { ...source, type: 'CONFIRM_FULL_SALE', targetTouchEventId: state.activeTargetTouchId };
}
/** Independently specified 256 one-share purchases at 100: total 25600, mean 100, target 106. */
export function capacityPosition(): PositionState {
  const state = positionStateSchema.parse(purchasedPosition('100', '1'));
  const identity = syntheticPositionIdentity;
  const events = Array.from({ length: 256 }, (_, i) => {
    const minutes = 225 + i;
    const at = `${Math.floor(minutes / 60)
      .toString()
      .padStart(2, '0')}:${(minutes % 60).toString().padStart(2, '0')}:00`;
    const command = purchaseCommand(i + 1, i, '2026-11-23', '1', '100', at);
    return {
      ...state.events[0]!,
      id: JSON.stringify([
        POSITION_POLICY_VERSION,
        identity.ownerId,
        identity.portfolioId,
        identity.positionId,
        identity.stock.stockId,
        command.commandId,
      ]),
      command,
      positionRevision: i + 1,
      targetRevision: i + 1,
      openQuantity: (i + 1).toString(),
    };
  });
  return {
    ...state,
    revision: 256,
    purchasedQuantity: '256',
    openQuantity: '256',
    purchaseNotional: { value: { numerator: '25600', denominator: '1' }, exactDecimal: '25600' },
    target: {
      ...state.target!,
      revision: 256,
      createdPositionRevision: 256,
      quantity: '256',
      effectiveAt: '2026-11-23T08:00:00Z',
    },
    openedAt: '2026-11-23T03:45:00Z',
    lastExecutionAt: '2026-11-23T08:00:00Z',
    events,
  };
}
