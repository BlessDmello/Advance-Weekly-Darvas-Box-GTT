# ADR 0014 — Exact manual position lifecycle and target observations

- Status: approved Phase 10D pure-library scope and synthetic verification only.
- Date: 30 November 2026 (Asia/Kolkata).
- Policy: `position-manual-exact-v1`.
- Authority: explicit Phase 10D approval. The four specifications remain unchanged.

## Scope and authority

`positions.createPositionState` creates an explicit NO_POSITION state;
`positions.reducePositionState` accepts manual purchase, target-observation and
manual full-sale commands. Outputs are frozen copies with `actionable: false`.
These are bookkeeping proposals, not broker executions or executable instructions.
No application consumer, API, database model, persistence or production activation
is introduced. Existing published diagnostics remain UNAVAILABLE/DEFERRED.

Identity binds owner, portfolio, position sequence and stock ID/exchange/symbol/series.
The frozen basis binds INR, AS_EXECUTED prices, corporate-action epoch, quote-unit
version and reference/calendar versions. Every command must match that identity
and basis. Pure identity comparisons and verification flags do not authenticate
ownership, broker records, calendar approval or price provenance. A future server
adapter must derive ownership, validate evidence and enforce private-resource rules;
Admin has no ownership bypass. No real evidence provider is registered here.

## Confirmed executions and arithmetic

Only explicitly manually confirmed purchases can change holdings or the average.
Each requires a UUID command ID, expected position revision, positive canonical
whole-share quantity text, positive exact executed-price text, UTC execution and
recording instants, verified individual-fill evidence ID and an explicit verified
session/opening instant. The supplied calendar defines the close, including special
sessions; no 15:30, weekday or wall-clock completion default is assumed.

Execution must lie inside that session, on its Asia/Kolkata date, no later than its
recording instant. Execution instants must strictly increase; equal timestamps
without independent ordering are rejected rather than inventing a sequence. Original
execution text, including trailing zeros, is preserved. Accepted fill evidence IDs
cannot be booked again under a fresh command ID; separate fills need separate IDs.
All evidence for the same date under the frozen calendar version must agree on the
session record and opening instant. Contradictory frames cannot relabel a same-day
purchase as preceding the session or extend an already assessed close to permit a sale.

For all confirmed purchases in this position:

```text
purchaseNotional = sum(quantity × actual executed purchase price)
weightedAverage = purchaseNotional / sum(quantity)
target = weightedAverage × 53/50
```

Reuse scaled BigInt and reduced rational arithmetic. Quantities remain exact decimal
integer strings, including beyond Number's safe integer range; each aggregate is
bounded to 30 digits. Prices use the existing validated Decimal128-compatible input
text. No financial decision converts through Number, parseFloat or rounded display.
Neither charges, trigger prices, CMP, CAR means nor the latest purchase alone define
the average or target. No cash check, allocation or quantity recommendation is added.

Fractions serialize as reduced numerator/denominator strings. Optional exact decimal
text is canonical when terminating within existing serialization limits; otherwise
it is null, including a terminating value needing more than 160 places/characters.
The exact fraction remains available without rounding. Display, paise, settlement,
tick-size and fee policies remain deferred. No net realized profit is claimed.

## Position and target revisions

| Current state          | Accepted command                       | New state      | Target                                 |
| ---------------------- | -------------------------------------- | -------------- | -------------------------------------- |
| NO_POSITION            | Confirmed purchase                     | OPEN           | Revision 1                             |
| OPEN or TARGET_TOUCHED | Additional confirmed purchase          | OPEN           | New revision, even if price unchanged  |
| OPEN                   | Valid HIGH below target                | OPEN           | Unchanged                              |
| OPEN                   | Valid HIGH >= target                   | TARGET_TOUCHED | Unchanged; no sale                     |
| TARGET_TOUCHED         | Later below-target HIGH                | TARGET_TOUCHED | Prior touch retained; no downside exit |
| TARGET_TOUCHED         | Supported manually confirmed full sale | CLOSED         | Last target retained for audit         |

