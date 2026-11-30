import { randomUUID } from 'node:crypto';
import type { ClientSession, Connection } from 'mongoose';
import type { GovernanceModel } from './market-governance-storage.js';
import {
  marketEvidencePackageSchema,
  storedMarketEvidenceSchema,
  marketApprovalEventSchema,
  marketTrustControlSchema,
  marketApprovalPolicySchema,
  marketProposalRequestSchema,
  marketDecisionRequestSchema,
  marketApprovalReceiptSchema,
  marketAuthorityReceiptSchema,
  marketHashSchema,
  marketObjectIdSchema,
  freezeAnalysis,
  analysisTimeContextSchema,
  marketReferencePolicySchema,
  trustedReadinessSnapshotSchema,
} from '@darvas/contracts';
import type {
  MarketEvidencePackage,
  MarketApprovalReceipt,
  MarketAuthorityReceipt,
  TrustedReadinessSnapshot,
  ReadinessReason,
  FrozenAnalysis,
} from '@darvas/contracts';
import {
  createMarketGovernanceModels,
  verifyMarketGovernanceStorage,
} from './market-governance-storage.js';
import { createAuthModels } from './models/index.js';
import { recordInput } from './models/market-options.js';
import { createMarketModels } from './market-models.js';
import { createMarketRepository } from './market-repository.js';
import { readPublishedPrices } from './published-prices.js';
import { readPublishedAnalysisSnapshot } from './published-analysis.js';
import { verifyMarketStorage } from './market-storage.js';
import { marketFingerprint, stockReferenceFingerprint } from './market-content.js';
import { marketTransaction, transactionLabel } from './market-transaction.js';
import {
  referenceCollection,
  referenceControlId,
  referenceControlSchema,
  inspectReferenceStorage,
  assertReferenceTarget,
} from './reference-storage.js';
import { importBatchMetadataSchema, stockRecordSchema } from '@darvas/contracts';
import type { z } from 'zod';

export class MarketGovernanceError extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}
function fail(code: string): never {
  throw new MarketGovernanceError(code);
}
type Control = z.infer<typeof marketTrustControlSchema>;
type Event = z.infer<typeof marketApprovalEventSchema>;
type Verifier = (evidence: MarketEvidencePackage) => Promise<void>;
const actorKey = (id: string) => `user:${id}`;
const receipt = (event: Event) =>
  freezeAnalysis(
    marketApprovalReceiptSchema.parse({
      eventId: event.eventId,
      packageHash: event.packageHash,
      outcome: event.outcome,
      occurredAt: event.occurredAt,
    }),
  );

