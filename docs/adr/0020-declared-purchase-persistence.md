# ADR 0020: Owner-private declared purchase persistence

- Status: approved Phase 11D-3 implementation
- Date: 1 December 2026 (Asia/Kolkata)
- Baseline: ADRs 0017–0019; the four approved specifications remain unchanged.

## Decision and trust boundary

An active owner may record an already executed initial or additional purchase.
The server assigns `user-declared-bookkeeping-v1`, `USER_DECLARED`, `UNVERIFIED`,
`UNASSESSED`, `screeningReady: false` and `actionable: false`. A declaration is
neither a verified broker fill nor a strategy signal. No exchange/calendar, corporate
action or quote-unit version is fabricated. Strict position/capital reducers retain
their evidence gates; a separate pure bounded fold reuses shared exact arithmetic.

The two approved defaults require an explicitly initialized positive allocation and
reject UNKNOWN execution units without writes. There is no default allocation,
shared-cash solvency test or allocation-target reduction. An owner may declare a
quantity exceeding that planning target. Charge declarations preserve INCOMPLETE,
null and explicit zero separately; charges do not change executed-price averages.

## Input and chronology

Quantities are positive whole-share strings. Prices retain exact decimal text and
Decimal128 storage; original timestamp text retains its explicit timezone offset.
A normalized UTC instant is stored separately. Execution UUIDs and command UUIDs
are lowercase canonical identities. A case-insensitive, owner-scoped identifier-only
lookup also detects legacy case aliases; supported writes always use canonical UUIDs.
Identical price/time/quantity is not itself a duplicate execution identity.

Stock identity is resolved from the live ACTIVE server-approved stock fingerprint,
then frozen with a server-generated declared unit scope. Null independent evidence
versions remain unknown. Additional purchases require the same reference identity
and unit scope; changed evidence needs review. Execution instants must be strictly
increasing and no later than server recordedAt. Same-instant or historical insertion
is rejected; no intraday chronology or exchange session is inferred.

Unlinked declarations are audited `UNLINKED_MANUAL_TRADE`. Current server records
do not provide an independent accepted-event authority lookup, so a non-null trigger
link fails closed. Purchases neither accept a trigger nor alter its persisted reference.
The new declared sequence has no target-touch association; later purchases advance
target revisions and continue exposing no fabricated touch evidence.

## Exact projection and complete history

The complete chronological command ledger is replayed before every additional buy.
Sum(quantity × exact execution price), whole quantities, weighted average and target
average × 53/50 use reduced BigInt rationals. Serialization provides an exact
terminating decimal where supported, otherwise null plus numerator/denominator.
No intermediate rounding, tick-size assumption, charge estimation or floating-point
financial decision is introduced.

A declared position supports at most 256 purchases and a 1 MiB fold input. Reads
request one extra event to detect overflow, require contiguous revisions, compare
replayed state and retained event fingerprints, and fail closed on missing/corrupt
history. No history or audit is pruned. Closed/strict-policy streams and incomplete
prior accounting require later reviewed lifecycle work; this phase opens sequence 1
and adds purchases to that sequence only.

## Storage and preparation

The existing private collections are reused. Position, Trade, TradeAudit, Event and
Receipt gain explicit declared variants, with separate guarded Mongoose model names
bound to the same collections. Original source prices/timestamps remain strings;
only normalized price fields become Decimal128 and normalized instants BSON Date.
Strict record branches and their existing native guards remain intact. Model saves,
query updates and bulk mutations remain blocked outside audited adapters.

`private-portfolio-declared-purchases-v3` adds owner/parent/stock trade pagination,
owner/parent/trade audit pagination and unique declared position-event revision
indexes. Existing execution, receipt, open-position and sequence uniqueness remain.
No TTL, collection deletion or private-history cleanup is added.

Normal readiness is read-only and refuses missing indexes or old validators. The
existing `portfolio:prepare` dry-run identifies only exact recognized v1/v2 validator
shapes; separate reviewed `--apply` can upgrade them and add the required indexes.
Unknown drift is refused. No automatic DDL occurs during login, health, reads or
posting. No development Atlas preparation is authorized by this implementation.

## Transactions, idempotency and recovery

Inside each owned snapshot transaction the repository re-derives the live unexpired,
unrevoked session, active User and Family, then checks the owner/family/parent.
Admin has no private bypass. Existing receipt lookup precedes stale-version and
current business checks. Same UUID/different canonical intent conflicts. The original
receipt result remains immutable even after later purchases or metadata changes.

Posting fences portfolio metadata version and mutationFence, allocation stream,
financial-command and allocation revisions, and position/target revisions. One
sequential transaction writes the declaration, new projection, CREATED audit,
canonical event, receipt and fences. Allocation amounts and trigger references
remain unchanged. Transient transaction retry is bounded; no external I/O occurs
inside callbacks. Unknown commit results retry commit only, then recover using
fresh scoped receipt/audit reads. An unresolved outcome returns an explicit uncertain
error; retain the original UUID and payload rather than submitting a new command.

## HTTP contracts and reads

Canonical paths are POST `/api/v1/trades/buys`, GET `/api/v1/trades`, GET
`/api/v1/trades/:tradeId`, GET `/api/v1/trades/:tradeId/audit` and GET
`/api/v1/portfolios/:portfolioId/positions`. Additive request semantics use the ADR
0019 stock ID, nested actual execution declaration, exact string quantities/prices
and six explicit expected revisions rather than superseded illustrative flat payloads.
POST requires UUID Idempotency-Key and strong quoted integer If-Match matching the
body's portfolioVersion. All mutations use existing Origin and session CSRF checks.
The 30/min owner mutation budget is shared with metadata/allocation routes; global
limits and the 32 KiB JSON limit remain unchanged.

Trade listing requires portfolioId, with optional stockId/symbol and existing opaque
ObjectId cursor pagination (default 25, maximum 100). Bare trade-ID lookup first
resolves only an owner/family-scoped parent locator, validates that parent, then reads
financial data in the same snapshot. Foreign parents return 404 without versions.
Public DTOs explicitly select declaration/projection fields, omit family scope,
hashes, authority configuration and internal receipts, and retain no-store headers.
Position and trade reads verify their retained evidence rather than trusting a label.

## Deferred work

Sales/full closures, charge updates/finalization/corrections, capital outcomes,
sequence advancement, reconciliation execution, real trigger linking, target touches,
broker integration, portfolio UI, screening activation and genuine market publication
remain excluded. Existing declaration evidence is never promoted to independent
verification. Automated acceptance uses synthetic data and disposable loopback
replica sets only; no real orders, provider emails or Atlas writes are involved.
