# Exact arithmetic, indicators, eligibility and read-only diagnostics

Arithmetic, DMA, CAR, combined eligibility, pure Darvas weekly/lifecycle functions and
manual position/target reducers, pure capital/charge/reinvestment accounting and bounded
synthetic revised-history replay are implemented. Pure published-snapshot diagnostics
are also implemented. Runtime Darvas integration, trading, alerts,
persistence and actionable runtime screening remain unimplemented.
The four approved specifications govern behavior; no workbook parity is claimed.

## Darvas weekly primitives — Phase 10B

Use `darvas.tradingWeekForSession`, `darvas.buildCompletedWeeklyBars`,
`darvas.calculateWeeklyCandidate` and `darvas.evaluateIgnorableRange` through the
root export. See [ADR 0012](../../docs/adr/0012-darvas-weekly-primitives.md).
Policy `darvas-weekly-adjusted-exact-v1` uses Monday–Sunday buckets and a Friday
display label. Verified live weekend sessions belong to their actual bucket.

Supply explicit completed D, reviewed calendar/provenance context and one ADJUSTED
generation. Every calendar date, including closures, must be present. Only complete
nonempty weekly bars expose HIGH. Incomplete/unknown weeks expose missing/pending
sessions and no partial maximum. A wholly closed prior bucket has no candidate;
never skip to an older week. Candidate source is the immediate prior bucket, even
on a completed current Friday. Future rows are structurally validated but inert.
Completion never comes from quotes, weekdays, CSV dates or the clock.

Band comparison uses last accepted price × 389/400 and × 411/400 inclusively.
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

## Darvas lifecycle — Phase 10C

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

## Manual position engine — Phase 10D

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

## Capital allocation — Phase 10E-2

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

## Synthetic revised-history replay — Phase 10F-2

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
  integer, 20,000 inputs and 0–160 formatting places. Oversized arithmetic fails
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

## CAR — approved application policy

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

## Combined eligibility — Phase 9D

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

## Published diagnostic analysis — Phase 9E-2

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
