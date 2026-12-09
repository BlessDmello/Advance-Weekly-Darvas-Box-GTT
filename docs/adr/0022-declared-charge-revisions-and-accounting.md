# ADR 0022: Declared charge amendments and revisable net accounting

- Date: 2 December 2026 (Asia/Kolkata).
- Status: all five Phase 11D-4B discovery defaults approved by the owner.
- Accounting policy: `declared-charge-accounting-exact-v1`.
- Storage: `private-portfolio-declared-accounting-v5`.
- Baseline: ADRs 0015 and 0019-0021; four approved specifications unchanged.

## Scope and trust

Implement audited per-execution aggregate charge amendments on already CLOSED declared
positions, before capital application. Preserve USER_DECLARED, UNVERIFIED, UNASSESSED,
screeningReady false and actionable false. Evidence references are owner statements,
not broker authentication. No UI, order, production screening, fee schedule, charge
category inference, corporate-action conversion or capital mutation is introduced.
Initial FINAL charges can still be declared at purchase/sale creation. Editing open
positions remains deferred because their current financial fold requires uninterrupted
execution revisions. Never relax that fold or strict verified capital/position reducers.

## Immutable originals and current projections

Original physical trades, source declarations, creation audits, purchase/sale events,
position/target projections and original command receipts remain unchanged. This is
an implementation simplification from the discovery's proposed mutable trade projection:
current charge views are derived from append-only events and CHARGES_REVISED audits
in existing collections. No new collection or automatic data rewrite is required.

The original charge statement is revision 1. Each accepted amendment increments that
execution's current trade/charge view revision and the position's accounting revision.
Those current read revisions are distinct from the immutable physical execution record
and historical position/target revisions. HTTP If-Match fences the current trade view.
A new accounting event retains the exact request, before/after charge evidence,
original closure fingerprint and assessment summary. Its immutable receipt returns the
original result even after later amendments. Such historical results identify their
accounting revision; they are not claims about current net gain.

Closed reads verify original execution/creation evidence plus every amendment/audit,
including contiguous revisions and recomputed assessments. Filter creation audits by
action rather than incorrectly treating additional charge audits as extra executions.
Do not merely ignore revised fields or weaken evidence comparisons. Missing, inconsistent
or oversized history fails closed. Privileged raw database access is not WORM storage.

## Charge and accounting policy

Every post-creation amendment requires a nonempty reason. FINAL requires an explicit
nonnegative actual amount and evidence reference; explicit finalized zero is valid.
Null, provisional amounts and provisional zero remain INCOMPLETE. FINAL to INCOMPLETE
is allowed before application and immediately withdraws current net gain. Old FINAL
statements and previous assessments remain in immutable history. Never allocate a
combined broker bill across fills automatically or invent taxes, brokerage or fees.

Reuse existing exact decimal text, scaled BigInt and reduced rational helpers. Original
charge text is retained. Net accounting uses actual sale proceeds minus purchase
notional minus all FINAL purchase/sale charges. Charges never change actual executions,
weighted average or the historical exact 6% target. Extract net-only arithmetic from
the existing shared capital helper with strict regression coverage; no intermediate
rounding, Number/parseFloat money conversion or new two-place restriction is introduced.
ADR 0015's future one-third posting remains its sole approved HALF_UP boundary.
This stage computes/exposes no reinvestment increment or posted amount.

Availability is AVAILABLE only after complete validated closure and FINAL charges on
all executions; otherwise known unfinished charges produce INCOMPLETE with null net,
fee totals and gain classification. Integrity/infrastructure failures remain sanitized
errors, not fabricated zero balances. Zero and negative actual net are valid results.
READY_TO_FINALIZE remains charge completeness only. No ACCOUNTING_FINALIZED phase,
finalize command, capital outcome or next-sequence activation is added.

An all-FINAL closure can be assessed read-only at accounting revision zero without
writing a record. Each subsequent amendment appends a new summary. Current reads
recompute complete charge bindings. Original position.accounting remains the at-closure
snapshot (NOT_CALCULATED); the dedicated endpoint is authoritative for current net.
Any existing applied capital outcome/phase blocks this accounting path pending future
reconciliation. Do not trust the historical capitalApplied false field as authority.

## HTTP additions

