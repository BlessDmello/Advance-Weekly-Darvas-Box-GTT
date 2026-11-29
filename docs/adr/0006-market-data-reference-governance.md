# ADR 0006 — Market-data reference governance

- Status: accepted for Phase 8F-1 governance, additive contracts and synthetic tests only.
- Date: 29 November 2026 (Asia/Kolkata).
- Authority: explicitly approved Phase 8F discovery and Phase 8F-1 pilot defaults.
- Extends ADRs 0002–0005. The four approved specifications remain unchanged.

## Scope and trust boundary

Reference manifests are review documents, not HTTP inputs, credentials, database
records or activation commands. The browser-safe contracts in
`packages/contracts/src/market-references.ts` import only Zod and existing contracts.
They perform no I/O, downloads, hashing, environment access, database writes or
runtime approval-policy changes. No new command, collection, index, migration,
runner setting, UI or calculation is introduced in this phase.

Parsing a manifest validates its structure and internal consistency. It cannot
establish that an official artifact exists, that its contents match a supplied
checksum, that an ISIN was issued to a company, that a reviewer is authorized, or
that reuse is licensed. Those are independent operator checks. A syntactically
APPROVED manifest is not authenticated approval and never grants server authority.
Synthetic tests prove no real constituent, holiday, price or provider compatibility.

## Acquisition, preservation and provenance

Use the official Nifty Indices constituent/methodology resources for membership,
NSE security-master resources for exchange identity, and NSE cash-market calendar,
timing and exception circulars for trading sessions. Entry points reviewed on
29 November 2026 are:

