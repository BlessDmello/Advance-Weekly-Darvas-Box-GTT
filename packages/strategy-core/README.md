# Exact arithmetic, indicators, eligibility and read-only diagnostics

Arithmetic, DMA, CAR, combined eligibility, pure Darvas weekly/lifecycle functions and
manual position/target reducers, pure capital/charge/reinvestment accounting and bounded
synthetic revised-history replay are implemented. Pure published-snapshot diagnostics
are also implemented. Runtime Darvas integration, trading, alerts,
persistence and actionable runtime screening remain unimplemented.
The four approved specifications govern behavior; no workbook parity is claimed.

## Darvas weekly primitives â€” Phase 10B

Use `darvas.tradingWeekForSession`, `darvas.buildCompletedWeeklyBars`,
`darvas.calculateWeeklyCandidate` and `darvas.evaluateIgnorableRange` through the
root export. See [ADR 0012](../../docs/adr/0012-darvas-weekly-primitives.md).
Policy `darvas-weekly-adjusted-exact-v1` uses Mondayâ€“Sunday buckets and a Friday
display label. Verified live weekend sessions belong to their actual bucket.

Supply explicit completed D, reviewed calendar/provenance context and one ADJUSTED
generation. Every calendar date, including closures, must be present. Only complete
nonempty weekly bars expose HIGH. Incomplete/unknown weeks expose missing/pending
sessions and no partial maximum. A wholly closed prior bucket has no candidate;
never skip to an older week. Candidate source is the immediate prior bucket, even
on a completed current Friday. Future rows are structurally validated but inert.
Completion never comes from quotes, weekdays, CSV dates or the clock.

Band comparison uses last accepted price Ã— 389/400 and Ã— 411/400 inclusively.
Return reduced fractions and exact canonical decimal bounds without source-price
rounding. KNOWN references retain lineage. UNINITIALIZED returns FIRST_REFERENCE
without numeric bounds; UNKNOWN/missing history never becomes that default.
New generations alone do not invalidate a persistent reference. Incompatible
identity/adjustment/reference/calendar evidence requires review. Weighted-average
price, CMP and fill price cannot replace the accepted reference.

These pure outputs are non-actionable, with no signal acceptance, eligibility gating,
reference mutation, execution, accounting or replay. Flags/hashes remain caller-bound
inputs, not approval authority. No API/UI/persistence or production activation is added.
Synthetic fixtures establish no actual NSE facts.

## Darvas lifecycle â€” Phase 10C

Use `darvas.createTriggerState`, `darvas.observeBreakout` and
`darvas.reduceTriggerState`; see [ADR 0013](../../docs/adr/0013-darvas-trigger-lifecycle.md).
Supply explicit owner/portfolio/state identity, prior state, the Phase 10B candidate
and reference, a verified completed active-week HIGH prefix, trusted same-session
combined eligibility and independent timing evidence. UNKNOWN/missing reference
history never initializes. Exact HIGH >= candidate observes a touch, never a fill.

First touch either accepts or terminally blocks the week; additional-buy opportunities
use the identical gate. Later same-week gate improvements preserve original failure
reasons. A new candidate requires the prior week terminal. Acceptance sets the
reference to the candidate even without a purchase; external position exits cannot
reset it. Expiry requires a complete untouched active week, including special sessions.
Repeated calls produce deterministic IDs and no duplicate acceptance. Outputs are
deeply frozen clones, bounded to seven observations and 256 events without pruning.

Keep observed, completed, established and decision instants separate. Daily OHLC does
not timestamp the first touch. Missing timing or EOD eligibility established after
the touch terminally blocks acceptance. Synthetic positives use an artificial
simultaneous completion/assessment/touch boundary, not a real provider guarantee.
Authority flags/IDs remain future server-bound assertions, never client proof or a
production READY bypass. No production adapter can currently activate these results.
No transaction, portfolio state, API, database, replay or runtime integration is added.

## Manual position engine â€” Phase 10D

