# ADR 0029: Explicit declared successor advancement from sequence 2 to 3

- Status: Owner-approved plan and both defaults; implemented and locally verified.
  Actual environment v12 preparation remains separately controlled and unapplied.
- Date: 6 December 2026 (Asia/Kolkata).
- Policy: `declared-successor-sequence-advancement-v1`.
- Storage: `private-portfolio-declared-successor-sequences-v12`.
- Baseline: ADRs 0015 and 0017-0028. The four approved specifications are unchanged.

## Scope and authority

Extend only the existing owner-private advance-sequence POST. The new request branch
requires expectedSequenceNo 2; the legacy literal-1 request, policy and original
responses remain valid and unchanged. No sequence-3 execution, accounting, capital,
reconciliation, UI, market readiness, order or notification is enabled. Keep
USER_DECLARED / UNVERIFIED / UNASSESSED and false screeningReady/actionable flags.
An approved shape, outcome label, hash or browser assertion is not financial authority.

## Preconditions and transition

Inside one owned snapshot reconstruct allocation initialization, complete sequence-1
purchase/full-sale/creation-audit/charge/outcome history, the first advancement,
sequence-2 origin/purchases/full sale/creation audits/charges/outcome and current
controls. All actual charges must be FINAL and the exactly-once successor outcome
must already be applied. Zero/negative net and positive growth rounded to zero qualify
only after that explicit outcome. Never apply, recalculate or round an increment here.

Require live active Session/User/Family, an owned active portfolio, no active
reconciliation, current ACTIVE server-approved stock identity matching the retained
fingerprint, explicit confirmation, mandatory reason, six expected revisions and
exact accounting revision. Unchanged frozen snapshots are usable; mismatch requires
review. No new market/calendar, unit-conversion or brokerage-cash assumption is added.

Set sequenceNo 3, phase NEXT_SEQUENCE_AVAILABLE and currentPositionId null. Increment
stream/financial-command/allocation revisions and the technical parent mutation fence
once. Preserve original initial/current target paise, accepted trigger including
UNKNOWN/UNINITIALIZED/KNOWN, metadata version, all execution/position/target/charge
revisions and historical accounting. The response retains the CLOSED sequence-2
position/target/accounting revisions. No prospective position or zeroed counters are
created; future sequence-3 purchases require a separate approved contract.

## Contracts, bounded arithmetic and immutable history

Use separate literal 2-to-3 input/result/event/receipt contracts and pure wrapper.
The legacy wrapper remains 1-to-2 only. Shared structural predicates and internal
transition construction retain all binding, chronology, capacity and revision checks;
there is no verification-off parameter or relabeling of a successor as sequence 1.
No financial formula is introduced or duplicated. Targets are carried exact paise
strings; no additional HALF_UP posting, residual pooling or capital event occurs.

Separate immutable successor reconstruction from live-control attachment. The proof
DAG is initialization -> first closure/charges/outcome -> first advancement ->
successor origin/executions/closure/charges/outcome -> second advancement -> current
control. An advancement proof checks its event, receipt, intent, source/outcome and
recomputed transition without calling a ledger/current-control reader recursively.
An allowed operation name alone is insufficient: closed successor advancement events
must have complete proof; orphan, duplicate or contradictory evidence fails closed.

Current control may equal the exact applied sequence-2 state without advancement,
or the exact sequence-3 available state proven by one retained second advancement.
No arbitrary later counter, open sequence 3 or skipped sequence is admitted. Old
sequence-1 controls follow the same complete retained successor chain. Snapshot-local
bounded proof reuse retains actor/session isolation, with no cross-request cache or
history truncation. A read batch retains at most four complete immutable predecessor
and successor proofs total, attaching current controls separately. Evicted evidence
is reconstructed, never omitted. Receipt recovery reuses the advancement proof
already validated by its complete ledger in that same snapshot.

Maximum-history verification exposed repeated canonical sorting/hashing of matching
validated JSON. Private history readers may first use exact deep equality for a
positive match and retain the original canonical SHA-256 comparison as the fallback.
This changes neither accepted value equivalences nor persisted identity/content/intent
hashes. All arithmetic, audit bindings, corruption checks and complete history folds
remain required; it is not a trusted-state cache or validation bypass. The shared
charge-history reader is an additional implementation file needed for this reproduced
capacity defect. Transaction limits and financial reducers remain unchanged.

Original buy/sale/fee/capital/advancement receipts replay their original 201/200 bodies.
Original closure/accounting snapshots are not rewritten; current accounting remains
an explicit applied view. Old fee receipts replay, but new fee amendments require
reconciliation. A fresh capital UUID cannot reapply either completed position.
New purchases with current sequence greater than 2 remain explicitly unsupported.

## HTTP, transaction and recovery

Keep POST /api/v1/portfolios/:portfolioId/allocations/:stockId/advance-sequence.
The strict union accepts only expectedSequenceNo 1 or 2 with the existing confirmation,
reason, prior position/outcome, accounting and revision fields. Server-validated outcome
and current state select the policy; callers cannot choose owner/family/role, a target,
source history or an authority flag. Return the matched sanitized 200 transition with
no internal source/trigger/hash/receipt payload. Add no GET/DELETE/alias endpoint.

Retain strong quoted portfolio If-Match, UUID Idempotency-Key, exact Origin and
session-bound CSRF, shared 30/minute private owner limit, 32 KiB JSON and no-store.
Admin has no private ownership bypass; foreign/missing parents return 404 without
versions. Exact original receipts are checked before stale/current-reference/state
checks while live authentication remains required. Different intent conflicts.

One sequential snapshot/majority transaction CASes parent mutation and stock controls,
then appends the sequence event and original receipt. It creates no trade, position,
TradeAudit or capital ledger. Keep three transaction attempts, three bounded commit
attempts, ten-second cooperative budget and five-second commit bound. No external
I/O occurs in callbacks. Unknown commits recover via fresh authorized durable proof,
never blind mutation replay, fabricated success or a replacement UUID.

## Explicit v12 preparation and bounds

Add concrete successor advancement Event/Receipt variants in existing collections.
Reuse the existing operation and unique private_declared_sequence_advance constraint
on prior position, owner/key receipt/event uniqueness and stream revision fence.
No new collection or index is required. Exact v11 metadata becomes a recognized
upgrade profile; explicit portfolio:prepare is dry-run first and requires separately
reviewed --apply. No financial rewrite, ordinary-request/startup/read DDL or Atlas
operation is authorized. Rollback must preserve all retained v12 records.

Keep 256 purchases plus one sale, 1,024 fee amendments and 4,194,304 JSON UTF-16 code
units independently per position. Preserve 1 MiB purchase admission, 1,048,576 outcome
and 65,536 additional sequence-context code units, 40-digit targets, technical revision
ceilings and BSON limits. Events contain compact source/trigger/transition bindings,
not another copy of both complete histories. No pruning or automatic checkpointing.
Arbitrary longer chains need separate bounded-proof and recovery design; do not raise
transaction budgets if maximum-history verification fails.

## Verification boundary

Use artificial fixtures, disposable owned loopback replica sets and mocked email.
Test positive and zero-growth outcomes, complete two-sequence histories, all fences,
identity/ownership/auth/CSRF, duplicate/concurrent commands, rollback, unknown commits,
corruption, exact historical reads/receipts, trigger preservation, frozen fees, future
operation denials, native constraints and v11 dry-run/apply with zero record rewriting.
Exercise both maximum histories, then run full static, Vitest, build and compiled
browser checks sequentially. Actual results and limitations belong in project_status.md.
No development/Atlas preparation, real records/email, Git delivery or deployment.
