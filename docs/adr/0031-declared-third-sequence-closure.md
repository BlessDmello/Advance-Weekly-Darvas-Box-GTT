# ADR 0031: Declared third-sequence full closure

- Date: 8 December 2026 (Asia/Kolkata).
- Status: Owner-approved; implemented and locally verified on 8 December 2026. Real storage activation remains separately approved.
- Policy: `declared-third-sequence-closure-v1`.
- Storage: `private-portfolio-declared-third-sequence-closure-v14`.
- Baseline: ADRs 0019–0030. The four approved specifications are unchanged.

## Scope and assurance

Extend POST /api/v1/trades/sells and the existing owner-private trade, audit and
position reads only. Keep the request unchanged and add a matched 201 response.
Identity and sequence/policy are server-derived. All declarations remain
USER_DECLARED / UNVERIFIED / UNASSESSED with screeningReady and actionable false.
Initial charge counts are metadata, not net accounting. No third fee amendment,
dedicated accounting, capital outcome, advancement to 4, UI, order, notification
or production screening is enabled.

ADRs 0019/0021 explicitly amend the illustrative verified-sale baseline: declared
bookkeeping reports a full sale at/above target without manufacturing independent
target-touch or broker evidence. Strict verified position/capital reducers and the
unconditional common full-sale validator remain unchanged.

## Exact closure and retained state

A separate pure third wrapper folds the complete original third purchase history,
then uses the common full-sale validator. Require exact full quantity, sale price
at least the unrounded reduced rational average × 53/50, matching six revisions,
fresh DECLARED_COMPATIBLE units, strictly increasing execution time and recording
chronology. Equal UTC instants remain ambiguous. Reject future, partial, oversized,
below-target and incompatible declarations. No rounding tolerance, tick assumption,
fee estimate, cash-solvency rule or inferred intraday chronology is introduced.

New posting requires ACTIVE stock identity and current server approval matching
the retained fingerprint and NSE symbol/series. Unchanged frozen snapshots are usable;
mismatch requires review. Original execution price/time strings and null independent
calendar/corporate-action verification remain retained.

CLOSED sets openQuantity to zero, increments position revision once and retains
target revision, purchase notional/quantity/average/target, origin and basis. Advance
parent mutation and stock stream/financial/allocation revisions once; retain metadata
version, sequence 3, current-position pointer, initial/current allocation and trigger.
No CapitalLedger document is created.

The immutable at-closure snapshot exposes CLOSED_AWAITING_CHARGES or READY_TO_FINALIZE
and exact execution/FINAL/INCOMPLETE counts. It always reports capitalApplied false and
netGainAvailability NOT_CALCULATED, even when all original charges are FINAL.
READY_TO_FINALIZE grants no accounting or screening authority. New third purchases
after closure and all later operations remain blocked.

## Complete evidence and historical compatibility

Inside one owner/session snapshot reconstruct initialization, full first closure/
charge/outcome history, first advancement, full second origin/closure/charge/outcome
history, second advancement and third origin/purchases. Immutable predecessor proof
never calls predecessor current-control readers recursively. Attach current controls
only after full immutable evidence is validated.

Independently validate OPEN and CLOSED third states. OPEN must have no closure
event, sale or closure receipt. CLOSED requires exactly one closure event, matching
sale and creation audit and exactly bound closure receipt. Check all revisions,
canonical intent, original source, origin, purchase hash and complete closure hash.
Reject missing, extra, orphaned or contradictory evidence and unsupported operations.
No third charge history, capital or advancement is admitted by operation name.

Keep original purchase receipts reconstructed from their OPEN prefixes after closure.
Closure replay validates its original snapshot and response. Predecessor controls
admit only the newly supported third closed phases, followed by complete third proof.
Both original advancement receipts and all first/second buy/sale/charge/capital reads
and receipts remain usable after closure. Today's stock approval gates new executions,
not authorized historical replay. Live authentication and ownership still apply.

Keep four-entry immutable proof reuse scoped to the same owner/family and session.
No cross-request cache, partial history, pruning or unverified checkpoints.

## Atomic commands and recovery

Reuse live Session/User/Family and owned parent checks; Admin has no ownership bypass.
Retain Origin/session CSRF, no-store, strong quoted portfolio If-Match, UUID
Idempotency-Key, existing 32 KiB body and shared owner mutation limits.

Check the scoped original receipt before stale revisions/reference/state checks.
Atomically fence parent/stock/position, replace the projection, append SELL/creation
audit/closure event and retain the original receipt. Unique sale, closure, execution,
command and revision indexes supplement transaction CAS. Different intent conflicts.

Use the existing sequential snapshot/majority transaction owner, three attempts,
ten-second cooperative deadline and five-second commit bound. Unknown commits require
fresh authorized durable receipt recovery, not blind replay or a new UUID.
No external effects occur in callbacks.

## Explicit v14 storage preparation

Add concrete third CLOSED/SELL/creation-audit/closure-event/receipt variants in the
existing collections. Preserve all legacy variants and indexes. Add
private_third_sequence_full_sale, unique by position for the literal third closure
SELL policy. Reuse private_declared_closure, which already limits closure events
across policies. Keep the original third purchase-origin index.

Recognize exact v13 validators through the existing explicit dry-run-first
portfolio:prepare tooling. Apply requires operator review; arbitrary validator/index
drift fails closed. Ordinary requests, reads, startup, Login and health do no DDL.
Preparation is repeatable without financial record rewriting. Multi-collection DDL
is not an atomic financial transaction: inspect after an interrupted operator action.
Rollback after v14 records exist requires compatible retained variants, not blind v13
installation. No real database preparation is authorized by automated verification.

## Capacity and verification

Preserve 256 buys plus one sale per closed position; both predecessors retain their
1,024 amendment and 4,194,304 serialized-code-unit limits. Keep all input, BSON,
transaction, commit, case and hook budgets. At full capacity retain 771 executions
and two predecessor outcomes; third closure creates no third outcome.

Use artificial fixtures, owned disposable loopback replica sets and mocked email.
Measure fixture startup/native filling separately from every repository call and
expected rejection. Exercise full-sale boundaries, chronology, six fences, ownership,
CSRF, concurrent commands, rollback/unknown commit, damaged/orphaned evidence, exact
historical receipts, explicit upgrade/idempotency/drift and complete capacity.
If capacity fails, capture the classified error and timing and stop for review.
Record actual results in project_status.md before claiming completion.