Use `positions.createPositionState({ identity, basis })` and
`positions.reducePositionState({ state, command })` for the Phase 10D pure ledger.
See [ADR 0014](../../docs/adr/0014-manual-position-lifecycle.md). Confirmed purchases
alone change quantity and weighted average; every purchase creates a new exact 6%
target revision and invalidates prior target evidence. Target HIGH observations
never execute sales. The standard full-sale command needs manual confirmation, exact
full quantity, current target evidence and an actual fill at/above the exact target.
Original execution text is retained; no charges, tick or ledger rounding is invented.

Position identity/basis and chronological revisions must match. RAW observations
must be independently bound to the same actual execution/corporate-action units;
adjusted-data conversion is deferred. Daily HIGH cannot order same-day purchases,
touches and sales: missing independent timing fails closed. Backdated insertion into
assessed intervals, partial/below-target sales and incompatible corporate actions
require later reconciliation. No loss-making price move forces an exit. Closed
positions remain terminal and the separate Darvas reference is untouched.
Same-day events must agree on the verified session and opening instant; contradictory
session frames cannot bypass chronology checks under an unchanged calendar version.

Applied commands retain UUID/payload/fill identity for idempotency and conflict checks.
The bounded 256-event ledger is revalidated, not silently pruned or rewritten. Every
applied command increments position revision; only purchases increment target revision.
Outputs are frozen clones with exact rational amounts; optional decimal text is null
for recurring/over-limit serialization. These are synthetic-tested library proposals,
not real executions, an approval provider, persistence or a public API. Identity and
verification fields must never be accepted as browser proof of authority.

## Capital allocation â€” Phase 10E-2

Use the root `capitalAllocation` namespace: `createCapitalState`, `reduceCapitalState`,
`assessQuantity` and `assessClosedSequence`. See [ADR 0015](../../docs/adr/0015-capital-allocation-and-reinvestment.md).
Initialize an explicit positive owner/portfolio/stock target in integer paise. Reuse
the read-only `positions.validatePositionAccounting` helper; it runs the complete
existing position-integrity fold without changing executions or target calculations.

Used allocation includes all confirmed purchase notional plus FINAL actual buy charges.
Unknown charges withhold complete budget assessment. Preserve signed remaining amounts
and warn on over-allocation; manual fills survive. Whole-share suggestions floor
(remaining - explicit total-order estimated charges)/exact proposed price, clamped at
zero. They neither certify brokerage cash/ticks nor create transactions or fee rates.

Only full manually confirmed closure with final actual charges for every execution
can become READY_TO_FINALIZE. Assessment alone never applies capital. An explicit
APPLY_OUTCOME adds max(exact net gain,0)/3, rounded once HALF_UP to integer paise.
Keep exact net/increment and signed posted-minus-exact difference. Do not pool residues
between sequences or round position averages/6% targets. Zero/negative net outcomes
are recorded without target growth. No sale proceeds, dividends or interest are added.

SYNC_POSITION requires an immutable position-prefix extension; RECORD_CHARGES requires
matching execution evidence and monotonic revisions. Later charge revisions need a
reason. Outcomes bind allocation/position/charge revisions and survive advancement.
Applied-command replay is idempotent; fresh IDs cannot reinvest the same closed sequence.
Post-application charge corrections require later reconciliation. ADVANCE_SEQUENCE is
explicit and requires completed accounting before the next position can join the stream.

All output is frozen/non-actionable. Capital history is bounded to 128 events, targets
to 40 digits of paise and serialized input/state to 4,194,304 UTF-16 code units. Capacity
fails closed, without pruning. Identity/evidence DTOs are not authentication. No runtime
consumer, I/O, persistence, API/UI, real charges, broker cash or production screening is added.

## Synthetic revised-history replay â€” Phase 10F-2

Use `replay.runReplay` with the additive replay contracts and explicit reviewed input.
See [ADR 0016](../../docs/adr/0016-synthetic-trading-replay.md). Every result is
SYNTHETIC_REVISED_HISTORY, pointInTimeVerified=false, actionable=false and
productionScreeningEnabled=false. No production service or authority is activated.

The module composes existing DMA/CAR/eligibility, weekly/trigger, position and capital
engines. It pins ADJUSTED analytical and RAW executed-position data separately and
passes only evaluation prefixes to calculations. It consumes, never fabricates, supplied
readiness and authority assertions; test-only producers live outside production builds.
Prefixing must retain the supplied calendar completion watermark, never advance it to D.
Neither hashes nor boolean DTOs establish authenticity. Real published diagnostics
remain UNATTESTED/DEFERRED, with no historical publication relabeling.

