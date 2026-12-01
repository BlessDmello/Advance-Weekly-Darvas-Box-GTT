# ADR 0015 — Exact capital allocation and one-third reinvestment

- Status: approved Phase 10E-2 pure library and synthetic verification only.
- Date: 30 November 2026 (Asia/Kolkata).
- Policy: `capital-net-third-paise-half-up-v1`.
- Authority: explicit Phase 10E-2 approval. The four specifications are unchanged.

## Identity, authority and allocation

Capital is a private owner/portfolio/stock planning stream, not brokerage cash or a
shared solvency ledger. The owner explicitly initializes a positive integer-paise
INR target; there is no default amount. Identity and frozen AS_EXECUTED corporate-
action/quote/reference/calendar basis reuse Phase 10D. They are not authentication
or independent broker evidence. A future server adapter must derive ownership and
verify actual records. Admin has no ownership exemption. No runtime adapter exists.

`capitalAllocation.createCapitalState`, `reduceCapitalState`, `assessQuantity` and
`assessClosedSequence` perform no I/O, clock/random/environment access or execution.
Results are frozen proposals, always non-actionable. No persistence, public API,
UI, production screening, fee schedule, broker connection or cash check is added.

## Confirmed purchases and quantity assessment

Only validated Phase 10D history supplies purchase quantities and actual prices.
`positions.validatePositionAccounting` reuses the existing bounded fold; a parsed
CLOSED label alone proves nothing. Capital does not copy position reducer logic.
Position extensions must retain the exact earlier event prefix. No empty position,
retroactive rewrite, conflicting stock/basis, overlapping sequence or reused
individual fill evidence from a previously accounted sequence is accepted.

```text
used = confirmed purchase notional + final actual buy charges
remaining = current target - used
suggested shares = max(0, floor((remaining - estimated total order charges) / price))
```

Price is positive exact decimal text. The estimate is explicit, nonnegative and a
total for the proposed order, counted once. It does not predict fees at other
quantities or certify exchange ticks. No estimate or actual charge defaults to zero.
Missing/incomplete buy charges yield unavailable full-budget assessment. A negative
remaining value is retained; known over-allocation is warned without erasing valid
confirmed purchases. Manual quantity overrides remain allowed. Zero suggested shares
means no proposed order and zero estimated spend, not payment of a fee-only order.
Whole shares serialize as exact strings with the existing 30-digit bound.

## Actual charges and accounting evidence

One latest aggregate charge record binds capital/position identity, individual
execution event and broker-fill evidence identity, amount, completeness, charge
evidence, positive record revision, explicit UTC recordedAt and policy. FINAL needs
both amount and evidence; explicit finalized zero is valid. INCOMPLETE is never a
zero-fee assumption, even with a provisional amount. Exact entered charge text is
preserved; no rates or categories are invented, and combined broker charges are
never automatically divided across fills. The evidence provider must establish any
such allocation before supplying per-fill records.

Revisions must advance by one, name a correction reason after revision 1, and respect
record/execution/command chronology. Original charge commands remain in the immutable
event history. Revisions before capital application are permitted and re-assessed;
application binds the exact complete revision list. After application, corrections
are refused with RECONCILIATION_REQUIRED, including after the stream advances.
No downstream target rebuild, refund/reversal handling or silent replacement exists.

## Full closure, exact gain and monetary posting

Require a validated manually confirmed full sale and FINAL actual charges for every
buy and sell execution. A target touch alone cannot finalize accounting. Charges do
not change Phase 10D weighted-average executed prices or its exact 6% target.

```text
gross = actual sale proceeds - purchase notional
net = gross - actual buy charges - actual sell charges
exact increment = max(net, 0) / 3
posted increment = HALF_UP(exact increment, integer paise)
new target = previous target + posted increment
rounding difference = posted INR increment - exact increment
```

All intermediates and gain-sign decisions use reduced BigInt rational arithmetic.
The one-third increment is rounded once per completed sequence by exact integer
quotient/remainder comparison, independently of the existing display-only formatter.
Targets and posted increments use integer-paise strings; source charges, gross/net
gain, exact increment and signed rounding difference retain exact rational evidence.
Optional canonical exact decimal text is null for recurring/over-limit serialization.
No fractional-paise residual is carried to a later sequence. For net 100, the exact
increment is 100/3, posting 3333 paise with difference -1/300 INR. Three distinct
0.01-net sequences each post zero; they do not pool into a one-paise increment.

Zero or negative net gain produces a recorded zero-growth outcome. A gross 6% sale
can have a net loss after charges; that does not cause negative compounding. Dividends,
interest and unrealized gains are absent from the inputs. Sale proceeds are not added
again. Targets, source prices and order-tick policies are not rounded by this ledger.

## Lifecycle, idempotency and limits

```text
UNINITIALIZED -> ALLOCATION_INITIALIZED -> SEQUENCE_OPEN
-> CLOSED_AWAITING_CHARGES -> READY_TO_FINALIZE
-> CAPITAL_OUTCOME_APPLIED -> NEXT_SEQUENCE_AVAILABLE
```

Initialization, position synchronization, charge recording, outcome application and
sequence advancement are explicit commands. States reflect actual supplied evidence;
an already fully recorded historical position can enter at closed-awaiting-charges,
and final charges supplied before closure can permit direct ready-to-finalize.
Initialization and assessment never create trades. Observing or assessing a closure
does not apply capital. Advancement requires the prior outcome; a subsequent position
uses a new ID, follows the prior execution close and retains cumulative allocation.
Bookkeeping may occur after actual execution; no past trade is erased because of a
later accounting delay. The separate accepted Darvas reference is untouched.

Each applied command increments the allocation revision. Outcomes bind position ID,
full-close event/revision, complete charge revisions/records, prior allocation revision,
previous/new target and policy. Exact replay of an applied UUID/payload is DUPLICATE,
even after advancement; changed payload conflicts. A different UUID cannot apply a
second outcome for the same closed position. Rejected commands have no state effect.
State validation folds the supplied capital history and validates its nested position
history without orchestrating market replay. Pure checks are not durable database CAS.

Bounds are 128 applied capital events, existing 256 position events, 40-digit paise
targets and 4,194,304 serialized JSON UTF-16 code units per input/proposed state.
Capacity overflow fails closed; no pruning/checkpoint policy is invented. Exact
arithmetic bounds also apply. Future persistence requires atomic sale/accounting
consistency or recoverable pending-accounting semantics, unique sequence outcomes,
owner authorization and durable idempotency. The illustrated existing sell API must
not claim capital applied when actual charges are absent; no API is changed here.

## Evidence and deferred work

Tests use artificial sessions, prices, identities and charge records, not real NSE
data or broker notes. Two unchanged external Adani CSV exports contain approximate
post-charge notes but no native formulas, exact charge breakdown or capital roll-
forward; no financial-accounting or native spreadsheet parity is claimed.

Phase 10F needs separate scope/approval for persistence or application integration,
real execution/charge authority, downstream reconciliation, retention, concurrent
writes and corporate-action restatement. Real screening remains disabled and derived
publication processing DEFERRED. No Atlas, real records, trades, email or deployment.
