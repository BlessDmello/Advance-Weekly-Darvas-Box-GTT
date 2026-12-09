import { z } from 'zod';
import {
  marketObjectIdSchema as id,
  marketTimestampSchema as timestamp,
  marketHashSchema as hash,
  priceTextSchema,
  sessionDateSchema,
} from './market-data.js';
import { exactRationalSchema } from './indicators.js';
import {
  positionBasisSchema,
  positionExactAmountSchema,
  wholeShareQuantitySchema,
  POSITION_POLICY_VERSION,
} from './positions.js';
import {
  capitalPaiseSchema,
  capitalChargeAmountSchema,
  capitalOutcomeSchema,
  capitalPhaseSchema,
} from './capital-allocation.js';
import { indicatorLineageSchema } from './eligibility.js';
import { DARVAS_LIFECYCLE_POLICY_VERSION } from './darvas-lifecycle.js';

export const PORTFOLIO_STORAGE_VERSION =
  'private-portfolio-declared-third-sequence-accounting-v15' as const;
export const PORTFOLIO_REVISION_LIMIT = 1_000_000_000;
export const portfolioRevisionSchema = z.number().int().min(0).max(PORTFOLIO_REVISION_LIMIT);
const positiveRevision = portfolioRevisionSchema.min(1);
const label = z.string().trim().min(1).max(120);
const reason = z.string().trim().min(1).max(500);
const scope = { ownerId: id, familyId: id, portfolioId: id };
const stockScope = { ...scope, stockId: id };
const sameScope = (a: { ownerId: string; familyId: string; portfolioId: string }, b: typeof a) =>
  a.ownerId === b.ownerId && a.familyId === b.familyId && a.portfolioId === b.portfolioId;
const nonnegativeQuantity = z
  .string()
  .max(30)
  .regex(/^(?:0|[1-9]\d*)$/);
/** Serialization integrity only; strategy calculations remain in strategy-core. */
export const portfolioExactAmountSchema = positionExactAmountSchema.refine(
  ({ value, exactDecimal }) => {
    if (!exactRationalSchema.safeParse(value).success) return false;
    if (exactDecimal === null) return true;
    const negative = exactDecimal.startsWith('-');
    const parts = (negative ? exactDecimal.slice(1) : exactDecimal).split('.');
    const digits = (parts[0] ?? '') + (parts[1] ?? '');
    if (!/^\d+$/.test(digits)) return false;
    return (
      BigInt(value.numerator) * 10n ** BigInt(parts[1]?.length ?? 0) ===
      (negative ? -1n : 1n) * BigInt(digits) * BigInt(value.denominator)
    );
  },
  'Exact decimal and rational evidence must agree.',
);
const positiveAmount = portfolioExactAmountSchema.refine(
  (v) => !v.value.numerator.startsWith('-') && v.value.numerator !== '0',
);
export const portfolioEvidenceSchema = z
  .object({
    kind: z.enum(['USER_DECLARED', 'INDEPENDENTLY_VERIFIED', 'SYNTHETIC']),
    brokerVerification: z.enum(['UNVERIFIED', 'INDEPENDENTLY_VERIFIED', 'SYNTHETIC_ONLY']),
    reference: label,
    authorityId: label.nullable(),
    independentProofHash: hash.nullable(),
  })
  .strict()
  .refine(
    (v) =>
      v.kind === 'INDEPENDENTLY_VERIFIED'
        ? v.brokerVerification === 'INDEPENDENTLY_VERIFIED' &&
          v.authorityId !== null &&
          v.independentProofHash !== null
        : v.brokerVerification === (v.kind === 'USER_DECLARED' ? 'UNVERIFIED' : 'SYNTHETIC_ONLY') &&
          v.authorityId === null &&
          v.independentProofHash === null,
    'Evidence classifications must remain distinct; labels are not authorization.',
  );

export const portfolioRecordSchema = z
  .object({
    ...scope,
    name: z.string().trim().min(1).max(100),
    type: z.enum(['SWING', 'LONG_TERM', 'EXPERIMENT']),
    status: z.enum(['ACTIVE', 'ARCHIVED']),
    version: positiveRevision,
    mutationFence: portfolioRevisionSchema,
  })
  .strict();