Input envelopes carry explicit UUIDs, ordinals, UTC event times and prerequisite IDs.
Ordering is validated, never sorted. Exact duplicate envelopes are idempotent; changed
IDs/payloads, incompatible snapshots and chronology conflicts stop with the last
consistent state and original failed/unprocessed tail. Position and capital substeps
commit together in the returned proposal. Target touches do not sell shares, finalize
fees or apply reinvestment. Separate stream-completion, evidence and accounting states
prevent a fully consumed run from implying complete accounting or historical authority.

Use the read-only `darvas.validateTriggerState`, `positions.validatePositionAccounting`
and `capitalAllocation.validateCapitalState` helpers rather than copying integrity folds.
Retain all closed histories and capital outcomes. Explicit new-position initialization
requires completed capital advancement. No pruning, runtime resume, persistence or API
is added. Static bounds are 128 envelopes/32 weeks, 4 Mi JSON UTF-16 input code units,
16 Mi result code units, and unchanged leaf-history/market bounds. Input is synthetic
only; the simultaneous completion/gate/touch fixture is not executable-market evidence.

## Boundaries and input ownership

Use the root package exports `arithmetic` and `dma.calculateDma`. The library is
pure TypeScript: no filesystem, network, database, environment, random values,
logging or wall-clock reads. It validates inputs and returns deterministic values;
it neither mutates input nor creates real signals or changes publication readiness.
`@darvas/contracts` is its only direct dependency, through `workspace:*`.

An eventual trusted application adapter must obtain one immutable generation with
`readPublishedPrices`, establish calendar/reference approval independently, select
the supplied adjusted close series and bind the dataset/content identity. Passing
a hash, reference version or `verified: true` here is not proof of real approval,
authenticity, publication, licensing or current freshness. Do not expose this input
as a client authorization shortcut. No such API/adapter is implemented in Phase 9A.

Input includes an explicit evaluation session, stock ID/identity, dataset revision
and content hash, calendar source/version, reference version, price basis,
adjustment version and the literal calculation policy `dma-adjusted-exact-v1`.
Only ADJUSTED inputs with a nonempty, consistent adjustment version are supported
by this approved indicator policy. RAW/BOTH/UNKNOWN are unavailable; the engine
never constructs adjusted prices or falls back to raw observations.

Calendar coverage supplies every date explicitly in ascending order, including
closed dates, using existing trading-session contracts and one source/version.
`completedThroughSession` is caller-established evidence, not computed from time.
Evaluation must be an explicitly open, completed session. Unknown coverage,
inconsistent records, missing reference metadata or an unverified completion fail
closed. Date arithmetic checks supplied continuity only; it does not infer holidays,
create NSE reference records or decide that a real session completed.

## Window and classification policy

Select the latest 50/100/200 expected open sessions through evaluation, including
evaluation itself. Explicit special sessions count; supplied closures do not. Use
their closes, never calendar-day retrieval buffers or the last N surviving rows.
Reject duplicate sessions and mixed stock/generation/basis/version throughout the
supplied nonfuture observations. Older consistent observations do not enter the
window. Future observations do not affect decisions; their structural/numeric
input still must be valid. Unordered price rows are accepted without input mutation.

A missing expected close blocks each affected window without backfilling or skipping
it. Shorter available windows may remain visible: 50 observations can yield SMA50
but cannot yield a complete DMA classification. Unknown calendar context produces
null counts rather than invented zero coverage. Malformed numeric/structural input
throws Zod validation errors; well-formed unavailable input returns explicit reasons
and `INSUFFICIENT_DATA`, never `UNCONFIRMED`.

CMP is the evaluation-session close, not a live quote. Each SMA is the exact
arithmetic mean of its window. Distance is `100 * (CMP - SMA200) / SMA200`.
Bull requires CMP strictly above every SMA and distance in inclusive [0.01, 10].
Bear requires CMP strictly below every SMA and distance in inclusive [-10, -0.01].
Otherwise complete data is Unconfirmed. No relative ordering between SMAs is required.
This historical classification does not establish current freshness or combined
CAR eligibility and never changes an existing holding or generates an alert.

