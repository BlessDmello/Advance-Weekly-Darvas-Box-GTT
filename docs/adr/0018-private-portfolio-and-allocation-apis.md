# ADR 0018: Private portfolio and initial allocation APIs

- Date: 1 December 2026 (Asia/Kolkata).
- Status: Approved Phase 11C implementation; actual verification is recorded in project status.
- Extends ADRs 0015 and 0017. The four approved specifications remain unchanged.

## Scope and routes

| Method | Canonical path under `/api/v1`                  | Behavior                                              |
| ------ | ----------------------------------------------- | ----------------------------------------------------- |
| POST   | `/portfolios`                                   | Create named portfolio; UUID Idempotency-Key required |
| GET    | `/portfolios`                                   | List only the current owner's portfolios              |
| GET    | `/portfolios/:portfolioId`                      | Additive metadata-only detail route                   |
| PATCH  | `/portfolios/:portfolioId`                      | Rename only; UUID and strong If-Match required        |
| GET    | `/portfolios/:portfolioId/allocations`          | Bounded private allocation list                       |
| GET    | `/portfolios/:portfolioId/allocations/:stockId` | Additive single-allocation read                       |
| PUT    | `/portfolios/:portfolioId/allocations/:stockId` | Initial allocation only; UUID and If-Match required   |

The canonical PUT route is retained, but arbitrary rebasing is deliberately unavailable.
There are no DELETE/archive, summary/P&L, positions, quantity suggestion, execution,
charges, capital outcome, trigger-acceptance or reconciliation routes. Portfolio type
is selected at creation (SWING/LONG_TERM/EXPERIMENT); PATCH changes only the name.
Status is server-owned ACTIVE and remains read-only. No portfolio UI is added.

Successes use `{data}` with optional `{meta}`; errors use `{error:{code,message,requestId}}`.
Create returns 201; reads/PATCH/PUT return 200. Public DTOs explicitly select fields,
excluding family IDs, mutation fences, token hashes, receipt contents, audit internals
and MongoDB metadata. The approved create DTO retains the current owner's ownerId.
Metadata reads/mutations provide a strong ETag for their metadata version. All responses
retain no-store. Error versions are disclosed only after parent ownership validation.

## Requests and exact monetary units

Create accepts `{name,type}`. PATCH accepts `{name}` and `If-Match: "<version>"`.
No wildcard/weak ETag, inferred latest version, extra identity/status/verification
field or body-supplied family is accepted. Names are trimmed and case-sensitive;
owner/name uniqueness remains as defined in the database baseline.

PUT retains the approved `initialTarget` rupee decimal string and required reason,
adding explicit expectedStreamRevision and expectedFinancialCommandRevision. Its
If-Match identifies the portfolio metadata version. Example (artificial planning only):

```json
{
  "initialTarget": "123.45",
  "reason": "Initial owner-defined planning target",
  "expectedStreamRevision": 0,
  "expectedFinancialCommandRevision": 0
}
```

No amount defaults. Positive INR amounts permit at most two fractional digits and
38 integer digits, exactly convertible to the existing 40-digit integer-paise
contract. Excess precision, currency/grouping symbols, exponent text, zero and
numeric JSON are rejected; there is no rounding. The public allocation DTO includes
both integer-paise fields and explicit two-place rupee display fields, revisions,
phase, currency INR, planningOnly true and screeningReady false.

The existing pure capital initializer's target projection is extracted as
`capitalAllocation.initializeCapitalTarget`. Both the full reducer and this planning
adapter reuse it. The database package adds one internal workspace dependency on
strategy-core; no external package/version is added. No fake execution-unit,
corporate-action, calendar or broker evidence is constructed merely to initialize
a planning budget. Phase 10E accounting/rounding and strict position reducers remain
unchanged. Planning is distinct from brokerage cash and creates no solvency constraint.

## Stock-reference authority

Initialization reads an existing Stock in the same transaction and validates its
full local contract, ACTIVE state and exact stock-reference fingerprint against the
server-owned MARKET_REFERENCE_APPROVALS stock policy. Missing, malformed, inactive
or mismatched references fail closed with a sanitized unavailable error. Client
assertions cannot supply or approve identity. No reference records are created.

