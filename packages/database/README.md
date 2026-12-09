# Database package

This package owns explicit Mongoose lifecycle, identity/market/private models and
audited repositories. Applications reuse their existing connection owner; registration
and ordinary reads never prepare storage. See the root guide and operator runbooks
for market preparation, reference governance and approval boundaries.

## Private portfolio foundation

[ADR 0017](../../docs/adr/0017-private-portfolio-storage-foundation.md) defines the
Phase 11B scope. `createPortfolioModels` registers ten named collections without
automatic DDL. Ordinary document/query/bulk writes are blocked, including new saves.
Only the reviewed repository adapter writes supported metadata/control state.

`createPortfolioRepository(connection)` accepts the existing owned connection.
Callers supply the server-side session-token hash; the repository derives owner/family
from a live active Session/User/Family in each transaction. Both roles remain private
owners. Existing-resource queries, audit reads and recovery are parent scoped.
Do not accept identity/verification flags from HTTP clients or expose the generic
internal record DTOs directly through future routes.

Supported methods are create/rename portfolio, create an empty stock stream and
advance its technical fence, plus bounded owner-private reads. Empty streams have
null allocation targets and UNKNOWN trigger history. There are no financial posting,
accepted-trigger, charge, capital-outcome or reconciliation execution methods.

Retain one UUID and exact parsed intent for each logical command. Exact retries
return the original committed outcome before stale-revision checks; changing payload
with the same key conflicts. Unknown commit outcomes require the same key/intent
and durable receipt recovery, never a new key or inferred success. CREATE uses a
server-derived owner/family/key parent ID so recovery never needs an unscoped receipt
lookup. Receipts/events are retained without TTL. Keep all transaction operations
sequential and free of external I/O.

## Explicit storage lifecycle

The following commands are operator procedures, not application/test startup steps:

```powershell
pnpm portfolio:prepare
pnpm portfolio:prepare --apply
```

The first is dry-run. The second mutates collection/index metadata only after explicit
operator review. Both use `apps/api/.env` through the established loader and are
development-only. Do not invoke them against Atlas during automated work; approval
for implementation is not approval to prepare a real database. No financial data
or reference records are seeded. The CLI closes its owned connection.

`inspectPortfolioStorage`/`verifyPortfolioStorage` inspect metadata only, not other
owners' records. Missing storage returns unavailable; verification does not repair.
Conflicting validators, key order, unique/partial indexes and unexpected TTL constraints
require separate migration review. Explicit preparation refuses drift and never drops
indexes or replaces validators. Authentication and health do not depend on private
storage readiness.

Financial values reuse exact contracts: quantities/paise as integer strings, execution
price as Decimal128 with original text, and calculated values as reduced rational
pairs. Technical revision counters remain bounded numbers. Evidence labels/hashes
are representations, not independent execution verification. ADR 0019 approves a
separate user-declared recording policy; Phase 11D-2 adds contracts/arithmetic only.
Current strict portfolio records and validators are unchanged. Declared posting,
financial adapters, reconciliation and production backup/retention remain pending.

## Tests

Phase 11C extends this foundation with initial planning allocation only, reusing the
pure `capitalAllocation.initializeCapitalTarget` projection. ACTIVE stock identity
must match the server's reviewed stock-reference fingerprint. New planning streams
create no position/fill/capital outcome and keep UNKNOWN trigger control. Metadata
rename and all other fences/receipts remain intact; arbitrary allocation rebasing
is unavailable. See ADR 0018 and the API portfolio module guide for public DTOs.
Storage `private-portfolio-planning-v2` requires explicit preparation of its recognized
Event/Receipt validator upgrade from v1; ordinary verification reports unavailable.
No operator preparation was run against Atlas. Arbitrary drift is never upgraded.

