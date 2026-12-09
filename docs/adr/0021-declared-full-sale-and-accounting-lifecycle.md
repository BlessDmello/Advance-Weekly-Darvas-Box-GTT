# ADR 0021: Declared full sale and pending accounting

- Date: 2 December 2026 (Asia/Kolkata)
- Status: first Phase 11D-4 implementation stage approved by the owner.
- Baseline: ADRs 0014–0020; the four approved specifications remain unchanged.
- Recording policy: `user-declared-bookkeeping-v1`.

## Authorized scope

Implement POST `/api/v1/trades/sells` and existing owner-private trade, audit and
position reads for a declared full closure and its initial charge-completeness
status. Support at most 256 purchases plus one separate sale, without truncation.
Charge editing, capital application, sequence advancement, UI, target observations,
broker integration and production screening are excluded. The later charge-window,
charge-history and additional endpoint proposals from discovery are not activated.

## Policy and exact validation

The owner records an already executed, explicitly confirmed full sale. The canonical
request reuses `manualFullClosureRequestSchema`: server-resolved stock/position IDs,
six expected revisions, actual individual execution UUID, original exact price text,
explicit-offset execution timestamp, evidence reference, unit declaration and initial
charge statement. Canonical UUID case and null optional fields match purchase rules.
No owner, family, role, verification or target-touch authority is accepted from clients.

The separate pure `declaredClosures.closePosition` folds the complete purchase ledger
through `declaredPurchases.foldPurchases`, then requires exactly the full open quantity,
an execution price at least the exact current rational target, compatible declared
units, matching identity/revisions and strictly increasing actual execution time no
later than server recordedAt. Equal UTC instants remain ambiguous even when written
with different offsets. Same-day executions with explicit valid ordering are allowed;
no calendar, session close, intraday HIGH or independent broker verification is inferred.
Partial, oversized, below-target, future, ambiguous or incompatible declarations fail.

All results remain USER_DECLARED, UNVERIFIED, UNASSESSED, screeningReady false and
actionable false. Independent calendar/corporate-action/quote versions remain null.
The strict position and capital reducers are unchanged. No verified target touch is
manufactured to reuse their state machines. Target comparisons use reduced BigInt
rationals without financial Number/parseFloat conversion or intermediate rounding.
No fee rate, tick size, cash-solvency rule, stop-loss or bearish forced sale is added.

## Closure and accounting state

Position OPEN becomes CLOSED with openQuantity `"0"`, original purchased quantity,
notional, average and target retained. Position revision advances once, target
revision stays unchanged; revision 257 is valid for 256 buys followed by the sale.
The sale's actual instant is closedAt. No target-touch pointer is created.

The existing stock control advances stream, financial-command and allocation
revisions while retaining the initialized/current monetary targets, sequence number
and current-position pointer. The portfolio mutation fence advances; metadata version
does not. The accepted Darvas reference is read/validated but never changed.

Initial execution statements determine CLOSED_AWAITING_CHARGES or READY_TO_FINALIZE.
INCOMPLETE includes null, provisional amounts and provisional zero. FINAL requires
an explicit actual nonnegative amount and evidence, including finalized zero.
The complete purchase-plus-sale history and creation audits must exist before closed
accounting status is presented. Counts are metadata, not a net-profit calculation.
`capitalApplied` is always false and `netGainAvailability` is NOT_CALCULATED.
READY_TO_FINALIZE describes charge completeness only, never screening readiness or
permission to apply an outcome automatically. No capital-ledger record is created.

The closed record stores this original assessment. Future approved charge workflows
must preserve the closure/receipt snapshots and derive current accounting separately.
No new purchase sequence is allowed after closure until separately implemented
accounting and explicit advancement. Closing never resets the accepted trigger.

## Storage and immutable evidence

Storage becomes `private-portfolio-declared-closures-v4`. Concrete guarded CLOSED,
SELL, sale audit, closure event and receipt models reuse the existing private
collections. Strict and v3 purchase variants remain unchanged. Do not feed arbitrary
multi-variant unions into the concrete Mongoose metadata mapper. Original execution
price/time strings remain strings; normalized prices are Decimal128 and instants
BSON Date. Schema-valid labels alone grant no authority.

