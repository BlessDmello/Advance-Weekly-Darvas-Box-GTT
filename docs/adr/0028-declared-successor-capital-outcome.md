# ADR 0028: Declared sequence-2 capital application

- Status: Owner-approved; implemented and locally verified
- Date: 5 December 2026 (Asia/Kolkata)
- Policy: `declared-successor-capital-net-third-paise-half-up-v1`
- Arithmetic: existing `capital-net-third-paise-half-up-v1`
- Storage: `private-portfolio-declared-successor-capital-v11`
- Baseline: ADRs 0015, 0017-0027; four approved specifications unchanged

## Approved scope and trust

Apply only one explicitly confirmed owner-declared outcome to a CLOSED sequence-2
position. Preserve USER_DECLARED / UNVERIFIED / UNASSESSED and false screeningReady
and actionable flags. A FINAL fee statement is not independent broker verification.
No sequence 3, future trading, reconciliation execution, execution correction, UI,
market-data publication, screening activation, real order or notification is added.

Use the complete bounded sequence-1-to-2 chain. Initialization, predecessor closure,
all predecessor charges/outcome, advancement, successor origin/purchases/full sale,
all successor charges and live controls must agree inside one owned snapshot. Never
substitute mutable amounts or stored labels for financial evidence. No unbounded
multi-sequence policy or verification-off flag is introduced.

## Exact cumulative accounting

Reuse the separate successor charge fold and unconditional common capital arithmetic
kernel. Keep both legacy and successor wrappers and their policy-specific gates.
Successor net contains successor executions and actual fees only. All charges must
be FINAL; provisional zero is not final zero. Apply the latest exact accounting
revision. Require current ACTIVE server-approved stock identity matching the retained
fingerprint; an unchanged frozen snapshot is usable and mismatch requires review.
Historical fee-amendment permission alone cannot authorize capital application.

Compute exact increment=max(net,0)/3. Post it once HALF_UP to integer paise and add
only those paise to the independently verified carried-forward target. Preserve the
initial allocation, exact net/increment and signed posted-minus-exact difference.
Never count predecessor profit or sale proceeds again, pool residuals, shrink a target
or invent charges/ticks/cash constraints. Zero/negative or sub-paise growth still
records exactly one outcome. Retain the 40-digit target bound without clamping.

## API, idempotency and freeze

Keep POST/GET `/api/v1/portfolios/:portfolioId/positions/:positionId/capital-outcome`
and the existing strict request: confirmed true, bounded mandatory reason, all six
expected revisions and exact accounting revision. POST retains UUID Idempotency-Key,
strong If-Match matching portfolio metadata version, same-origin Origin/session CSRF,
32 KiB JSON, shared 30/min owner mutation limit and no-store. Add matched sequence-2
201/GET-200 DTO variants, omitting internal origins/hashes and owner/family scope.
GET returns 404 when absent; retained corruption fails closed rather than becoming zero.

Authenticate live Session/User/Family and authorized parent inside every transaction;
Admin has no owner bypass. Check the original receipt before stale/current-reference
checks. Same key/intent returns the exact original 201 result, including zero growth.
Different intent conflicts and a fresh key cannot apply the closed position again.
Unknown commit acknowledgements use bounded commit retry then fresh authorized
durable receipt/event/outcome reads, never blind mutation replay or a new UUID.

After application new charge amendments require RECONCILIATION_REQUIRED. Original
fee receipts still replay exactly. The current accounting GET exposes a separate
applied successor view. Original assessments, closure snapshots, source declarations,
fee histories and all historical receipt response bodies remain immutable.

## Atomic writes and acyclic historical reads

One sequential snapshot/majority transaction fences parent metadata/mutation and
stock stream/financial/allocation revisions, increments the three stock revisions
and technical parent fence once, sets CAPITAL_OUTCOME_APPLIED/current target, and
appends CapitalLedger, audit Event and original Receipt. Portfolio metadata version,
position/target/charge revisions, sequence 2/current-position pointer, accepted trigger,
initial allocation and original financial evidence remain unchanged.

The proof graph is initialization -> predecessor closure/charges/outcome -> advancement
-> successor origin/purchases/closure/charges -> successor outcome -> current control.
Immutable successor proof never reloads predecessor live controls. Historical predecessor
reads pass their already verified evidence forward. Original successor closure controls
retain the pre-application target; original purchase receipts retain their OPEN prefixes.
No cross-request trust cache or silently skipped history is permitted.

Apply/amend races contend on the same controls. Active reconciliation, missing/mixed
proofs, conflicting revisions and unsupported outcome records fail without partial
writes. Keep three transaction attempts, ten-second cooperative budget and five-second
commit bound, with no file/provider I/O inside callbacks.

## Explicit v11 storage and retained bounds

Add concrete successor CapitalLedger/Event/Receipt variants in the existing collections.
Keep existing operation identifier and unique closed-position, capital-event, stream
revision and owner UUID indexes. No new index or collection is expected. Explicit
portfolio:prepare remains dry-run first, recognizes exact v10 metadata, applies only
with separately reviewed --apply and rewrites no financial records. Ordinary reads,
startup, health and Login never repair storage. Unknown drift fails closed. Tests
never access or prepare Atlas, and rollback must preserve retained v11 records.

Retain independent 256 purchases plus one sale, 1,024 amendments and 4,194,304 replay
UTF-16 code units per closed position; preserve 1 MiB purchase admission, 65,536
additional capital context and 1,048,576 outcome code units. Store compact origin and
charge bindings, not another embedded predecessor history. No pruning, TTL, automatic
checkpoint or relaxation of strict reducer limits is authorized.

## Verification

Use independently specified synthetic amounts, mocked mail and owned disposable
loopback replica sets. Verify cumulative and zero-growth posting, HALF_UP boundaries,
repeating rational evidence, all revision/security checks, freeze, complete historic
receipts, corruption, concurrent commands, rollback, unknown commits, native constraints,
v10 dry-run/apply and both maximum histories within unchanged budgets. Run full static,
Vitest, build and compiled desktop/mobile checks sequentially. Record actual results
and any failures in project_status.md; synthetic verification is not production readiness.

## Verified local outcome - 5 December 2026

Full Vitest passed 2,993/2,993 across 152 files. Complete compiled Playwright passed
96/96 (48 desktop and 48 mobile), without failures, skips, retries, flaky results or
report errors. TypeScript, zero-warning ESLint and production build passed. Both
maximum histories and exact 201 receipt recovery passed within unchanged limits.
See project_status.md for exact files, timings, initial corrected assertions and the
unchanged full browser rerun after an initial timeout. This establishes disposable
synthetic acceptance only; v11 was not applied to development/Atlas, and sequence 3,
reconciliation execution and production screening remain unapproved.