Contract/model tests and `tests/integration/portfolio-*.test.ts` use artificial values
and owned disposable loopback replica sets. Raw financial record insertion is confined
to these isolated schema/index fixtures; it is not an application posting adapter.
Tests never load the backend environment or access Atlas. Root TypeScript, Vitest,
lint, production build and compiled Playwright checks retain all existing security
and strategy coverage. Current exact results live in the project status record.

## Phase 11D-3 declared purchase storage

`recordPurchase` uses live Session/User/Family authority and owner/parent scope,
checks original receipts before stale revisions, and atomically posts declared BUY,
position, audit, canonical event, receipt and revision fences. `trade`, `trades`,
`tradeAudit` and `positions` are scoped snapshot reads. Full history replay and
fingerprints protect additional-purchase projection integrity. No Admin bypass.

Storage v3 adds guarded declared variants in five existing collections plus bounded
read/revision indexes. Existing strict models remain compatible. Ordinary reads and
requests refuse old storage; `portfolio:prepare` remains operator-controlled,
dry-run-first and limited to exact known validator upgrades. Do not run it against
Atlas without separate approval. No DDL occurs at startup or posting.

An initialized allocation is mandatory; targets and accepted triggers are unchanged.
UNKNOWN units, changed reference fingerprints, strict-policy mixes, incomplete
accounting and non-null trigger links fail closed. Supported history is at most 256
purchases; records are retained without pruning. Preserve UUID/payload on uncertain
outcomes; receipt recovery never blindly replays a possibly committed mutation.
Sales, charge changes and capital application remain later work. See ADR 0020.

## Declared full sale (first Phase 11D-4 stage)

`recordSale` uses the existing owned connection and shared declared context. It
checks live authority/parent and the original receipt before closed/stale rejection,
then atomically fences the portfolio/stock stream and posts SELL, CLOSED position,
initial charge-completeness state, creation audit, event and receipt. No Admin bypass,
capital outcome, new sequence, fee edit or accepted-trigger update is added.

Storage v4 preserves strict and v3 records, adds concrete guarded closure variants
and partial unique sale/closure identities, and recognizes exact v3 upgrades only
through explicit dry-run/apply preparation. No runtime DDL or Atlas operation.

Complete CLOSED reads replay up to 256 BUY commands plus the separate sale and
batch-verify every trade/creation audit. Missing/corrupt evidence fails closed.
Original receipt results remain immutable. Retain UUID/payload after uncertainty.
See ADR 0021; real private storage preparation remains separately authorized.

## Declared charge amendments and accounting

ADR 0022 adds amendCharges, accounting and accountingAudit to the owned private
repository. Original trades/positions/creation evidence stay immutable; current
charge projections derive from complete audited history. Only CLOSED positions
before outcomes are eligible. Missing/corrupt history fails closed. Storage v5
extends guarded audit/event/receipt variants through explicit dry-run-first preparation;
no runtime DDL or Atlas authorization is implied. Retain 1024 amendments and the
4194304-code-unit replay bound without pruning. Capital posting stays deferred.

## Declared capital application, storage v6

Use applyCapitalOutcome and capitalOutcome through the existing live-owner repository.
ADR 0023 adds concrete guarded declared branches to capitalLedgers, portfolioEvents
and portfolioCommandReceipts. Retain unique closedPositionId and append-only receipt
semantics; add the declared-capital event uniqueness constraint. Only exact recognized
v5 validators may upgrade through the explicit dry-run/apply workflow, including the
previous CapitalLedger shape. Registration and ordinary requests never perform DDL.

One owned transaction verifies full closure/charges and allocation origin, fences live
parent/stream/financial/allocation state and applies the compact outcome. Identity is
ACTIVE/server-approved and matches the retained fingerprint; unchanged frozen snapshots
are allowed. Applied reads replay source accounting and verify ledger/event/receipt
bindings, exact calculation and control state. New amendments remain blocked; historical
receipts are preserved. Sequence/pointer/position/target/trigger values are unchanged.

