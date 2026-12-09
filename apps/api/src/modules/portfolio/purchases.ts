import {
  DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION,
  declaredThirdSequenceSaleDtoSchema,
  declaredThirdSequenceClosedDtoSchema,
  declaredThirdSequenceSaleAuditDtoSchema,
} from '@darvas/contracts';
import type {
  DeclaredThirdSequenceSale,
  DeclaredThirdSequenceClosedPosition,
} from '@darvas/contracts';
import {
  DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION,
  declaredThirdSequenceTradeDtoSchema,
  declaredThirdSequencePositionDtoSchema,
  declaredThirdSequenceAuditDtoSchema,
} from '@darvas/contracts';
import type { DeclaredThirdSequenceTrade, DeclaredThirdSequencePosition } from '@darvas/contracts';
import {
  DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION,
  declaredSuccessorSaleDtoSchema,
  declaredSuccessorClosedDtoSchema,
  declaredSuccessorSaleAuditDtoSchema,
} from '@darvas/contracts';
import type { DeclaredSuccessorSale, DeclaredSuccessorClosedPosition } from '@darvas/contracts';
import {
  DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION,
  declaredSuccessorTradeDtoSchema,
  declaredSuccessorPositionDtoSchema,
  declaredSuccessorAuditDtoSchema,
  declaredPurchaseTradeDtoSchema,
  declaredSaleTradeDtoSchema,
  declaredOpenPositionDtoSchema,
  declaredClosedPositionDtoSchema,
  declaredPurchaseAuditDtoSchema,
  declaredSaleAuditDtoSchema,
} from '@darvas/contracts';
import type {
  DeclaredSuccessorTrade,
  DeclaredSuccessorPosition,
  DeclaredTrade,
  DeclaredSale,
  DeclaredPosition,
  DeclaredClosedPosition,
} from '@darvas/contracts';
const select = (keys: string[], v: object) =>
  Object.fromEntries(keys.map((k) => [k, (v as Record<string, unknown>)[k]]));
export function tradeDto(
  value:
    | DeclaredTrade
    | DeclaredSale
    | DeclaredSuccessorTrade
    | DeclaredSuccessorSale
    | DeclaredThirdSequenceTrade
    | DeclaredThirdSequenceSale,
) {
  const schema =
    value.policyVersion === DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION
      ? declaredThirdSequenceSaleDtoSchema
      : value.policyVersion === DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION
        ? declaredThirdSequenceTradeDtoSchema
        : value.policyVersion === DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION
          ? declaredSuccessorSaleDtoSchema
          : value.policyVersion === DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION
            ? declaredSuccessorTradeDtoSchema
            : value.side === 'SELL'
              ? declaredSaleTradeDtoSchema
              : declaredPurchaseTradeDtoSchema;
  return schema.parse(select(Object.keys(schema.shape), value));
}
export function positionDto(
  value:
    | DeclaredPosition
    | DeclaredClosedPosition
    | DeclaredSuccessorPosition
    | DeclaredSuccessorClosedPosition
    | DeclaredThirdSequencePosition
    | DeclaredThirdSequenceClosedPosition,
) {
  const schema =
    value.policyVersion === DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION
      ? declaredThirdSequenceClosedDtoSchema
      : value.policyVersion === DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION
        ? declaredThirdSequencePositionDtoSchema
        : value.policyVersion === DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION
          ? declaredSuccessorClosedDtoSchema
          : value.policyVersion === DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION
            ? declaredSuccessorPositionDtoSchema
            : value.status === 'CLOSED'
              ? declaredClosedPositionDtoSchema
              : declaredOpenPositionDtoSchema;
  return schema.parse(select(Object.keys(schema.shape), value));
}
export function tradeAuditDto(value: unknown) {
  const v = value as {
    after:
      | DeclaredTrade
      | DeclaredSale
      | DeclaredSuccessorTrade
      | DeclaredSuccessorSale
      | DeclaredThirdSequenceTrade
      | DeclaredThirdSequenceSale;
  };
  const schema =
    v.after.policyVersion === DECLARED_THIRD_SEQUENCE_CLOSURE_POLICY_VERSION
      ? declaredThirdSequenceSaleAuditDtoSchema
      : v.after.policyVersion === DECLARED_THIRD_SEQUENCE_PURCHASE_POLICY_VERSION
        ? declaredThirdSequenceAuditDtoSchema
        : v.after.policyVersion === DECLARED_SUCCESSOR_CLOSURE_POLICY_VERSION
          ? declaredSuccessorSaleAuditDtoSchema
          : v.after.policyVersion === DECLARED_SUCCESSOR_PURCHASE_POLICY_VERSION
            ? declaredSuccessorAuditDtoSchema
            : v.after.side === 'SELL'
              ? declaredSaleAuditDtoSchema
              : declaredPurchaseAuditDtoSchema;
  return schema.parse({ ...select(Object.keys(schema.shape), v), after: tradeDto(v.after) });
}