## Precision and deterministic serialization

- Parse canonical signed decimal text into an unsigned BigInt magnitude, sign and
  decimal scale. Source serialization preserves trailing zeros and negative zero.
  Reject separators, exponent notation, whitespace, leading zeros and nonnumeric
  inputs. DMA source prices reuse positive exact Decimal128-compatible contracts.
- Arithmetic uses reduced BigInt fractions with positive denominators. Sums and
  means remain exact, including recurring fractions; comparisons cross-multiply.
  Prices/decisions never pass through Number, parseFloat or binary floating point.
  JS numbers are used only for bounded counts, precision settings and date checks.
- SMA50/100/200 means of finite decimals terminate. Output their complete exact
  decimal text with unnecessary fractional zeros removed. Calculated text has its
  own bounded contract rather than silently rounding to 34 source-price digits.
- Percentage evidence is always a reduced `{numerator, denominator}` pair of
  canonical integer **strings**. Zero is `0/1`. There is no rounded percentage
  pretending to be exact and no raw BigInt in JSON.
- `exactDecimal` returns null for recurring fractions. `formatRational` is separate,
  display-only and requires both fraction digits and an explicit TRUNCATE, HALF_UP
  or HALF_EVEN mode. It never participates in classification. These capabilities
  do not approve a global UI, money, settlement or indicator-storage rounding policy.
- Bounds: 160 characters per general arithmetic decimal, 512 digits per rational
  integer, 20,000 inputs and 0â€“160 formatting places. Oversized arithmetic fails
  explicitly. No unbounded recurring expansion or implicit approximation occurs.

Outputs retain input lineage, partial-window counts/missing dates, CMP, SMA values,
classification, exact percentage and comparisons against all four inclusive bounds.
Schema validation describes consistency, not independently authenticated market data.
Publication `derivedStatus: DEFERRED` and `screeningEligible: false` are untouched.

## Verification and remaining source evidence

Synthetic fixtures in `tests/dma-fixtures.ts` are independently specified. Their
daily-open calendar and identity are artificial, never verified NSE references or
provider parity data. Boundary pairs explicitly total 20000 with 198 intervening
10000 closes, giving exact SMA200=10000 without using the implementation as oracle.
Tests cover partial history, exact/adjacent bounds, recurring fractions, equality,
mixed ordering, unavailable inputs, input immutability and compiled execution under
Node permissions denying writes/network/subprocesses. Root commands run the tests.

The original external Nifty workbook formulas were inspected without modification.
The app intentionally replaces current GoogleFinance CMP with completed-session
close. The standalone CAR export uses a 365-day offset, Nifty H uses 364, and equal
highs have no explicit secondary date ordering. Native date/header/tie behavior,
frozen input/output cases, adjustment provenance and output-precision policy still
remain native-parity limitations after the Phase 9B review. Phase 9C uses the explicit
approved application policy below; no full spreadsheet parity is claimed.
Do not copy original workbooks into Git without permitted-use approval.

## CAR â€” approved application policy

Use the root export `car.calculateCar` with additive contracts from
`@darvas/contracts`. See [ADR 0007](../../docs/adr/0007-car-calculation-policy.md).
The policy `car-adjusted-exact-v1` uses an explicit completed evaluation session D
and inclusive `[D-364 calendar days,D]` HIGH search, not 364 trading sessions or
TODAY. The supplied calendar must enumerate every date in that range and approve
open/closed classification, including special sessions. Shared context validation
retains DMA semantics; CAR additionally requires full lookback coverage and a
caller-bound `priceProvenanceVerified` flag. These input fields do not authenticate
approval. No trusted runtime adapter or real source readiness is implied.

All expected HIGHs are required to establish a maximum. Ties return UNAVAILABLE
with ANCHOR_TIE_UNRESOLVED and all candidate dates, without choosing earliest/latest.
Only a unique HIGH anchors chronological CLOSE means. All expected anchored CLOSEs
are required; fewer than ten genuine observations yields INSUFFICIENT_DATA, never
AVOID_HOLD. Missing observations yield UNAVAILABLE with diagnostic dates. Malformed
headers/numbers throw validation errors. No row skipping or fallback values exist.