This reuses the existing operator-reviewed local stock approval boundary. It does
not independently prove artifact authenticity, Nifty 100 membership, tradability,
price freshness, approved adjusted prices or screening eligibility. Those separate
governance obligations remain. Allocation planning needs no published prices or
completed-session evidence and cannot make screening READY.

## Ownership and HTTP security

Both active Admin and Member can manage their own portfolios. Existing middleware
validates the server-managed cookie session and active membership; repositories
revalidate live Session/User/Family within each transaction. Identity derives only
from those records, not from browser fields or role flags. Every existing-resource
operation retains owner/family/authorized-parent scope. Foreign/missing parents
return indistinguishable 404 responses without versions; Admin has no exception.

Reuse the same CSRF instance as authentication/invitations/imports, require exact
Origin and session-bound anti-CSRF tokens on every mutation, and reject cross-site
reads. Requests use the existing Next.js same-origin rewrite. Shared JSON parsing
retains the 32 KiB bound and sanitized request logging; only safe error classifications
are returned. A separate 30/minute mutation limit is keyed to an HMAC of verified
owner identity, in addition to existing global limits. Process-local quotas are not
a distributed production abuse-control guarantee.

Queries are strict: limit defaults 25 and is capped at 100; stable ObjectId ordering
uses a bounded opaque/versioned `p1_` cursor token. Cursor input grants no authority
and is always combined with owner/family/parent filters. A full page offers a next
cursor and may be followed by an empty page; no total/private aggregate is exposed.
Financial audit records are not exposed by these APIs.

## Transactions, revisions and durable retries

Reuse ADR 0017's transaction budgets, sequential MongoDB operations, live authority,
parent checks, metadata version and mutation fence, owner-scoped UUID receipts,
canonical intent hashing and immutable audit insertion. No external I/O occurs in
retryable callbacks. Exact retries return the original receipt before stale-revision
checks; authority is still live. Same key/different intent conflicts. Unknown commit
outcomes use durable receipt recovery; callers retain the UUID and exact intent.
COMMAND_OUTCOME_UNCERTAIN is a distinct 503, never a fabricated success or a new-key
retry. New stale commands return 409 with owned current revision details when available.

Initialization atomically CASes the portfolio fence and existing stream/financial
revisions, writes the initialized allocation, and appends its reason/audit/receipt.
New streams use allocationRevision 1 and streamRevision 1, no current position or
sequence, and financialCommandRevision 0. An existing empty stream advances its
technical stream revision and must retain a valid separate trigger record. A new
stream creates only an UNKNOWN reference control, never accepts a signal. Duplicate
initialization, concurrent conflicts and arbitrary rebasing fail; a full sale or a
planning budget cannot reset the accepted reference.

## Explicit storage upgrade

Storage identifier becomes `private-portfolio-planning-v2`. Only Event/Receipt native
validators change to admit INITIALIZE_ALLOCATION and bounded optional event reason.
Existing records/indexes remain compatible; no data rewrite, seed or collection is
introduced. Readiness recognizes the exact previous v1 validator shapes but returns
unavailable, with no automatic repair. `pnpm portfolio:prepare` defaults dry-run and
reports recognized upgrades; separately approved `--apply` may update only those
exact known validators. Arbitrary drift still refuses. No Atlas command was executed.

The shared runtime owns the existing lazy connection. Portfolio repository operations
verify metadata each time, independently of Login/health/invitation readiness. Missing
or incompatible private storage yields sanitized 503 responses without DDL. Real
preparation, backup/restore and production deployment require separate approval.

## Verification and deferred work

Synthetic API/contract tests use disposable loopback replica sets, artificial approved
stock metadata and isolated cookie sessions. They exercise exact amounts, ownership,
auth/CSRF, revision/idempotency races, uncertain commits, rollback, explicit upgrades
and absence of unintended positions/trades/capital outcomes. Existing authentication,
invitation, import, approval, strategy and compiled browser suites remain regressions.
Project status records actual counts, failures/fixes and limitations.

Phase 11D must separately approve user-declared execution/evidence policy before
transaction submission. Purchase/sale, actual charges, one-third outcome posting,
corrections/reconciliation and broker verification remain unavailable. This ADR
does not authorize real records, Atlas writes, screening activation or deployment.