Keep charge replay limits and separate bounded compact outcome storage; no complete
1,024-amendment history is copied into every record. Unknown commits recover from scoped
durable receipts. No Atlas preparation, sequence advancement or reconciliation execution
is authorized implicitly. Tests own disposable loopback replica sets only.

## First declared sequence advancement

ADR 0024 defines advancement-only bookkeeping. The explicit owner-private POST at
`/api/v1/portfolios/:portfolioId/allocations/:stockId/advance-sequence` returns 200
and preserves original receipt responses. It revalidates the complete first applied
outcome (including zero growth), changes controls to sequence 2/NEXT_SEQUENCE_AVAILABLE
with no current position, and preserves targets, triggers and historical revisions.
Historical proofs use retained sequence evidence and one authenticated successor event,
not an old current-position pointer. Stage 2 now permits separately validated subsequent buys; later-sequence capital
remains blocked. No strict evidence checks, screening authority or broker verification change.
Storage v7 requires explicit reviewed preparation; ordinary requests never repair v6.
No new collection, dependency, financial posting or Atlas operation is introduced.

## Declared successor purchases (Phase 11D-4C stage 2)

Reuse ADR 0025, `declaredSuccessorPurchases.foldSuccessorPurchases` and storage v8.
The separate OPEN-only sequence-2 policy reuses the private exact purchase kernel;
legacy schemas and strict evidence reducers stay unchanged. Keep the canonical
purchase request and return the matched successor 201 DTO variant. New origins are
server-derived from complete predecessor closure/charge/capital and advancement
proof. Require fresh compatible declared units and current ACTIVE approved identity
matching the retained fingerprint. Unknown units and changed identity fail closed.

Historical reads validate immutable predecessor evidence before current controls;
never recurse from predecessor control into a successor and back into that same
predecessor. Validate all bounded execution/audit histories in the owned snapshot.
Original receipts reconstruct the historical event prefix and return the original
response before checking current revisions/reference approvals. Retain UUID/intent
on uncertain outcomes. Admin has no owner bypass; no client origin or role is trusted.

The first new execution is strictly after the prior sale, possibly before bookkeeping
advancement; recording cannot precede advancement. Local position/target counters
start at zero; stock counters continue from advancement. Targets, allocation and
accepted-trigger references do not change on purchases. No cash-solvency assumption,
synthetic verification or fee estimate is introduced. Keep all existing history,
1 MiB purchase admission, charge replay and transaction budgets without pruning.

Only explicit dry-run-first portfolio preparation recognizes the exact v7-to-v8
validator/index upgrade. Ordinary requests never perform DDL. No preparation against
Atlas is authorized. Sequence-2 charge amendments, dedicated accounting/capital application,
sequence-3 financial operations, reconciliation, UI and screening remain deferred.
Advancement itself is separately governed by ADR 0029. All
new records remain USER_DECLARED, UNVERIFIED, UNASSESSED and non-actionable.

## Declared successor full sales (stage 1)

ADR 0026 adds the separate declared-successor-closure-v1 policy, additive sale/read
DTOs and explicit storage v9. Keep the existing POST /api/v1/trades/sells request.
Require the full quantity at/above the exact current rational target, fresh compatible
declared units, current ACTIVE approved identity matching its retained fingerprint,
and six current revision fences. Preserve original time/price text and every receipt.

The common full-sale validator is unconditional; separate legacy and successor
wrappers retain their own schema/policy boundaries. Never weaken strict evidence
reducers or invent target-touch, calendar, corporate-action or broker verification.
Retain USER_DECLARED, UNVERIFIED, UNASSESSED and false actionability/screening flags.

Closed successor proofs validate predecessor financial evidence, advancement,
successor purchases and one closure/sale/audit before current controls. Pass verified
immutable predecessor evidence forward within the same owned snapshot; do not recurse
or cache across requests. Original purchase receipts reconstruct their OPEN prefixes
rather than being rewritten as CLOSED. Preserve all sequence-1 historical reads.

