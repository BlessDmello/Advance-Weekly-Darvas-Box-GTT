import { z } from 'zod';
import {
  marketObjectIdSchema as id,
  marketHashSchema as hash,
  marketTimestampSchema as at,
} from './market-data.js';
import {
  portfolioRevisionSchema as revision,
  portfolioExactAmountSchema as amount,
} from './portfolio.js';
import {
  manualExpectedRevisionsSchema,
  manualRecordingAssuranceSchema,
} from './manual-recording.js';
import { declaredExecutionSourceSchema } from './declared-purchases.js';
import { declaredCloseInputSchema, DECLARED_EXECUTION_LIMIT } from './declared-closures.js';

export const DECLARED_ACCOUNTING_POLICY_VERSION = 'declared-charge-accounting-exact-v1' as const;
export const DECLARED_CHARGE_OPERATION = 'AMEND_DECLARED_CHARGES' as const;
export const DECLARED_AMENDMENT_LIMIT = 1024;
export const DECLARED_ACCOUNTING_PAYLOAD_LIMIT = 4_194_304;
const uuid = z.uuid().regex(/^[0-9a-f-]+$/);
export const declaredChargeStatementSchema = declaredExecutionSourceSchema.shape.charges;
export const declaredChargeRequestSchema = z
  .object({
    reason: z.string().trim().min(1).max(500),
    changes: z.object({ charges: declaredChargeStatementSchema }).strict(),
    expectedRevisions: manualExpectedRevisionsSchema,
    expectedTradeRevision: revision.min(1).max(DECLARED_AMENDMENT_LIMIT + 1),
    expectedChargeRevision: revision.min(1).max(DECLARED_AMENDMENT_LIMIT + 1),
    expectedAccountingRevision: revision.max(DECLARED_AMENDMENT_LIMIT),
  })
  .strict();
export const declaredChargeCommandSchema = z
  .object({
    eventId: uuid,
    auditEventId: uuid,
    tradeId: id,
    request: declaredChargeRequestSchema,
    recordedAt: at,
    financialCommandRevision: revision.min(1),
  })
  .strict();
export const declaredChargeViewSchema = z
  .object({
    tradeId: id,
    revision: revision.min(1).max(DECLARED_AMENDMENT_LIMIT + 1),
    chargeRevision: revision.min(1).max(DECLARED_AMENDMENT_LIMIT + 1),
    currentCharges: declaredChargeStatementSchema,
  })
  .strict()
  .refine((v) => v.revision === v.chargeRevision);
export const declaredAccountingAssessmentSchema = z
  .object({
    policyVersion: z.literal(DECLARED_ACCOUNTING_POLICY_VERSION),
    portfolioId: id,
    stockId: id,
    positionId: id,
    accountingRevision: revision.max(DECLARED_AMENDMENT_LIMIT),
    closureEventId: uuid,
    positionRevision: revision.min(2).max(DECLARED_EXECUTION_LIMIT),
    targetRevision: revision.min(1).max(256),
    availability: z.enum(['AVAILABLE', 'INCOMPLETE']),
    phase: z.enum(['CLOSED_AWAITING_CHARGES', 'READY_TO_FINALIZE']),
    executionCount: z.number().int().min(2).max(DECLARED_EXECUTION_LIMIT),
    finalChargeCount: z.number().int().min(0).max(DECLARED_EXECUTION_LIMIT),
    incompleteChargeCount: z.number().int().min(0).max(DECLARED_EXECUTION_LIMIT),
    purchaseNotional: amount,
    saleProceeds: amount,
    buyCharges: amount.nullable(),
    sellCharges: amount.nullable(),
    grossGain: amount,
    netRealizedGain: amount.nullable(),
    gainClassification: z.enum(['POSITIVE', 'ZERO', 'NEGATIVE']).nullable(),
    capitalApplied: z.literal(false),
    assurance: manualRecordingAssuranceSchema,
  })
  .strict()
  .refine(validDeclaredAccountingAvailability);

const scope = { ownerId: id, familyId: id, portfolioId: id, stockId: id, positionId: id };
export const declaredChargeAuditSchema = z
  .object({
    ...scope,
    policyVersion: z.literal(DECLARED_ACCOUNTING_POLICY_VERSION),
    tradeId: id,
    auditEventId: uuid,
    actorId: id,
    action: z.literal('CHARGES_REVISED'),
    reason: z.string().trim().min(1).max(500),
    fromRevision: revision.min(1),
    toRevision: revision.min(2),
    before: declaredChargeViewSchema,
    after: declaredChargeViewSchema,
    accountingRevision: revision.min(1).max(DECLARED_AMENDMENT_LIMIT),
    eventId: uuid,
    originalEvidenceHash: hash,
    recordedAt: at,
  })
  .strict()
  .refine(validDeclaredChargeAuditBindings);
export const declaredChargeResultSchema = z
  .object({
    operation: z.literal(DECLARED_CHARGE_OPERATION),
    eventId: uuid,
    trade: declaredChargeViewSchema,
    accounting: declaredAccountingAssessmentSchema,
    revisions: manualExpectedRevisionsSchema,
  })
  .strict();
