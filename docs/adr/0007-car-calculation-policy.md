# ADR 0007 — Exact CAR calculation policy

- Status: accepted for the pure Phase 9C library and synthetic verification only.
- Date: 29 November 2026 (Asia/Kolkata).
- Authority: explicit Phase 9C approval following the read-only Phase 9B review.
- Policy: `car-adjusted-exact-v1`. The four approved specifications remain unchanged.

## Evaluation and evidence ownership

The caller supplies an explicitly completed NSE trading session D. The engine never
reads TODAY, the wall clock, the environment, HTTP or MongoDB. Evaluation must be
verified open in the supplied calendar, including verified special weekend sessions.
A closed weekend is unavailable; it is never moved to the preceding Friday.

HIGH search is inclusive `[D - 364 calendar days, D]`: the endpoints span 365
calendar dates. This is an approved application clarification, not a claim about
GoogleFinance endpoint behavior. Every date in the interval needs explicit reviewed
open/closed coverage; calendar arithmetic does not create reference records. Each
expected open session needs a genuine HIGH. Future observations are rejected,
unlike DMA's inert future-row policy. Older rows do not enter the HIGH search.

Inputs bind one stock, published dataset revision/content hash, reference version,
calendar source/version and approved ADJUSTED HIGH/CLOSE adjustment version.
`priceProvenanceVerified` represents evidence bound by a future trusted adapter;
it is not authentication. Passing hashes/booleans through Zod does not prove source
approval, licensing, calendar authenticity, publication or session completion.
RAW, BOTH, UNKNOWN, unverified provenance and mixed adjustment versions cannot
qualify. The engine never creates adjustments or substitutes raw values. A future
adapter must use `readPublishedPrices` and independently establish these facts.

## Anchor and cumulative means

Select the highest daily HIGH over the complete expected interval, comparing exact
decimal values, not CLOSE. Return all maximum-HIGH candidate dates chronologically.
Numerically equal HIGHs with different scales are equal. More than one candidate
returns `UNAVAILABLE` / `ANCHOR_TIE_UNRESOLVED`, with no selected anchor or means.
This temporary limitation deliberately avoids inventing earliest/latest semantics.

From a unique anchor through D, require every expected completed-session CLOSE.
CLOSE values before the anchor are not inputs to the means. Missing expected HIGH
or anchored CLOSE returns UNAVAILABLE and explicit missing dates; duplicate,
unexpected-session, future, identity and basis conflicts also fail closed. Malformed
headers, dates, nonpositive prices and HIGH below CLOSE are schema errors, not rows.
There is no fallback date, zero padding, forward fill or silent session skipping.

For chronological closes C[1..n], calculate A[k] = sum(C[1..k]) / k. Require at
least ten genuine anchored observations; otherwise return INSUFFICIENT_DATA with
`ANCHORED_HISTORY_SHORT`. On sufficient complete data, emit A[n-9..n] in ascending
session order and nine strict A[k+1] > A[k] booleans. All true means
BUY_AVERAGE_OUT; any equality/decrease means AVOID_HOLD. These historical library
classifications establish neither current freshness nor combined eligibility.

## Precision and contracts

Reuse scaled BigInt inputs, exact prefix sums and reduced rational means. Decisions
cross-multiply exact integers with no rounding or binary floating-point prices.
Every mean serializes canonical integer-string numerator/denominator; terminating
values additionally expose canonical exact decimal text, recurring values null.
Display formatting is separate and may never feed classification. No global UI,
settlement, storage or monetary rounding policy is introduced.

Additive browser-safe CAR schemas preserve existing DMA, auth and API contracts.
Outputs retain policy and input lineage, boundaries, anchor/tie evidence, known or
unknown counts, missing dates, ten means, nine booleans, availability and reasons.
Unknown counts remain null. Short/unavailable results expose no passing comparisons.
Shared context validation is extracted from DMA without changing its policy.
Input rows/calendar days retain the existing 20,000-element bound; CAR's interval,
anchor evidence, counts and diagnostic dates are bounded to 365 calendar dates.

## Parity limits and migration

The Nifty H formulas use a 364-day offset, header-bearing sort/index and ten
comparisons including oldest > 0. The standalone export uses 365, a query selecting
one HIGH date, and nine comparisons. Neither specifies a secondary equal-HIGH key.
Both are Google Sheets formulas embedded in XLSX `__xludf.DUMMYFUNCTION` wrappers.
Cached values have inconsistent decimal precision and are not a native oracle.

The approved application intentionally requires genuine observations, explicit EOD
evaluation, exact comparisons and unavailable results instead of fallback behavior.
Synthetic mathematical tests can establish this policy, not full spreadsheet parity.
Native header/query alignment, equal-HIGH ordering, GoogleFinance endpoint/timezone
behavior and complete frozen HIGH/CLOSE cases remain unverified. Original workbooks
are not modified or copied into Git. Real NSE adjustment/calendar/EOD approval gates
remain unresolved, and the real TCS CSV is not a CAR golden fixture.

Any later tie resolution, date-boundary, basis or arithmetic change needs explicit
approval and a new calculation-policy version. Preserve old result lineage and
review/replay comparisons; never silently rewrite confirmed trades or past outputs.
No runtime adapter, API, persistence, combined Bull+CAR gate, UI integration, real
signal, derived-readiness change or Atlas operation is authorized by this ADR.