Closure keeps sequence 2/current-position pointer, allocation amounts, target revision
and accepted trigger. Position, stock stream/financial/allocation and parent mutation
advance atomically with SELL/audit/event/receipt. At-closure accounting stays immutable,
capitalApplied false and netGainAvailability NOT_CALCULATED even when every charge
is FINAL. Sequence-2 charge PATCH, dedicated accounting GETs, capital application,
sequence-3 financial operations, reconciliation, UI and production screening remain blocked.
Advancement itself is separately governed by ADR 0029.

Only reviewed dry-run/apply portfolio preparation may upgrade exact v8 validators
and add the successor single-sale constraint. No automatic DDL, Atlas operation,
record rewriting, TTL, pruning, new dependency or budget increase. Preserve 256 buys
plus one sale per position, 1024 amendments/4194304 charge replay code units, existing
purchase/HTTP bounds and transaction budgets. Use disposable loopback fixtures only.

## Successor charge storage v10

ADR 0027 adds `declared-successor-charge-accounting-v1` for closed sequence-2
charges-only amendments and owner-private current/history accounting. Reuse the
separate successor closure validator, exact common kernel and acyclic complete
charge-history proof. Historical validated identity is sufficient for fees; current
reference checks remain required for new executions and capital operations. A fresh
UUID permits reasoned reaffirmation; the same UUID replays its original response.
Any incomplete charge immediately nulls net gain and both fee totals. Preserve
original executions, closure snapshots and receipts; never include predecessor fees
in successor net. Storage v10 is explicit dry-run-first; no startup/HTTP DDL or
implicit Atlas permission. Retain independent 256+1 execution, 1024 amendment and
4194304 serialized-code-unit bounds for both positions, with unchanged transaction
budgets. Successor capital and advancement are separately governed by ADRs 0028-0029;
sequence-3 financial operations and reconciliation execution remain deferred. No verified executions, screening readiness or actionable signals
are granted by these user declarations.

## Successor capital storage v11

ADR 0028 adds the separate declared-successor-capital-net-third-paise-half-up-v1
policy and explicit dry-run-first storage v11. Reuse the unchanged capital-outcome
POST/GET request, authorization, revisions, UUID/201 replay and exact common arithmetic.
Validate the entire bounded predecessor/outcome/advancement and successor execution/
closure/charge chain in one owned snapshot. Previous target is the verified carried-
forward target, never the initial allocation or a caller amount. Round only the
successor positive net/3 increment once HALF_UP to paise; zero growth still records
one outcome. Retain immutable closure/assessment/receipt evidence and historic target
controls. Applied successor history remains readable; new fee changes need reconciliation
while original fee receipts replay. Current ACTIVE approved identity is required for
new capital commands; unchanged frozen snapshots are usable, mismatches need review.
Capital application keeps sequence 2/current-position pointer and accepted triggers;
ADR 0029 separately governs pointer clearing and advancement to sequence 3. Sequence-3
financial operations, reconciliation execution, UI and production screening remain deferred. No automatic DDL, Atlas operation,
pruning, new dependency, cash-solvency requirement, verified fill or larger budget.
Use disposable synthetic fixtures and run full tests/build/browser checks sequentially.

## Explicit declared advancement from sequence 2 to 3

ADR 0029 adds the separate successor-advancement policy and dry-run-first storage v12.
The existing advance-sequence POST has an additive expectedSequenceNo 2 branch and
exact original 200 replay; legacy literal-1 behavior is unchanged. Complete bounded
sequence-1/2 execution, accounting, capital and advancement evidence is required in
one owned snapshot. Preserve applied targets, accepted trigger and closed-sequence-2
position/target/accounting revisions. Clear only the pointer and advance technical
controls; no new position, execution, capital increment or broker authority.