export const allocationTargetRecordSchema = z
  .object({
    ...stockScope,
    initialTargetPaise: capitalPaiseSchema.nullable(),
    currentTargetPaise: capitalPaiseSchema.nullable(),
    capitalPhase: capitalPhaseSchema,
    allocationRevision: portfolioRevisionSchema,
    financialCommandRevision: portfolioRevisionSchema,
    streamRevision: portfolioRevisionSchema,
    currentPositionId: id.nullable(),
    sequenceNo: portfolioRevisionSchema,
  })
  .strict()
  .refine(
    (v) =>
      v.capitalPhase === 'UNINITIALIZED'
        ? v.initialTargetPaise === null &&
          v.currentTargetPaise === null &&
          v.allocationRevision === 0 &&
          v.financialCommandRevision === 0 &&
          v.currentPositionId === null &&
          v.sequenceNo === 0
        : v.initialTargetPaise !== null &&
          v.initialTargetPaise !== '0' &&
          v.currentTargetPaise !== null &&
          v.allocationRevision > 0,
    'Capital initialization is explicit.',
  );
export const triggerStateRecordSchema = z
  .object({
    ...stockScope,
    ruleVersion: z.literal(DARVAS_LIFECYCLE_POLICY_VERSION),
    revision: portfolioRevisionSchema,
    referenceState: z.enum(['UNKNOWN', 'UNINITIALIZED', 'KNOWN']),
    lastAcceptedTrigger: priceTextSchema.nullable(),
    lastAcceptedSession: sessionDateSchema.nullable(),
    acceptedEventId: z.string().min(1).max(800).nullable(),
    lineage: indicatorLineageSchema.nullable(),
    seedSource: z.enum(['UNKNOWN', 'EXPLICIT_EMPTY', 'TRUSTED_SIGNAL', 'REVIEWED_HISTORICAL']),
  })
  .strict()
  .refine(
    (v) =>
      v.referenceState === 'KNOWN'
        ? v.lastAcceptedTrigger !== null &&
          v.lastAcceptedSession !== null &&
          v.acceptedEventId !== null &&
          v.lineage?.stock.stockId === v.stockId &&
          v.lineage.priceBasis === 'ADJUSTED' &&
          v.lineage.adjustmentVersion !== null &&
          ['TRUSTED_SIGNAL', 'REVIEWED_HISTORICAL'].includes(v.seedSource)
        : v.lastAcceptedTrigger === null &&
          v.lastAcceptedSession === null &&
          v.acceptedEventId === null &&
          v.lineage === null &&
          v.seedSource === (v.referenceState === 'UNKNOWN' ? 'UNKNOWN' : 'EXPLICIT_EMPTY'),
    'Unknown references cannot become accepted signals.',
  );
export const portfolioPositionRecordSchema = z
  .object({
    ...stockScope,
    positionId: id,
    sequenceNo: positiveRevision,
    status: z.enum(['OPEN', 'TARGET_TOUCHED', 'CLOSED']),
    positionRevision: positiveRevision,
    targetRevision: positiveRevision,
    financialCommandRevision: positiveRevision,
    purchasedQuantity: wholeShareQuantitySchema,
    openQuantity: nonnegativeQuantity,
    purchaseNotional: positiveAmount,
    averagePurchasePrice: positiveAmount,
    targetPrice: positiveAmount,
    basis: positionBasisSchema,
    policyVersion: z.literal(POSITION_POLICY_VERSION),
    openedAt: timestamp,
    closedAt: timestamp.nullable(),
    evidence: portfolioEvidenceSchema,
    originalEvidenceHash: hash,
    lastFinancialEventId: z.string().min(1).max(800),
  })
  .strict()
  .refine(
    (v) =>
      /^(?:0|[1-9]\d*)$/.test(v.openQuantity) &&
      /^[1-9]\d*$/.test(v.purchasedQuantity) &&
      v.targetRevision <= v.positionRevision &&
      BigInt(v.openQuantity) <= BigInt(v.purchasedQuantity) &&
      (v.status === 'CLOSED'
        ? v.openQuantity === '0' &&
          v.closedAt !== null &&
          Date.parse(v.closedAt) >= Date.parse(v.openedAt)
        : v.openQuantity !== '0' && v.closedAt === null),
    'Position projection is inconsistent.',
  );
