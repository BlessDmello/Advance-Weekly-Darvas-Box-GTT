# ADR 0026 — Declared sequence-2 full closure

Status: owner-approved first stage; 4 December 2026 (Asia/Kolkata).

## Scope

Extend the existing POST `/api/v1/trades/sells` without changing its request. Use
`declared-successor-closure-v1` and a matched additive 201 response. Preserve legacy
policies, physical declarations, original receipt responses and the four specifications.
No sequence-2 charge amendment, dedicated net accounting, capital application,
sequence-3 advancement, reconciliation execution, UI or production screening is added.

Declarations remain USER_DECLARED / UNVERIFIED / UNASSESSED and non-actionable.
Do not fabricate broker, target-touch, calendar or corporate-action verification.
Current ACTIVE server-approved stock identity must match the retained fingerprint.
Unchanged frozen snapshots remain usable; changed identity requires review.

## Exact sale and initial accounting

Require explicit full-sale/manual confirmation, fresh compatible declared units,
the exact full open quantity and execution price at least the exact current
weighted-average purchase price times 53/50. Reuse a shared unconditional full-sale
validator with separate sequence-1 and successor wrappers. Never fold sequence 2
through a relaxed legacy policy or introduce a verification-off flag.

Execution must strictly follow the latest successor purchase, cannot be future,
and recording cannot precede prior recording. Preserve original price/timestamp
text and normalized UTC instants. Same-instant offsets are ambiguous; same-day
ordering requires explicit timestamps, not inferred OHLC/session-close chronology.

CLOSED retains origin, purchase quantity/notional/average/target and target revision;
open quantity becomes zero and position revision increments once. Its immutable
accounting snapshot reports FINAL/INCOMPLETE counts and READY_TO_FINALIZE or
CLOSED_AWAITING_CHARGES. capitalApplied is false; netGainAvailability is NOT_CALCULATED,
including when all initial charges are FINAL. No fee estimate, tax rate, intermediate
rounding, cash-solvency requirement or actual order is introduced.

## Evidence and historical compatibility

Use one owned snapshot for complete predecessor closure/charges/capital, advancement,
successor purchase history, closure and live controls. Pass already verified immutable
predecessor evidence forward; never recurse through predecessor current controls.

The purchase projection is reconstructed independently of current OPEN/CLOSED storage.
Verify all purchase executions/audits plus exactly one closure/sale/creation audit.
Keep the predecessor-origin hash distinct from the successor purchase-chain hash and
the successor complete closure hash. Reject extra, missing or contradictory evidence.
No partial history, cross-request cache or arbitrary stored status grants authority.
A position-list read may reuse immutable predecessor evidence only within its
actor/session-bound snapshot; every new request and retry reconstructs fresh proof.
The memo retains at most four proofs; eviction reconstructs required evidence rather
than skipping checks. Current controls and successor evidence remain independently
validated.

Original successor purchase receipts reconstruct their original OPEN prefixes even
after closure. Closure receipts return their original 201 projection. Historical
sequence-1 purchase/sale/charge/capital/advancement receipts and reads remain valid;
today's reference policy gates new mutations, not historical replay. Dedicated
sequence-2 accounting GETs and charge PATCH remain explicitly unsupported.

## Atomicity and limits

Reuse live Session/User/Family, owner-parent authorization and the existing purchase/
sale transaction owner. Admin has no private bypass. Check original scoped receipts
before stale revisions/state/reference rejection. Retain UUID and intent after
uncertainty; recover through durable reads, never blind posting or a new UUID.

Atomically fence parent version/mutation, stream, financial-command, allocation,
position and target revisions; write the closed projection, SELL, creation audit,
closure event and receipt. Stock stream/financial/allocation and parent mutation
increment once; target revision, sequence 2, closed current-position pointer,
allocation amounts and accepted trigger are retained. No capital record is created.

Keep 256 buys plus one sale per position, 1,024 predecessor charge amendments,
4,194,304 charge-replay code units, existing 1 MiB purchase admission and 32 KiB HTTP
body limits. Retain sequential transaction operations, three attempts, ten-second
cooperative transaction budget and five-second commit budget. No external I/O in
callbacks, audit pruning, TTL or limit increases.

## Explicit storage v9

`private-portfolio-declared-successor-closure-v9` adds concrete Position, Trade,
TradeAudit, Event and Receipt variants in existing collections. Keep legacy indexes
unchanged; add the successor-specific single-SELL partial unique index and preserve
the operation-wide single-closure event constraint. No CapitalLedger variant is added.

Only dry-run-first `portfolio:prepare` recognizes exact v8 metadata and applies the
additive validator/index upgrade after explicit operator review. Ordinary requests,
startup and reads perform no DDL. Do not rewrite records or old receipts. Rollback
after successor closure data exists needs reviewed compatible validators, not blind
installation of v8. No development/Atlas preparation is authorized by automated tests.

## Verification boundary

Use artificial fixture data and owned disposable loopback replica sets. Test exact
boundaries, full quantities, chronology, ownership/CSRF, all fences, concurrency,
rollback, unknown commits, missing/corrupt evidence, maximum combined history and
original receipt/read preservation. Compiled desktop/mobile tests use mocked mail.
These establish bookkeeping invariants, never real NSE readiness or broker execution.