/** Internal service boundary: identity is re-derived from a live session, never actor fields. */
export function createMarketGovernanceRepository(
  connection: Connection,
  verifyArtifacts: Verifier = async () => fail('ARTIFACT_VERIFIER_REQUIRED'),
  clock: () => Date = () => new Date(),
) {
  const models = createMarketGovernanceModels(connection);
  async function ready() {
    assertReferenceTarget(connection);
    await verifyMarketGovernanceStorage(connection);
    await verifyMarketStorage(connection);
  }
  async function insert(model: GovernanceModel, value: unknown, session: ClientSession) {
    const document = new model(value);
    await document.validate();
    const now = clock();
    await model.collection.insertOne(
      { ...document.toObject({ transform: false }), createdAt: now, updatedAt: now },
      { session },
    );
  }
  async function control(id: string, session: ClientSession): Promise<Control> {
    const doc = await models.Control.findOne({ controlId: id }).session(session);
    if (!doc) return fail('TRUST_CONTROL_MISSING');
    return marketTrustControlSchema.parse(recordInput(doc));
  }
  async function writeControl(previous: Control, next: Control, session: ClientSession) {
    const doc = new models.Control(marketTrustControlSchema.parse(next));
    await doc.validate();
    const value = doc.toObject({ transform: false }) as Record<string, unknown>;
    delete value._id;
    if (
      (
        await models.Control.collection.updateOne(
          { controlId: previous.controlId, fence: previous.fence },
          { $set: { ...value, updatedAt: clock() } },
          { session },
        )
      ).modifiedCount !== 1
    )
      fail('TRUST_FENCE_LOST');
  }
  async function userFor(tokenHash: string, session: ClientSession) {
    if (!marketHashSchema.safeParse(tokenHash).success) return fail('UNAUTHORIZED');
    const auth = createAuthModels(connection);
    const login = await auth.Session.findOne({
      sessionTokenHash: tokenHash,
      revokedAt: null,
      expiresAt: { $gt: clock() },
    }).session(session);
    const user =
      login &&
      (await auth.User.findOne({ _id: login.userId, status: 'ACTIVE', role: 'ADMIN' }).session(
        session,
      ));
    if (
      !user ||
      !(await auth.Family.exists({ _id: user.familyId, status: 'ACTIVE' }).session(session))
    )
      return fail('UNAUTHORIZED');
    return user.id as string;
  }
  function policyValid(authority: Control) {
    const p = authority.policy;
    return (
      !!p &&
      authority.policyHash === marketFingerprint(p) &&
      Date.parse(p.effectiveAt) <= clock().getTime() &&
      Date.parse(p.expiresAt) > clock().getTime()
    );
  }
  function grant(
    authority: Control,
    userId: string,
    packageHash: string,
    action: 'PROPOSE' | 'APPROVE' | 'REVOKE',
  ) {
    if (!policyValid(authority)) return fail('APPROVAL_CAPABILITY_REQUIRED');
    return (
      authority.policy!.grants.find(
        (g) =>
          g.userId === userId &&
          g.packageHashes.includes(packageHash) &&
          g.actions.includes(action),
      ) ?? fail('APPROVAL_CAPABILITY_REQUIRED')
    );
  }
  async function replay(key: string, uuid: string, hash: string, session: ClientSession) {
    const event = await models.Event.findOne({ actorKey: key, idempotencyKey: uuid }).session(
      session,
    );
    if (!event) return null;
    const parsed = marketApprovalEventSchema.parse(recordInput(event));
    if (parsed.requestHash !== hash) fail('IDEMPOTENCY_CONFLICT');
    return receipt(parsed);
  }
  async function transact(
    tokenHash: string,
    uuid: string,
    hash: string,
    run: (
      userId: string,
      authority: Control,
      session: ClientSession,
    ) => Promise<MarketApprovalReceipt>,
  ) {
    await ready();
    try {
      return await marketTransaction(connection, async (session) => {
        const userId = await userFor(tokenHash, session),
          authority = await control('authority-v1', session);
        const previous = await replay(actorKey(userId), uuid, hash, session);
        if (previous) return previous; // Historical receipt only; never reactivates a revoked decision.
        return run(userId, authority, session);
      });
    } catch (error) {
      if (!transactionLabel(error, 'UnknownTransactionCommitResult')) throw error;
      // Resolve uncertainty by a fresh durable read. Never rerun a possibly committed mutation.
      try {
        const found = await marketTransaction(connection, async (session) =>
          replay(actorKey(await userFor(tokenHash, session)), uuid, hash, session),
        );
        if (found) return found;
      } catch {
        /* An unavailable durable read leaves the outcome explicitly uncertain. */
      }
      return fail('APPROVAL_OUTCOME_UNCERTAIN');
    }
  }
  async function validateBinding(
    evidence: MarketEvidencePackage,
    session: ClientSession,
    fence: boolean,
  ) {
    const { content: p, packageHash } = marketEvidencePackageSchema.parse(evidence);
    if (
      marketFingerprint(p) !== packageHash ||
      Buffer.byteLength(JSON.stringify(evidence)) > 1_048_576
    )
      fail('PACKAGE_HASH_OR_CAPACITY');
    if (p.artifacts.some((a) => Date.parse(a.source.acquiredAt) > clock().getTime()))
      fail('ARTIFACT_NOT_ACQUIRED');
    if (!(await inspectReferenceStorage(connection)).ready) fail('REFERENCE_UNVERIFIED');
    const reference = referenceControlSchema.parse(
      await connection
        .db!.collection(referenceCollection)
        .findOne({ _id: referenceControlId } as never, { session }),
    );
    const active = reference.activation;
    const identity = active?.bindings.find((b) => b.id === p.stockId);
    if (
      !active ||
      !identity ||
      active.bundleHash !== p.references.bundleHash ||
      marketFingerprint(identity.security) !== marketFingerprint(p.security) ||
      identity.fingerprint !== p.references.stockFingerprint ||
      marketFingerprint(active.policy) !== p.references.policyHash
    )
      fail('REFERENCE_BINDING_CHANGED');
    const published = await readPublishedPrices(connection, p.stockId, session);
    const stockModel = createMarketModels(connection).Stock;
    const stockDoc = await stockModel.findById(p.stockId).session(session).orFail();
    const stock = stockRecordSchema.parse(recordInput(stockDoc));
    if (
      !published ||
      stock.status !== 'ACTIVE' ||
      stock.publication.state !== 'PUBLISHED' ||
      stock.publication.activeJobId ||
      published.datasetRevision !== p.generation.revision ||
      published.contentHash !== p.generation.contentHash ||
      published.rows.length !== p.generation.rowCount ||
      published.rows[0]!.sessionDate !== p.generation.from ||
      published.rows.at(-1)!.sessionDate !== p.generation.to ||
      stockReferenceFingerprint(stock) !== p.references.stockFingerprint ||
      stock.symbol !== p.security.symbol ||
      stock.series !== p.security.series
    )
      fail('GENERATION_BINDING_CHANGED');
    const refs = await createMarketRepository(connection).references(
      p.stockId,
      { from: p.generation.from, to: p.generation.to },
      active.policy,
      session,
    );
    const calendar = refs.calendar;
    if (
      !refs.approved ||
      !calendar ||
      refs.dataHash !== p.references.dataHash ||
      refs.approvalHash !== p.references.policyHash ||
      calendar.source !== p.references.calendarSource ||
      calendar.version !== p.references.calendarVersion ||
      calendar.from !== p.references.calendarFrom ||
      calendar.to !== p.references.calendarTo ||
      marketFingerprint(calendar.days) !== p.references.calendarFingerprint
    )
      fail('REFERENCE_BINDING_CHANGED');
    // Coverage is checked independently of prices: missing closed dates are also a gap.
    let expected = calendar.from;
    for (const day of calendar.days) {
      if (day.sessionDate !== expected) fail('CALENDAR_INCOMPLETE');
      expected = new Date(Date.parse(`${expected}T00:00:00Z`) + 86_400_000)
        .toISOString()
        .slice(0, 10);
    }
    if (!calendar.days.length || calendar.days.at(-1)!.sessionDate !== calendar.to)
      fail('CALENDAR_INCOMPLETE');
    const days = new Map(calendar.days.map((day) => [day.sessionDate, day]));
    const groups = new Map<string, string[]>();
    for (const row of published.rows) {
      if (
        !days.get(row.sessionDate)?.isOpen ||
        row.provenance.basis !== 'ADJUSTED' ||
        !row.adjusted ||
        row.provenance.adjustmentVersion !== p.adjustment.version ||
        !active.policy.priceSources.some(
          (source) =>
            source.basis === 'ADJUSTED' &&
            source.adjustmentVersion === p.adjustment.version &&
            source.provider === row.provenance.provider &&
            source.reference === row.provenance.reference,
        )
      )
        fail('ADJUSTMENT_OR_SOURCE_CONFLICT');
      const source = p.sources.find((s) => s.batchId === row.sourceImportBatchId);
      if (
        !source ||
        source.provider !== row.provenance.provider ||
        source.reference !== row.provenance.reference
      )
        fail('SOURCE_BINDING_CHANGED');
      const dates = groups.get(row.sourceImportBatchId) ?? [];
      dates.push(row.sessionDate);
      groups.set(row.sourceImportBatchId, dates);
    }
    if (groups.size !== p.sources.length) fail('SOURCE_BINDING_CHANGED');
    const batches = createMarketModels(connection).ImportBatch;
    for (const source of p.sources) {
      const dates = groups.get(source.batchId);
      const doc = await batches.findById(source.batchId).session(session);
      if (!doc) fail('SOURCE_BINDING_CHANGED');
      const batch = importBatchMetadataSchema.parse(recordInput(doc!));
      if (
        batch.stockId !== p.stockId ||
        batch.preview.sha256 !== source.sha256 ||
        batch.preview.normalizedHash !== source.normalizedHash ||
        batch.preview.source.basis !== 'ADJUSTED' ||
        batch.preview.source.adjustmentVersion !== p.adjustment.version ||
        batch.preview.source.provider !== source.provider ||
        batch.preview.source.reference !== source.reference ||
        dates?.length !== source.rowCount ||
        marketFingerprint(dates) !== source.sessionsHash
      )
        fail('SOURCE_BINDING_CHANGED');
    }
    if (fence) {
      if (
        (
          await stockModel.collection.updateOne(
            {
              _id: stockDoc._id,
              __v: stockDoc.get('__v'),
              'publication.publishedRevision': p.generation.revision,
              'publication.sourceRevisionKey': p.generation.contentHash,
            },
            { $inc: { __v: 1 } },
            { session },
          )
        ).modifiedCount !== 1
      )
        fail('PUBLICATION_FENCE_LOST');
      if (
        (
          await connection
            .db!.collection(referenceCollection)
            .updateOne(
              { _id: referenceControlId, fence: reference.fence } as never,
              { $inc: { fence: 1 } },
              { session },
            )
        ).modifiedCount !== 1
      )
        fail('REFERENCE_FENCE_LOST');
    }
  }
  async function authorityInSnapshot(
    stockId: string,
    session: ClientSession,
  ): Promise<MarketAuthorityReceipt | null> {
    const authority = await control('authority-v1', session);
    if (!policyValid(authority)) return null;
    const doc = await models.Control.findOne({ controlId: stockId }).session(session);
    if (!doc) return null;
    const stock = marketTrustControlSchema.parse(recordInput(doc));
    if (!stock.activePackageHash || !stock.headEventId) return null;
    const approved = await models.Event.findOne({ eventId: stock.headEventId }).session(session);
    if (!approved) return null;
    const event = marketApprovalEventSchema.parse(recordInput(approved));
    if (
      !['APPROVED', 'SUPERSEDED'].includes(event.outcome) ||
      event.packageHash !== stock.activePackageHash ||
      event.policyHash !== authority.policyHash
    )
      return null;
    const stored = await models.Evidence.findOne({
      packageHash: stock.activePackageHash,
    }).session(session);
    if (!stored) return null;
    const evidence = storedMarketEvidenceSchema.parse(recordInput(stored));
    try {
      await validateBinding(
        { content: evidence.content, packageHash: evidence.packageHash },
        session,
        false,
      );
    } catch (error) {
      if (error instanceof MarketGovernanceError) return null;
      throw error;
    }
    return freezeAnalysis(
      marketAuthorityReceiptSchema.parse({
        stockId,
        packageHash: evidence.packageHash,
        headEventId: stock.headEventId,
        stockFence: stock.fence,
        authorityFence: authority.fence,
        datasetRevision: evidence.content.generation.revision,
        contentHash: evidence.content.generation.contentHash,
        derivedStatus: 'DEFERRED',
        actionable: false,
      }),
    );
  }
  return {
    async propose(tokenHash: string, input: unknown) {
      const request = marketProposalRequestSchema.parse(input),
        evidence = request.evidence;
      const hash = marketFingerprint({ action: 'PROPOSE', ...request });
      // Byte verification happens outside transaction callbacks and is rechecked on every new approval.
      // Authorization is checked before exposing the package to the configured archive verifier.
      await ready();
      const previous = await marketTransaction(connection, async (session) => {
        const userId = await userFor(tokenHash, session);
        const existing = await replay(actorKey(userId), request.idempotencyKey, hash, session);
        if (existing) return existing;
        grant(await control('authority-v1', session), userId, evidence.packageHash, 'PROPOSE');
        return null;
      });
      if (previous) return previous;
      await verifyArtifacts(evidence);
      return transact(
        tokenHash,
        request.idempotencyKey,
        hash,
        async (userId, authority, session) => {
          grant(authority, userId, evidence.packageHash, 'PROPOSE');
          await validateBinding(evidence, session, true);
          if (await models.Evidence.exists({ packageHash: evidence.packageHash }).session(session))
            fail('PACKAGE_ALREADY_PROPOSED');
          const event: Event = {
            eventId: randomUUID(),
            packageHash: evidence.packageHash,
            outcome: 'PROPOSED',
            occurredAt: clock().toISOString(),
            actorKey: actorKey(userId),
            actorUserId: userId,
            stockId: evidence.content.stockId,
            idempotencyKey: request.idempotencyKey,
            requestHash: hash,
            previousEventId: null,
            previousPackageHash: null,
            policyHash: authority.policyHash!,
            reason: request.reason,
            singleOwnerException: null,
            policySnapshot: null,
          };
          await insert(
            models.Evidence,
            storedMarketEvidenceSchema.parse({
              ...evidence,
              proposedBy: userId,
              proposedAt: event.occurredAt,
            }),
            session,
          );
          await insert(models.Event, event, session);
          if (
            !(await models.Control.exists({ controlId: evidence.content.stockId }).session(session))
          )
            await insert(
              models.Control,
              {
                controlId: evidence.content.stockId,
                stockId: evidence.content.stockId,
                fence: 0,
                headEventId: null,
                activePackageHash: null,
                policy: null,
                policyHash: null,
              },
              session,
            );
          await writeControl(authority, { ...authority, fence: authority.fence + 1 }, session);
          return receipt(event);
        },
      );
    },
    async decide(tokenHash: string, input: unknown) {
      const request = marketDecisionRequestSchema.parse(input),
        hash = marketFingerprint(request);
      await ready();
      // No filesystem or other external work inside retried transaction callbacks.
      const verified = await marketTransaction(connection, async (session) => {
        const userId = await userFor(tokenHash, session),
          authority = await control('authority-v1', session);
        const previous = await replay(actorKey(userId), request.idempotencyKey, hash, session);
        if (previous) return { previous, evidence: null };
        grant(authority, userId, request.packageHash, request.action);
        const doc = await models.Evidence.findOne({ packageHash: request.packageHash }).session(
          session,
        );
        if (!doc) return fail('PACKAGE_NOT_FOUND');
        return { previous: null, evidence: storedMarketEvidenceSchema.parse(recordInput(doc)) };
      });
      if (verified.previous) return verified.previous;
      if (request.action === 'APPROVE')
        await verifyArtifacts(
          marketEvidencePackageSchema.parse({
            content: verified.evidence!.content,
            packageHash: verified.evidence!.packageHash,
          }),
        );
      return transact(
        tokenHash,
        request.idempotencyKey,
        hash,
        async (userId, authority, session) => {
          const permission = grant(authority, userId, request.packageHash, request.action);
          const doc = await models.Evidence.findOne({ packageHash: request.packageHash }).session(
            session,
          );
          if (!doc) return fail('PACKAGE_NOT_FOUND');
          const evidence = storedMarketEvidenceSchema.parse(recordInput(doc));
          const stock = await control(evidence.content.stockId, session);
          if (stock.headEventId !== request.expectedHeadId) fail('AUTHORITY_CHANGED');
          const exception =
            request.action === 'APPROVE' && evidence.proposedBy === userId
              ? permission.singleOwnerException
              : null;
          if (request.action === 'APPROVE') {
            if (evidence.proposedBy === userId && !exception) fail('INDEPENDENT_APPROVER_REQUIRED');
            if (stock.activePackageHash === request.packageHash) {
              const head = await models.Event.findOne({ eventId: stock.headEventId })
                .session(session)
                .orFail();
              if (
                marketApprovalEventSchema.parse(recordInput(head)).policyHash ===
                authority.policyHash
              )
                fail('ALREADY_APPROVED');
            }
            await validateBinding(
              marketEvidencePackageSchema.parse({
                content: evidence.content,
                packageHash: evidence.packageHash,
              }),
              session,
              true,
            );
          } else if (stock.activePackageHash !== request.packageHash) fail('NOT_ACTIVE_APPROVAL');
          const event: Event = {
            eventId: randomUUID(),
            packageHash: request.packageHash,
            outcome:
              request.action === 'REVOKE'
                ? 'REVOKED'
                : stock.activePackageHash
                  ? 'SUPERSEDED'
                  : 'APPROVED',
            occurredAt: clock().toISOString(),
            actorKey: actorKey(userId),
            actorUserId: userId,
            stockId: evidence.content.stockId,
            idempotencyKey: request.idempotencyKey,
            requestHash: hash,
            previousEventId: stock.headEventId,
            previousPackageHash: stock.activePackageHash,
            policyHash: authority.policyHash!,
            reason: request.reason,
            singleOwnerException: exception,
            policySnapshot: null,
          };
          await insert(models.Event, event, session);
          await writeControl(
            stock,
            {
              ...stock,
              fence: stock.fence + 1,
              headEventId: event.eventId,
              activePackageHash: request.action === 'APPROVE' ? request.packageHash : null,
            },
            session,
          );
          await writeControl(authority, { ...authority, fence: authority.fence + 1 }, session);
          return receipt(event);
        },
      );
    },
    /** Authority-boundary evidence only. Never READY, indicator verification or an actionable result. */
    async readAuthority(stockId: string): Promise<MarketAuthorityReceipt | null> {
      marketObjectIdSchema.parse(stockId);
      await ready();
      return marketTransaction(connection, (session) => authorityInSnapshot(stockId, session));
    },
    /** Owns the snapshot for published prices, approval history, controls and references together. */
    async captureReadiness(request: {
      stockId: string;
      policy: unknown;
      time: unknown;
    }): Promise<FrozenAnalysis<TrustedReadinessSnapshot>> {
      const id = marketObjectIdSchema.parse(request.stockId),
        policy = marketReferencePolicySchema.parse(request.policy),
        time = analysisTimeContextSchema.parse(request.time);
      await ready();
      const referenceReady = (await inspectReferenceStorage(connection)).ready;
      const snapshot = await marketTransaction(connection, async (session) => {
        const bundle = await readPublishedAnalysisSnapshot(
          connection,
          { stockId: id, policy, time },
          session,
          referenceReady,
        );
        const authority = await authorityInSnapshot(id, session);
        const stockControl = await models.Control.findOne({ controlId: id }).session(session);
        const stock = stockControl
          ? marketTrustControlSchema.parse(recordInput(stockControl))
          : null;
        const head = stock?.headEventId
          ? await models.Event.findOne({ eventId: stock.headEventId }).session(session)
          : null;
        const event = head ? marketApprovalEventSchema.parse(recordInput(head)) : null;
        const stored = stock?.activePackageHash
          ? await models.Evidence.findOne({ packageHash: stock.activePackageHash }).session(session)
          : null;
        const evidence = stored ? storedMarketEvidenceSchema.parse(recordInput(stored)) : null;
        let authorityReason: ReadinessReason | null = authority
          ? null
          : event?.outcome === 'REVOKED'
            ? 'APPROVAL_REVOKED'
            : !stock?.activePackageHash
              ? 'APPROVAL_MISSING'
              : 'AUTHORITY_UNKNOWN';
        if (!authority && evidence) {
          if (
            evidence.content.generation.revision !== bundle.datasetRevision ||
            evidence.content.generation.contentHash !== bundle.contentHash
          )
            authorityReason = 'GENERATION_MISMATCH';
          else if (
            evidence.content.references.bundleHash !== bundle.references.referenceVersion ||
            evidence.content.references.dataHash !== bundle.references.dataHash
          )
            authorityReason = 'REFERENCE_MISMATCH';
        }
        return trustedReadinessSnapshotSchema.parse({
          bundle,
          authority,
          approval: evidence
            ? { content: evidence.content, packageHash: evidence.packageHash }
            : null,
          approvalAt: event?.occurredAt ?? null,
          authorityReason,
        });
      });
      await ready(); // Catalog drift is never repaired during a read.
      return freezeAnalysis(snapshot);
    },
    async validateAuthority(receiptInput: unknown) {
      const previous = marketAuthorityReceiptSchema.parse(receiptInput);
      const current = await this.readAuthority(previous.stockId);
      return !!current && marketFingerprint(current) === marketFingerprint(previous);
    },
  };
}

