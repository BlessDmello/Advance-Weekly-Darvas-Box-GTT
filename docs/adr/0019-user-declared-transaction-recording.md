# ADR 0019: User-declared transaction recording policy

- Date: 1 December 2026 (Asia/Kolkata).
- Status: all eight Phase 11D-1 recommended defaults explicitly approved by owner.
- Implementation authorization: Phase 11D-2 policy, contracts and arithmetic extraction only.
- Policy: `user-declared-bookkeeping-v1`.
- Extends ADRs 0014, 0015, 0017 and 0018. The four approved specifications remain unchanged.

## Trust classifications

User confirmation reports an execution; it does not independently verify a broker fill.
Future adapters derive owner/family/role from live sessions and classify declarations
as USER_DECLARED / UNVERIFIED. Strategy compliance stays UNASSESSED, screeningReady
and actionable stay false. An Admin has no private ownership exemption. Original
declarations remain immutable even if separate independent evidence is later reviewed.
An evidence reference, broker identifier, hash or uploaded document alone grants no authority.

Independent broker executions require a future server-owned verifier. Synthetic replay
events remain test-only. Trusted market observations and accepted strategy signals
require their own existing authority, completion and lineage checks. No declaration
creates an accepted trigger, independently verified target touch or market readiness.
No runtime flag disables strict evidence checks. Production screening stays disabled.

## Eight approved defaults

1. Introduce a separate versioned declared-bookkeeping policy. Preserve the strict
   position and capital reducers and their evidence/session/history requirements.
2. Permit initial/additional manually reported purchases without an accepted signal.
   Record UNLINKED_MANUAL_TRADE when no validated optional trigger link exists.
   An actual execution price/quantity never substitutes for a trigger or recommendation.
3. Active posting requires an actual timestamp with seconds and explicit offset.
   Preserve original timestamp text and exact price text. Date-only, equal/ambiguous
   ordering and late historical insertion require a later intake/reconciliation flow;
   never invent midnight, 15:30 or intraday order from daily OHLC. A future server must
   also reject future execution, bind recordedAt and enforce increasing execution order.
4. Permit declared-unit arithmetic only with explicitly compatible as-executed units.
   Unknown/mixed units or a suspected corporate action block consolidation pending review.
   Independent calendar/corporate-action/quote-unit versions remain null, not fake
   no-action epochs. A server-assigned unit scope tracks the declaration, not authenticity.
5. A separately classified declared full closure may report an already-executed sale
   at or above the exact current bookkeeping target, without independent target-touch
   evidence. The future service must check exact full quantity, current revisions,
   compatible units and chronology. It must not fabricate TARGET_TOUCHED or invoke
   the strict verified-sale reducer with invented proof. Partial/below-target sales,
   exceptional historical sales and reconciliation overrides remain deferred.
6. Declared capital accounting is permitted only after declared full closure, FINAL
   actual charges on every execution and a separate explicit owner outcome command.
   The outcome inherits UNVERIFIED assurance. It changes a per-stock planning target,
   not broker cash, screening readiness or an actual order. Next-sequence advancement
   is explicit after accounting; closure never resets the accepted Darvas reference.
7. Missing/provisional charges stay INCOMPLETE, including a provisional zero.
   FINAL requires an explicit actual nonnegative amount and evidence reference;
   finalized zero is valid and remains user-declared. Require per-execution attribution;
   do not invent fee rates/categories or distribute aggregate charges automatically.
8. Permit audited charge revisions with a reason before capital application in a later
   implementation. Financial restatement, reversals and post-outcome corrections
   require separately implemented reconciliation. Never silently rewrite history.

## Bookkeeping versus market evidence

Use stable server-resolved ACTIVE stock identity and approved reference fingerprint
for the first release. Do not infer historical aliases, inactive identity or Nifty
membership. Declared compatible RAW/as-executed units permit reported cost/target
arithmetic without claiming independent calendar approval or source provenance.
Unknown compatibility yields REVIEW_REQUIRED, not a fabricated numerical projection.

Historical HIGH/target comparisons remain unavailable without independently compatible
RAW units, corporate-action epoch, approved calendar/session and causal timing evidence.
Declared accounting availability does not certify those comparisons. Do not mix
adjusted historical prices with actual fill prices or infer a conversion/tick policy.
No stop-loss, bearish forced sale, shared-cash solvency rule or automatic execution is added.