export const portfolioTradeRecordSchema = z
  .object({
    ...stockScope,
    positionId: id,
    tradeId: id,
    side: z.enum(['BUY', 'SELL']),
    executionRecordId: z.uuid(),
    clientRequestId: z.uuid(),
    quantity: wholeShareQuantitySchema,
    executionPrice: priceTextSchema,
    originalPriceText: priceTextSchema,
    executedAt: timestamp,
    originalTimestampText: z
      .string()
      .max(40)
      .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/),
    basis: positionBasisSchema,
    evidence: portfolioEvidenceSchema,
    status: z.enum(['ACTIVE', 'SUPERSEDED']),
    revision: positiveRevision,
    chargeRevision: portfolioRevisionSchema,
    charges: capitalChargeAmountSchema.nullable(),
    chargeCompleteness: z.enum(['INCOMPLETE', 'FINAL']),
    chargeEvidenceReference: label.nullable(),
    originalEvidenceHash: hash,
    latestAuditEventId: z.uuid(),
  })
  .strict()
  .refine(
    (v) =>
      v.executionPrice === v.originalPriceText &&
      Date.parse(v.executedAt) === Date.parse(v.originalTimestampText) &&
      (v.chargeCompleteness !== 'FINAL' ||
        (v.charges !== null && v.chargeEvidenceReference !== null && v.chargeRevision > 0)),
    'Original execution text and explicit charge evidence must be preserved.',
  );
export const portfolioTradeAuditRecordSchema = z
  .object({
    ...stockScope,
    tradeId: id,
    positionId: id,
    auditEventId: z.uuid(),
    actorId: id,
    action: z.enum(['CREATED', 'CORRECTED', 'CHARGES_REVISED', 'REVERSED']),
    reason,
    fromRevision: portfolioRevisionSchema,
    toRevision: positiveRevision,
    before: portfolioTradeRecordSchema.nullable(),
    after: portfolioTradeRecordSchema,
    recordedAt: timestamp,
  })
  .strict()
  .refine(
    (v) =>
      v.actorId === v.ownerId &&
      sameScope(v, v.after) &&
      v.stockId === v.after.stockId &&
      v.positionId === v.after.positionId &&
      v.tradeId === v.after.tradeId &&
      v.toRevision === v.after.revision &&
      v.toRevision === v.fromRevision + 1 &&
      (v.action === 'CREATED'
        ? v.before === null && v.fromRevision === 0
        : v.before !== null &&
          sameScope(v, v.before) &&
          v.before.tradeId === v.tradeId &&
          v.before.positionId === v.positionId &&
          v.before.stockId === v.stockId &&
          v.before.revision === v.fromRevision),
    'Audit scope and revision chain must agree.',
  );
export const portfolioCapitalLedgerRecordSchema = z
  .object({
    ...stockScope,
    closedPositionId: id,
    outcome: capitalOutcomeSchema,
    financialCommandRevision: positiveRevision,
    evidence: portfolioEvidenceSchema,
  })
  .strict()
  .refine((v) => {
    const i = v.outcome.accounting.lineage.identity;
    return (
      [
        v.outcome.newTargetPaise,
        v.outcome.previousTargetPaise,
        v.outcome.accounting.postedIncrementPaise,
      ].every((s) => /^(?:0|[1-9]\d*)$/.test(s)) &&
      i.ownerId === v.ownerId &&
      i.portfolioId === v.portfolioId &&
      i.stock.stockId === v.stockId &&
      i.positionId === v.closedPositionId &&
      BigInt(v.outcome.newTargetPaise) ===
        BigInt(v.outcome.previousTargetPaise) + BigInt(v.outcome.accounting.postedIncrementPaise)
    );
  }, 'Capital outcome scope and posted totals must agree.');

export const portfolioFoundationOperationSchema = z.enum([
  'CREATE_PORTFOLIO',
  'RENAME_PORTFOLIO',
  'CREATE_STOCK_STREAM',
  'FENCE_STOCK_STREAM',
  'INITIALIZE_ALLOCATION',
]);
export const portfolioExpectedRevisionsSchema = z
  .object({
    portfolioVersion: positiveRevision.nullable(),
    streamRevision: portfolioRevisionSchema.nullable(),
    financialCommandRevision: portfolioRevisionSchema.nullable(),
  })
  .strict();
export const portfolioEventRecordSchema = z
  .object({
    ...scope,
    stockId: id.nullable(),
    eventId: z.uuid(),
    keyHash: hash,
    intentHash: hash,
    operation: portfolioFoundationOperationSchema,
    actorId: id,
    reason: reason.optional(),
    portfolioVersion: positiveRevision,
    mutationFence: portfolioRevisionSchema,
    streamRevision: portfolioRevisionSchema.nullable(),
    financialCommandRevision: portfolioRevisionSchema.nullable(),
    recordedAt: timestamp,
  })
  .strict()
  .refine(
    (v) =>
      v.actorId === v.ownerId &&
      (v.stockId === null
        ? v.streamRevision === null && v.financialCommandRevision === null
        : v.streamRevision !== null && v.financialCommandRevision !== null),
    'Event ownership and stream identity must agree.',
  );
