# ADR 0023: Explicit first-sequence declared capital application

- Date: 2 December 2026 (Asia/Kolkata).
- Status: Phase 11D-4C-2 capital-only plan and all four defaults approved.
- Declared policy: `declared-capital-net-third-paise-half-up-v1`.
- Arithmetic policy: existing `capital-net-third-paise-half-up-v1` (ADR 0015).
- Storage: `private-portfolio-declared-capital-v6`.
- Baseline: ADRs 0015 and 0017-0022; four approved specifications unchanged.

## Scope and trust

An explicit owner command applies the first closed declared position's accounting
outcome to that portfolio/stock planning target. Preserve USER_DECLARED, UNVERIFIED,
UNASSESSED, screeningReady false and actionable false. No order, cash ledger,
broker verification, market readiness, UI, advancement or reconciliation is added.
Strict position/capital reducers and their evidence/history limits remain unchanged.

`declaredCapital.calculateOutcome` composes the complete existing charge/closure fold
and shared `portfolioArithmetic.closedSequenceArithmetic`; it does not fabricate a
strict position basis or copy financial formulas. All 257 executions and 1,024 charge
amendments remain supported. An outcome does not consume a charge-amendment slot.
The strict engine's 128-event limit is not reinterpreted as a declared amendment limit.
Only sequence 1 may apply; later sequence policy remains separately approved work.

## Preconditions and arithmetic

Require full validated closure, compatible declared execution units, all FINAL actual
charges, exact accounting revision, six expected revisions, explicit confirmation and
mandatory reason. Final zero is valid; missing/provisional charges never become zero.
Re-read complete original executions, creation audits, closure and amendments in the
same owned snapshot. Verify allocation initialization event/receipt and canonical intent;
the current control amount alone is not proof of its origin. The first target must
still equal the initialized target. Block active reconciliation and existing outcomes.

Re-read ACTIVE Stock and server-managed approval policy and match the position's
retained stock identity/fingerprint. The owner clarified that an unchanged frozen
historical fingerprint is allowed; mismatch requires review. There is no separate
operational freeze status or new freeze flag. Missing approval/inactive identity fails
closed. Prices, calendars, EOD/freshness and screening approval are not prerequisites
for this explicitly unverified bookkeeping. No stock/reference data is written.

Reuse exact net and `max(net,0)/3`. Round that increment once HALF_UP to integer paise,
then add posted paise to the previous target. Preserve exact net/increment and signed
posted-minus-exact rounding difference, with no residual pooling or intermediate rounding.
Zero/negative gain still records one zero-growth outcome. A positive sub-paise increment
may post zero. Retain the 40-digit target bound; never clamp, shrink or truncate targets.
Existing weighted-average/6% target calculations and original execution text are untouched.

## HTTP and current versus historical views

- POST `/api/v1/portfolios/:portfolioId/positions/:positionId/capital-outcome` requires
  UUID Idempotency-Key, strong If-Match matching expected portfolio metadata version,
  confirmed true, bounded nonempty reason, all six revisions and expectedAccountingRevision.
  Clients cannot supply actor/family/role, computed gain/target or authority.
- Return 201 with the original outcome and applied revisions. Exact same-key replay
  returns the original 201 result before stale/reference/business-state rejection.
  Different intent conflicts; a fresh key cannot reapply the closed position.
- GET the same path is owner-private and read-only, returning the verified applied
  outcome or 404 if absent. Stored evidence corruption fails closed rather than 404/zero.
- Current accounting GET gains a separate applied read variant: phase
  CAPITAL_OUTCOME_APPLIED, capitalApplied true and outcomeId. Stored original assessment,
  position-at-closure snapshot and historical rows/receipts retain their original false
  fields. They describe their original revision, not current capital state.
- Trade/position/audit reads retain full validation and remain usable after application.
  Separate read-only applied-proof verification from mutation permission; never introduce
  a verification-off flag. New amendments after application need RECONCILIATION_REQUIRED;
  exact original amendment receipts remain recoverable without changing any record.

Use existing owner/family/authorized-parent scoping, live Session/User/Family checks,
Origin and session-bound CSRF, shared 30/minute owner mutation budget, 32 KiB body bound,
no-store and sanitized explicit DTOs. Admin has no private ownership bypass. Internal
fingerprints, family scope, actor configuration and receipts never enter public DTOs.

## Atomicity, retention and recovery

One sequential snapshot/majority transaction fences parent metadata/mutationFence and
stock stream/financial/allocation revisions, updates only current target and capital phase,
and appends CapitalLedger, audit Event and original Receipt. Position/target/charge revisions,
sequence/current-position pointer, original financial evidence and accepted trigger do not
change. Unique closedPositionId and partial unique capital-event position identity prevent
duplicate outcomes. Apply/amend races contend on the same stream; only one reviewed state
can commit. Preserve three attempts, ten-second cooperative budget and five-second commit
limit. No provider/filesystem I/O occurs in callbacks.

Unknown commit handling retries commit only, then authenticates fresh owner-scoped durable
receipt/event/outcome reads. Never blindly replay a mutation or invent success. Retain the
same UUID/payload after uncertainty. Original receipts/audit records have no TTL/pruning.

The charge replay admission bound stays 4,194,304 JSON UTF-16 code units. The pure adapter
permits at most 65,536 additional code units of bounded command/control context and caps
each compact outcome at 1,048,576 code units. Never embed the entire 1,024-amendment input
in each outcome/receipt: retain immutable fingerprints and latest 257 charge bindings.
Measure native BSON documents in maximum-capacity tests; no history is truncated.

## Storage preparation and deferred work

Existing capitalLedgers/portfolioEvents/portfolioCommandReceipts gain concrete guarded
declared branches; strict/v1-v5 records remain valid. Reuse the unique closed-outcome
index and add a declared-capital event uniqueness constraint. v6 preparation recognizes
only exact known validator shapes, including v5 CapitalLedger; dry-run performs no writes.
Application/reads/startup/Login/health never repair storage or prepare Atlas implicitly.
No actual Atlas or development financial records are authorized by automated tests.

Sequence advancement, later positions, reversals, charge restatement after application,
downstream capital reconciliation, UI, broker integration and production screening remain
separate approvals. No new collection, dependency or broad authentication change is needed.
Verify with artificial data and disposable loopback replica sets; record actual results,
failures, limitations and delivery state in project_status.md.