## Exact calculation and serialization

The shared strategy-core `portfolioArithmetic` namespace contains arithmetic only:

```text
notional = previous purchase notional + quantity * execution price
average = notional / total purchased shares
target = average * 53/50
gross = sale proceeds - purchase notional
net = gross - final actual buy charges - final actual sell charges
exact increment = max(net, 0) / 3
posted increment = HALF_UP(exact increment, integer paise)
rounding difference = posted increment in INR - exact increment
```

Reuse scaled BigInt/reduced rational arithmetic. Never convert decision values through
Number/parseFloat. Canonical exact decimal text is optional; recurring or over-limit
values retain reduced numerator/denominator strings with exactDecimal null. Original
input precision/trailing zeros remain separately preserved. No intermediate rounding.
Only ADR 0015's increment posting rounds once per closed sequence; no residual pooling.
Zero/negative net gain records zero increment, never negative compounding.

The strict reducers now call shared arithmetic after their existing validations.
Helpers contain no authentication, calendar certification, state transition, charge
finalization, mutation or outcome application. Their numerical output grants no authority.

## Contract foundation and future API amendments

`contracts/src/manual-recording.ts` defines separate browser-safe input, assurance,
declared basis, reason and open-projection schemas. Strict and stored portfolio schemas
are unchanged. Shape validation is not live ownership, full-quantity validation,
unit compatibility review or execution authenticity. It never activates an endpoint.

Future request contracts use integer quantity strings, positive exact price strings,
stable execution UUIDs, explicit manual confirmation/evidence reference, nullable
optional broker identifiers/notes, charge completeness and full expected revision tuple.
Client owner/family/role/verification/authority fields are rejected. Input unit statements
are declarations only. The server assigns the normalized assurance/unit scope later.
Execution identity and the HTTP Idempotency-Key are distinct and must both remain stable
after uncertainty. Identical time/price/quantity alone cannot uniquely identify a fill.

Preserve canonical `/api/v1/trades/buys`, `/trades/sells`, trade/position reads and
owner-authorized trade audit paths. The new string-quantity/revision/charge variants
and declared-closure semantics are explicit additive policy decisions, not claims
that the existing illustrative request/response examples already implement them.
The sale response must not claim capital applied before complete charges and an
explicit outcome. Separate charge-finalization/outcome/advance HTTP contracts remain
later-phase decisions; no new endpoint is registered here.

## Future persistence and command boundaries

Reuse the private collections, live Session/User/Family validation, authorized parent
scope, strong If-Match, same-origin CSRF, bounded input/history and durable UUID receipts.
Future storage needs versioned declared basis/projection variants, canonical financial
events and financial receipt results; current strict portfolio records cannot be
populated by inventing calendar/verification values. No storage version/index/validator
changes or preparation command are authorized in Phase 11D-2.

Every later command reads an authorized matching receipt before stale-revision checks,
then fences portfolio/stream/financial/position/target/allocation and affected charges.
Atomically write records, audit, events, projections and receipt in a bounded sequential
transaction. No external I/O inside transaction callbacks. Unknown commit outcome
requires durable authorized receipt recovery, never a fresh UUID or blind replay.

Declared sale and awaiting-charge state are atomic; outcome application is a separate
transaction bound to closure/charge/allocation revisions and a unique closed sequence.
Preserve original evidence, no receipt/audit TTL, no automatic pruning or partial history
fold. Any future checkpoint/reconciliation policy needs its own reviewed equivalence.

## Phase boundaries and verification

Phase 11D-2 adds contracts, this ADR, arithmetic extraction and synthetic regression
tests only. No declaration reducer, trade posting, closure, charge mutation, capital
application, database migration, API/UI, broker connection, notifications or production
screening activation is implemented. Later phases implement private purchases/reads,
then declared full closure/charges/outcome/advance, then exceptional reconciliation.

Tests use independently specified artificial arithmetic and existing strict synthetic
fixtures. They verify rejected authority injection, unknown-unit projection blocking,
explicit charge states and unchanged strict evidence behavior. Actual verification
results, including any failures, belong in `docs/project_status.md`.