- [Nifty 100 resources](https://www.niftyindices.com/indices/equity/broad-based-indices/nifty-100).
- [NSE securities available for trading](https://www.nseindia.in/static/market-data/securities-available-for-trading).
- [NSE market timings and holidays](https://www.nseindia.in/resources/exchange-communication-holidays).

No constituent, calendar or price file was acquired for this phase. Operators must
inspect actual files and usage terms; public availability is not permission to
redistribute. Do not bypass access restrictions or silently substitute an aggregator.
Future broader source support needs an explicit reviewed policy amendment.

Preserve original bytes read-only in an access-controlled operator archive. Record
artifact ID, original filename, byte length, media type, lowercase SHA-256, official
HTTPS source URL, publisher, UTC acquisition timestamp, publication date where
known, effective date, verification notes and reviewed permitted-use basis.
Acquisition time and effective date are distinct: a future-effective announcement
can be acquired before it takes effect. Publication must not follow acquisition;
publication dates are interpreted in Asia/Kolkata. Do not rewrite an original file
in Excel, silently normalize it or commit restricted artifacts. A SHA-256 identifies
bytes; it is neither a source authenticity signature nor proof of permitted use.

Each claim references an artifact ID plus a row/page/section locator. The contracts
reject missing evidence, duplicate artifact IDs, dangling references, publisher/URL
mismatches and unverified provenance. URLs are identifiers only, never fetched by
the contracts. Preserve relevant circulars and source-page evidence alongside files.

## Security identity and Nifty 100 membership

Manifest security identity extends the existing NSE exchange/symbol/series tuple
with an India ISIN. ISIN validation is syntactic; independent identity matching is
mandatory. Preserve company name and active status. Reject duplicate tuples and
ambiguous duplicate ISIN mappings in a manifest. This conservative one-to-one
review rule does not claim that all NSE series arrangements fit this initial model.

The database identity remains immutable `(exchange, symbol, series)`. This phase
adds no ISIN field or alias database model. Record unresolved aliases in draft
metadata; they prevent approval. Never join renamed symbols by string similarity,
reuse an old stock ID for another issuer, infer a series mapping, or relabel an
inactive security as active to bypass the selector. Corporate reorganizations,
multiple series and symbol changes require separately approved identity design.

Membership uses a dated official NIFTY_100 snapshot. A manifest may contain only
the reviewed pilot subset; it is not a certified complete constituent list. Do not
assert a fixed row count without reconciling the official dated artifact and any
exceptional constituent treatment. Current membership is not historical membership.

Optional verified membership intervals are finite, inclusive, independently sourced
and nonoverlapping, including shared endpoints. An interval containing the snapshot
date must agree with its membership classification. Everything outside the dated
snapshot and verified intervals is UNKNOWN, not implicitly a member or nonmember.
An absent historical archive must remain absent. Any future persistence mapping
must not turn one observed snapshot into an open-ended historical membership claim.

## Verified trading-calendar coverage

Supply every calendar date exactly once in ascending order over an explicit finite
interval, including closed dates. Reuse the existing `tradingSessionSchema` for each
record: NSE, real YYYY-MM-DD, Asia/Kolkata, REGULAR/SPECIAL/CLOSED, isOpen and an
explicit local HH:mm close time (null for closed days). Source and version must be
uniform across the frozen bundle. Daily coverage is bounded to 20,000 dates, matching
existing reference resolution. No weekday-generated dates, default 15:30 closes or
uploaded-price-derived calendars are approved.

Every classification has sourced evidence. SPECIAL_SESSION, PARTIAL_SESSION and
EXCEPTIONAL_CLOSURE additionally require explicit exception evidence. Regular/open,
special/open and closed/null-time combinations must agree. Holiday and weekend
classification requires reviewed sources too; a weekday test does not certify it.
Cross-check holidays, special weekend sessions, shortened sessions and unexpected
closures against exchange notices for the cash-equity segment, not settlement-only
holidays or another market segment.

The current storage model has one unique `(exchange, sessionDate)` record, without
calendarVersion in that identity. It cannot preserve simultaneous calendar versions.
Only a final verified close can be represented for a multi-window or partial session;
archive the actual schedule and obtain explicit review of that daily-bar mapping.
Detailed intraday windows and stock-specific listing/suspension/no-trade rules are
not supplied here. Unsupported gaps block acceptance; never invent or forward-fill bars.

Preview range coverage alone is insufficient. Publication rechecks the entire merged
candidate history and requires one unambiguous approved calendar covering that range.
Overlapping approved coverage entries can fail resolution. Historical coverage that
does not establish today's completed session leaves freshness UNKNOWN.

## Review states, versions and fingerprints

Each manifest has schemaVersion `reference-manifest-v1`, a bounded bundleVersion,
effectiveDate, optional supersedes hash, artifacts and explicit approval metadata.
Drafts have no reviewer, decision time, reviewed content hash or decision reason.
APPROVED and REJECTED decisions require all four, with review after acquisition.
The approved-manifest schemas reject both drafts and rejections. Reviewer identity
must be authenticated against operator authority outside these contracts. No digital
signature system is claimed or implemented.

For a future verification tool, `approval.reviewedContentSha256` denotes the existing
canonical `marketFingerprint` of the parsed manifest with only its `approval` field
excluded. All other fields, including supersedes, evidence, array order and artifact
metadata, are bound. Compute after contract parsing; never hash a different normalized
view. Preserve the reviewed bytes separately. `supersedes` refers to that same content
hash of the preceding manifest. Neither content-hash computation nor equality checking
is implemented in 8F-1. Never treat a 64-character value as verified hash equality.

Artifact SHA-256 covers original bytes and is distinct from manifest content hashes,
stock DTO fingerprints, calendar-record fingerprints and the complete runtime policy
hash. Reuse `stockReferenceFingerprint` and `marketFingerprint` when future tooling
derives policy; do not replace existing definitions or hash publication metadata into
stock reference identity. Keep machine-generated observations in a separate document
using `referenceObservationSchema`, never merge them into approved source metadata.

## Activation, calendar replacement and supersession

No automatic activation or replacement. A future operation must default to dry-run,
show exact creations/conflicts/fingerprints, validate operator authority, and require
separate approval for its named target and exact reviewed plan. The initial policy
permits only create-or-verify-identical behavior; conflicting records fail closed.
Even a successful dry-run is not write approval. No development Atlas writes are
authorized by Phase 8F-1, reference review, or ordinary application startup.

Current imports pin the hash of the entire MARKET_REFERENCE_APPROVALS policy. Changing
an unrelated stock, calendar or price-source entry can invalidate previews or jobs.
Before activation, quiesce market writes across all processes/families and ensure no
QUEUED/RUNNING/RETRY job or uncertain confirmation is being stranded. A paused runner
does not make its retained jobs terminal. Existing software has no cancellation tool
to resolve such work; escalate rather than delete jobs or their staging records.

Archive prior manifests, approvals, artifact bytes, exact policy and activation
evidence. Supersession creates a new reviewed version; never edit an approved original.
A supersedes pointer documents lineage, not permission to overwrite calendar rows.
An amended calendar requires a separately approved versioning/reconciliation design
before routine reference replacement. Existing historical audit dependencies and
published generations must remain interpretable.

An operator may consider restoring the prior policy only after reviewing active-job
bindings and unchanged reference data. It is not a general rollback: revisions are
never reused, published prices are never mutated, and new writes may require forward
recovery. Unknown drift or a failed partial reference operation remains unavailable
until reconciled; no silent partial policy activation. Retain rejected reviews too.

## Price-source review and approved pilot

Reviewed source policy records provider, HTTPS reference, RAW/ADJUSTED basis,
methodology, adjustmentVersion, evidence and its own explicit review decision. The
initial pilot requires that price-source decision to be APPROVED after acquisition
of the cited evidence. Its reviewed content hash follows the same excluding-approval
convention as manifests; it must also be independently verified by future tooling.
Unknown/BOTH bases are rejected here;
the existing broader parser contracts remain unchanged. ADJUSTED requires explicit
versioned methodology covering supplied OHLC; Adjusted Close alone cannot establish
it. RAW requires a null adjustment version. No adjustment factor is inferred or
computed. Source-policy review does not change uploaded provenance from DECLARED
to VERIFIED. Mixed or changed adjustment versions remain blocked by existing logic.

The approved initial pilot is:

- One to three stable, active EQ securities from a dated official snapshot.
- Unknown historical membership outside verified periods.
- One frozen, reviewed NSE trading calendar and matching bundle version.
- RAW historical prices, with explicit source provenance; the pilot evidence must
  resolve to an NSE artifact in the stock manifest's catalog.
- No inferred dates, holidays, aliases or adjustments.
- No automatic reference replacement, generation pruning or Atlas writes.

This is a readiness policy, not enabled execution. Imported prices may retain valid
stale, raw-only or short-history warnings under ADR 0004; price completion still leaves
screeningEligible false and derived processing DEFERRED.

## Failure policy and remaining prerequisites

Reject missing/invalid hashes, provenance/evidence, duplicate identities, contradictory
membership or sessions, incomplete calendar coverage, unresolved approved aliases,
unsigned approvals and unsupported price bases. Never substitute an inferred reference,
weaken production validators or repair a record silently. Archive the diagnostic and
request a corrected new review version. Application observations do not override a
rejection. Hash/authority verification remains a future operator-tool responsibility.

No actual source files, complete historical membership archive, verified calendar,
provider compatibility, database backup, restore result or Atlas inventory is supplied.
Phase 8F-2 may implement separately approved inspection/import tools and disposable
acceptance. It must preserve connection ownership, dry-run defaults, exact decimal
storage, authentication and publication invariants. Preparation/migration, seeding,
real-file execution, cloud changes and all strategy calculations remain out of scope.

See [operator runbook](../runbooks/market-data-operations.md) for procedural gates.

## Phase 8F-2 implementation addendum — 29 November 2026

The explicitly authorized next phase implements two operator CLIs, without changing
stock/session schemas or public API contracts. This addendum supersedes the earlier
future-tool wording only for these implemented capabilities; the Phase 8F-1 results
remain historical evidence. No real artifacts, Atlas operation or migration is authorized.

`market-data:inspect` reuses inspectMarketStorage and independently reports reference
approval/coverage, generation-schema readiness and safely available storage usage.
Legacy index detection is an indication for a separately reviewed migration dry-run,
not a finding that migration can safely apply. Missing/unsupported statistics are
unavailable, never fabricated zeros or free-tier capacity certification. Output contains
bounded counts, ranges and static diagnostics, not credentials or raw records.

`market-data:references` accepts a JSON envelope with the existing initial pilot and
an artifact-ID/relative-path map. Original files remain external to the signed-off
metadata. Local streaming SHA-256/byte-count checks and reviewed content hashes must
match before connecting. Files must be regular local files under the manifest archive;
traversal, absolute/URL/alternate-stream artifact paths and linked paths are refused.
Bounds: 8 MiB envelope, 50 artifacts, 64 MiB per artifact, 128 MiB total, 3,660 calendar
dates and the approved 1–3 securities. These are operator-tool admission limits, not
changes to the broader manifest contracts or a promise of cloud throughput.

MARKET_REFERENCE_REVIEWERS is an independent operator-managed allowlist of exact
reviewer IDs/names and reviewed content hashes for stock, calendar and RAW source
policy. Never derive it from untrusted manifest claims. It is an OS/operator trust
boundary, not a digital signature or proof of NSE authenticity. A privileged operator
who can rewrite the trust configuration can change that authority; source verification,
permitted use and reviewer authorization still require a human review.

A dry-run is a snapshot read and returns bounded create/unchanged/conflict counts and
a plan hash. Apply requires --apply and that reviewed --plan-hash. It rechecks state
inside the existing bounded snapshot/majority transaction. Stale plans, any incompatible
QUEUED/RUNNING/RETRY job, existing foreign/unbound identities, changed source contents,
calendar replacements and supersession are refused. A current membership snapshot
maps to one finite day, not an open-ended interval; separately verified finite member
periods are retained. Nonmember/unknown history is never invented as positive membership.

The additive `marketReferenceControl` technical collection has a strict native validator
and one fixed-ID record. It stores a serialization fence, frozen bundle hash, bounded
ISIN/stock/fingerprint bindings and the derived policy candidate. It stores no artifact
bytes, local paths, credentials or private portfolios. Its intrinsic _id uniqueness
arbitrates concurrent first applications even in an empty reference database. The
existing explicit `market-data:prepare --apply` prepares it separately from the original
seven-model readiness; ordinary Login/health/import paths do not require or create it.
Known empty control storage can be explicitly initialized after interrupted preparation;
unknown validators, constraints or records are never repaired automatically.

Application first fences that singleton and all existing stock versions in the same
transaction. Import confirmation already CAS-writes its selected stock, so a concurrent
confirmation conflicts and must observe one serial ordering; merely reading active jobs
would not protect against phantom inserts. Other reference applications contend on the
singleton. No production API modification is needed. Sequential, bounded native calendar
inserts keep strict validators enabled. Stock publication fields, prices, revisions,
authentication and private resources are untouched; only technical stock __v can change.

Reference records and derived fingerprints are verified before commit and reread in a
fresh snapshot after commit. Identical repeated application, including with the original
plan after a lost acknowledgement, verifies the same frozen bundle without writes.
It is safe alongside compatible active imports because it changes nothing. Different
bundles and conflicting records require a future replacement procedure. Unknown commit
outcomes are not declared rolled back: inspect durable state and retry the same bundle.

Stored policy is a candidate, not runtime activation. The tools never rewrite .env or
MARKET_REFERENCE_APPROVALS, restart services, enable runners or execute price jobs.
Any manual policy activation is still a separate quiescent, reviewed operator change;
the full-policy hash invariant and no automatic replacement/pruning remain intact.