Every mean includes its entire anchored prefix. Emit the newest ten means oldest
first and nine strict-increase booleans. Equality/decrease gives AVOID_HOLD; nine
true comparisons give BUY_AVERAGE_OUT. Fractions are reduced exact integer strings;
terminating decimals are exact, recurring decimals null. Never classify with display
rounding. CAR rejects future rows; this intentionally differs from DMA's exclusion
of inert future rows. Older rows outside the window are ignored for calculation
but must retain consistent identity/basis/version and unique dates.

Inputs require consistent ADJUSTED HIGH/CLOSE versions, dataset/content identity and
reviewed references/calendar/completion. RAW/BOTH/UNKNOWN and unverified provenance
cannot qualify. Derived status remains DEFERRED and screening eligibility false.
Synthetic `tests/car-fixtures.ts` contains independently specified rational means,
not provider data or certified NSE calendars. Tests include Node permissions denying
writes/network/subprocesses. Native Google Sheets tie/header/endpoint behavior and
complete frozen source cases remain unverified. CAR classification is a pure dated
result; it does not create a trade, alert, API, database snapshot or combined gate.

## Combined eligibility â€” Phase 9D

Use `eligibility.calculateEligibility({ readiness, dma, car })`. DMA and CAR are
their existing result DTOs or null for missing calculations. No indicator algorithm
is duplicated. See [ADR 0008](../../docs/adr/0008-stock-eligibility-policy.md).

The policy `eligibility-adjusted-exact-v1` requires independent validity/completeness/
freshness, one published-generation revision/content identity, verified completion
and approved ADJUSTED provenance. Compare stock ID, exchange, symbol, series, D,
revision/hash, calendar source/version, reference and adjustment versions against
readiness. Result schemas enforce recognized DMA/CAR policy literals; unsupported
policies/malformed DTOs throw Zod errors. Missing result DTOs remain explicit nulls.

Readiness has no implicit true defaults. Use existing data-quality fields; FRESH
must reach the supplied expected completed session and that session must equal D.
The publication snapshot must match D and the requested generation, with independently
established READY derived processing. DEFERRED/UNKNOWN never qualify. This new
library evidence does not extend the existing DEFERRED-only database contract or
create a real readiness service. Input flags/hashes are not proof of approval.

Precedence is UNAVAILABLE (lineage/context/provenance/ties/staleness/deferred), then
INSUFFICIENT_DATA (known gaps/short history/missing results), then calculated
NOT_ELIGIBLE, otherwise ELIGIBLE. The latter requires BULL and BUY_AVERAGE_OUT;
there is no SMA-ordering or optional suitability condition. Preserve both negative
reasons when applicable, all nested indicator reasons and missing-session details.
Do not label missing/unverified data NOT_ELIGIBLE. These are additive library states,
not an unapproved replacement of existing WAIT_* API/persistence status contracts.

Synthetic DTOs and the independently specified joint source in
`tests/eligibility-fixtures.ts` establish mathematical composition only. The function
does not open the published reader, access I/O/environment/time, recalculate indicators,
change publication flags or generate real signals. Future services must independently
bind approved published data and readiness; no such API/UI/persistence adapter exists.

## Published diagnostic analysis â€” Phase 9E-2

Use `analysis.analyzePublishedSnapshot(bundle, trustedContext)` behind the backend
loader/service in [ADR 0009](../../docs/adr/0009-published-analysis-diagnostics.md).
The loader owns a primary snapshot transaction, verifies the full published
generation and storage prerequisites, and returns frozen plain data. Server-owned
policy, reference binding and explicit analysis-time/EOD context have no defaults.
Arbitrary flags and hashes do not authenticate approval. The pure function performs
no I/O/environment/clock reads and never changes publication state.

Diagnostics keep actionable=false, provenance UNATTESTED and processing DEFERRED.
Policy matching or stored VERIFIED text is not a generation attestation. DMA may
yield mathematical diagnostics; CAR respects its missing-provenance precondition.
Eligibility always remains UNAVAILABLE. No true attestation or READY input exists.
Trusted positive/negative/tie CAR examples stay in isolated direct-engine tests.

