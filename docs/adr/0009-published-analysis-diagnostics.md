# ADR 0009 — Read-only published analysis diagnostics

- Status: accepted for Phase 9E-2 diagnostic integration only.
- Date: 29 November 2026 (Asia/Kolkata).
- Authority: explicit Phase 9E-2 approval; extends ADRs 0002–0008.
- The four approved specifications remain unchanged.

## Snapshot and connection ownership

`createPublishedAnalysisRepository` reuses the existing lazy connection owner.
Every load owns a primary snapshot/majority transaction through `marketTransaction`;
there is no caller-supplied session, import-time connection or startup execution.
Reuse `readPublishedPrices` to pin and verify the whole generation before mapping.
Read stock/publication metadata, references, control bindings and allowlisted source
batch receipts in that same snapshot. Concurrent publication cannot mix generations;
candidate records are never selected. Existing external-session callers of the old
reader are unchanged; this wrapper owns and constrains its session instead.

Verify market indexes/validators read-only before and after loading. Never repair
drift. Also validate row stock/revision, unique ascending dates, complete content
hash, publication as-of and capacity, independently of relying on an index alone.
Privileged concurrent DDL is outside the supported operating procedure. Missing
storage/publication, corrupt records and driver failures produce sanitized load
failures, never empty history or a negative financial classification.

Return frozen plain DTOs with exact decimal strings and complete lineage. Source
receipts retain only batch ID, original SHA-256, normalized hash and source declaration;
no family/uploader/idempotency/worker fields enter the bundle. Missing batches stay
explicit. No publication, reference or private record is written by loading/analysis.

## Authority and time context

Server composition supplies policy and context, not browser flags or automatic
adoption of a stored policy candidate. Reuse stock/calendar fingerprint checks.
The control bundle hash must match the approved context binding, its full policy
must match configured policy, and its stock binding must agree. Missing control,
calendar or version evidence is unavailable; no reference version is invented.
Existing reference tooling is a frozen RAW pilot, not an ADJUSTED approval mechanism.

Context explicitly supplies an analysis UTC instant, expected completed session,
EOD evidence identifier and approved reference bundle hash. There are no time or EOD
defaults. Calendar records validate that assertion against explicit open/close times;
they never fill missing EOD evidence from weekdays, uploaded dates or a wall clock.
Current coverage absent means freshness UNKNOWN. Historical FRESH assessments do
not establish freshness at the supplied instant. Real NSE CAS/EOD conventions and
actual context-provider authority remain separate operational gates.

Latest-completed-session evaluation only: never silently fall back to the latest
old price or filter future publications into a historical passing result. Lagging
prices are STALE; publications beyond the supplied expected session are unavailable
with FUTURE_DATA. General historical as-of semantics require separate approval.

## Diagnostic calculation boundary

`analysis.analyzePublishedSnapshot` performs no database, filesystem, network,
environment, wall-clock or random access. It validates the captured context, reuses
shared validation and existing DMA/CAR/eligibility engines, and preserves exact
fractions, versions and detailed reasons. No algorithm/rounding policy is duplicated.
Only explicitly supplied ADJUSTED rows map to adjusted prices. RAW/BOTH/UNKNOWN do
not become ADJUSTED; no missing price or calendar record is substituted.

Policy matching and stored VERIFIED strings do not attest a generation. Production
bundle provenance is literally UNATTESTED; CAR receives priceProvenanceVerified=false
and retains its existing failure before anchor/mean calculations. DMA may calculate
mathematical diagnostics when its preconditions hold, without claiming source
authenticity. There is no production CAR positive/tie diagnostic until the missing
generation attestation is separately approved and implemented.

All diagnostic results enforce actionable=false, derivedStatus=DEFERRED and
eligibility UNAVAILABLE. No input variant accepts READY or a verified attestation.
Missing evaluation, invalid/context-mismatched/future bundles or unsupported source
policy produce explicit unavailable diagnostics without fabricated lineage. No
watchlist recommendation, notification, trade, endpoint, persistence or schedule is
introduced. A context identifier or frozen DTO alone is not authority.

## Verification and deferred work

Use test-owned loopback replica sets and artificial references/prices only. Fixtures
exercise candidate isolation, concurrent pointer changes, corruption, index drift,
missing references and zero read-time writes. Native fixture setup honors validators
and stays separate from the production reader. Direct-engine positive/negative/tie
CAR cases are test-only and cannot promote adapter readiness. Pure compiled analysis
also runs with writes/network/subprocesses denied.

The API and root integration tests add only strategy-core workspace links; there are
no new external packages or versions. No real context provider, generation-bound
ADJUSTED attestation, derived-readiness authority, route, UI, indicator persistence,
runner or Atlas operation is configured. Library success never changes storage's
DEFERRED-only contract or certifies real NSE data or native spreadsheet parity.
