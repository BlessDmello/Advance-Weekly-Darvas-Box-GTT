# ADR 0008 — Deterministic combined stock eligibility

- Status: accepted for the Phase 9D pure composition library and synthetic tests.
- Date: 29 November 2026 (Asia/Kolkata).
- Authority: explicit Phase 9D request and PRD v1.2 combined-gate amendment.
- Policy: `eligibility-adjusted-exact-v1`.

## Scope and composition

`eligibility.calculateEligibility` consumes existing DMA/CAR result contracts; it
does not recompute averages, anchor selection, bands or indicator classifications.
Eligibility requires independently established valid, complete, fresh data AND
available DMA BULL AND available CAR BUY_AVERAGE_OUT. Relative SMA ordering is not
an additional condition. Optional suitability is not a default veto. Eligibility
is a dated mathematical result, not a Darvas touch, alert or executed trade.

The four library statuses are explicitly approved for Phase 9D. They do not replace
the existing API/persistence WAIT_TREND/WAIT_CAR/WAIT_BOTH/STALE_DATA contracts:
no endpoint or stored snapshot changes in this phase. A future adapter needs an
explicit mapping and its own approval; the four approved specifications stay intact.

## Independent evidence and lineage

Readiness supplies its own evaluation session and stock/dataset/reference lineage,
not a readiness flag inferred from indicator success or 200 available rows. Existing
data-quality contracts retain validity, completeness, expected/latest completed
session, missing observations and diagnostic counts. Required independent verification,
price provenance and completion evidence have no true defaults. No wall-clock freshness
inference occurs: FRESH requires expected and latest session equal evaluation D.

Compare both results with readiness: stock ID/exchange/symbol/series, completed
evaluation session, dataset revision/content hash, calendar source/version, reference
version, ADJUSTED basis and adjustment version. Null or conflicting reference/basis
evidence cannot pass. The recognized DMA/CAR policy literals are enforced by their
existing schemas; unsupported versions or malformed result DTOs throw validation
errors, never become a valid negative or eligible result. Null results instead
represent explicit missing calculations and receive reason codes.

Publication evidence describes one resolved published generation, not the candidate
allocator or mutable import state. Its verified revision/hash/as-of must match the
requested lineage and quality evidence. A still-visible old published generation
must be read through `readPublishedPrices`; candidate counters are not proof.
DEFERRED or UNKNOWN derived processing blocks eligibility even with two passing
indicator results. Library READY evidence is additive and does not change the
persisted publication schema, which remains DEFERRED-only. No production service
currently establishes this new readiness evidence or persists indicators.

These DTOs cannot authenticate independent approval, licensing, publication, hashes
or calendar/session completion. A future trusted adapter must obtain an immutable
published snapshot and independently bind evidence to it. Never accept these
fields directly from a browser as authorization or turn library success into a
database READY flag. RAW/UNKNOWN sources and real-data approval gates remain blocked.

## Result precedence and explanations

1. UNAVAILABLE for conflicting lineage, unverified/invalid context, unsupported
   provenance, stale/unknown freshness, unresolved CAR ties or deferred/unknown
   derived processing. Retain any simultaneous missing-data reasons as well.
2. INSUFFICIENT_DATA when context is otherwise available but observations/history
   are incomplete or either result is missing. Known DMA history/gap reasons and
   CAR anchored-history/HIGH/CLOSE/lookback gaps retain their detailed nested codes.
3. NOT_ELIGIBLE only for complete, ready, matching, calculated inputs where DMA is
   BEAR/UNCONFIRMED or CAR is AVOID_HOLD. Return DMA_NOT_BULL and/or CAR_NOT_CONFIRMED.
4. ELIGIBLE only when every readiness/lineage check passes and both indicators pass.

Missing/unknown context must not be disguised as a negative market classification.
DMA's legacy INSUFFICIENT_DATA availability covers context failures too; inspect
its detailed reasons to distinguish missing observations from unverified context.
CAR ties remain unavailable under ADR 0007, independent of DMA row counts. Full
input results and readiness evidence are retained, with canonical top-level lineage,
explicit versions and deduplicated deterministic reason codes. Existing rational
evidence is preserved without rounding or financial floating-point conversion.

## Verification and limits

Synthetic result fixtures specify the truth table independently. A joint artificial
200-session series has 150 closes of 100, 40 of 100.875, then 92..101: each trailing
50/100/200 mean is 100, CMP is 101 (+1%), and a unique HIGH of 200 anchors ten rising
means. This is mathematical evidence, not a certified NSE calendar/provider fixture.
Tests also deny writes/network/subprocesses during compiled composition.

No spreadsheet parity, real NSE readiness, runtime service, API, persistence, UI,
trade lifecycle or alert delivery is established. Policy changes need a new version,
reviewed comparisons and separate integration approval. Historical results and
confirmed private trades must not be silently rewritten.