Missing EOD/current calendar evidence cannot become FRESH. Stale prices are not
silently evaluated as today's data; future publications are rejected. General
historical as-of selection, real context providers and source/derived-readiness
authorities remain deferred. Source receipts omit private import administration.
The new backend service is not mounted in a public route, UI or scheduler.

## Shared portfolio arithmetic and declared recording policy

ADR 0019 and `contracts/src/manual-recording.ts` establish the approved
`user-declared-bookkeeping-v1` contract foundation. Phase 11D-2 introduced no posting;
Phase 11D-3 adds the separate purchase fold below. User-confirmed executions remain UNVERIFIED;
bookkeeping availability never certifies market comparisons, execution authenticity
or screening readiness. Unknown/mixed execution units require review.

The exported `portfolioArithmetic` namespace shares `purchaseArithmetic`,
`closedSequenceArithmetic` and `serializePortfolioAmount` with the strict position
and capital reducers. Callers validate quantities, compatible units, histories,
charge completeness, ownership and closure before using these arithmetic helpers.
The helpers grant no authority and apply no outcome. They use exact BigInt fractions,
optional exact canonical decimal serialization and only ADR 0015's one-time HALF_UP
increment-to-paise rule. No fee schedule, tick policy or intermediate rounding.
Strict reducers retain their existing verified execution/session/target-touch gates;
never adapt declarations into them with fabricated verified flags or calendar epochs.

## Declared purchase fold

`declaredPurchases.foldPurchases` replays a complete, at-most-256-command declared
history using shared exact arithmetic. It rejects duplicate identities, unknown
units, ambiguous/out-of-order/future executions, mismatched stock/position context
and discontinuous financial/position revisions. The immutable projection is always
USER_DECLARED/UNVERIFIED, with no target touch, broker verification or readiness.
This fold does not replace the strict reducers, authenticate actors, persist data,
record sales, apply capital or approve screening. See ADR 0020.

## Declared full-sale validation

`declaredClosures.closePosition` reconstructs a complete declared purchase history
and validates one exact full sale at or above the current rational 6% target. It
reuses the purchase fold and exact arithmetic, never the strict verified-sale state
machine with fake evidence. It supports 256 purchases plus a 257th sale, retaining
all commands and the target revision. It rejects duplicate executions, unknown
units, invalid identity/revisions and ambiguous/out-of-order/future execution times.

The frozen CLOSED projection and initial charge counts remain USER_DECLARED and
UNVERIFIED. FINAL zero requires evidence; provisional zero stays incomplete.
capitalApplied is false and netGainAvailability NOT_CALCULATED. No fee finalization,
net accounting, reinvestment, sequence advancement, target touch or screening action
is implemented. See ADR 0021.

## Declared net accounting

Use declaredAccounting.foldAccounting for complete bounded declared charge replay.
It reuses declared closure validation and net-only portfolioArithmetic.closedAccountingAmounts;
strict capital reducers and their posting policy remain unchanged. FINAL to INCOMPLETE
withdraws net, exact zero/negative gains remain valid and all output is non-actionable.
The independent limits are 257 executions, 1024 amendments and 4194304 serialized
JSON code units. No I/O, authority, capital application or sequence activation exists.

## Declared capital outcome calculation

`declaredCapital.calculateOutcome` validates the complete declared accounting input,
first-sequence allocation context, exact accounting/charge/financial revisions and
chronology, then reuses portfolioArithmetic.closedSequenceArithmetic. It preserves
exact rational net/increment/rounding difference and the existing once-only HALF_UP
paise posting rule. Zero/negative net records zero growth. No fractional residual pools.

The pure proposal remains USER_DECLARED/UNVERIFIED/UNASSESSED and non-actionable. It
authenticates no owner, approves no reference and performs no I/O or mutation. Strict
reducers and their 128/256 limits are unchanged; declared execution/charge limits are
separate. Repository adapters establish authority and atomicity. The separate advancement
proposal is described below; post-application reconciliation remains excluded. See ADR 0023.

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

## Declared successor accounting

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

## Declared successor capital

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
