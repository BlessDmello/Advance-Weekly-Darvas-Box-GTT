# ADR 0017: Private portfolio storage foundation

- Status: Approved Phase 11B scope; implementation verification is recorded in project status.
- Date: 1 December 2026 (Asia/Kolkata).
- Storage policy: `private-portfolio-foundation-v1`.
- Related: Database/API baseline, ADRs 0013–0016 and the separately approved Phase 11B request.

## Context and scope

The pure trigger, position and capital reducers do not provide persistence, ownership
or execution verification. Phase 11B prepares private storage and transactional
metadata/control infrastructure without enabling financial command APIs. Production
screening stays disabled. No reducer semantics, approved specification or source
workbook is changed.

The baseline database inventory has a known 25-versus-26 introduction discrepancy.
This ADR explicitly adds `portfolioEvents`, `portfolioCommandReceipts` and
`portfolioReconciliations` as technical collections; it does not silently amend the
approved inventory. The other seven named private collections receive foundational
schemas, not complete transaction workflows. Future HTTP DTOs must follow the API
specification; internal storage records are not automatically public response DTOs.

## Storage and exact representation

| Collection                 | Foundation and principal constraints                                                                                         |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `portfolios`               | Owner/family/self-parent identity, trimmed name, type/status, metadata version and mutation fence; unique owner/name         |
| `allocationTargets`        | One portfolio/stock control, allocation/financial-command/stream revisions, sequence pointer, nullable uninitialized targets |
| `triggerStates`            | One portfolio/stock/rule reference, explicit UNKNOWN/UNINITIALIZED/KNOWN state, separate accepted-trigger lineage            |
| `positions`                | Unique position and portfolio/stock/sequence, separate position/target/financial revisions, partial unique open sequence     |
| `trades`                   | Unique trade, owner/client-request and owner/individual-execution identities, original execution text, charges and evidence  |
| `tradeAudit`               | Immutable before/after evidence, actor, reason and sequential trade revisions; unique trade/to-revision                      |
| `capitalLedgers`           | Existing exact closed-sequence accounting outcome, unique closed-position application identity                               |
| `portfolioEvents`          | Append-only technical operation/audit identity, unique owner/key and stock-stream revision                                   |
| `portfolioCommandReceipts` | Immutable original committed result and intent hash, unique owner/key; no TTL                                                |
| `portfolioReconciliations` | Proposal/review metadata and base revision only, at most one active proposal per stream                                      |

Every collection has an owner/family/parent index and explicit collection name.
Private IDs use BSON ObjectId; whole-share quantities and paise amounts use canonical
integer strings. Execution prices use exact Decimal128 plus unchanged original price
text; native guards reject non-positive/non-finite prices. Calculated values retain
reduced rational numerator/denominator strings, with matching terminating decimal
evidence when available. No financial decision passes through floating-point math.
Technical revisions are bounded integers. No new fee, price-tick or monetary-rounding
policy is introduced; ADR 0015 remains the sole approved capital posting boundary.
Target paise amounts use the existing INR capital convention; no foreign-currency
accounting is introduced. Storage field names/revisions are internal representations,
not silent changes to the approved public API.

USER_DECLARED/UNVERIFIED, INDEPENDENTLY_VERIFIED and SYNTHETIC_ONLY evidence remain
distinct. A schema-valid authority label/hash does not authenticate an execution.
There is no financial write adapter or independent broker verifier in this milestone.
User-declared recording policy remains separate Phase 11D work; existing strict
position reducers are unchanged.

## Ownership and trust boundaries

The repository receives an internal server-side session-token hash, not caller-supplied
owner/family/role flags. Each transaction revalidates an unrevoked, unexpired Session,
ACTIVE User and ACTIVE Family. Both ADMIN and MEMBER receive only their own records.
Existing-resource reads, mutations, audit reads and receipt recovery constrain
ownerId, familyId and the authorized parent portfolio. Root portfolio enumeration
is necessarily owner/family scoped before any parent is selected. Foreign/missing
resources share NOT_FOUND without foreign versions or existence details.

CREATE derives its 24-hex parent ID from the canonical SHA-256 fingerprint of
`{namespace: "private-portfolio-v1", ownerId, familyId, keyHash}` after live session
validation. This makes even first-command receipt recovery parent scoped. IDs are
not secrets or authorization. The stored root `_id` must equal `portfolioId`.
Subsequent commands never accept a different ownership binding.

No new HTTP route, startup hook, private UI or runtime repository composition is
added. Generic bounded internal record reads are not authorization shortcuts or
permission to expose financial audit details in a future route.

## Supported commands and fences