export const declaredChargeEventSchema = z
  .object({
    ...scope,
    policyVersion: z.literal(DECLARED_ACCOUNTING_POLICY_VERSION),
    operation: z.literal(DECLARED_CHARGE_OPERATION),
    eventId: uuid,
    actorId: id,
    keyHash: hash,
    intentHash: hash,
    tradeId: id,
    chargeRevision: revision.min(2).max(DECLARED_AMENDMENT_LIMIT + 1),
    accountingRevision: revision.min(1).max(DECLARED_AMENDMENT_LIMIT),
    streamRevision: revision.min(1),
    financialCommandRevision: revision.min(1),
    command: declaredChargeCommandSchema,
    originalEvidenceHash: hash,
    result: declaredChargeResultSchema,
  })
  .strict()
  .refine(validDeclaredChargeEventBindings);
export const declaredChargeReceiptSchema = z
  .object({
    ...scope,
    policyVersion: z.literal(DECLARED_ACCOUNTING_POLICY_VERSION),
    operation: z.literal(DECLARED_CHARGE_OPERATION),
    keyHash: hash,
    intentHash: hash,
    result: declaredChargeResultSchema,
    auditEventId: uuid,
    committedAt: at,
  })
  .strict()
  .refine(validDeclaredChargeReceiptBindings);
export const declaredAccountingInputSchema = z
  .object({
    base: declaredCloseInputSchema,
    amendments: z.array(declaredChargeCommandSchema).max(DECLARED_AMENDMENT_LIMIT),
  })
  .strict();
export type DeclaredChargeCommand = z.infer<typeof declaredChargeCommandSchema>;
export type DeclaredChargeView = z.infer<typeof declaredChargeViewSchema>;
export type DeclaredChargeEvent = z.infer<typeof declaredChargeEventSchema>;
export type DeclaredChargeAudit = z.infer<typeof declaredChargeAuditSchema>;
export type DeclaredAccountingAssessment = z.infer<typeof declaredAccountingAssessmentSchema>;
export type DeclaredChargeResult = z.infer<typeof declaredChargeResultSchema>;

// Shared structural predicates; policy wrappers retain their own literal policy and lineage schemas.
export function validDeclaredAccountingAvailability(v: {
  availability: string;
  phase: string;
  executionCount: number;
  finalChargeCount: number;
  incompleteChargeCount: number;
  buyCharges: unknown;
  sellCharges: unknown;
  netRealizedGain: unknown;
  gainClassification: unknown;
}) {
  const ready = v.availability === 'AVAILABLE';
  return (
    v.finalChargeCount + v.incompleteChargeCount === v.executionCount &&
    ready === (v.incompleteChargeCount === 0) &&
    ready === (v.phase === 'READY_TO_FINALIZE') &&
    [v.buyCharges, v.sellCharges, v.netRealizedGain, v.gainClassification].every((x) =>
      ready ? x !== null : x === null,
    )
  );
}
export function validDeclaredChargeAuditBindings(v: {
  actorId: string;
  ownerId: string;
  tradeId: string;
  fromRevision: number;
  toRevision: number;
  before: { tradeId: string; revision: number };
  after: { tradeId: string; revision: number };
}) {
  return (
    v.actorId === v.ownerId &&
    v.before.tradeId === v.tradeId &&
    v.after.tradeId === v.tradeId &&
    v.before.revision === v.fromRevision &&
    v.after.revision === v.toRevision &&
    v.toRevision === v.fromRevision + 1
  );
}
export function validDeclaredChargeEventBindings(v: {
  actorId: string;
  ownerId: string;
  eventId: string;
  tradeId: string;
  financialCommandRevision: number;
  chargeRevision: number;
  accountingRevision: number;
  positionId: string;
  portfolioId: string;
  stockId: string;
  streamRevision: number;
  command: { eventId: string; tradeId: string; financialCommandRevision: number };
  result: {
    eventId: string;
    trade: { tradeId: string; chargeRevision: number };
    accounting: {
      accountingRevision: number;
      positionId: string;
      portfolioId: string;
      stockId: string;
    };
    revisions: { streamRevision: number; financialCommandRevision: number };
  };
}) {
  return (
    v.actorId === v.ownerId &&
    v.command.eventId === v.eventId &&
    v.command.tradeId === v.tradeId &&
    v.command.financialCommandRevision === v.financialCommandRevision &&
    v.result.eventId === v.eventId &&
    v.result.trade.tradeId === v.tradeId &&
    v.result.trade.chargeRevision === v.chargeRevision &&
    v.result.accounting.accountingRevision === v.accountingRevision &&
    v.result.accounting.positionId === v.positionId &&
    v.result.accounting.portfolioId === v.portfolioId &&
    v.result.accounting.stockId === v.stockId &&
    v.result.revisions.streamRevision === v.streamRevision &&
    v.result.revisions.financialCommandRevision === v.financialCommandRevision
  );
}
export function validDeclaredChargeReceiptBindings(v: {
  auditEventId: string;
  positionId: string;
  portfolioId: string;
  stockId: string;
  result: {
    eventId: string;
    accounting: { positionId: string; portfolioId: string; stockId: string };
  };
}) {
  return (
    v.result.eventId === v.auditEventId &&
    v.result.accounting.positionId === v.positionId &&
    v.result.accounting.portfolioId === v.portfolioId &&
    v.result.accounting.stockId === v.stockId
  );
}