Immutable successor reconstruction and current-control verification remain separate
and acyclic. Historical reads and original receipts remain usable after advancement;
read batches share at most four complete immutable proofs in one owner-scoped snapshot,
while live controls remain separately checked and evicted proofs are reconstructed.
New fee changes remain blocked for reconciliation. v12 adds Event/Receipt variants,
with no new collection/index, record rewrite or automatic DDL. Actual environment
preparation requires a separately reviewed operator dry-run/apply. Sequence-3 financial
operations, reconciliation execution, UI and production screening remain unsupported.
Implementation verification uses disposable synthetic replica sets and mocked email;
current counts and remaining limitations are recorded in docs/project_status.md.

## Declared third-sequence purchases

ADR 0030 records the approved literal sequence-3 purchase policy. Purchase posting
and private reads are implemented and have passed the complete synthetic capacity,
Vitest and compiled browser suites on 7 December 2026; see project status for final
verification gates. Real storage preparation still needs separate approval. It uses
declared-third-sequence-purchases-v1 and
explicit dry-run-first private-portfolio-declared-third-sequence-v13 storage. Reuse
the unchanged buys request and exact purchase kernel; retain separate policies and
an additive 201 response. Derive the complete two-predecessor origin server-side in
one owned snapshot. First execution is strictly after the second sale; it may predate
bookkeeping advancement but recording cannot. Require fresh compatible units and
current ACTIVE approved identity matching the retained frozen fingerprint for every
new execution. UNKNOWN units and changed identity fail closed; historical reads and
original receipts preserve their retained evidence.

Only third buys determine its average and exact 6% target. Keep carried targets and
accepted triggers unchanged; retain USER_DECLARED/UNVERIFIED/UNASSESSED and false
screening/actionability. Preserve six revisions, durable UUID replay, ownership even
for Admins, rollback and unknown-commit recovery. Immutable proof reconstruction is
acyclic; live controls/authorization remain separate. Bounded four-entry reuse is
strictly within the same owner/session snapshot, never across requests or writes.

v13 adds OPEN-only third record/receipt variants and a separate partial unique origin
index, with exact v12 recognition through explicit preparation only. No automatic
DDL, record rewrite or Atlas preparation. Retain all three complete histories under
unchanged per-position/input/transaction/commit limits. Capacity failure requires
design review, not pruning, evidence shortcuts or raised budgets. Third sales,
charge changes, dedicated accounting, capital, advancement to 4, reconciliation,
UI and screening remain separately unapproved. Verification results belong in
docs/project_status.md.

Capacity verification must run the complete stateful
`tests/integration/declared-successor-capital-capacity.test.ts` file. Its later
checks depend on earlier explicit transitions; selecting only a third-sequence
case does not construct that history. Retain both original advancement UUIDs,
requests and results, and verify exact replay after the third history reaches
capacity without additional event/receipt/outcome writes. Report synthetic database
startup, planning and native fixture filling separately from each repository call
and the 257th-purchase rejection. Setup totals include setup-contained commands and
must not be added again to their individual timings. Keep all history, input,
transaction, commit, case and hook limits unchanged. A failed setup or filtered
case is not a passing test. Capture the underlying classified exception and timing
when capacity fails; production optimizations require separate review. Milestone
closure requires all requested complete verification gates, not a selected rerun.

## Declared third-sequence closure

ADR 0031 approves declared-third-sequence-closure-v1 and explicit dry-run-first
private-portfolio-declared-third-sequence-closure-v14. Implementation and complete synthetic verification
are locally complete; actual results are recorded in docs/project_status.md.
Real storage activation remains separately approved.
Reuse the unchanged sells request and add only a matched 201/private read variant.
Use the separate third closure wrapper and unchanged exact full-sale validator.
Strict verified-sale reducers retain their independent target-touch evidence gates.

Every new sale requires exact full quantity, at/above the exact current target,
strict execution/recording chronology, fresh declared unit compatibility and ACTIVE
server-approved stock identity matching retained evidence. Keep USER_DECLARED,
UNVERIFIED, UNASSESSED and false screeningReady/actionable. No rounding tolerance,
broker verification, market evidence, fee estimate, cash constraint or stop-loss.

