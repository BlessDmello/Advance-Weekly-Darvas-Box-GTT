# ADR 0027: Declared successor charge accounting

- Status: Accepted by owner; implemented and locally verified 5 December 2026
- Date: 5 December 2026
- Predecessors: ADRs 0019 through 0026

## Decision and boundaries

Extend the existing charges-only `PATCH /api/v1/trades/:tradeId` and owner-private
current/history accounting GETs to closed sequence-2 declarations under
`declared-successor-charge-accounting-v1`. Requests and security headers remain
unchanged. Responses add a distinct policy and `sequenceNo: 2`; sequence-1 receipts
and policies remain unchanged. No capital posting, sequence-3 advancement, execution
correction, reconciliation execution, UI, screening or broker verification is added.
All records remain USER_DECLARED, UNVERIFIED, UNASSESSED and non-actionable.

## Accounting and identity

Replay the complete successor executions and successor fee commands only, using the
shared exact accounting kernel after the separate successor closure validator.
Never relabel a successor as a first-sequence closure. Purchase notional, proceeds,
gross and net use exact reduced rational arithmetic; no rounding or inferred fees.
Any INCOMPLETE execution charge withdraws net, both fee totals and gain classification
immediately. All-final revision zero can be assessed read-only. Each assessment is
versioned and revisable, not a capital authorization or permanent finalization.

Validate historical identity, frozen origin, predecessor capital/advancement proof,
complete successor purchases, sale, original audits and current controls in one
snapshot. Fee amendments do not require a still-active current market reference;
new executions and capital operations retain their current-reference checks. Original
executions, original price/time strings, closure snapshots, accepted trigger, capital
targets, original responses and historical assessments are never rewritten.

## Commands, replay and concurrency

Require live Session/User/Family ownership (including Admins), existing Origin/CSRF,
strong trade-view If-Match, UUID and mandatory reason. Check matching original receipt
before stale revision fences; same UUID and intent replay the exact original result.
Different intent conflicts. An unchanged charge statement under a new UUID is an
audited reaffirmation and consumes a history slot and revision. UNKNOWN commit
outcomes use durable receipt recovery, never blind mutation replay.

Atomically append charge audit/event/receipt and fence parent mutation, stream,
financial-command and allocation revisions. Also check portfolio, position, target,
trade-view, charge and accounting revisions. Position/target/execution revisions do
not advance for fees. No external I/O inside transactions. Refuse active
reconciliation, capital applied to this successor, missing evidence or corrupt state.

## Storage and bounded proofs

Storage `private-portfolio-declared-successor-accounting-v10` adds concrete successor
charge TradeAudit/Event/Receipt variants with original closed-evidence and origin
hash bindings. Existing operation-based unique indexes cover the new policy without
index changes. Ordinary requests do no DDL. Explicit `portfolio:prepare` is dry-run
first and may recognize the exact v9 validators; `--apply` is a separately reviewed
operator action. Arbitrary drift fails closed. No Atlas preparation is part of tests.

Retain independent per-position bounds: 256 purchases plus one full sale, 1,024 fee
amendments and 4,194,304 serialized UTF-16 code units for replay. Validate the complete
bounded predecessor and successor histories without pruning, widened transaction
budgets or recursive reader cycles. Reuse snapshot-local proof reuse only; no
cross-request trust cache. Append-only history/receipt retention has no TTL.

## Verification and remaining work

Use synthetic declarations and disposable loopback MongoDB replica sets. Verify exact
positive/zero/negative/fractional net, demotion/restoration, reaffirmation, identity
changes, private reads, historical receipts, unknown commits, concurrency, damaged
proofs, native constraints, v9 dry-run/apply compatibility and combined maximum
histories. Record actual check counts in project status. Later successor capital and
sequence advancement require separate approval.