/** OS/operator-only provisioning; never called from application routes or startup. */
export async function provisionMarketApprovalPolicy(
  connection: Connection,
  input: unknown,
  options: { apply?: boolean; expectedPlanHash?: string; idempotencyKey: string },
  clock: () => Date = () => new Date(),
) {
  assertReferenceTarget(connection);
  await verifyMarketGovernanceStorage(connection);
  const policy = marketApprovalPolicySchema.parse(input);
  const policyHash = marketFingerprint(policy);
  // Reuse the UUID request validator without accepting an arbitrary audit identity.
  marketDecisionRequestSchema.parse({
    packageHash: policyHash,
    action: 'APPROVE',
    expectedHeadId: null,
    idempotencyKey: options.idempotencyKey,
    reason: policy.reason,
  });
  if (
    Date.parse(policy.effectiveAt) > clock().getTime() ||
    Date.parse(policy.expiresAt) <= clock().getTime()
  )
    fail('POLICY_NOT_EFFECTIVE');
  const models = createMarketGovernanceModels(connection);
  const hash = marketFingerprint({ policyHash, action: 'PROVISION_POLICY' });
  const operator = 'operator:market-policy';
  const run = () =>
    marketTransaction(connection, async (session) => {
      const doc = await models.Control.findOne({ controlId: 'authority-v1' }).session(session);
      if (!doc) return fail('TRUST_CONTROL_MISSING');
      const previous = marketTrustControlSchema.parse(recordInput(doc));
      const planHash = marketFingerprint({
        policyHash,
        previousPolicyHash: previous.policyHash,
        fence: previous.fence,
      });
      const prior = await models.Event.findOne({
        actorKey: operator,
        idempotencyKey: options.idempotencyKey,
      }).session(session);
      if (prior) {
        const event = marketApprovalEventSchema.parse(recordInput(prior));
        if (event.requestHash !== hash) fail('IDEMPOTENCY_CONFLICT');
        return { apply: !!options.apply, policyHash, planHash, receipt: receipt(event) };
      }
      if (!options.apply) return { apply: false, policyHash, planHash, receipt: null };
      if (options.expectedPlanHash !== planHash) fail('PLAN_CHANGED');
      // Grant targets must exist; no account or permission is manufactured by preparation.
      const auth = createAuthModels(connection);
      for (const grant of policy.grants) {
        const user = await auth.User.findOne({
          _id: grant.userId,
          status: 'ACTIVE',
          role: 'ADMIN',
        }).session(session);
        if (
          !user ||
          !(await auth.Family.exists({ _id: user.familyId, status: 'ACTIVE' }).session(session))
        )
          fail('INVALID_CAPABILITY_TARGET');
      }
      const event: Event = {
        eventId: randomUUID(),
        packageHash: null,
        outcome: 'POLICY_CHANGED',
        occurredAt: clock().toISOString(),
        actorKey: operator,
        actorUserId: null,
        stockId: null,
        idempotencyKey: options.idempotencyKey,
        requestHash: hash,
        previousEventId: previous.headEventId,
        previousPackageHash: null,
        policyHash,
        reason: `${policy.authorizedBy}: ${policy.reason}`.slice(0, 1000),
        singleOwnerException: null,
        policySnapshot: policy,
      };
      const eventDoc = new models.Event(event);
      await eventDoc.validate();
      await models.Event.collection.insertOne(
        { ...eventDoc.toObject({ transform: false }), createdAt: clock(), updatedAt: clock() },
        { session },
      );
      const next = new models.Control({
        ...previous,
        fence: previous.fence + 1,
        policy,
        policyHash,
        headEventId: event.eventId,
      }).toObject({ transform: false }) as Record<string, unknown>;
      delete next._id;
      if (
        (
          await models.Control.collection.updateOne(
            { controlId: 'authority-v1', fence: previous.fence },
            { $set: { ...next, updatedAt: clock() } },
            { session },
          )
        ).modifiedCount !== 1
      )
        fail('TRUST_FENCE_LOST');
      return { apply: true, policyHash, planHash, receipt: receipt(event) };
    });
  try {
    return await run();
  } catch (error) {
    if (!transactionLabel(error, 'UnknownTransactionCommitResult')) throw error;
    // A caller retries with the same key; no blind whole-operation retry here.
    return fail('APPROVAL_OUTCOME_UNCERTAIN');
  }
}
