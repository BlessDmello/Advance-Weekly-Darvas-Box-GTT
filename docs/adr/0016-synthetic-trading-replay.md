# ADR 0016 — Bounded synthetic revised-history trading replay

- Status: approved Phase 10F-2 pure diagnostic scope; verification recorded in project status.
- Date: 30 November 2026 (Asia/Kolkata).
- Policy: `synthetic-revised-history-replay-v1`.
- Authority: explicit Phase 10F-2 approval. The four approved specifications are unchanged.

## Scope, identity and trust

`replay.runReplay` composes existing weekly Darvas, trigger, position, capital, DMA,
CAR and eligibility functions. It never copies their formulas or generates a fill.
One run binds one owner, portfolio, stock, trigger stream, calendar/reference epoch,
position-unit/corporate-action basis and recognized policy bundle. Every result says
SYNTHETIC_REVISED_HISTORY, pointInTimeVerified=false, actionable=false and
productionScreeningEnabled=false. No caller option can change those literals.

The module is pure: no database, HTTP, filesystem, environment, random or wall-clock
access. A label, evidence ID, hash or verified boolean is not authentication or proof
of source authenticity. The synthetic eligibility producer lives only in excluded
`strategy-core/tests/replay-fixtures.ts`, outside build roots/package exports. No
production factory, configuration switch, service, route or scheduler registers it.
Existing diagnostic/trusted-readiness paths remain UNAVAILABLE/DEFERRED/disabled.

The input is a reviewed synthetic manifest, not an untrusted browser authority DTO.
Content hashes are synthetic lineage identifiers here; the pure fold checks their
consistent binding, not their cryptographic authenticity. A future trusted loader
must verify complete hashes using the existing infrastructure outside strategy-core.
Do not import the database's Node-crypto fingerprint implementation into this library.

## Revised-history data and prefixes

Capture one immutable analytical snapshot and one independently identified RAW HIGH
series. Never overwrite a source row with an event payload. ADJUSTED data feeds DMA,
CAR and Darvas; RAW bars feed executed-position observations. Explicit reviewed unit
compatibility binds the frozen corporate-action and quote-unit epochs. Numerical
equality alone establishes no conversion. No corporate-action restatement is added.

All observations have one stock/revision/basis/adjustment identity and unique ordered
sessions under the supplied complete calendar. Each evaluation selects observations
through D only; CAR never receives future rows. Required warmup is the union of the
200 expected closes, CAR's inclusive D-364..D HIGH interval and prior completed week.
Calendar checks reuse existing validation; weekdays/CSV dates never establish NSE facts.
Missing observations stay missing. Weekend/special sessions use their explicit times.
Retain the supplied completion watermark; requesting a later D must never advance it.
Historical prefixes remove future observations without inventing session completion.

Recompute supplied gate calculations using existing DMA/CAR/eligibility functions and
the exact supplied readiness DTO. Do not set READY or independentlyVerified in the
replay. The test producer supplies explicitly artificial per-session readiness; it
does not relabel an actual published snapshot's asOfSession or approve real prices.
Production published analysis is latest-session diagnostic analysis, not a historical
publication reader. Its future-data and provenance guards remain untouched.

The source generation may contain later revised history; filtering future rows is
not proof of historical knowledge. Genuine as-known-then replay requires dated
publication, source availability, approval/revocation, reference/calendar, adjustment,
EOD, calculation and execution/touch evidence. No native spreadsheet parity is claimed.
Preserve the November 2026 evidence cutoff and do not backdate December CAS rules.

## Ordering and causality

Each envelope supplies UUID identity, ordinal, UTC eventAt and prerequisite IDs.
New envelopes must advance ordinal and not move processing time backward. Never sort
input. All prerequisites must have been consumed. An identical envelope replay is
DUPLICATE, even after later events; changed payload under an applied ID conflicts.
No UUID or time is invented; child command and synchronization IDs/revisions are
explicit inputs. Rejected steps do not reserve a new durable receipt.

Keep session date, actual execution, completion, availability, gate establishment,
touch, decision and recording times distinct. Equal bookkeeping times use ordinals,
never guessed physical order. Existing reducers enforce actual execution ordering,
same-day session frames, target revisions and late-insertion barriers. OHLC cannot
establish whether a buy, target touch or sale happened first. Unknown timing fails
closed. The synthetic completion=assessment=touch boundary is confined to test input
construction and is not claimed as achievable provider behavior.

