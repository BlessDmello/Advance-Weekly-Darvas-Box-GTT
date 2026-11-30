# ADR 0011 — Trusted completion and on-demand readiness foundation

- Status: implemented for Phase 9E-3C foundation and synthetic verification only.
- Date: 30 November 2026 (Asia/Kolkata).
- Authority: explicit Phase 9E-3C request; extends ADRs 0002–0010.
- The four approved specifications remain unchanged. Real screening is not activated.

## Two boundaries: evidence authority and production safety

The internal `createTrustedReadinessService` accepts a stock ID only. Server
composition supplies a trusted explicit time/reference/policy context, the existing
owned governance repository and an optional completion-authority provider. There
is no HTTP route, startup execution, environment enablement flag, background job or
default wall-clock/session inference. No live NSE completion provider is implemented
or registered. Missing context/provider/evidence fails closed before calculations.

Even with complete injected evidence, the production result schema has no READY or
ELIGIBLE variant. It always retains screeningEnabled=false, actionable=false and
publicationDerivedStatus=DEFERRED. Complete prerequisites return UNAVAILABLE with
SCREENING_DISABLED; known missing history returns INSUFFICIENT_DATA with the same
safety reason. Trust and infrastructure failures are UNAVAILABLE, never financial
negative classifications. There is no indicator persistence or Stock status update.

The pure strategy evaluator returns PREREQUISITES_SATISFIED, INSUFFICIENT_DATA or
UNAVAILABLE, with DMA/CAR DTOs, reasons, missing sessions, asOf and lineage. Complete
negative DMA/CAR classifications satisfy data prerequisites. It does not call combined
eligibility or emit READY/ELIGIBLE. The only new READY/composed-eligibility adapter is
`tests/support/synthetic-readiness.ts`, outside production builds and package exports.
It is not selected by a caller flag, environment variable or production factory option.
Synthetic READY and eligible results remain explicitly test-only and non-actionable.

## Explicit completion evidence and provider obligations

`nse-completion-v1` binds issuer/authority revision, stock/security identity, evaluation
session, exact assessment instant, validity deadline, approved reference bundle and
calendar fingerprints. Evidence separates the session type and governing timing-policy
effective interval, security-specific CAS applicability, continuous-market close,
auction completion, daily-bar completion convention and final EOD availability.
The final report's hash binds its preserved NSE artifact; every timing/applicability
claim names an artifact. Source hashes and VERIFIED metadata alone authenticate none
of these claims. Preserve original artifacts and independently reviewed permitted use.

The server-owned provider interface must resolve authoritative evidence for the
specific stock and instant and implement `isCurrent` for the entire evidence object:
authenticity, approved source artifacts, security-specific applicability, effective
timing/report versions, revocation/supersession and final report availability. An
evidence ID, syntactically valid DTO, source-policy tuple, arbitrary boolean endpoint
or uploaded CSV is not such a provider. Matching issuer/version is necessary but not
sufficient. Real provider verification, evidence acquisition/storage and activation
remain unimplemented external gates, not synthesized implementations of this interface.

Evidence is checked before calculations and once after them. Issuer/version/context
changes are rejected. The calendar independently verifies contiguous supplied dates,
open-session classifications and the daily-bar cutoff mapping. It must cover retained
published history, the inclusive CAR lookback and the assessment's Asia/Kolkata date.
The asserted evaluation session must equal the last explicitly completed open session;
missing final EOD does not cause fallback to an older CSV observation. Expected sessions,
observed publication dates and final report availability remain distinct facts.

No default 15:30 close. SPECIAL/MUHURAT schedules and security-specific auctions need
explicit evidence; regular versus special classification and close mappings must agree.
The December 7, 2026 CAS regime cannot govern earlier sessions or have an earlier
effective start. Preserve the November 2026 real-evidence cutoff; synthetic later fields
are test cases, not approval of any real exchange schedule. TCS applicability and the
daily-bar/post-close convention remain unresolved. No live provider has been invented.

