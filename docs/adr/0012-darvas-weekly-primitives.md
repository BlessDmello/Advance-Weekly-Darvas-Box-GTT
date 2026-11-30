# ADR 0012 — Exact Darvas weekly primitives

- Status: approved Phase 10B pure-library policy; no trading integration.
- Date: 30 November 2026 (Asia/Kolkata).
- Policy: `darvas-weekly-adjusted-exact-v1`.
- Authority: explicit Phase 10B approval following Phase 10A discovery. The four
  approved specifications are unchanged. Acceptance, executions and replay are excluded.

## Weeks, dates and evidence

A week is the Monday–Sunday bucket of an Asia/Kolkata exchange date. Monday
uniquely identifies the bucket across years. Friday is a presentation label,
not a guaranteed last session. An independently verified Saturday/Sunday live
session belongs to that same bucket. Never infer sessions from weekdays, uploaded
observations, system time, current quotes or GoogleFinance.

Supply completed evaluation session D, one stock/generation/content identity,
approved ADJUSTED basis/version, reference/calendar lineage and caller-bound
provenance evidence. Reuse indicator context validation and calendar schemas.
All covered dates, including closures, must be explicitly present, ordered and
consistently versioned. Flags, hashes and schema validity do not authenticate
approval, licensing, publication, completion or actual NSE sessions. No adapter is added.

`tradingWeekForSession` performs Gregorian date-label arithmetic in UTC to avoid
locale shifts. It does not convert market timestamps or establish an open session.
Dates must remain representable as four-digit YYYY-MM-DD values.

## Complete weekly HIGH and candidate selection

`buildCompletedWeeklyBars` takes bounded explicit Monday week starts and returns
ordered assessments. Each week needs all seven calendar classifications. Every
expected live session must be completed by D and have a genuine HIGH. Verified
holidays/closures need no price observation. Friday can complete a week when all
remaining dates are verified closed; pending special weekend sessions prevent
completion. A later completion watermark never overrides the explicit D cutoff.

Only complete nonempty bars expose maximum HIGH. Incomplete bars retain missing/
pending sessions and supporting observations, with no partial maximum. Unknown
calendar/context returns UNAVAILABLE. Known missing HIGHs or incomplete weeks
return INSUFFICIENT_DATA. A verified wholly closed historical week is COMPLETE but
has NO_TRADING_SESSIONS and no HIGH. A future bucket is not completed merely
because all its supplied dates are closed.

`calculateWeeklyCandidate` selects the immediately preceding Monday–Sunday bucket
relative to D's bucket, even if the current bucket has completed. Never fall back
to an older nonempty week when the immediate source is closed/incomplete/unknown.
This fail-closed choice does not invent a zero or older trigger. Retain source and
evaluation weeks, actual verified sessions, supporting HIGHs, all equal maximum
dates, lineage and reasons. Equal weekly HIGHs are not a CAR anchor tie: the maximum
value is unambiguous.

All supplied nonfuture rows require one stock/generation/basis/version, unique dates
and verified open calendar records. Well-formed observations after D are inert,
including duplicates/identities; structure/numeric text still must validate. They
cannot affect a maximum or complete a pending session. Never substitute CLOSE,
current quotes or an assumed fill.

## Exact symmetric ignore band and initial reference

`evaluateIgnorableRange` compares candidate with last accepted buying trigger L:

```text
lower = L × 389/400   (0.9725)
upper = L × 411/400   (1.0275)
IGNORED iff lower <= candidate <= upper
```

Both boundaries are inclusive. Lower/higher outside candidates return OUTSIDE_BAND
only; they are not accepted, touched, eligible or recommended purchases.
Weighted-average cost, CMP and fill prices are not accepted inputs.

Reference input is KNOWN, UNINITIALIZED or UNKNOWN. KNOWN includes exact price,
acceptance session and original lineage. Explicit UNINITIALIZED returns FIRST_REFERENCE
without numeric bounds/comparisons; it does not initialize state. UNKNOWN returns
UNAVAILABLE/REFERENCE_HISTORY_UNKNOWN. Missing state is invalid input, never a
first-reference default. Future reference dates and incompatible stock/adjustment/
reference/calendar evidence withhold the band pending review. Normal newer generation/
hash identities do not reset an otherwise compatible historical accepted reference.

Reuse scaled BigInt/reduced rational arithmetic without intermediate rounding.
Bounds retain reduced fractions and canonical exact terminating decimal text.
Calculated bounds may exceed source Decimal128 precision; the additive calculation-
text contract preserves them. Display/settlement/tick policies remain separate.

## Boundaries, limits and deferred decisions

Browser-safe contracts are additive; public APIs/database schemas stay unchanged.
Malformed structural/numeric inputs throw schema errors. Well-formed unavailable
evidence returns reasons, never ignored/outside results. All outputs are non-actionable.
Production UNAVAILABLE/DEFERRED and screeningEnabled=false remain intact.

Calendar/observation limits remain 20,000 entries; at most 2,857 distinct weeks may
be requested. Index calendar/row lookup in memory; examine seven supplied dates per
week. No environment, clock, randomness, network, filesystem, database, logging,
mutation, signal, trade or notification behavior belongs in these primitives.

Synthetic tests independently specify dates, HIGHs and bounds. They establish no
actual NSE facts, provider approval or native workbook parity. Original sources stay
outside Git and unchanged. The workbook's current-week GTT field is intentionally
not the approved previous-week Darvas rule.

Phase 10C needs approval for touch/acceptance transitions, terminal versus later
same-week gate reconsideration, and additional-buy continuation gating. Quantity
planning, portfolio accounting, target revision/exit evidence, charges, reinvestment
rounding, corporate-action restatement, exceptional sales and replay require later
separate decisions. None is implemented or enabled by Phase 10B.
