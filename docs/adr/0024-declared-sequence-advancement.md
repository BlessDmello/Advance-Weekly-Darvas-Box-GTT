# ADR 0024: Explicit first-sequence declared advancement

- Date: 3 December 2026 (Asia/Kolkata).
- Status: advancement-only stage and all six discovery defaults approved.
- Policy: `declared-first-sequence-advancement-v1`.
- Storage: `private-portfolio-declared-sequences-v7`.
- Baseline: ADRs 0015 and 0017–0023; four approved specifications unchanged.

## Scope and trust

An explicit owner command moves the first applied declared sequence to the second
available sequence. It creates no trade, holding, empty position, accepted signal,
broker verification, capital increment, screening readiness or actual order. Keep
USER_DECLARED, UNVERIFIED, UNASSESSED, screeningReady false and actionable false.
Subsequent purchases and later-sequence capital application remain blocked and need
separate approval. Strict reducers and financial arithmetic are unchanged.

## Preconditions and preserved evidence

Require a live active Session/User/Family, owned active portfolio, matching closed
position/outcome, complete original executions and creation audits, complete FINAL
charge replay, allocation initialization proof, and verified applied capital event,
receipt and calculation. Zero/negative-net outcomes and positive increments rounded
to zero qualify once explicitly applied. Missing or corrupt evidence fails closed.
No active reconciliation is allowed.

Require ACTIVE stock identity and current server-managed approval matching the
retained stock fingerprint and symbol/series identity. An unchanged frozen snapshot
remains usable; a changed fingerprint requires review. No operational freeze flag,
market/calendar readiness, brokerage cash constraint or corporate-action conversion
is introduced. Existing declared unit compatibility remains mandatory.

The command binds the prior position/outcome, expected sequence 1, accounting
revision and all six expected revisions. Change sequence 1 to 2, phase to
NEXT_SEQUENCE_AVAILABLE and currentPositionId to null. Increment stream,
financial-command and allocation revisions once. Preserve original initial target,
applied current target, historical position/target/accounting revisions and portfolio
metadata version. The parent mutation fence still advances atomically. The new
position ID is assigned only by a separately approved subsequent-purchase operation.

Do not write, reset, initialize or accept trigger state. Retain KNOWN, UNKNOWN and
UNINITIALIZED references exactly. The event retains the observed trigger snapshot;
this neither creates authority nor prevents future separately authorized signals.

## Historical proof and current controls

Reconstruct capital calculation inputs from immutable sequence-specific outcome,
execution, charge, event and receipt evidence, not the newer current-position
pointer or sequence counter. Validate the allocation origin independently. A current
control must match either the original applied state with no advancement event, or
the exact successor proven by one retained advancement event and receipt. Reject
missing, duplicate, contradictory or unaudited successors. No verification-off flag
or arbitrary stored status grants validity.

Old trade, position, audit and capital reads remain usable after pointer clearing.
The old accounting read remains CAPITAL_OUTCOME_APPLIED. Original stored assessments,
closure projections and purchase/sale/amendment/capital receipts are unchanged and
continue describing their original revisions. New charge changes still require
reconciliation after application. Capital policy v1 remains sequence-1-only.

## HTTP, atomicity and recovery

Add POST `/api/v1/portfolios/:portfolioId/allocations/:stockId/advance-sequence`.
Require UUID Idempotency-Key, strong quoted If-Match matching the expected portfolio
version, confirmed true, bounded mandatory reason and the complete bindings above.
Clients supply no actor/family/role, computed target, readiness or authority.
Return 200 with the compact sanitized transition. Exact same-key replay returns the
original 200 result before stale revisions, state or current-reference rejection.
Different intent conflicts; a fresh UUID cannot advance the same outcome again.

Reuse same-origin Origin/session-bound CSRF checks, shared 30/minute private-owner
mutation limit, 32 KiB JSON bound, no-store, explicit DTOs and foreign-parent 404.
Admin has no private ownership bypass. Internal source controls, trigger lineage,
fingerprints, actor/family and receipt hashes do not cross the HTTP boundary.

One existing owned snapshot/majority transaction fences parent and stock controls,
updates controls and appends the event and receipt. Keep existing three callback
attempts, ten-second cooperative budget and five-second commit bound. No external
I/O in callbacks. Concurrent new commands cannot both advance; subsequent purchases
remain unavailable. Unknown commits use commit retry then fresh authenticated
durable receipt/event verification, never blind mutation replay or a new UUID.

## Storage, bounds and future stages

Existing Event/Receipt collections gain concrete guarded advancement variants and
a partial unique advancement-event index on the prior position. Existing unique
sequence, open position, execution UUID and closed-outcome indexes remain unchanged.
v7 preparation recognizes exact prior v6 validators in explicit dry-run/apply tooling;
it never rewrites financial records. Ordinary requests/health/Login/startup do no DDL
or repair. Arbitrary drift fails closed. No Atlas preparation is authorized by tests.

Keep 256 purchases plus one sale, 1,024 amendments, 4,194,304 charge-replay UTF-16
code units, existing purchase/context/outcome limits, 40-digit paise and revision
ceilings. Advancement admits one bounded outcome plus 65,536 context code units;
events retain compact bindings, not another embedded copy of all charge history.
No pruning, compaction, automatic checkpoint or declared multi-sequence chain bound
is invented. The strict engine's 128-event limit remains unrelated to amendments.

Future purchase support must prove the successor origin, use a new position identity,
retain owner-wide execution UUID uniqueness and require actual execution after the
prior full sale. Bookkeeping time is distinct: execution need not follow the later
advancement timestamp. Unit/reference/identity changes require review. Later capital
needs a separately approved cumulative outcome-chain policy and bounded verification.
Reconciliation, UI, production screening, orders and notifications remain deferred.

Verification uses artificial declarations and disposable loopback replica sets only.
Actual results and limitations are maintained in project_status.md.