## One pinned read snapshot and bounded final validation

`captureReadiness` owns an existing primary snapshot/majority transaction. It reads
the full published generation and source receipts, stock/reference bundle, approval
event, immutable evidence package and global/stock trust controls consistently.
Reuse the existing published-analysis snapshot implementation and ADR 0010 binding
validation; the public diagnostic loader still owns its own transaction and accepts
no external session. The shared session helper is package-internal, not a package
export or alternative public reader. Candidate generations never enter the bundle.
Missing storage or catalog drift is unavailable; inspection never performs DDL/repair.

Read-only snapshot capture does not lock out later publication or revocation. After
pure calculation, one fresh `validateAuthority` read re-resolves current policy,
approval, generation, source and reference bindings and compares the captured fences.
Then one final provider check and context/issuer-version comparison run before return.
There is no unbounded retry, repair or write-based assessment lock. A conflict clears
the receipt and returns UNAVAILABLE. Unresolved infrastructure errors are sanitized.

These checks establish consistency at the captured calculation snapshot and freshness
of authority at the final validation snapshot. They cannot promise that nothing changes
afterward, or make MongoDB and an external provider one distributed transaction. Every
future consumer must revalidate at its own use boundary. No trade or other external
action can rely on this phase's results. Authority receipts remain conservatively
unavailable during active imports, as in ADR 0010; old published-reader visibility is
unchanged and no old approval is deleted merely because a candidate exists.

## Integrity, arithmetic and result semantics

Require the exact stock/verified ISIN, current published revision/content identity,
active event/package hash, all contributing source batches and original/normalized
hashes, uniform ADJUSTED basis/version and matching calendar/reference bindings.
An approval later than the explicit assessment instant cannot authorize that instant.
Revoked, conflicting, superseded or unknown authority cannot be replaced by a label.
Corrected or newer generations never inherit prior approval.

Reuse existing exact DMA/CAR engines and recognized calculation-policy versions.
Validate complete expected observations in their independent windows and throughout
the retained published range; 200 rows do not certify CAR or full-history continuity.
Known missing prices/short genuine history is INSUFFICIENT_DATA. Unknown/incomplete
calendar authority, stale/unknown freshness, policy/lineage mismatch and anchor ties
are UNAVAILABLE. Available BEAR/UNCONFIRMED or AVOID_HOLD calculations are legitimate
negative classifications, not missing data. No arithmetic, rounding, anchor or trading
policy is changed. Detailed engine reason codes and exact rational outputs are retained.

Assessment receipts bind the authority fences/head/package/generation, exact asOf,
completion ID/revision/hash and captured context/policy versions. They are coherence
receipts, not signed capabilities or one-time trading tokens. `validateReceipt` resolves
fresh evidence and authority again; tampering, changed epochs, new completion revisions
or a different assessment instant invalidates replay. Same-instant unchanged evidence
can remain coherent, but never authorizes action. No result or receipt is persisted.

## Verification and deferred gates

Fixtures are explicitly artificial prices, calendars, issuer/report evidence and
disposable loopback databases. Test-only capability provisioning is not a real grant.
Tests exercise positive and legitimate negative synthetic readiness, missing/revoked
authority, mixed batches, incomplete history/calendar, EOD expiry/conflicts, CAS policy
boundaries, policy changes, read-time revocation/publication/reference races, receipt
replay, zero database writes and unchanged diagnostics. Exact counts are recorded in
project_status.md after actual checks. Existing authentication/UI/import tests remain.

Before Phase 9E-3D or real-data acceptance: resolve actual ADJUSTED OHLC provenance,
approved reference activation, complete calendar and dated TCS CAS/closing conventions,
final EOD evidence and permitted use. CMTR57285/CMTR60338 remain third-party copies with
their attachment/provenance limitations. No Atlas, real imports, live fetching, new
approval grants, email, public analysis, real screening, trading or deployment occurs.
Production enablement requires a separately approved contract/policy/code change.
