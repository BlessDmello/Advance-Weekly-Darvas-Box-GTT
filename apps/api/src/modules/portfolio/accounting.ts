import {
  thirdSequenceChargeAuditDtoSchema,
  DECLARED_THIRD_SEQUENCE_ACCOUNTING_POLICY_VERSION,
} from '@darvas/contracts';
import {
  currentDeclaredTradeDtoSchema,
  currentTradeAuditDtoSchema,
  chargeAuditDtoSchema,
  successorChargeAuditDtoSchema,
  DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION,
} from '@darvas/contracts';
import { tradeDto, tradeAuditDto } from './purchases.js';
export function currentTradeDto(value: unknown) {
  const v = value as Parameters<typeof tradeDto>[0] & {
    currentCharges?: unknown;
    accountingRevision?: number;
  };
  // Original posting DTOs/receipts retain their exact schemas. This is a read projection only.
  const original = tradeDto({ ...v, revision: 1, chargeRevision: 1 });
  return currentDeclaredTradeDtoSchema.parse({
    ...original,
    revision: v.revision,
    chargeRevision: v.chargeRevision,
    currentCharges: v.currentCharges ?? v.source.charges,
    accountingRevision: v.accountingRevision ?? null,
  });
}
export function currentAuditDto(value: unknown) {
  const v = value as { action: string; policyVersion: string };
  if (v.action !== 'CHARGES_REVISED') return tradeAuditDto(value);
  const keys = Object.keys(
    (v.policyVersion === DECLARED_THIRD_SEQUENCE_ACCOUNTING_POLICY_VERSION
      ? thirdSequenceChargeAuditDtoSchema
      : v.policyVersion === DECLARED_SUCCESSOR_ACCOUNTING_POLICY_VERSION
        ? successorChargeAuditDtoSchema
        : chargeAuditDtoSchema
    ).shape,
  );
  return currentTradeAuditDtoSchema.parse(
    Object.fromEntries(keys.map((k) => [k, (value as Record<string, unknown>)[k]])),
  );
}
