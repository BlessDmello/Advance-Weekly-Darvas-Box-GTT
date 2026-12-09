# Private portfolio planning APIs

Phase 11C exposes owner-private metadata and initial stock-allocation planning.
See [ADR 0018](../../../../../docs/adr/0018-private-portfolio-and-allocation-apis.md)
for the exact seven routes, DTOs, revision headers, initialization boundary and
explicit native-validator upgrade. Phase 11D-3 adds declared purchases below; no
portfolio UI is implemented.

Routes reuse the shared server-side session, active-account, Origin/CSRF and no-store
infrastructure. The database repository revalidates live identity and derives all
ownership/family scope within transactions. Admin never bypasses ownership. Strict
requests accept no role, family, owner, verification or status fields. Public DTOs
select metadata/planning fields and never expose audit/receipt/MongoDB internals.

Use UUID Idempotency-Key for every mutation. PATCH/PUT require strong quoted integer
If-Match; PUT additionally requires expected stream and financial-command revisions.
Keep the same UUID/intent after uncertainty. New stale commands fail; exact committed
retries return their original DTO, not whatever metadata exists now. Query limits are
25 by default/100 maximum with scoped stable cursors. Mutation limits are per verified
owner, in addition to global limits; see ADR for process-local limitations.

Allocation requests retain canonical initialTarget rupee text and reason. At most
two fractional digits convert exactly to integer paise; no defaults, money Number,
rounding or rebasing. The shared pure initializer supplies the initial/current target.
Planning needs an ACTIVE stock matching the server's reviewed reference fingerprint;
it does not need published price readiness. It never creates a fill, position,
accepted reference or capital outcome and always reports screeningReady false.

Storage verification is read-only. The server reuses its lazy owned connection and
never calls prepare. Known v1 audit validators require separately authorized explicit
portfolio:prepare --apply; unrecognized drift refuses. Do not run this command against
Atlas during testing. Login/health/invitations remain independent of private storage.
Synthetic tests use disposable replica sets and fake reference identities, never
app environment files. ADR 0019 records the approved user-declared bookkeeping
policy. Phase 11D-2 adds separate contracts and shared arithmetic only; it registers
no financial routes itself. Phase 11D-3 adds purchase posting and reads below;
declared closure, charge mutation and capital application remain later phases.

## Phase 11D-3 private purchase API

POST `/api/v1/trades/buys` accepts the ADR 0019 nested declaration, six expected
revisions, UUID Idempotency-Key and strong quoted portfolio If-Match. It records an
already executed USER_DECLARED/UNVERIFIED purchase, never an order or verified fill.
Existing Origin/CSRF and shared per-owner mutation limits apply. Initialize a
positive allocation first; UNKNOWN units require review without writes.

GET `/trades?portfolioId=...`, `/trades/:tradeId`, `/trades/:tradeId/audit` and
`/portfolios/:portfolioId/positions` use owner-private scoped reads and explicit DTOs
under `/api/v1`. Pagination defaults to 25, max 100; no-store applies. No hashes,
family IDs or receipt internals are returned. Keep original UUID/payload after an
uncertain result; same-key replay returns the original outcome before stale checks.
No sales, corrections, charge updates, capital posting or UI is implemented here.

## Declared full-sale endpoint

POST `/api/v1/trades/sells` reuses the approved nested full-closure declaration,
six expected revisions, UUID key and strong portfolio If-Match. Shared owner rate
limits, Origin, CSRF, live ownership and no-store remain unchanged. Only exact full
quantity, at/above-target price, compatible declared units and increasing actual
execution times are supported. No target-touch evidence is fabricated.

Existing GET trade/audit and portfolio positions return explicit SELL/CLOSED DTOs
and initial accounting status. `CLOSED_AWAITING_CHARGES` and `READY_TO_FINALIZE`
describe initial per-execution statements; both retain capitalApplied false and
netGainAvailability NOT_CALCULATED. They certify neither broker fills nor readiness.

Original purchase receipt retries remain valid after closure without reopening the
position. No charge, outcome, advancement, correction or standalone accounting route
is registered. These workflows and portfolio UI require separate approval. ADR 0021
documents the canonical sale example's additive policy/response differences.

## Closed-position charge amendments

PATCH /api/v1/trades/:tradeId accepts only charges plus reason and all expected
revisions, with UUID key and strong trade-view If-Match. The original physical trade
and source.charges remain immutable; currentCharges/current read revisions are separate.
Both owner-private /portfolios/:portfolioId/positions/:positionId/accounting and its
/audit GET expose revisable net assessments. The original position.accounting and
posting receipts remain at-closure snapshots. Audit pagination uses a1_ accounting
revisions. Preserve CSRF, shared limits, no-store and owner isolation including Admins.
No capital application, sequence advancement, UI or execution correction is provided.

## First-sequence declared capital outcome

ADR 0023 adds explicit owner-private POST/GET
`/api/v1/portfolios/:portfolioId/positions/:positionId/capital-outcome`. POST requires
confirmed true, reason, accounting/six revision fences, strong portfolio If-Match and
a retained UUID; original 201 receipt replay remains valid after later changes.
The server verifies original closure/charge and allocation-initialization evidence,
ACTIVE approved stock/frozen fingerprint, then applies the exact positive-net third
with the existing once-only HALF_UP paise policy. Zero/negative net records zero growth.

Current accounting exposes a distinct applied view, while original sale/charge receipts
and assessments remain historical. New fee edits require reconciliation after application;
owned trade/position/audit reads stay available. No advancement, UI, reconciliation
execution, broker verification, screening activation or new dependency is introduced.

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

## Closed sequence-2 charges and accounting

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

## Sequence-2 capital-outcome API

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
new fee changes remain blocked for reconciliation. v12 adds Event/Receipt variants,
with no new collection/index, record rewrite or automatic DDL. Actual environment
preparation requires a separately reviewed operator dry-run/apply. Sequence-3 financial
operations, reconciliation execution, UI and production screening remain unsupported.
Implementation verification uses disposable synthetic replica sets and mocked email;
current counts and remaining limitations are recorded in docs/project_status.md.

## Declared third-sequence purchases

ADR 0030 records the approved literal sequence-3 purchase policy. Purchase implementation is locally verified; current verification results are recorded in project_status.md. It uses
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