Every applied command, including an untouched observation, increments the position
revision once because it changes the accepted history/horizon. Only purchases
increment the target revision. Additional purchases clear the current touch pointer;
old events remain immutable but cannot satisfy a revised target, even when its price
is numerically unchanged. CLOSED is terminal; another sequence needs a new position
ID. A position close never resets or changes the separate accepted Darvas reference.
Trigger state is not accepted as position state or as target-touch evidence. Manual
purchases do not manufacture a qualifying signal or require a fabricated signal link.

## Observation units, timing and corrections

This phase performs no corporate-action conversion. Target comparisons accept only
verified RAW bars explicitly bound to the position's actual execution units, frozen
corporate-action/quote epoch and approved reference/calendar identity. RAW with an
adjustment version, ADJUSTED/BOTH/UNKNOWN, unverified units and incompatible epochs
fail closed. The indicator engines still require approved ADJUSTED data; this is a
distinct executed-position comparison, not a relaxation of screening provenance.
Using adjusted bars would require a separately approved, independently supported
conversion/restatement policy; formatting or a label cannot establish equivalence.

An observation retains its stock, published revision/content hash, reference/calendar
lineage, actual session, completedAt, availableAt and recording instant. Require
completion no earlier than the supplied close and availability no later than the
explicit recording/as-of instant. Future/incomplete or conflicting observations are
rejected. The current target revision must exist by the assessed session. Known
same-session purchase prices cannot exceed the reported full-session HIGH.

Daily HIGH proves a level was reached somewhere in its interval, not when. If the
target became effective during that session, an above-target HIGH requires independent
verified touch timing strictly after the purchase. No such timing is inferred from
OHLC, receipt time or the target value. A genuinely below-target full-session HIGH
can establish no touch without assuming intraday order. Timestamped special sessions
are treated identically; all fixture sessions/evidence are explicitly artificial.

Recorded commands must be chronological. Inserting a new purchase into an already
assessed daily interval is rejected, as is closing before an already assessed later
session. Same-session bar corrections, changed content/generation for an assessed
date, and backdated transaction reconciliation need later approved audit workflows;
the reducer never silently rewrites earlier evidence or transactions.

## Standard full sale

Require manual confirmation, an open position, exact current full quantity, expected
revision, verified actual fill/time/basis and recorded current-target touch evidence.
The fill must be at least the exact target; it is not inferred to equal the target
or HIGH. Partial/over-size and below-target sales are rejected in this standard flow.
Fees do not affect the target. An accepted target-touch event alone never closes shares.

A touch on a previously completed session can support a later sale. For a sale within
the observed daily interval, independently verified touch timing must strictly precede
the fill. The same-session fill cannot exceed the verified daily HIGH in those units.
Historical evidence may be recorded after the actual fill: this records an explicitly
confirmed past execution with independent chronology, not an actionable EOD order or
proof that the user knew an EOD HIGH intraday. Equal/unknown ordering fails closed.
Exceptional/below-target broker executions and corrections remain outside this flow.

## Event integrity, duplicates and limits

Event IDs are deterministic JSON tuples of policy, owner, portfolio, position, stock
and command UUID. Exact replay of an applied command returns DUPLICATE/current state
without another event or revision, including after closure. Changed payload under
an applied ID conflicts; retain the original command, expected revision and timestamp
when retrying. Rejected commands have no state effect and do not consume IDs here;
durable HTTP receipt handling is a separate future boundary.

State stores at most 256 immutable accepted commands/events. Integrity validation
folds only that bounded supplied ledger, verifying IDs, chronological revisions,
financial snapshots, target revisions and evidence links. It does not fetch market
history or orchestrate replay/backtests. Tampered supplied states throw generic errors;
well-formed inadmissible commands return explicit reasons with unchanged state.
No history is pruned. A future persistence adapter still needs atomic CAS, unique
command/fill identities, owner authorization and an approved checkpoint/retention policy.

## Deferred Phase 10E and real-world requirements

Fees/taxes, final paise rounding, quantity suggestions, cash/capital allocation,
one-third net-profit reinvestment, corporate-action restatement and exceptional sale
reconciliation remain unimplemented. No native workbook execution parity, authentic
broker evidence, verified real NSE calendar/EOD or source approval is established by
synthetic tests. No production screening, database/API/UI, real transaction, broker
automation, alert or notification is introduced. Future policy changes require a new
version and explicit migration/reconciliation approval.