export const portfolioCommittedResultSchema = z
  .object({
    operation: portfolioFoundationOperationSchema,
    eventId: z.uuid(),
    portfolio: portfolioRecordSchema,
    stream: allocationTargetRecordSchema.nullable(),
  })
  .strict();
export const portfolioCommandReceiptRecordSchema = z
  .object({
    ...scope,
    stockId: id.nullable(),
    keyHash: hash,
    intentHash: hash,
    operation: portfolioFoundationOperationSchema,
    resourceType: z.enum(['PORTFOLIO', 'STOCK_STREAM']),
    expectedRevisions: portfolioExpectedRevisionsSchema,
    status: z.literal('COMMITTED'),
    result: portfolioCommittedResultSchema,
    auditEventId: z.uuid(),
    committedAt: timestamp,
  })
  .strict()
  .refine(
    (v) =>
      sameScope(v, v.result.portfolio) &&
      v.result.operation === v.operation &&
      v.auditEventId === v.result.eventId &&
      (v.resourceType === 'PORTFOLIO'
        ? v.stockId === null && v.result.stream === null
        : v.stockId !== null &&
          v.result.stream !== null &&
          sameScope(v, v.result.stream) &&
          v.stockId === v.result.stream.stockId),
    'A receipt must bind its original scoped outcome.',
  );
export const portfolioReconciliationRecordSchema = z
  .object({
    ...stockScope,
    reconciliationId: id,
    revision: positiveRevision,
    status: z.enum(['PROPOSED', 'REVIEW_REQUIRED', 'READY', 'APPLIED', 'REJECTED']),
    active: z.boolean(),
    baseFinancialCommandRevision: portfolioRevisionSchema,
    proposalHash: hash,
    candidateHash: hash.nullable(),
    checkpoint: portfolioRevisionSchema,
    requestedBy: id,
    reason,
    recordedAt: timestamp,
  })
  .strict()
  .refine(
    (v) =>
      v.requestedBy === v.ownerId &&
      v.active === ['PROPOSED', 'REVIEW_REQUIRED', 'READY'].includes(v.status),
    'Reconciliation ownership and activity must agree.',
  );

export const portfolioCreateIntentSchema = z
  .object({ name: portfolioRecordSchema.shape.name, type: portfolioRecordSchema.shape.type })
  .strict();
export const portfolioRenameIntentSchema = z
  .object({
    portfolioId: id,
    name: portfolioRecordSchema.shape.name,
    expectedPortfolioVersion: positiveRevision,
  })
  .strict();
export const portfolioStreamIntentSchema = z
  .object({ portfolioId: id, stockId: id, expectedPortfolioVersion: positiveRevision })
  .strict();
export const portfolioFenceIntentSchema = portfolioStreamIntentSchema
  .extend({
    expectedStreamRevision: portfolioRevisionSchema,
    expectedFinancialCommandRevision: portfolioRevisionSchema,
  })
  .strict();
export const portfolioAllocationIntentSchema = portfolioFenceIntentSchema
  .extend({
    initialTargetPaise: capitalPaiseSchema.refine((v) => v !== '0'),
    reason,
  })
  .strict();
export const portfolioPageSchema = z
  .object({ limit: z.number().int().min(1).max(100).default(25), afterId: id.optional() })
  .strict();
export type PortfolioRecord = z.infer<typeof portfolioRecordSchema>;
export type AllocationTargetRecord = z.infer<typeof allocationTargetRecordSchema>;
export type TriggerStateRecord = z.infer<typeof triggerStateRecordSchema>;
export type PortfolioPositionRecord = z.infer<typeof portfolioPositionRecordSchema>;
export type PortfolioTradeRecord = z.infer<typeof portfolioTradeRecordSchema>;
export type PortfolioTradeAuditRecord = z.infer<typeof portfolioTradeAuditRecordSchema>;
export type PortfolioCapitalLedgerRecord = z.infer<typeof portfolioCapitalLedgerRecordSchema>;
export type PortfolioReconciliationRecord = z.infer<typeof portfolioReconciliationRecordSchema>;
export type PortfolioEventRecord = z.infer<typeof portfolioEventRecordSchema>;
export type PortfolioCommandReceiptRecord = z.infer<typeof portfolioCommandReceiptRecordSchema>;
export type PortfolioCommittedResult = z.infer<typeof portfolioCommittedResultSchema>;
export type PortfolioExpectedRevisions = z.infer<typeof portfolioExpectedRevisionsSchema>;
export type PortfolioFoundationOperation = z.infer<typeof portfolioFoundationOperationSchema>;
// Exported from the existing exact contract; never coerce a rational through Decimal128.
export const portfolioRationalSchema = exactRationalSchema;