Candidate creation, observation and expiry use the existing first-touch lifecycle.
Acceptance advances the candidate reference without requiring purchase; a blocked
week cannot reactivate. Reference persists across position closure. Reviewed manual
fills remain separate from strategy qualification and cannot manufacture acceptance.
Expiry requires the full untouched week, including verified weekend sessions.

## Separate state and composite atomicity

Initial reference, trigger, position, capital and closed-sequence histories are explicit.
UNKNOWN never becomes UNINITIALIZED. Reuse complete read-only ledger validators;
schema validity alone is insufficient. Closed archives and accounting outcomes must
agree. A compatible older reference generation retains its original lineage; it
does not replace or merge the run's fixed market snapshot.

Only supplied position commands change executed holdings. Purchases/full sales require
an explicit capital synchronization descriptor. Reduce the position and synchronize
capital on local copies; accept neither as a successful composite if any substep
fails. The failed envelope and remaining tail remain available, together with the
last consistent prefix. Actual input evidence is never erased or silently repaired.

Target observations do not spend capital or automatically sell shares. They do not
need repeated capital snapshots: capital retains an exact position-history prefix
with the same executions until the next purchase/full-sale synchronization. That
synchronization includes the complete latest position history. Closed positions are
archived without clearing their audit; an explicit START_POSITION needs a new ID and
prior capital advancement. It initializes no holdings and creates no trade.

Fees, full-close accounting and once-per-sequence outcome application remain the
capital engine's responsibility. Neither sale nor charge finalization automatically
applies growth. Missing charges are unknown; actual zero needs FINAL evidence. An
explicit APPLY_OUTCOME posts the existing HALF_UP-to-paise one-third increment.
No sale proceeds are added twice and no shared cash ledger exists. Subsequent sequences
retain allocation and trigger references. Post-application corrections require the
separately approved reconciliation flow, not silent downstream rewriting.

## Results, failures and bounds

Results include the manifest and frozen lineage, compact per-step calculation/effect
evidence, original processed/unprocessed envelopes, stopped index/reason and immutable
last consistent state. Proposed-event references resolve to retained trigger events,
position/current/closed histories and capital events. No audit record is pruned.

Consumption, evidence availability and accounting completion are separate. A completed
event stream can have unavailable eligibility evidence or pending closed accounting.
A valid calculated negative gate is available evidence; stale/unknown/missing evidence
is not a valid negative. Preserve underlying domain reasons. Untouched/expired weeks
do not require a passing eligibility gate. Unlinked manual fills imply no signal.

Malformed structural input (including missing execution time), unsupported versions
or oversized admission throws before processing. Well-formed conflicts and unavailable
domain transitions stop explicitly. Invalid starting ledgers return no trusted state.
Known child capacity errors become CAPACITY_EXCEEDED with the last consistent prefix;
programming errors are not disguised as successful or negative financial results.

Versioned admission bounds: 128 envelopes, 32 requested week buckets, existing 20,000
row/calendar bounds, 4,194,304 JSON UTF-16 input code units, and 16,777,216 result code
units with reserved diagnostic space. Preserve 256 trigger events/seven active-week
observations, 256 position events and 128 capital commands/its existing payload bound.
No unrestricted five-year support, automatic compaction, ID reset or unaudited resume
checkpoint is claimed. Shorter requests do not authorize discarding prior history.

## Synthetic acceptance and deferred milestones

Golden expectations are independently specified. First sequence buys 2x100, 1x102.80,
1x105.70: notional 408.50, four shares, mean 102.125 and exact target 108.2525. Full
sale proceeds 436 less notional and seven actual charges gives net 20.50, increment
41/6 and posting 6.83. Allocation 1000 becomes 1006.83. A second one-share sequence
with net six adds two, reaching 1008.83; neither outcome resets the accepted reference.
These are fictional records, calendars and timing evidence, not real trading results.

Future persistence needs authenticated owner scoping, immutable command/fill identity,
unique closed-position outcomes, optimistic revisions, atomic/recoverable position and
capital writes, uncertain-commit recovery, approved retention/checkpoints and explicit
correction reconciliation. Shared market-only screeningReplayRuns/historicalSignalEvents
must not receive private fills, fees or portfolio P&L. New private replay persistence
and APIs require separate approval. No Atlas, real signals/trades, genuine imports,
email, UI, public routes, production activation, commit or deployment occurs here.