Independently reconstruct OPEN/CLOSED third evidence and all retained predecessors
in one authorized snapshot. CLOSED requires one fully bound sale/event/creation audit/
receipt; OPEN must reject orphan closure evidence. Preserve origin, original purchase
prefix receipt projections and exact older sale/charge/capital/advancement responses.
Attach live closed controls after immutable proof, including predecessor read paths;
do not introduce recursion, partial histories or cross-request caches.

Closure retains target revision, allocation values, sequence 3/current pointer and
accepted trigger. It advances position, stock controls and parent mutation once.
Initial accounting only reports charge-completeness counts with capitalApplied false
and netGainAvailability NOT_CALCULATED, even if every execution charge is FINAL.
Third charge amendments, dedicated net accounting, capital and advancement to 4
remain unsupported. No new accounting route, UI or production screening is enabled.

v14 preserves legacy validators/indexes and adds concrete third closure variants and
a policy-specific unique SELL index; reuse the global single-closure event constraint.
Only exact recognized metadata upgrades through explicit dry-run/apply tooling.
No record rewriting, request/startup DDL or real database preparation in automated work.
Preserve 256+1 per-position executions, both predecessor amendment/replay limits and
all input/transaction/commit/case/hook budgets. Complete capacity verification must
retain 771 executions, two predecessor outcomes, both original advancement receipts,
and exact third purchase/sale receipt replay after closure. Separate setup, operation
and rejection timings; capture a capacity failure and stop for review without raising
limits or pruning history.

## Declared third-sequence charge accounting

Implementation closeout is blocked on capacity verification/design review; see
docs/project_status.md. Do not mark complete, broaden budgets or optimize production
without separate owner review. Real storage activation remains unapproved.

ADR 0032 approves declared-third-sequence-charge-accounting-v1 and explicit dry-run-first
private-portfolio-declared-third-sequence-accounting-v15. Implementation verification
is recorded in project_status.md; real preparation remains separately controlled.
Reuse charges-only PATCH and both current/history accounting GETs, unchanged requests,
same-owner authorization and existing exact net-only replay kernel. Retain literal
third policy/lineage; never relabel a third position as a predecessor.

Use third executions and actual fees only. Any INCOMPLETE charge withdraws both fee
totals, net and classification. All-FINAL revision zero is read-only. Keep original
executions, closure snapshot and responses immutable. Current charge views and versioned
assessments are separate from at-closure accounting. Reasoned reaffirmations consume one
slot under a fresh UUID; original same-intent UUID replay consumes none. Retained fully
validated identity permits historical fees after current identity changes/inactivation;
new executions and supported capital keep their ACTIVE approved-reference checks.

Reconstruct both complete predecessors/advancements and third closure, then all third
charges, audits, receipts and recomputed assessments in one owned snapshot. Separate
historical closure controls from current accounting controls. No recursion, cross-request
trust cache, history truncation or evidence-by-label. OPEN third rejects charge evidence;
third capital/advancement records remain unsupported. Explicit capital sequence guard is
required regardless of complete fees or available net. Third capital, fourth advancement,
reconciliation execution, UI and production screening remain separately unapproved.

v15 adds guarded TradeAudit/Event/Receipt variants and preserves all indexes/legacy
profiles. Only exact recognized v14 metadata may upgrade through explicit dry-run/apply
preparation, never requests/startup/reads. Do not restore incompatible old validators or
rewrite financial evidence. Keep 256+1 executions, 1,024 amendments and 4,194,304 replay
code units independently per position, all transaction/input/case budgets and no pruning.
Complete capacity verification retains 771 executions, 3,072 amendments, two outcomes,
both advancement receipts and original responses. Report setup, operations and rejections
separately. Capture capacity errors/timing and stop for design review without optimization.
