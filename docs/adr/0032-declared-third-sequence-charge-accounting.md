# ADR 0032: Declared third-sequence charge accounting

- Date: 9 December 2026 (Asia/Kolkata).
- Status: Owner-approved policy; implementation present, closeout blocked by full-suite capacity verification on 9 December 2026. See project status; no real activation.
- Policy: `declared-third-sequence-charge-accounting-v1`.
- Storage: `private-portfolio-declared-third-sequence-accounting-v15`.
- Baseline: ADRs 0019–0031; the four approved specifications remain unchanged.

## Scope and assurance

Extend the existing charges-only PATCH and current/history accounting GETs to CLOSED
third-sequence positions. Requests, pagination and cursor formats remain unchanged;
response and storage variants are additive. Preserve USER_DECLARED, UNVERIFIED,
UNASSESSED and false screeningReady/actionable. No third capital, reinvestment,
fourth advancement, execution correction, reconciliation, UI or screening is enabled.

## Accounting and approved defaults

The separate third wrapper validates the complete third closure and composes the
existing bounded charge-replay kernel and net-only exact arithmetic. Third gross is
third sale proceeds minus third purchase notional. Subtract only third actual buy and
sell charges. Never include predecessor trades, charges, gains or carried allocation.
No rounding, estimates, fee schedule or positive-net reinvestment is calculated.

FINAL requires explicit nonnegative actual amount and evidence, including actual zero.
Missing/provisional charges remain INCOMPLETE. Any incomplete execution immediately
withdraws both fee totals, net and gain classification. FINAL to INCOMPLETE and later
restoration are audited, reasoned revisions. All-FINAL original charges yield a
revision-zero assessment through reads without events, receipts or mutations.

Historical fee amendments use fully reconstructed retained identity even after current
reference change/inactivation. This does not authorize new executions or capital;
their existing ACTIVE approved-reference requirements remain. Each reasoned unchanged
statement under a fresh UUID is an amendment consuming a slot. Same UUID/intent replays
the exact response without mutations; changed intent conflicts.

## Immutable history and live controls

Reconstruct both complete predecessors and advancements, third origin/purchases and
independently validated closure, then all third charges, audits, receipts and computed
assessments inside one owner/session snapshot. Reject missing, extra, contradictory,
duplicate or out-of-order proof. OPEN third histories reject charges; third capital
and advancement evidence remain unsupported. Retain the bounded snapshot-local proof
cache, never a cross-request trust cache or recursive predecessor-control graph.

Original executions, CREATED audits, origin, price/time strings, position/target
revisions, at-closure accounting and original responses are immutable. Original closure
controls are reconstructed separately from current amendment controls. Current trade
views and dedicated accounting expose charge revisions; old receipts and historical
assessments describe their original state. Accepted triggers and allocation amounts
never change. Explicitly reject sequence-3 capital regardless of available accounting.

## Transactions and security

Require live Session/User/Family and authorized private parent, including for Admins.
Keep Origin/session CSRF, no-store, strong trade If-Match, UUID, mandatory reason,
32 KiB body and shared owner limit. Check six expected revisions and trade/charge/
accounting counters. Check original authorized receipts before stale/state/capacity
rejection. Append audit/event/receipt and advance parent mutation plus stream/financial/
allocation counters atomically; position/target revisions are checked but not advanced.

Keep sequential snapshot/majority operations, three attempts, ten-second cooperative
budget and five-second commit bound. No external I/O in callbacks. Unknown acknowledgments
recover from fresh authorized durable evidence; retain the original UUID and intent.
Rejected operations leave no partial writes. Existing first/second behavior stays intact.

## Explicit v15 preparation and capacity

Add concrete third charge TradeAudit/Event/Receipt variants to existing collections.
Reuse operation-based unique accounting/charge/command indexes. Recognize exact v14
and existing legacy profiles through explicit dry-run-first preparation; unknown
validator/index drift refuses. No financial rewriting or runtime/startup/read DDL.
Preparation is idempotent; reverting validators after v15 evidence needs separate
compatible recovery review. No real database preparation is authorized.

Retain 256 purchases plus sale and independent 1,024 amendments/4,194,304 serialized
UTF-16 replay units per position. Keep input, BSON, transaction, commit, case and hook
limits. No pruning or partial history. Complete stateful capacity verification retains
771 executions, 3,072 amendments, both outcomes and advancement receipts. Report setup,
each operation and expected rejection separately. A capacity failure requires captured
classified error/timing and owner design review, not an unapproved optimization.

## Verification

Use artificial prices/declarations and owned disposable loopback replica sets only.
Verify exact accounting, all completeness transitions, historical identities, immutable
receipt replay, authorization, revisions, races, rollback, unknown commits, corrupted
evidence, explicit storage upgrades and unchanged deferred boundaries. Run complete
static, Vitest, production-build and compiled-browser gates; actual results belong in
project_status.md. No Atlas, real orders/email, commit, push or deployment.