- PATCH /api/v1/trades/:tradeId: charges-only correction with mandatory reason,
  nested changes.charges, six expected revisions, expected trade/charge/accounting
  revisions, UUID Idempotency-Key and strong trade-revision If-Match. Return 200,
  revised charge view, accounting snapshot and current control revisions. Reject
  execution price, quantity, timestamp, owner, family or authority changes.
- GET /api/v1/trades and /trades/:tradeId: additive currentCharges/current read
  revisions, separate from immutable source.charges. Single reads provide trade ETag.
  Original buy/sale POST and receipt response DTOs remain unchanged.
- GET /api/v1/trades/:tradeId/audit: creation plus discriminated CHARGES_REVISED history.
- GET /api/v1/portfolios/:portfolioId/positions/:positionId/accounting: current assessment,
  bounded per-execution current charge bindings and live expected revisions.
- GET the same path plus /audit: paginated amendment assessments plus the initial
  revision-zero assessment in metadata. Cursor a1_<accountingRevision> follows the
  fenced revision, independent of distributed MongoDB ObjectId generation order.

The canonical API baseline allows broader PATCH corrections. This approved variant
allows charges only; execution corrections and capital rebuilding remain deferred.
Both accounting GET paths and the typed nested charge statement are additive decisions.
No /charges, capital, advance, deletion or standalone finalization endpoint is added.
Public DTOs omit internal hashes, actor/family scope and receipt contents. Existing
origin/session-CSRF, no-store, 32 KiB body bound, 30/minute shared owner mutation limit
and bounded pagination (default 25, maximum 100) remain unchanged.

## Atomicity, ownership and recovery

Reuse owned connection/snapshot transactions and live unexpired/unrevoked Session,
ACTIVE User/Family and authorized parent checks. Admin has no private owner bypass.
Check the matching authorized immutable receipt before stale/capacity/state rejection.
Same UUID with a different intent conflicts; cross-resource reuse never discloses
foreign records. Retain the same UUID/payload after uncertainty.

Amendments fence parent metadata/mutationFence and stream, financial-command,
allocation, current charge/trade and accounting revisions. Position/target revisions
are checked but not advanced. Append audit, event and receipt and advance stock/parent
controls in one sequential transaction; monetary allocations, sequence pointer and
accepted Darvas reference do not change. Concurrent amendments to different trades
serialize through that shared stream. No provider/file I/O occurs in callbacks.
Existing three attempts, ten-second cooperative transaction and five-second commit
limits remain unchanged. Unknown commit recovery reads durable scoped receipts rather
than blindly rerunning the mutation. Outcome/reconciliation workflows remain separate.

## Bounds and explicit storage preparation

Retain at most 256 purchases plus one sale. Amendments have a separate maximum of
1,024 accepted commands per closed position and 4,194,304 serialized JSON UTF-16 code
units for complete replay admission. Enforce both without truncating older evidence.
Schema/body bounds may reject malformed input earlier. Compact canonical replay inputs
exclude duplicate derived summaries; every stored summary is independently recomputed.
Capacity exhaustion requires future reviewed checkpoint/reconciliation work, not pruning.
The strict capital engine's 128-command/256-execution limits are not broadened.

Storage v5 adds concrete guarded TradeAudit/Event/Receipt branches and unique position/
accounting and trade/charge amendment revision indexes, plus bounded history indexes.
Existing models/indexes and immutable execution records remain valid. Only explicit
portfolio:prepare dry-run/apply may upgrade exact recognized v1-v4 validators and add
indexes. Already-current shapes are not legacy upgrades. Unknown drift refuses;
registration, health, Login, ordinary reads and requests perform no DDL or seeding.
No Atlas preparation or actual financial record is authorized by test execution.

## Verification

Use disposable loopback MongoDB replica sets and synthetic declarations only. Large
fixtures are schema-validated, ownership-guarded test-only setup; they are excluded
from application exports/composition. They preserve production transaction budgets.
Verify exact positive/zero/negative net, fractional precision, charge demotion, all
257 executions, both amendment/history bounds, immutable receipts, native guards,
full audit integrity, ownership, CSRF, rate limits, concurrent commands, rollback,
unknown commits, explicit upgrades and compiled proxy workflows. Preserve all prior
security/strategy regressions. Actual check results belong in project_status.md.
No Atlas, real mail/order, deployment or Git delivery is performed.
