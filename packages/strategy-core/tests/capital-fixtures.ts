import {
  capitalCommandSchema,
  capitalStateSchema,
  CAPITAL_POLICY_VERSION,
} from '@darvas/contracts';
import type {
  CapitalState,
  ActualChargeRecord,
  CapitalCommand,
  PositionState,
} from '@darvas/contracts';
import { capitalAllocation, positions } from '@darvas/strategy-core';
import {
  syntheticPositionIdentity,
  syntheticPositionBasis,
  purchaseCommand,
  observationCommand,
  saleCommand,
  positionCommandId,
} from './position-fixtures.js';

// Artificial book entries only. No broker, NSE, fee-rate or source-workbook authority.
export const capitalIdentity = {
  ownerId: syntheticPositionIdentity.ownerId,
  portfolioId: syntheticPositionIdentity.portfolioId,
  stock: syntheticPositionIdentity.stock,
};
export const capitalAt = '2026-12-30T12:00:00Z';
export const emptyCapital = () =>
  capitalAllocation.createCapitalState({
    identity: capitalIdentity,
    basis: syntheticPositionBasis,
  });
export function command(
  state: unknown,
  type: CapitalCommand['type'],
  fields: Record<string, unknown> = {},
): CapitalCommand {
  const current = capitalStateSchema.parse(state);
  return capitalCommandSchema.parse({
    policyVersion: CAPITAL_POLICY_VERSION,
    commandId: positionCommandId(1000 + current.revision),
    identity: capitalIdentity,
    basis: syntheticPositionBasis,
    expectedRevision: current.revision,
    recordedAt: capitalAt,
    type,
    ...fields,
  });
}
export function apply(
  state: unknown,
  type: CapitalCommand['type'],
  fields: Record<string, unknown> = {},
) {
  return capitalAllocation.reduceCapitalState({ state, command: command(state, type, fields) });
}
export const initialized = (initialTargetPaise = '5000000') =>
  apply(emptyCapital(), 'INITIALIZE_ALLOCATION', { initialTargetPaise }).state;
export function sequence(n = 0, quantity = '1', buyPrice = '100', sellPrice = '106') {
  const identity = { ...syntheticPositionIdentity, positionId: (n + 4).toString(16).repeat(24) };
  const date = (offset: number) =>
    new Date(Date.UTC(2026, 10, 23 + n * 3 + offset)).toISOString().slice(0, 10);
  let state = positions.createPositionState({ identity, basis: syntheticPositionBasis });
  const buy = { ...purchaseCommand(10 * n + 1, 0, date(0), quantity, buyPrice), identity };
  state = positions.reducePositionState({ state, command: buy }).state;
  const open = state;
  const touch = { ...observationCommand(1, 1, date(1), sellPrice, 10 * n + 2), identity };
  state = positions.reducePositionState({ state, command: touch }).state;
  const touched = state;
  const sale = { ...saleCommand(state, sellPrice, quantity, date(2), 10 * n + 3), identity };
  const closed = positions.reducePositionState({ state, command: sale });
  if (closed.status !== 'APPLIED') throw new Error('Invalid artificial full-sale fixture.');
  return { open, touched, closed: closed.state };
}
export function charge(
  position: unknown,
  index: number,
  amount: string | null = '0',
  revision = 1,
): ActualChargeRecord {
  const current = positions.validatePositionAccounting(position);
  const executions = current.events.filter((event) => event.command.type !== 'OBSERVE_TARGET');
  const execution = executions[index]!;
  if (execution.command.type === 'OBSERVE_TARGET') throw new Error('Expected artificial fill.');
  return {
    policyVersion: CAPITAL_POLICY_VERSION,
    identity: capitalIdentity,
    positionId: current.identity.positionId,
    executionId: execution.id,
    executionEvidenceId: execution.command.execution.evidenceId,
    amount,
    completeness: amount === null ? 'INCOMPLETE' : 'FINAL',
    evidenceId: amount === null ? null : `artificial-charge-${index}`,
    revision,
    recordedAt: capitalAt,
    correctionReason: revision > 1 ? 'Synthetic corrected contract note' : null,
  };
}
export function ready(
  buyCharges = '0',
  sellCharges = '0',
  n = 0,
  quantity = '1',
  buyPrice = '100',
  sellPrice = '106',
  initialTargetPaise = '5000000',
) {
  const position = sequence(n, quantity, buyPrice, sellPrice).closed;
  let state = apply(initialized(initialTargetPaise), 'SYNC_POSITION', { position }).state;
  state = apply(state, 'RECORD_CHARGES', { record: charge(position, 0, buyCharges) }).state;
  state = apply(state, 'RECORD_CHARGES', { record: charge(position, 1, sellCharges) }).state;
  return state;
}
export function outcomeCommand(state: unknown) {
  const current = capitalStateSchema.parse(state);
  const assessed = capitalAllocation.assessClosedSequence(current);
  return command(current, 'APPLY_OUTCOME', {
    positionId: current.position!.identity.positionId,
    expectedPositionRevision: current.position!.revision,
    chargeBindings: assessed.accounting?.lineage.chargeBindings ?? [
      { executionId: current.position!.events[0]!.id, revision: 1 },
      { executionId: current.position!.events.at(-1)!.id, revision: 1 },
    ],
  });
}
export function post(state: unknown) {
  return capitalAllocation.reduceCapitalState({ state, command: outcomeCommand(state) });
}
export function sync(state: unknown, position: unknown) {
  return apply(state, 'SYNC_POSITION', { position });
}
export const mutable = (state: unknown): CapitalState => capitalStateSchema.parse(state);
export const mutablePosition = (state: unknown): PositionState =>
  JSON.parse(JSON.stringify(state)) as PositionState;
