# ADR 0013 — First-touch Darvas lifecycle

- Status: approved Phase 10C pure-library policy and synthetic verification only.
- Date: 30 November 2026 (Asia/Kolkata).
- Policy: `darvas-first-touch-exact-v1`, composing `darvas-weekly-adjusted-exact-v1`.
- Authority: explicit Phase 10C approval. The four approved specifications are unchanged.

## Scope and state ownership

`darvas.createTriggerState`, `darvas.observeBreakout` and `darvas.reduceTriggerState`
are deterministic pure functions. They return frozen proposed state/events with
`actionable: false`. No runtime consumer, API, persistence, execution, position,
quantity, notification or replay loop is introduced. Existing production analysis
remains UNAVAILABLE, screening disabled and publication processing DEFERRED.

The caller supplies owner, portfolio, strategy-state and stock IDs, explicit prior
state and reference, one validated weekly candidate, completed daily observations,
calendar/provenance lineage, eligibility and timing evidence. These fields are
server-owned future adapter inputs, not browser authorization. Zod, hashes,
`authorityVerified` and evidence IDs do not authenticate approval. No production
adapter exists to establish the new timing or eligibility assertions. In particular,
the existing DEFERRED-only assessment receipt is not converted into READY authority.

## Transitions

| Current state                                  | Evidence                                                                | Result and events        | Reference       |
| ---------------------------------------------- | ----------------------------------------------------------------------- | ------------------------ | --------------- |
| Explicit initialization or prior terminal week | Available outside-band/first-reference candidate                        | CREATED, WATCHING        | Unchanged       |
| Same                                           | Inclusive inside-band candidate                                         | CREATED, IGNORED         | Unchanged       |
| WATCHING                                       | Complete observed prefix, no touch                                      | WATCHING                 | Unchanged       |
| WATCHING                                       | First verified HIGH >= candidate, qualifying gate and timing            | TOUCHED, ACCEPTED        | Candidate price |
| WATCHING                                       | First verified touch, failed/missing/untrusted gate or ambiguous timing | TOUCHED, BLOCKED_BY_GATE | Unchanged       |
| WATCHING                                       | Entire active week complete, no touch                                   | EXPIRED                  | Unchanged       |
| Terminal state                                 | Same candidate again                                                    | No new event             | Unchanged       |

UNKNOWN reference history fails closed. Missing reference/state fields are invalid
input; UNINITIALIZED is explicit and initializes only through acceptance. Complete
previous-week HIGH and the inclusive last-reference band reuse Phase 10B without
copying algorithms. A candidate is pinned to its source/context; same-week source
corrections require later explicit reconciliation rather than replacement.

The first eligible touch rule uses the same combined gate for every opportunity,
including additional purchases. An open position is not an input or exemption.
Failing the first verified touch is terminal for that week. Preserve its original
assessment and reasons; later improvements cannot reactivate it. A subsequent week
may create a fresh candidate only after the previous candidate is terminal.

Acceptance advances the reference to the exact candidate, not daily HIGH, CMP,
weighted-average cost or fill. It advances without purchase confirmation and survives
new weeks, normal dataset generations and externally managed full exits. Incompatible
adjustment/reference/calendar changes remain blocked. No trade is implied.

## Observation timing and historical causality

Compare exact decimals using existing rational arithmetic. Verify the full completed
active-week HIGH prefix, not just the supplied day's row. A missing prior HIGH or
unprocessed earlier touch cannot use a later day's gate. The current daily observation
must be independently verified, available after completion, and completed no earlier
than the actual supplied calendar close; there is no default 15:30 or Friday close.

Retain separate completedAt, availableAt, firstTouchAt, establishedAt and decidedAt
evidence. Acceptance requires independently verified first-touch timing and evidence
ID, candidate availability before the touch, same-session ELIGIBLE assessment,
matching stock/revision/hash/calendar/reference/ADJUSTED lineage, recognized policies,
and unexpired authority at the decision. Eligibility cannot be established before
its completed-session inputs or after the touch. A timestamped EOD bar alone cannot
prove the first intraday touch instant; its availability time is not its touch time.

Consequently, ordinary same-session EOD eligibility obtained after an intraday touch
is blocked. The synthetic positive fixture deliberately uses the mathematical boundary
where completion, independently asserted assessment establishment and touch coincide;
recording and decision happen later. This artificial equality case proves composition,
not the existence of such a real provider or executable NSE opportunity. Unknown timing
also blocks; no native spreadsheet or intraday execution parity is claimed. Production
integration needs separately approved attainable timing evidence/policy. Never backdate
an assessment to make historical OHLC qualify.

## Duplicates, immutability and expiry

Candidate identity is a canonical JSON tuple of policy, owner, portfolio, state,
stock and active Monday. Each event ID adds its transition kind. Source-generation
changes cannot manufacture a second candidate ID for the same stream/week. Event
history is ordered, unique and reference-chained; invalid supplied histories throw.
Repeated creation/untouched observations are idempotent. Terminal repeated touches
produce no acceptance or reference transition. Changed observations fail closed.
Reference evidence binds the exact accepted event and before/after states.

Each transition clones/validates inputs and freezes the result recursively, never
freezing or modifying caller objects. State retains at most seven active-week daily
observations and 256 cumulative events. Capacity exhaustion fails closed without
pruning. A future persisted stream/checkpoint and any retention policy need approval.
Pure event IDs cannot arbitrate concurrent database writes: future persistence still
requires unique IDs, ownership enforcement, atomic append and compare-and-swap.

Expiry needs a fully covered completed active week and no verified touch. Friday
does not expire a week with a pending verified weekend session. A shortened week can
expire on its actual final live session once all remaining dates are verified closed.
No wall-clock timer, guessed weekday calendar or next-week fallback is used. Missing
observations or missed first touches require explicit recovery, not silent expiry.

## Deferred Phase 10D decisions

Purchase/sale confirmation, quantity sizing, position lifecycle and target updates,
charges/tick/settlement rounding, capital allocation, one-third reinvestment,
corporate-action restatement, exceptional sales and historical replay remain excluded.
Live-state adoption/reconciliation, persistent event capacity, concurrent writes and
real eligibility/timing authority require separate approval. Original workbook and
Adani examples remain unchanged outside Git; synthetic fixtures establish no real
NSE sessions, provenance, trading signals or production readiness.