Closed records retain the purchase evidence fingerprint and bind all original
purchase events plus the separate closure event. Reads replay that complete bounded
history and batch-check every corresponding trade and creation audit (maximum 257,
with an extra fetched row detecting overflow). Missing or contradictory evidence
fails closed. No oldest-event removal, zero padding, pruning or checkpoint is added.

Partial unique indexes enforce one declared SELL and one closure event per position.
Existing owner/execution UUID, owner/command UUID, open-position, sequence and stream
revision constraints remain. No existing index is silently dropped or replaced.
Model saves/query/bulk writes stay prohibited outside audited repository adapters.

Preparation remains the explicit dry-run-first `portfolio:prepare` workflow. Only
exact known v1/v2/v3 validator shapes may be upgraded under separately reviewed apply;
unknown drift fails. Registration, requests, reads, Login and health do no DDL.
No actual development/Atlas preparation is authorized by implementation or tests.

## Ownership, transactions and recovery

The existing repository owns its connection. Shared internal declared context reuses
live unexpired/unrevoked Session, ACTIVE User and Family, owner/family filters,
authorized parent checks, validated insert/replace helpers and snapshot transactions.
Admin has no private ownership bypass. Existing stock identity must remain ACTIVE
and match the server's approved fingerprint and the frozen declared reference.
Suspected reference/unit changes require review rather than an invented conversion.

An authorized original receipt is checked before stale/closed-state rejection.
Same UUID/different intent conflicts. Original purchase receipts remain retrievable
after closure; they return original snapshots and never reopen the actual position.
The command fences all six revisions, current-position pointer, portfolio mutation
fence and active reconciliation state. Sale, CLOSED projection, initial accounting
phase, creation audit, canonical event and receipt commit atomically. There is no
external I/O inside callbacks. Preserve the existing three-attempt, snapshot/majority,
ten-second cooperative transaction and five-second commit budgets.

Unknown commit results retry commit only, then use fresh authorized durable reads.
An unresolved result is COMMAND_OUTCOME_UNCERTAIN, not fabricated success; retain
the same UUID, exact payload and expected revisions. Unique closure constraints and
terminal state prevent a second sale under a fresh command/execution UUID.

## HTTP and compatibility

Keep canonical `/api/v1/trades/sells`; use the ADR 0019 nested execution declaration
and string quantities rather than superseded illustrative flat numeric payloads.
Require UUID Idempotency-Key, strong quoted portfolio If-Match matching the body,
existing Origin/session-CSRF checks and the shared 30/minute owner mutation budget.
Global limits, the 32 KiB request bound, sanitized logging and no-store remain.

Return explicit SELL/CLOSED DTOs, original declaration assurance, resulting revisions
and initial accounting status with capitalApplied false. Existing GET trade/audit and
GET `/portfolios/:portfolioId/positions` expose the closed result and status privately.
No standalone accounting, charge, outcome or advancement endpoint is registered.
Never expose receipt contents, internal hashes, family scope or authority controls.
Foreign parents return 404 without versions. Price/quantity corrections remain deferred.

The API specification's immediate capital application and target-touch example is
superseded for this declared path by explicitly approved ADR 0019. Strict verified
sale behavior remains unchanged. Any later net accounting must use final charges
and the existing exact shared arithmetic, with a separate explicit owner command.

## Verification and operational boundaries

Use disposable loopback MongoDB replica sets, synthetic stock references/credentials
and mocked email. A separate maximum-capacity fixture validates synthetic models and
creates complete purchase/event/audit/receipt history only inside its owned database;
it is excluded from production and never seeds actual development records. Setup
does not consume or relax the sale's production transaction budget.

Test exact target boundaries, recurring targets, 256 buys plus one sale, chronology,
charges, ownership, CSRF, duplicates, races, rollback, uncertain commits, native
constraints, explicit upgrades and old receipt/purchase regressions. Record actual
TypeScript, lint, Vitest, build, compiled Playwright and closeout results in project
status. No Atlas, actual trade/order, real email, commit, push or deployment occurs.