Only CREATE_PORTFOLIO, RENAME_PORTFOLIO, CREATE_STOCK_STREAM and FENCE_STOCK_STREAM
are supported. Rename changes only the name. Stock-stream creation requires an
existing shared stock identity and creates UNINITIALIZED allocation control with
null money targets and an UNKNOWN trigger reference. It creates no position, trade,
capital outcome or accepted trigger. FENCE_STOCK_STREAM advances only its technical
stream revision; it never posts a financial command or initializes capital.

Existing-resource mutations CAS the portfolio metadata version/mutation fence and
active status. Stream mutation additionally CASes stream and financial-command
revisions. Metadata/control changes, event insertion and committed receipt insertion
share one transaction. A race or insertion failure rolls back the whole attempt.
This establishes the fencing infrastructure; future financial posting must reuse
approved reducers and add a separately reviewed adapter.

Reuse `marketTransaction`: snapshot reads, primary preference, majority writes,
three bounded transient callback attempts, three commit attempts and the existing
cooperative ten-second budget/five-second maximum commit time. MongoDB operations
within one transaction are sequential. No external I/O or provider action occurs in
retryable callbacks. Do not relax these limits to mask environment failures.

## Durable idempotency and recovery

UUID command keys are lowercased and hashed; parsed operation/intents, including
expected revisions, have a separate canonical hash. Receipts bind owner, family,
parent, optional stock, operation/resource identity, expected revisions, original
result, affected versions, audit identity and commit time. Exact retries check the
original receipt before rejecting now-stale revisions and return its frozen original
result, even if metadata subsequently changed. Live authority is still required.

Different intent with the same key conflicts. Owner/key uniqueness also prevents
cross-resource reuse without performing an owner-global financial receipt search;
the conflicting transaction rolls back and returns a generic conflict. Different
owners have independent key namespaces. Newly submitted stale revisions fail.

Unknown commit results use commit-only retries in the existing helper, followed by
a fresh authenticated, parent-scoped durable receipt/audit read. A found receipt
returns the original result. An absent/unreadable outcome returns
COMMAND_OUTCOME_UNCERTAIN: callers must retain the same UUID and intent. The
repository never blindly reruns the mutation after an unknown commit result.
Receipt/event history has no TTL or automatic pruning, so an expired record cannot
make an old financial command executable again.

## Explicit preparation and ordinary verification

`pnpm portfolio:prepare` builds the existing API dependency graph, loads the existing
backend environment and defaults to inspection/dry-run. `--apply` explicitly creates
missing collections, strict native validators and required indexes. The CLI reuses
the existing development-only target/argument checks and closes its owned connection.
The library additionally accepts only owned loopback test databases or the named
development database. No command was run against Atlas during implementation.

Registration has autoCreate/autoIndex disabled. Verification only inspects collection,
validator and index metadata, including ordered keys, partial filters and unexpected
unique/TTL constraints. It never scans other owners' financial records, repairs
indexes, alters validators or seeds records. Missing/conflicting storage fails closed
with sanitized unavailable errors. Apply refuses drift rather than dropping or
replacing existing structures; backups/migration for pre-existing incompatible
private collections require separate approval. Login and health remain independent.

Optional private ID/decimal mappings extend the existing metadata/BSON helpers;
omitting these options preserves existing market mappings and validator definitions.
No new dependency, authentication migration or market preparation change is required.

## Immutability, corrections and limitations

Ordinary model save/query/bulk/insertMany/delete writes are blocked. Only the narrow
audited repository uses native writes for the four supported metadata/control
operations and append-only events/receipts. Financial model validators and indexes
are additional defenses, not substitutes for cross-document authorization and
transactional invariants. Privileged raw database access is not WORM storage and
can bypass application guards; production credentials/backup controls need review.
Shape/index validation alone does not establish accounting correctness; future
financial write adapters must obtain their projections from the approved pure reducers.

There are no transaction corrections, reconciliation execution, reversals, history
checkpointing, financial-record deletion or generation pruning. Existing pure-engine
history limits remain unchanged; no financial event history is embedded or silently
discarded by this foundation. Full-sale behavior and separate accepted references
remain governed by ADRs 0013–0015. Backups/restoration and production readiness have
not been verified.

## Verification and next steps

Synthetic tests cover all ten schemas, exact serialization, native constraints,
explicit DDL, index/validator drift, live ownership/session checks, revision races,
atomic rollback, durable retries and uncertain commit recovery. They use disposable
loopback replica sets and no application environment, Atlas or real financial data.
Exact final counts/check outcomes are maintained in `docs/project_status.md`.

Phase 11C requires separate approval for owner-private portfolio metadata APIs and
their route-level CSRF/Origin/rate limits/public DTOs. Financial recording, evidence
policy, charge finalization, capital application and reconciliation remain separately
approved future work. Production market-data readiness is unchanged.
