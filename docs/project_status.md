# Advanced Darvas Box — Project Status

- **Last updated:** 9 December 2026 (Asia/Kolkata)
- **Current milestone:** ADR 0032/v15 accounting closeout remains BLOCKED for owner review. Bounded profiling is complete: all three capacity contexts passed and full Vitest passed 3,414/3,414. Original deadline failures were not reproduced or explained; no production optimization or real storage activation.
- **Overall state:** Frontend and owner-private declared portfolio APIs implemented; real screening, remaining financial workflows and deployment pending

This is the living implementation-status record. Requirements remain in the four
approved specifications; working conventions remain in [AGENTS.md](../AGENTS.md).
Update this file with each project change. Describe completed work, pending work,
and verification accurately rather than treating planned features as implemented.

## Profiling checkpoint Git delivery - 9 December 2026

The owner authorized committing and pushing the five profiling/guidance/status files
to `dev`. The fetched `origin/dev` matched the starting HEAD `ca3a3c8` with no
divergence. Profiling checkpoint `a4ae60a7e1a53b710f8d36212e5774ace8904640`
was committed and successfully pushed to `origin/dev`; an independent remote branch
lookup matched that exact commit. This documentation-only follow-up records the
confirmed delivery outcome.

Only test instrumentation and documentation were included. Ignored local reports,
credentials, generated outputs, production source and approved specifications were
excluded. Historical status punctuation was restored from HEAD after delivery review
caught an encoding regression. Five-file formatting, staged whitespace/scope and
credential-pattern checks passed; the backend environment remains ignored. No runtime
tests or profiling were rerun solely for Git delivery. The 3,414 passing Vitest tests
remain dated evidence from the completed profiling phase, not a new delivery run.
Accounting closeout remains BLOCKED; the original deadline failures are unexplained.
No real database, email, deployment or production activation. No remote CI result is
claimed.

## Bounded accounting capacity profiling - 9 December 2026

**Profiling completed only; accounting closeout remains BLOCKED for owner review.**
Started on clean `dev` at `ca3a3c8dbf05668e898bf29aa09eb70920de6f37` and retained
that branch/HEAD. No production optimization, contract/schema/index/dependency change,
budget increase, real database operation, email, commit, push or deployment.

### Completed execution budget and checks

| Execution                                     | Actual outcome                                                                                         |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| One uninstrumented isolated capacity baseline | 57 passed; zero failed/skipped/todo; 340.62s command                                                   |
| Focused instrumentation delegation tests      | 7 passed; zero failed/skipped/todo; 1.74s command                                                      |
| One instrumented isolated capacity run        | 57 passed; zero failed/skipped/todo; 461.69s command                                                   |
| One instrumented complete Vitest attempt      | 3,414 passed across 169 files; zero failures/skips/todos; 5,185.36s command, including package build   |
| Capacity within that full attempt             | All original 57 cases passed; no stop gate or retry was needed                                         |
| Final test-tooling TypeScript                 | `tsc -p tsconfig.tools.json --noEmit` passed, 21.25s; not a rerun of application-wide `pnpm typecheck` |
| Corrected targeted ESLint                     | Three test files passed with zero warnings, 7.11s; not application-wide lint                           |

All three capacity contexts retained 771 executions, 3,072 charge amendments, two
predecessor outcomes and both advancement histories. Both original advancement
receipts and the original purchase/sale/charge/capital receipts remained covered.
A TypeScript-token comparison confirmed all 57 original case bodies/arguments and
the original `setup` function are unchanged. All execution, amendment, independent
4,194,304-code-unit, input/BSON, cache, three-attempt, ten-second transaction,
five-second commit and case/hook limits are unchanged. No extra capacity run remains
authorized. Production build, compiled Playwright, application-wide typecheck/lint
and any remediation acceptance remain separate future gates.

Actual commands used the pinned launcher: isolated `pnpm exec vitest run
--project=database-integration tests/integration/declared-successor-capital-capacity.test.ts
--maxWorkers=1 --reporter=verbose --reporter=json`; focused delegation substituted
`tests/integration/portfolio-capacity-profile.test.ts`; full used `pnpm test
--maxWorkers=1 --reporter=verbose --reporter=json`. Each JSON output had a distinct
path under ignored `.tools/accounting-profile-20261209/`.

### Both original failure locations: no reproduction

| Target / pre-operation fixture                                                                      | Baseline repository ms | Isolated repository / callback ms | Full-context repository / callback ms |
| --------------------------------------------------------------------------------------------------- | ---------------------: | --------------------------------: | ------------------------------------: |
| Original sequence-2 sale replay after third closure: 771 executions, 2,048 amendments, two outcomes |                  3,049 |               4,900.20 / 4,334.54 |                   4,890.64 / 4,368.63 |
| Third historical accounting audit: 771 executions, 3,072 amendments, two outcomes                   |                  3,747 |               6,334.63 / 5,462.65 |                   5,798.80 / 5,261.13 |

Each instrumented target used one callback attempt. Full-context storage verification
outside financial transactions took 513.85ms / 528.95ms; document-query/cursor client
elapsed totaled 436.16ms / 610.47ms across 50 calls each, excluding metadata commands.
Commit took 7.32ms / 8.16ms; session cleanup 0.02ms / 0.08ms. Neither successful
target aborted, so original failure abort/cleanup costs cannot be reconstructed.
Original TRANSACTION_BUDGET / PORTFOLIO_STORAGE_UNAVAILABLE evidence remains preserved
in the earlier section and artifacts. Transaction-wrapper duration includes cleanup
and is not isolated callback or MongoDB server-execution time.

At full amendment capacity, runtime observed two first-policy accounting folds, two
second-policy folds and one third-policy fold: five replays, 5,120 amendment iterations,
three unique histories and 3,072 physical amendments. Earlier sale replay instead
processed 4,096 iterations over two complete histories plus third revision zero.
Both target paths executed nine purchase folds (four first, three second, two third).
No N+1 amendment queries or cache-eviction cause was demonstrated. Full-context
inclusive proof-reader times were 4,351.98ms for sale-replay successor-ledger validation
and 5,254.04ms for the historical third-ledger read; these include nested work.

For the full-context third audit, exported schema parsing measured 1,538.46ms exclusive
(26,705 calls); hashing/canonicalization 1,215.40ms exclusive / 1,858.30ms inclusive
(5,031 calls); BSON normalization 883.11ms; JSON serialization 690.85ms (629,043 calls).
Accounting kernel replay was 746.89ms inclusive / 421.54ms exclusive; recursive freezing
44.09ms across 32 exported calls. These are observer-affected operation-level totals,
including storage verification where applicable, not additive callback-only phases.
Internal/private checks and server-side execution were not separately attributable.
Query plans were not collected; these results do not establish index adequacy or drift.

### Fixture, environment and instrumentation limitations

Node v26.13.1, pnpm 12.23.0, actual MongoDB 8.2.6, Vitest 5.1.1, Windows 11 build
10.0.26300, eight logical CPUs. Existing maxWorkers=1, database fileParallelism=false,
30s cases/600s hooks and verbose/JSON reporters were retained. Isolated commands did
not rebuild packages; the full command did. Test children removed inherited
MONGODB_URI/RESEND_API_KEY and used the same dedicated D-drive temporary directory.
No local credential file was read or edited. No Atlas or external financial database.

Replica-set creation was independently timed at 1,689.31ms isolated / 1,543.02ms full;
database/auth/reference startup totals were 4,671ms / 4,223ms. Inclusive initial fixture
construction was 60,538ms baseline / 100,380ms isolated / 87,823ms full; it already
includes setup-contained operations. Later third purchase seeding was 5,665 / 17,173 /
17,233ms and third charge seeding 8,615 / 9,324 / 7,973ms respectively. Do not add
contained setup timings twice. Full rejection benchmarks: purchase 257, 4,473ms;
amendment 1,025, 5,606ms, separate from successful replay and construction.

The excluded collector delegates original arguments, sessions, resolved results and
original exceptions. It retains at most 256 operations, 160 label buckets per operation
and 2,048 reversible patches; actual profiles retained 91 operations with zero drops.
Schema/collection/session patches were restored after the capacity file. Extra fixture
count reads occurred outside repository transactions; no additional operations inside
financial callbacks. Reports omit raw records, query values, tokens and credentials.
Process CPU/heap deltas are retained, not host-load, GC-pause or scheduling diagnoses.

Observer bookkeeping totaled 33,089.23ms isolated and 29,088.25ms in full capacity,
excluding AsyncLocalStorage, wrapper dispatch and promise-continuation overhead.
The JSON hook was high frequency and cannot be treated as a clean low-overhead probe.
The isolated command was 121.07s / 35.54% longer than baseline, but that difference is
not a pure overhead estimate. Fixture containers overlap nested operation records;
nested inclusive spans are not independent costs. No speedup or causal host/OS/MongoDB
claim is justified. Native promise observation adds continuations while preserving
resolved value and original error identities.

Initial targeted lint had three style errors. Type-only imports and a justified
receiver-alias comment corrected them without changing runtime instrumentation logic.
Its launcher overlapped isolated startup by 11.07s; this does not establish competing
CPU work, and target operations had no concurrent lint/typecheck. Baseline ran before
new instrumentation. Initial baseline/delegation launchers saved successful child
results but failed printing Unicode summaries on Windows; UTF-8 printing was corrected
without rerunning either test. The launcher now refuses reused output labels.

### Findings, next review and retained evidence

No original capacity failure reproduced, and the historical root cause remains
unresolved. No production fix was implemented or selected as a demonstrated remedy.
The unused initial CLOSED legacy purchase fold in `portfolio-declared-context.ts`
is a narrow cleanup candidate, but the entire four-call legacy-fold aggregate was
only about 143ms in the isolated target audit; removing one cannot be presented as
resolution of the earlier multi-second overruns. Substantive validated-result reuse
needs an independently reviewed trust design. No index, freeze, timeout, cache or
history change is justified from these measurements. Owner review must precede
further profiling, any production remedy and complete remediation verification.
Third capital, fourth advancement, reconciliation, UI and production screening remain
outside scope. Profiling success explicitly does not close ADR 0032/v15.

Reports: baseline/instrumented/full `.log`, `.json`, `.result.json`; parsed
`*-metrics.json`, `*-profile.json`; `target-comparison.json`, `environment.json` and
`assertion-preservation.json` under `.tools/accounting-profile-20261209/`. Previous
84 artifacts under `.tools/third-accounting-20261209/` are retained unchanged.
Final five-file formatting passed (3.67s), as did Git diff checks, zero credential-pattern
matches, ignored backend environment and preservation checks. All 84 previous artifacts
and production sources were preserved. The final documentation-only result entry is
checked separately; complete reports remain in the ignored profiling directory.
A documentation-only check subsequently detected line-ending drift from the status
writer. Prettier restores canonical line endings without source/test logic changes;
final outcomes are retained in `final-documentation-format-check.result.json` and
`preservation-verified.json`. Earlier failing check reports are preserved.

## GitHub checkpoint delivery - 9 December 2026

The owner explicitly authorized committing and pushing all pending work to dev.
This checkpoint includes the earlier private portfolio milestones through ADR 0032/v15.
Implementation checkpoint `e75dc52ab8109e259b4a038a2e8cd4c9f4c62d00` was committed and successfully pushed to origin/dev.
The remote dev head was independently verified against that exact commit. All 207
reviewed pending project files were included; local credentials, generated files and
ignored verification artifacts were excluded. This follow-up documentation records
the confirmed delivery.
The third charge-accounting closeout remains BLOCKED by the recorded full-suite
capacity failures. No new application tests were run for this Git-only delivery.
Read-only preparation verified dev matched origin/dev, diff whitespace, ignored local
credentials/generated artifacts, preserved approved specifications/strict baselines,
and zero credential-pattern matches across 207 pending source/documentation files.
No capacity workaround, real database operation, email or deployment is included.

## Sequence-3 declared charge accounting - 9 December 2026

**Implementation present; closeout BLOCKED on capacity verification/design review.**
The owner-approved stop condition was reached during the complete Vitest run. No
production optimization, timeout increase, evidence reduction or capacity workaround
was made. Do not mark this milestone complete or proceed to third capital application.
No Atlas, real database preparation, real records/email, commit, push or deployment.

### Implemented scope

ADR 0032 introduces declared-third-sequence-charge-accounting-v1 and explicit
dry-run-first private-portfolio-declared-third-sequence-accounting-v15. Existing
charges-only PATCH and both private current/history accounting GETs gain additive
third-policy responses; requests, pagination and cursor formats are unchanged.
Exact net uses only third executions and actual third fees. Any INCOMPLETE execution
withdraws both fee totals, net and classification. All-FINAL revision zero is read-only.
Reasoned reaffirmations consume one slot under a fresh UUID; same UUID/intent replays
its original response without writes. Declarations remain USER_DECLARED, UNVERIFIED,
UNASSESSED, non-actionable and screeningReady false. No rounding/capital arithmetic.

Retained historical identity supports fees after current reference changes/inactivation;
new executions and supported capital retain ACTIVE approved-reference gates. Both full
predecessors/advancements, third immutable closure and all third audits/events/receipts
are reconstructed in one owned snapshot. Original closure controls stay distinct from
current fee controls. Executions, at-closure snapshots, position/target revisions,
allocation values, accepted triggers, historical assessments and responses are retained.

Live Session/User/Family, owner/family/parent, Origin/CSRF, no-store, input/rate limits,
strong If-Match, six revisions and trade/charge/accounting fences remain. Atomic fee
posting advances only required parent/stock counters and appends evidence. Existing
rollback, concurrent command and durable unknown-commit recovery paths are reused.
Explicit third capital denial does not depend on missing/incomplete accounting;
fourth advancement remains unsupported. No UI, new route, dependency or spec change.

v15 adds only concrete TradeAudit/Event/Receipt variants. Offline comparison matched
all ten original v14 validators and all ten unchanged index sets. Explicit preparation
is dry-run-first, recognizes exact legacy/v14 metadata, is idempotent and refuses drift
without record rewriting. Only disposable fixtures applied it; ordinary requests,
startup and reads perform no DDL. Real activation is separately unapproved.

### Newly executed checks and limitations

| Check                                                | Actual outcome                                                                                                                                                                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Initial contracts/pure wrapper                       | 27 passed across two files                                                                                                                                                                                                                        |
| Corrected focused repository/API/closure regressions | 118 passed across three files; 615.30s command                                                                                                                                                                                                    |
| Complete standalone capacity                         | 57 passed, zero failed/skipped; 243.38s command                                                                                                                                                                                                   |
| Complete verbose/JSON capacity                       | 57 passed, zero failed/skipped; 265.41s command, measurements retained                                                                                                                                                                            |
| Complete TypeScript after type-only lint correction  | Passed; 170.84s; before the later browser-only fixture review                                                                                                                                                                                     |
| Complete ESLint after correction                     | Passed, zero warnings; 37.69s; before the later browser-only fixture review                                                                                                                                                                       |
| Full Vitest attempt                                  | STOPPED for required capacity review. Capacity file: 55 passed, 2 failed. Before termination, 58 passing and 2 failing case lines were observed, including three subsequent cases. No final aggregate/skip count or completed JSON report exists. |
| Production build                                     | NOT RUN in this task; stopped before this gate                                                                                                                                                                                                    |
| Complete compiled Playwright                         | NOT RUN; new scenarios remain unexecuted                                                                                                                                                                                                          |
| Post-browser-review TypeScript/ESLint                | NOT RERUN after required capacity stop                                                                                                                                                                                                            |
| Final formatting/diff/credentials/preservation       | Passed configured whole-repository formatting (38.62s), final diff checks, zero credential-pattern matches across 207 pending files, protected-baseline/source and Git preservation checks; final documentation edits checked separately          |

Historical 8 December 3,291 Vitest/102 Playwright/41 capacity results below remain dated
prior-milestone evidence. They are not newly executed Phase 0032 checks. All new runtime
verification used artificial fixtures and disposable loopback replica sets, mocked mail,
and unchanged 256+1/1,024/4,194,304/input/transaction/commit/case/hook limits.

### Capacity failure evidence

The full-suite capacity file finished all 57 cases before the stop was observed. The
test-only transaction diagnostic delegates unchanged and captured the underlying
budget errors before repository sanitization. No production instrumentation/optimization.

| Failed operation                                                      | Transaction elapsed | Repository boundary |                                           Case elapsed | Public error                  |
| --------------------------------------------------------------------- | ------------------: | ------------------: | -----------------------------------------------------: | ----------------------------- |
| Original sequence-2 sale receipt replay after third closure           |            10,671ms |            10,866ms | 17,630ms (preceding purchase replay passed in 6,740ms) | PORTFOLIO_STORAGE_UNAVAILABLE |
| Third historical accounting audit read at all-three maximum histories |            12,956ms |            13,663ms |                                               13,676ms | PORTFOLIO_STORAGE_UNAVAILABLE |

Both underlying errors were TRANSACTION_BUDGET against the existing ten-second
cooperative limit. Retained state after the capacity file: 771 executions, 3,072 fee
amendments and two predecessor outcomes. The 1,025th reaffirmation rejection, oversized
replay admission, original UUID recovery and other capacity cases passed. Read/replay
failures denied responses; counts showed no duplicate financial records/outcomes.

Two standalone full-capacity runs passed, but the full-regression execution failed.
Initial fixture construction took 119,294ms in the failing run versus 51,223ms in the
timed passing run. This is timing variation evidence, not a proven CPU/OS/root-cause
diagnosis. Complete synthetic acceptance is therefore not established. Preserve all
history and limits; require owner-reviewed profiling/design before production changes.

Setup and individual timings from the passing verbose run are separate from the
failing full-suite measurements. The initial total includes setup-contained commands;
do not add them again. Full safe operation records remain in ignored task artifacts.

| Fixture segment               | Passing run ms | Failing full-suite run ms |
| ----------------------------- | -------------: | ------------------------: |
| databaseAndReferenceStartupMs |          4,075 |                     4,514 |
| planningSetupMs               |            523 |                       631 |
| sequence1PurchaseSeedingMs    |          6,394 |                     7,470 |
| sequence1ChargeSeedingMs      |          9,174 |                    28,783 |
| sequence2PurchaseSeedingMs    |          5,477 |                    13,507 |
| sequence2ChargeSeedingMs      |          7,978 |                    18,052 |
| initialFixtureTotalMs         |         51,223 |                   119,294 |
| sequence3PurchaseSeedingMs    |          5,494 |                     6,657 |
| sequence3ChargeSeedingMs      |          6,375 |                    14,384 |

| Passing-run named operation     | Milliseconds |
| ------------------------------- | -----------: |
| firstPurchaseMs                 |        2,685 |
| purchase256Ms                   |        2,991 |
| firstReceiptMs                  |        2,862 |
| lastReceiptMs                   |        2,909 |
| positionsMs                     |        2,784 |
| tradeReadMs                     |        2,924 |
| auditReadMs                     |        2,799 |
| firstAccountingMs               |        2,967 |
| secondOutcomeReadMs             |        2,714 |
| secondOutcomeReceiptMs          |        2,851 |
| firstAdvanceReceiptMs           |        3,323 |
| secondAdvanceReceiptMs          |        3,302 |
| thirdFullSaleMs                 |        3,158 |
| thirdSaleReceiptMs              |        2,964 |
| thirdFirstReceiptAfterClosureMs |        2,920 |
| thirdLastReceiptAfterClosureMs  |        2,956 |
| firstAdvanceAfterClosureMs      |        3,040 |
| secondAdvanceAfterClosureMs     |        2,595 |
| closedPositionsMs               |        2,863 |
| closedSaleReadMs                |        6,083 |
| closedSaleAuditMs               |        3,517 |
| firstBuyAfterClosureMs          |          212 |
| firstSaleAfterClosureMs         |          209 |
| firstFeeAfterClosureMs          |          128 |
| firstCapitalAfterClosureMs      |          139 |
| secondBuyAfterClosureMs         |        2,437 |
| secondSaleAfterClosureMs        |        2,772 |
| secondFeeAfterClosureMs         |        2,834 |
| secondCapitalAfterClosureMs     |        3,010 |
| thirdFee1024Ms                  |        3,987 |
| thirdFeeReceiptMs               |        3,895 |
| threeAccountingPositionsMs      |        3,256 |
| thirdAccountingMs               |        3,022 |
| thirdAccountingHistoryMs        |        2,985 |
| thirdCurrentFeeTradeMs          |        4,145 |
| thirdClosureAfterFeesMs         |        3,507 |
| thirdFirstAfterFeesMs           |        3,584 |
| thirdLastAfterFeesMs            |        5,134 |
| firstAdvancementAfterFeesMs     |        4,890 |
| secondAdvancementAfterFeesMs    |        3,848 |
| firstFeeAfterThirdFeesMs        |          224 |
| secondFeeAfterThirdFeesMs       |        5,632 |
| firstCapitalAfterThirdFeesMs    |          168 |
| secondCapitalAfterThirdFeesMs   |        5,612 |

Expected rejections measured separately in that passing run:

- enforces the third 256 purchase bound without pruning either predecessor: 2,911ms, HISTORY_CAPACITY_EXCEEDED.
- rejects reaffirmation 1025 without mutations and retains exact full-capacity fee replay: 3,466ms, HISTORY_CAPACITY_EXCEEDED.

### Earlier attempts and test-only corrections

- First focused run: 61 passed/two failed. Corrected an inherited predecessor expected
  amount (12 versus the second predecessor's 31.8) and an orphan-audit fixture colliding
  with the unchanged native revision index. Expanded focused rerun passed 118/118.
- Expanded tools checking found one unknown-value access in a capacity test. Replaced
  it with typed charge-event parsing; later tools check passed (18.66s).
- One capacity attempt was interrupted before a completed result to split grouped
  independent reads/receipts into individual cases under the original 30-second case
  budget. All assertions and data remain. It is not counted as passed.
- A completed default-reporter capacity run passed 57/57 but suppressed measurements.
  Complete verbose/JSON rerun passed 57/57 and retained them; neither overrides the
  later full-suite failure.
- The first final regression sequence passed TypeScript (237.92s) but lint rejected an
  inline import() type in the test-only diagnostics. A type-only import corrected it;
  the restarted final static checks passed. No runtime behavior changed.
- Before first browser execution, review corrected the new fixture's independent
  arithmetic (318 proceeds minus 300 cost) and separated capital denial into another
  scenario so all assertions fit the existing 30/minute and 60-second limits. No
  application/rate-limit change. These new compiled scenarios have NOT run.
- The only modifications after the capacity failure are status/guidance and safe
  closeout checks. No application fix, optimization or renewed capacity attempt.

### Exact files and preservation

Relative to the saved task baseline: 10 new and 23 modified existing project files.
Existing 28 tracked modifications and 169 untracked files are preserved. Generated
next-env type-path changes are restored only after matching the exact expected generator
delta to the saved task baseline. No original financial or approved specification file
is discarded. Final preservation/security evidence is recorded after the checks below.

New:

- `docs/adr/0032-declared-third-sequence-charge-accounting.md`
- `packages/contracts/src/declared-third-sequence-accounting.test.ts`
- `packages/contracts/src/declared-third-sequence-accounting.ts`
- `packages/database/src/portfolio-third-sequence-accounting.ts`
- `packages/strategy-core/src/declared-third-sequence-accounting/index.test.ts`
- `packages/strategy-core/src/declared-third-sequence-accounting/index.ts`
- `tests/e2e/third-sequence-accounting.spec.ts`
- `tests/integration/declared-third-sequence-accounting.test.ts`
- `tests/integration/third-sequence-accounting-api.test.ts`
- `tests/support/declared-third-sequence-accounting-fixtures.ts`

Modified:

- `AGENTS.md`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/modules/portfolio/accounting.ts`
- `docs/project_status.md`
- `packages/contracts/src/declared-accounting-api.test.ts`
- `packages/contracts/src/declared-accounting-api.ts`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-accounting.ts`
- `packages/database/src/portfolio-capital.ts`
- `packages/database/src/portfolio-charge-history.ts`
- `packages/database/src/portfolio-declared-context.ts`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/database/src/portfolio-third-sequence-proof.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/index.ts`
- `tests/integration/declared-successor-capital-capacity.test.ts`
- `tests/integration/declared-third-sequence-closures.test.ts`

### Final read-only closeout evidence

Branch dev and HEAD e9dcc030e8f18d397416dbae989386e88214fcd2 are unchanged; staging
remains empty. Before: 28 modified tracked files and 169 untracked files. After:
28 modified tracked files and 179 untracked files. Relative to the task baseline,
560 of 583 existing files remain byte-identical; the other 23 are the approved task
modifications, with ten new files. No baseline files were deleted. All four approved
specifications and the nine checked strict/arithmetic baselines are unchanged.
All 492 final TypeScript source fingerprints match the final test-fixture review
snapshot. The browser-only fixture correction is explicitly unexecuted above; these
hash checks are preservation evidence, not a substitute for unrun checks.

Credential-pattern scan covered 207 pending files with zero matches. Backend .env
is ignored and untracked; no credentials or connection values were read or printed.
The inspected Next-generated path-only change was restored to the exact task-baseline
bytes. Only this task's verification processes were stopped; no unrelated process
was targeted. After process checks and resolved-path/reparse validation, the owned
DarvasThirdAccounting-20261209 temporary directory was removed. Ignored safe logs,
baseline archive and both capacity timing reports remain for design review.
No real preparation, Atlas access, emails, commit, push or deployment.

### Required next decision

Approve a separate capacity investigation/design review before further implementation
or renewed complete verification. Review full-history read/replay work and runtime
variation while retaining evidence, isolation, exact responses and existing budgets.
No optimization, pruning, cache expansion or timeout increase is approved or performed.
Only after verified closeout should third-capital discovery resume. Third capital,
fourth advancement, reconciliation, UI, real storage and production screening stay deferred.

## Sequence-3 declared full-sale closure - 8 December 2026

Owner-approved implementation is complete under ADR 0031:
declared-third-sequence-closure-v1 and explicit dry-run-first
private-portfolio-declared-third-sequence-closure-v14. All required complete
verification gates passed; this milestone is closed locally. It is not a
production-readiness or real-storage-activation claim.
No real preparation, Atlas access, real records/email, commit, push or deployment.

### Implemented behavior and boundaries

The existing POST /api/v1/trades/sells request and headers are unchanged. A matched
additive 201 response and existing private trade/audit/position reads now support
third full closure. A separate pure wrapper uses the unchanged exact full-sale
validator: entire open quantity, at/above the unrounded current rational 6% target,
fresh compatible units, exact identity/revisions and strictly ordered timestamps.
Declarations remain USER_DECLARED / UNVERIFIED / UNASSESSED, screeningReady false
and actionable false. No broker/target-touch/calendar evidence is manufactured.

One owned snapshot validates complete first/second histories and advancements,
third origin/purchases, OPEN/CLOSED projection, sale, creation audit, closure event
and receipt. Missing, duplicate, orphaned or contradictory closure evidence fails
closed. Current ACTIVE approved identity matching the retained fingerprint gates new
executions; authorized original receipts preserve historical identity and responses.
Parent/stock/position CAS and existing unique execution/command/closure indexes
protect concurrent commands. Unknown commits use authorized durable recovery.

Closure retains purchase notional/average/target, origin, target revision, allocation
targets, sequence 3/current pointer and accepted trigger. It advances position and
stock controls/parent mutation once. No third capital outcome is created. Initial
charge-completeness metadata reports CLOSED_AWAITING_CHARGES or READY_TO_FINALIZE,
capitalApplied false and netGainAvailability NOT_CALCULATED, including all-FINAL
charges. Third charge amendments, dedicated net accounting, capital, advancement
to 4, reconciliation, UI and production screening remain unsupported.

v14 adds concrete closed/sale/creation-audit/event/receipt variants and the unique
private_third_sequence_full_sale index. All legacy variants/indexes remain. An
offline comparison matched all ten original pre-task v13 validators exactly.
Explicit preparation recognizes v13, defaults to dry-run, is idempotent and rejects
unrecognized drift without record rewriting. No request/startup/read DDL is added.

### Exact verification results

All verification uses explicitly artificial fixtures and owned disposable loopback
replica sets. Application assertions, capacity, input/history/BSON, transaction,
commit, case and hook limits were not weakened or increased.

| Check                                     | Actual result                                                                                                                                                                                                                                                                                                              |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full workspace TypeScript                 | Passed; 139.41s                                                                                                                                                                                                                                                                                                            |
| Final tools/test TypeScript               | Passed; 27.44s                                                                                                                                                                                                                                                                                                             |
| Full ESLint                               | Passed, zero warnings; 30.42s                                                                                                                                                                                                                                                                                              |
| New contracts and pure closure wrapper    | 27 passed across two files                                                                                                                                                                                                                                                                                                 |
| Complete standalone maximum-capacity file | 41 passed, zero failed/skipped; 324.05s command                                                                                                                                                                                                                                                                            |
| Full Vitest final rerun                   | 3,291 passed across 164 files; zero failed/skipped/todo; 2267.41s command                                                                                                                                                                                                                                                  |
| Production build                          | Passed; 130.64s                                                                                                                                                                                                                                                                                                            |
| Complete compiled Playwright              | 102 passed, 51 desktop + 51 mobile; zero failed/skipped/flaky, retries disabled; 961.97s command, 890.36s browser duration                                                                                                                                                                                                 |
| Formatting/diff/credentials/preservation  | Passed: configured whole-repository formatting 16.02s; dedicated ADR check 0.31s; zero diff whitespace errors/credential-pattern matches across 197 pending files; 483 frozen TypeScript fingerprints unchanged; all four specifications and strict boundaries unchanged; final documentation-only edit checked separately |

The final complete Vitest run includes all 41 capacity cases, 46 new closure
repository cases, 12 new HTTP cases and existing strategy/authentication/invitation/
market/private-portfolio regressions. Browser verification includes the new third
closure and original receipt replay on both projects, existing theme/keyboard/
responsive checks, private-owner denial and logout.

### Maximum-capacity measurements

The complete standalone run retained 256 buys + one sale per closed position,
1,024 amendments on each predecessor, independent 4,194,304-code-unit limits,
771 executions and two predecessor outcomes. No pruning, history truncation,
cross-request proof cache, deadline increase or production optimization was used.
These are observed local synthetic timings, not production latency guarantees.

Fixture setup is reported separately from real repository operations. The inclusive
initial fixture total contains setup-contained operations; do not add them again.

| Fixture construction          | Milliseconds |
| ----------------------------- | -----------: |
| databaseAndReferenceStartupMs |        6,353 |
| planningSetupMs               |          726 |
| sequence1PurchaseSeedingMs    |       11,762 |
| sequence1ChargeSeedingMs      |       15,485 |
| sequence2PurchaseSeedingMs    |       10,695 |
| sequence2ChargeSeedingMs      |       13,044 |
| initialFixtureTotalMs         |       89,837 |
| sequence3PurchaseSeedingMs    |        9,484 |

| Named operation timer           | Milliseconds |
| ------------------------------- | -----------: |
| firstPurchaseMs                 |        4,393 |
| purchase256Ms                   |        4,655 |
| firstReceiptMs                  |        6,219 |
| lastReceiptMs                   |        5,167 |
| positionsMs                     |        4,331 |
| tradeReadMs                     |        4,646 |
| auditReadMs                     |        4,438 |
| firstAccountingMs               |        4,341 |
| secondOutcomeReadMs             |        4,635 |
| secondOutcomeReceiptMs          |        4,374 |
| firstAdvanceReceiptMs           |        4,323 |
| secondAdvanceReceiptMs          |        4,324 |
| thirdFullSaleMs                 |        4,625 |
| thirdSaleReceiptMs              |        4,516 |
| thirdFirstReceiptAfterClosureMs |        4,429 |
| thirdLastReceiptAfterClosureMs  |        4,775 |
| firstAdvanceAfterClosureMs      |        4,941 |
| secondAdvanceAfterClosureMs     |        4,528 |
| closedPositionsMs               |        4,627 |
| closedSaleReadMs                |        4,654 |
| closedSaleAuditMs               |        4,439 |
| firstBuyAfterClosureMs          |          264 |
| firstSaleAfterClosureMs         |          261 |
| firstFeeAfterClosureMs          |          258 |
| firstCapitalAfterClosureMs      |          296 |
| secondBuyAfterClosureMs         |        4,444 |
| secondSaleAfterClosureMs        |        4,438 |
| secondFeeAfterClosureMs         |        4,932 |
| secondCapitalAfterClosureMs     |        4,440 |

The 257th-third-purchase rejection is separate: 4,355ms
outer timer, 4,354ms repository boundary,
HISTORY_CAPACITY_EXCEEDED. It ran before closure without extra execution/outcome.
Every repository call, setup segment and expected denial is retained separately in
the local ignored timing artifact. The full-suite capacity reruns also passed;
their timings are distinct and are not merged with this standalone run.

### Earlier failed attempts, retained transparently

- Initial TypeScript attempts found test-only typing errors, subsequently corrected.
  Initial lint found one type-only import issue in the fixture, corrected without
  changing behavior. The complete successful results above are later checks.
- First combined new repository/API run: 47 passed, four failed. New negative HTTP
  tests omitted the existing CSRF cookie and therefore stopped at 403 before the
  intended validation. Corrected the test client, preserved expected assertions and
  application guards; the complete HTTP rerun passed 12/12.
- First complete Vitest run: 3,290 assertions passed, zero assertion failures/skips;
  163 files passed and one suite failed to load out of 164. Windows EBUSY prevented
  opening dom-accessibility-api's is-inaccessible.mjs in node_modules (4,917.48s
  command). This was a failed gate. The file became readable and the unchanged
  theme suite passed 1/1 (42.34s), followed by the complete successful rerun above.
  No dependency/application/test-budget change was used to work around the lock.
- The earlier 7 December results below remain dated prior-milestone evidence.

### Exact file list and preservation

Relative to this task's saved baseline: 10 new files and 25 modified
existing files (35 total). All unrelated existing work is preserved.

New:

- `docs/adr/0031-declared-third-sequence-closure.md`
- `packages/contracts/src/declared-third-sequence-closures.test.ts`
- `packages/contracts/src/declared-third-sequence-closures.ts`
- `packages/contracts/tests/declared-third-sequence-closure-fixtures.ts`
- `packages/database/src/portfolio-third-sequence-closures.ts`
- `packages/strategy-core/src/declared-third-sequence-closures/index.test.ts`
- `packages/strategy-core/src/declared-third-sequence-closures/index.ts`
- `tests/e2e/third-sequence-closures.spec.ts`
- `tests/integration/declared-third-sequence-closures.test.ts`
- `tests/integration/third-sequence-closure-api.test.ts`

Modified:

- `AGENTS.md`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/modules/portfolio/purchases.ts`
- `docs/project_status.md`
- `packages/contracts/src/declared-accounting-api.ts`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/contracts/src/trade-api.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-closures.ts`
- `packages/database/src/portfolio-declared-context.ts`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-sequences.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/database/src/portfolio-successor-proof.ts`
- `packages/database/src/portfolio-third-sequence-proof.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/index.ts`
- `tests/integration/declared-successor-capital-capacity.test.ts`
- `tests/integration/declared-third-sequence-purchases.test.ts`
- `tests/integration/third-sequence-purchase-api.test.ts`
- `tests/support/declared-third-sequence-fixtures.ts`

One additional existing implementation file beyond discovery's primary list,
packages/database/src/portfolio-sequences.ts, was explained before editing:
first-sequence historical reads traverse that control validator to sequence 3.
Its closed-phase admission still requires full successor and third proof. No
scope expansion, new endpoint or financial policy was introduced. Existing route
code already uses the shared request/response schemas and needed no rewrite.

The four approved specifications, strict verified-sale/arithmetic boundaries,
dependencies, public/private page visuals and unrelated source remain unchanged.
Generated Next type-reference output is restored to task-baseline bytes at closeout.
Git remains on dev at the original HEAD, with no staged changes. Backend .env
remains ignored and untracked; credentials and original provider files are excluded.

Only the verified task-owned disposable directory was removed after all test processes finished. No unrelated process or user file was stopped or removed. Ignored local verification artifacts retain the detailed results.

### Remaining limitations and next milestone

No real v14 preparation or production database verification has occurred. Real
deployment, independently approved NSE provenance/calendar/EOD evidence, production
screening and broker verification remain outside this milestone. Declared accounting
does not certify actual brokerage execution or market-data readiness.

Recommended next step: separately approved read-only discovery for sequence-3 charge
finalization and versioned net accounting. Do not enable third fees, capital,
advancement to 4, reconciliation or portfolio UI as part of this closeout.

## Sequence-3 verification-first closeout - 7 December 2026

The owner authorized test/reporting changes and complete verification only.
Production source, contracts, configuration, storage policies, history limits and
transaction/test deadlines are byte-for-byte unchanged from the start of this task.
All required complete verification gates passed. The declared third-purchase and
private-read milestone is closed locally; this is not a production-readiness claim.

The capacity test now retains both original advancement UUIDs, requests and results.
Separate cases replay both responses exactly after the third position reaches 256
purchases, and assert that no extra event, receipt or outcome records are created.
The stateful file runs in full; third-history filling uses the existing scoped hook
budget. Both closed predecessors retain 256 buys plus one sale and 1,024 amendments
each, with independent 4,194,304-code-unit replay bounds. The final fixture retains
770 executions, two outcomes and all three complete histories without pruning.

### Complete verification results

All results below were actually run on 7 December 2026 (Asia/Kolkata), using
synthetic fixtures and owned disposable loopback MongoDB replica sets. No Atlas,
real email, real storage preparation, commit, push or deployment was performed.

| Gate                               | Actual result                                                                                                                                                                                                                                     |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                         | Passed, exit 0; 122.41s                                                                                                                                                                                                                           |
| ESLint                             | Passed, zero warnings, exit 0; 93.19s                                                                                                                                                                                                             |
| Complete unprofiled capacity suite | 33 passed, zero failed/skipped; 171.33s command                                                                                                                                                                                                   |
| Full Vitest                        | 3,198 passed across 160 files; zero failed/skipped/todo; 2,234.30s command, 2,176.82s Vitest duration                                                                                                                                             |
| Capacity inside full Vitest        | All 33 passed together with the complete suite                                                                                                                                                                                                    |
| Production build                   | Passed, exit 0; 59.48s                                                                                                                                                                                                                            |
| Complete compiled Playwright       | 100 passed (50 desktop, 50 mobile); zero failed/skipped/flaky, retries disabled; 546.14s command, 513.02s browser run                                                                                                                             |
| Formatting                         | Whole-repository check passed, exit 0, 15.02s; explicitly edited ADR check passed, exit 0, 0.25s; final status-only update checked separately                                                                                                     |
| Diff, credentials and preservation | Passed; zero diff whitespace errors or credential-pattern matches across 187 pending files; 568 of 573 baseline files unchanged, exactly five test/docs paths updated; all 475 TypeScript source fingerprints unchanged since full Vitest started |

The browser run includes the new full third-purchase workflow on both projects,
owner-private historical reads and exact original receipts. Existing authentication,
invitations, role/ownership isolation, import workflows, themes, keyboard and responsive
checks remain covered. This task adds no UI or production financial behavior.

### Separately measured capacity evidence

These measurements come from the complete unprofiled 33-case run, without a debugger.
They are observed local synthetic timings, not production latency guarantees. Native
fixture filling is separate from real repository commands. The initial setup total
includes setup-contained operations below: do not add them again to that total.

| Fixture construction                                        | Milliseconds |
| ----------------------------------------------------------- | -----------: |
| Disposable database and synthetic reference startup         |        4,048 |
| Portfolio and allocation planning                           |          550 |
| Native first purchase-history filling                       |        7,255 |
| Native first charge-history filling                         |        9,112 |
| Native second purchase-history filling                      |        6,025 |
| Native second charge-history filling                        |        7,643 |
| Initial fixture total (inclusive)                           |       51,870 |
| Native third purchase-history filling (255 additional buys) |        5,171 |

<details>
<summary>Every measured repository call, separate from fixture construction</summary>

Repeated method names below are distinct calls identified by their case. Expected
business denials are successful test assertions, not failed tests. Milliseconds are
measured at the repository boundary; named outer timers can include about 1ms extra.

| Phase        | Case                                                                                                   | Repository method    | Milliseconds | Outcome                   |
| ------------ | ------------------------------------------------------------------------------------------------------ | -------------------- | -----------: | ------------------------- |
| SETUP        | initial fixture setup                                                                                  | createPortfolio      |          228 | FULFILLED                 |
| SETUP        | initial fixture setup                                                                                  | initializeAllocation |          320 | FULFILLED                 |
| SETUP        | initial fixture setup                                                                                  | recordPurchase       |          476 | FULFILLED                 |
| SETUP        | initial fixture setup                                                                                  | recordSale           |          676 | FULFILLED                 |
| SETUP        | initial fixture setup                                                                                  | amendCharges         |        1,762 | FULFILLED                 |
| SETUP        | initial fixture setup                                                                                  | applyCapitalOutcome  |        1,540 | FULFILLED                 |
| SETUP        | initial fixture setup                                                                                  | advanceSequence      |        2,019 | FULFILLED                 |
| SETUP        | initial fixture setup                                                                                  | recordPurchase       |        1,250 | FULFILLED                 |
| SETUP        | initial fixture setup                                                                                  | recordPurchase       |        2,217 | FULFILLED                 |
| SETUP        | initial fixture setup                                                                                  | recordSale           |        1,740 | FULFILLED                 |
| SETUP        | initial fixture setup                                                                                  | amendCharges         |        2,771 | FULFILLED                 |
| SETUP        | initial fixture setup                                                                                  | applyCapitalOutcome  |        2,777 | FULFILLED                 |
| VERIFICATION | reads both maximum-history closed positions in one owned snapshot                                      | positions            |        2,561 | FULFILLED                 |
| VERIFICATION | replays the original first successor purchase after maximum closure                                    | recordPurchase       |        2,300 | FULFILLED                 |
| VERIFICATION | replays the original last successor purchase after maximum closure                                     | recordPurchase       |        2,533 | FULFILLED                 |
| VERIFICATION | replays the original maximum successor sale exactly                                                    | recordSale           |        2,191 | FULFILLED                 |
| VERIFICATION | retains predecessor applied accounting without mixing successor proceeds                               | accounting           |        2,504 | FULFILLED                 |
| VERIFICATION | rejects a second successor sale without creating an execution or outcome                               | recordSale           |          123 | POSITION_CLOSED           |
| VERIFICATION | retains both 257 execution and 1024 amendment histories independently                                  | accounting           |        2,544 | FULFILLED                 |
| VERIFICATION | retains both 257 execution and 1024 amendment histories independently                                  | accounting           |        2,233 | FULFILLED                 |
| VERIFICATION | replays the exact 1024th successor charge receipt under maximum predecessor and successor histories    | amendCharges         |        2,613 | FULFILLED                 |
| VERIFICATION | freezes successor fees after maximum capital application without pruning history                       | amendCharges         |        2,910 | RECONCILIATION_REQUIRED   |
| VERIFICATION | retains the first and final successor accounting assessments at maximum capacity                       | accountingAudit      |        2,785 | FULFILLED                 |
| VERIFICATION | replays the original successor 201 result with both full histories and rejects fresh-key reapplication | applyCapitalOutcome  |        2,806 | FULFILLED                 |
| VERIFICATION | replays the original successor 201 result with both full histories and rejects fresh-key reapplication | applyCapitalOutcome  |        2,778 | SEQUENCE_ALREADY_APPLIED  |
| VERIFICATION | retains original capital/charge bindings and current applied reads at maximum history                  | capitalOutcome       |        2,817 | FULFILLED                 |
| VERIFICATION | retains original capital/charge bindings and current applied reads at maximum history                  | accountingAudit      |        2,768 | FULFILLED                 |
| VERIFICATION | advances sequence 2 with both complete maximum histories under unchanged transaction limits            | advanceSequence      |        2,541 | FULFILLED                 |
| VERIFICATION | replays the exact maximum successor advancement receipt and rejects fresh-key repetition               | advanceSequence      |        2,668 | FULFILLED                 |
| VERIFICATION | replays the exact maximum successor advancement receipt and rejects fresh-key repetition               | advanceSequence      |        2,430 | SEQUENCE_ALREADY_ADVANCED |
| VERIFICATION | keeps both maximum closed histories readable after the second pointer clearing                         | positions            |        2,767 | FULFILLED                 |
| VERIFICATION | keeps the maximum successor applied outcome readable after advancement                                 | capitalOutcome       |        2,995 | FULFILLED                 |
| VERIFICATION | keeps the maximum successor capital receipt exact after advancement                                    | applyCapitalOutcome  |        2,916 | FULFILLED                 |
| VERIFICATION | keeps the maximum original successor purchase receipt exact after advancement                          | recordPurchase       |        2,769 | FULFILLED                 |
| VERIFICATION | keeps maximum fee histories frozen and rejects stale successor purchase input                          | amendCharges         |        2,794 | RECONCILIATION_REQUIRED   |
| VERIFICATION | keeps maximum fee histories frozen and rejects stale successor purchase input                          | recordPurchase       |        2,772 | VERSION_CONFLICT          |
| VERIFICATION | opens third sequence after both maximum predecessor histories under existing transaction limits        | recordPurchase       |        2,633 | FULFILLED                 |
| VERIFICATION | posts the 256th third purchase with all three histories retained and no budget increase                | recordPurchase       |        3,912 | FULFILLED                 |
| VERIFICATION | replays the first third receipt at full three-sequence capacity                                        | recordPurchase       |        3,272 | FULFILLED                 |
| VERIFICATION | replays the last third receipt at full three-sequence capacity                                         | recordPurchase       |        3,165 | FULFILLED                 |
| VERIFICATION | lists all three maximum-history positions in one owned snapshot                                        | positions            |        3,027 | FULFILLED                 |
| VERIFICATION | reads third trade and complete creation audit at full three-history capacity                           | trade                |        3,024 | FULFILLED                 |
| VERIFICATION | reads third trade and complete creation audit at full three-history capacity                           | tradeAudit           |        2,909 | FULFILLED                 |
| VERIFICATION | retains the maximum predecessor applied read after third purchases                                     | accounting           |        3,152 | FULFILLED                 |
| VERIFICATION | retains maximum successor applied accounting and original outcome receipt after third purchases        | capitalOutcome       |        2,964 | FULFILLED                 |
| VERIFICATION | retains maximum successor applied accounting and original outcome receipt after third purchases        | applyCapitalOutcome  |        2,892 | FULFILLED                 |
| VERIFICATION | replays the original sequence-1 advancement receipt exactly after all third purchases                  | advanceSequence      |        2,671 | FULFILLED                 |
| VERIFICATION | replays the original sequence-2 advancement receipt exactly after all third purchases                  | advanceSequence      |        2,293 | FULFILLED                 |

</details>

The **257th third-purchase rejection is separate**: repository call 3,302ms,
outer assertion timer 3,303ms, expected HISTORY_CAPACITY_EXCEEDED, with all 770
executions and both 1,024-amendment predecessor histories preserved. At full
capacity, the 256th purchase outer timer was 3,913ms; exact first/second advancement
replays were 2,672ms / 2,293ms. First/last third-purchase replay outer timers were
3,273ms / 3,165ms. The complete full-suite capacity run also passed; its timings
are retained separately and are not merged with this run.

### Earlier failure and diagnostic limitations

The first updated capacity attempt failed during empty-portfolio creation, before
any trading history: createPortfolio took 13,697ms and returned sanitized
PORTFOLIO_STORAGE_UNAVAILABLE. Database/reference startup was 29,644ms; command
57.09s, one failed setup, all 33 cases skipped. Host CPU measured 94% in a subsequent
sample; this is contextual evidence, not a proven cause.

A disposable observational debugger rerun passed all 33 cases (334.22s) under
unchanged limits. It captured expected classified business denials and did not
reproduce an infrastructure failure. Some pause observations were unclassified;
they are not relabeled as infrastructure errors. The original production wrapper
masked the creation exception, and that exited process's underlying cause cannot
be recovered. No production change or optimization was made. If failure recurs,
capture the underlying classified exception and operation timing before proposing
a separately reviewed optimization; never raise budgets or prune history.

### Changes and remaining boundaries

Exactly five existing task-baseline paths are updated in this verification closeout:

- tests/integration/declared-successor-capital-capacity.test.ts
- docs/project_status.md
- AGENTS.md
- packages/database/README.md
- docs/adr/0030-declared-third-sequence-purchases.md

The ADR's verification wording is the only additional documentation deviation from
the four-file plan; it removes a stale blocked status without changing policy.
The prior uncommitted implementation is preserved. Existing generated Next.js
type-reference changes from builds are restored to the task-baseline bytes.
Branch remains dev, HEAD unchanged, staged state remains empty.
Backend .env remains ignored and untracked. No application source, dependency or
limit changes were needed for this closeout. Local verification artifacts retain
the separate successful runs and earlier failed setup without secret values.
Only the verified task-owned disposable directory was removed after all test
processes finished; unrelated processes and user files were left untouched.

Third-sequence sales, charge amendments, dedicated accounting, capital application,
advancement to 4, reconciliation, portfolio UI and production screening remain
outside approval. No real v13 storage preparation is authorized. This verifies
declared purchase recording and private reads, not broker executions or real NSE
screening readiness. Historical failures below remain explicitly dated evidence.

## Sequence-3 purchase capacity gate - 6 December 2026

Historical checkpoint, superseded by the complete 7 December closeout above.

The owner approved third purchases only, including the chronology and retained-unit
scope defaults, under [ADR 0030](adr/0030-declared-third-sequence-purchases.md).
As of that historical 6 December checkpoint, implementation was **not complete or release-ready**. Further implementation stopped
at the explicit capacity/design-review gate; no limits, transaction budgets or
history-retention rules were raised or weakened.

The work in progress adds a separate literal-3 purchase wrapper, server-derived
compact origin binding both retained predecessors and second advancement, additive
201/private read DTOs and explicit dry-run-first v13 metadata/index preparation.
The existing buys request, strict reducers, carried targets and accepted triggers
are unchanged. Fresh compatible units and current approved frozen identity checks
remain required for new executions. First execution is strictly after the second
sale and may precede bookkeeping advancement, while recording must follow it.
Declarations remain USER_DECLARED/UNVERIFIED/UNASSESSED and non-actionable.

Actual diagnostic verification on 6 December 2026 (Asia/Kolkata):

- Shared package build: passed after correcting a missing reader argument in the
  new proof wiring (initial compile failed; corrected build exit 0, 111.89s).
- First focused Vitest run: **83 passed, 1 failed across 4 files**, command 583.76s.
  The new API test expected a different denial code for an unsupported third sale;
  application correctly returned RECORD_POLICY_UNSUPPORTED. The assertion was
  corrected; additional test cases and that correction have not received a complete
  integration rerun. Do not treat this run as a passing milestone suite.
- Maximum-history suite: **29 passed, 3 failed, zero skipped across 32 cases**,
  command 480.78s. Full third opening, the 256th third purchase, first/last receipts,
  three-position reads, trade/audit reads and retained accounting/outcome/advancement
  reads passed. Maximum successor sale-receipt replay and an applied-accounting read
  returned PORTFOLIO_STORAGE_UNAVAILABLE. The third 257th-purchase rejection case
  exceeded the existing 30-second test deadline.
- Unchanged confirmation run: **one failed suite during setup, 32 skipped**, command
  248.38s. Maximum predecessor charge finalization returned
  PORTFOLIO_STORAGE_UNAVAILABLE before the cases could run. No application code or
  financial limit changed between capacity runs. This is not an all-green capacity
  result; profiling is required to separate reconstruction cost from host variability.
- Full Vitest, production build and complete compiled Playwright have **not** run
  after these changes. Earlier 3,094/98 totals below are prior-milestone evidence,
  not current results. Static check results are recorded separately below.

Final limited verification after stopping financial implementation for review:

| Check                                                         | Actual result on 6 December 2026 (Asia/Kolkata)                                                                                                       |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full TypeScript                                               | Passed, exit 0, 222.28s                                                                                                                               |
| Full ESLint                                                   | Passed, zero warnings, exit 0, 39.69s                                                                                                                 |
| Targeted contracts/pure engine/exports                        | 58 passed across 5 files, zero failed/skipped, command 21.56s                                                                                         |
| Corrected unsupported-operation API case                      | 1 passed, 15 not selected by the name filter, zero failed, command 79.00s                                                                             |
| Formatting                                                    | Passed; whole-repository check exit 0, 23.89s; dedicated ADR check exit 0, 0.45s; final status-only edit checked separately                           |
| Diff and preservation                                         | Passed; 38 task paths (12 new, 26 existing), other 535 baseline files and 51 other strategy paths unchanged; specs/branch/HEAD/staged state unchanged |
| Credential/whitespace review                                  | Zero added-line credential matches or whitespace issues; backend .env ignored; no focused/skipped test directives in changed source                   |
| Full Vitest / production build / complete compiled Playwright | Not run after capacity gate failed; full current release verification remains pending                                                                 |

Static verification found and corrected only new test issues: the accounting-policy
assertion referenced a charge view, an overloaded findOne ReturnType erased the
fixture document identity, and one import was unused. The final TypeScript/lint rows
refer to complete successful reruns. No financial implementation, limits or history
rules changed after the capacity failures. The single corrected API case verifies
continued rejection of third sales, capital and later advancement; it is not a full
integration rerun. New additional repository cases and the compiled third-purchase
browser test still need the planned full rerun after design review.

Observed first-run test durations (not individual database statement timings):

| Complete synthetic case                             | Duration                               |
| --------------------------------------------------- | -------------------------------------- |
| First third purchase after two maximum predecessors | 8.688s                                 |
| Seed 255 third buys and post the 256th              | 29.912s, includes fixture construction |
| First / last third receipt replay                   | 6.797s / 8.124s                        |
| Three-position list                                 | 6.118s                                 |
| Third trade plus creation-audit reads               | 14.960s combined                       |
| First applied-accounting read after third buys      | 5.104s                                 |
| Second outcome read plus original receipt           | 10.639s combined                       |
| Second advancement receipt                          | 7.775s                                 |

Both predecessors retained 256 buys plus one sale, 1,024 charge amendments and their
independent 4,194,304-code-unit limits; third reached 256 buys. There were 770 total
executions and two capital outcomes. No pruning or artificial history reduction was
used. Individual operation benchmark values were not emitted by the first run's
failing last case; the diagnostic now prints available timings in teardown, but the
confirmation setup failed before third benchmarks. Do not present the table as
complete per-operation capacity certification.

Recommended next step requiring owner design review: profile complete-history proof
reconstruction, canonical hashing, receipt validation and snapshot reuse under the
unchanged budgets. Determine whether safe bounded same-snapshot reuse can remove
redundant work while preserving every evidence and live-control check. Do not raise
budgets, prune history, persist unverified checkpoints or activate v13 on real data
without separately reviewed decisions. Then rerun the entire capacity and regression
gates. Third sales, fee changes, dedicated accounting, capital, sequence 4, UI and
production screening remain excluded.

Exactly 38 planned files are changed relative to this task's baseline; the four
approved specifications and all other baseline files are preserved. Full paths changed in this task:

- `AGENTS.md`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/modules/portfolio/purchases.ts`
- `docs/adr/0030-declared-third-sequence-purchases.md`
- `docs/project_status.md`
- `packages/contracts/src/declared-accounting-api.test.ts`
- `packages/contracts/src/declared-accounting-api.ts`
- `packages/contracts/src/declared-third-sequence-purchases.test.ts`
- `packages/contracts/src/declared-third-sequence-purchases.ts`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/contracts/src/trade-api.test.ts`
- `packages/contracts/src/trade-api.ts`
- `packages/contracts/tests/declared-third-sequence-fixtures.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-declared-context.ts`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-purchases.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-repository.ts`
- `packages/database/src/portfolio-sequences.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/database/src/portfolio-successor-proof.ts`
- `packages/database/src/portfolio-third-sequence-proof.ts`
- `packages/database/src/portfolio-third-sequence-purchases.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/declared-third-sequence-purchases/index.test.ts`
- `packages/strategy-core/src/declared-third-sequence-purchases/index.ts`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/index.ts`
- `tests/e2e/successor-sequences.spec.ts`
- `tests/e2e/third-sequence-purchases.spec.ts`
- `tests/integration/declared-successor-capital-capacity.test.ts`
- `tests/integration/declared-successor-sequences.test.ts`
- `tests/integration/declared-third-sequence-purchases.test.ts`
- `tests/integration/third-sequence-purchase-api.test.ts`
- `tests/support/declared-third-sequence-fixtures.ts`
  Existing uncommitted work is preserved.
  No Atlas connection, real storage preparation, actual email, commit, push or deploy.
  The final status-only edit records existing check results; application checks were not
  rerun after that documentation-only update. Task-owned disposable temporary files
  were cleaned up after checks; ignored verification logs remain available locally.

## Sequence-2-to-3 advancement - 6 December 2026

Completed the owner-approved advancement-only milestone under
[ADR 0029](adr/0029-declared-successor-sequence-advancement.md). The existing owner-private
advance-sequence POST accepts an explicit expectedSequenceNo 2 branch under the separate
declared-successor-sequence-advancement-v1 policy. Legacy literal-1 behavior and original
200/201 receipts remain unchanged.

- Reconstruct complete bounded initialization, sequence-1 executions/charges/outcome,
  first advancement, successor origin/executions/closure/charges/applied outcome and
  present controls in one live owner/family snapshot. Zero-growth outcomes qualify
  only after their explicit capital application. New commands require current ACTIVE,
  server-approved identity matching the retained fingerprint; unchanged frozen
  snapshots remain usable, while changes require review.
- Set sequence 3/NEXT_SEQUENCE_AVAILABLE and clear currentPositionId atomically.
  Increment stock stream/financial/allocation and parent technical fences once.
  Preserve initial/current allocation targets, accepted trigger, closed sequence-2
  position/target/accounting revisions, original executions, assessments and receipts.
  No new position, trade, capital event, rounding or financial calculation occurs.
- Preserve six revision fences, UUID intent retention, exact 200 replay, live session
  authorization, CSRF/Origin, no-store, owner isolation including Admins, rollback,
  concurrent-command protection and durable unknown-commit recovery.
- Explicit dry-run-first private-portfolio-declared-successor-sequences-v12 preparation
  recognizes exact v11 metadata and adds Event/Receipt variants only. No new collection
  or index, financial rewrite or startup/HTTP DDL. Development/Atlas storage was not
  prepared or accessed during this task.
- Full maximum histories passed together: each sequence retains 256 purchases plus
  one sale and 1,024 charge amendments, independently within 4,194,304 replay code
  units and unchanged input/BSON/transaction/commit limits. The synthetic transition
  retains 112,734 paise, closed position revision 257, target revision 256 and
  accounting revision 1,024; both positions remain CLOSED with 514 executions and
  two capital outcomes.

Actual final application verification on 6 December 2026 (Asia/Kolkata):

| Check                                  | Final result                                                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------- |
| Complete TypeScript                    | Passed; exit 0, 171.53s                                                               |
| ESLint                                 | Passed; zero warnings; exit 0, 41.86s                                                 |
| Maximum two-sequence capacity suite    | 22 passed, zero failed/skipped; 156.75s                                               |
| Full Vitest                            | 3,094 passed across 156 files; zero failed/skipped; command 3446.78s                  |
| Production build                       | Passed; exit 0, 63.48s                                                                |
| Complete compiled Playwright           | 98 passed; zero failed/skipped/flaky, workers 1, retries 0; command 1055.98s          |
| Formatting, diff and credential review | Passed; whole-repo and explicit ADR formatting, diff/whitespace and credential checks |

The complete browser run includes the new full legacy-to-successor-to-sequence-3
workflow in desktop and mobile Chromium, original receipt replay, historical private
reads, denied sequence-3 purchases, frozen fees, foreign-Admin denial and logout.
Existing responsive, keyboard, theme, authentication, invitation, import and financial
regressions ran together. All prices, accounts, files and email transports were
synthetic/disposable; no real email or external financial data was used.

Verification found and fixed a frozen-fixture mutation in a new unit test, an assertion
against allocation fields absent from the unchanged public DTO, and redundant complete
history reconstruction/canonical hashing that exceeded the existing transaction budget
at maximum capacity. Read batches now reuse at most four complete immutable proofs
within the same owner/session, with live controls checked separately. Exact deep-equality
positive matches retain canonical SHA-256 comparison as fallback; persisted hashes,
accepted equivalences, reducers and evidence gates are unchanged. A new test performing
four maximum reads was split into individual cases instead of increasing its timeout.
Earlier failing/filtered diagnostic runs are not counted as final suite results.

Scope deviation: packages/database/src/portfolio-charge-history.ts was additionally
changed for the reproduced capacity defect, explained before editing. The planned API
serializer needed no change because it already consumes the shared response union.
The existing successor-capital browser test was an additional test-only timing fix:
its complete mobile workflow and the new advancement workflow receive a 60-second
case budget after late 30-second timeouts. No backend transaction, request deadline,
rate limit, assertion or global browser timeout changed. The initial full browser
run had 96 passes and two mobile timeouts; the table records the complete rerun.
A subsequent attempt stopped before tests because Windows/OneDrive made an ignored
Next.js cache artifact read-only. After verifying path/link safety and stopped servers,
only that generated cache was removed; the clean complete run then passed. No source
configuration or application change was needed for this environment issue.
The task changed 36 files (11 created, 25 modified) against the preserved
550-file pre-task baseline, retaining all 164 original pending paths.

Exact task files created:

- `docs/adr/0029-declared-successor-sequence-advancement.md`
- `packages/contracts/src/declared-successor-sequences.test.ts`
- `packages/contracts/src/declared-successor-sequences.ts`
- `packages/database/src/portfolio-successor-sequences.ts`
- `packages/strategy-core/src/declared-sequences/transition.ts`
- `packages/strategy-core/src/declared-successor-sequences/index.test.ts`
- `packages/strategy-core/src/declared-successor-sequences/index.ts`
- `tests/e2e/successor-sequences.spec.ts`
- `tests/integration/declared-successor-sequences.test.ts`
- `tests/integration/successor-sequences-api.test.ts`
- `tests/support/declared-successor-sequence-fixtures.ts`

Exact existing task files modified:

- `AGENTS.md`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/routes/v1/portfolios.ts`
- `docs/project_status.md`
- `packages/contracts/src/declared-sequences-api.test.ts`
- `packages/contracts/src/declared-sequences-api.ts`
- `packages/contracts/src/declared-sequences.ts`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-charge-history.ts`
- `packages/database/src/portfolio-declared-context.ts`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-repository.ts`
- `packages/database/src/portfolio-sequences.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/database/src/portfolio-successor-proof.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/declared-sequences/index.ts`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/index.ts`
- `tests/e2e/successor-capital.spec.ts`
- `tests/integration/declared-successor-capital-capacity.test.ts`

Limitations: actual environment v12 preparation needs separate reviewed operator
approval. Sequence-3 purchases, sales, accounting, capital, further advancement,
reconciliation execution, financial UI and production screening remain unsupported.
No Atlas access, real records/email, commit, push or deployment occurred. Prior
5 December 2,993/96 results below remain dated historical evidence.
Final preservation review: all 550 baseline paths remain present, no task changes fall
outside the reviewed scope and explained deviations, all four approved specification
SHA-256 values are unchanged, and generated Next type references were restored byte
for byte. No credential candidates or tracked secret environment files were found.
Branch dev and original HEAD are unchanged, with 175 pending paths and zero staged
changes. Final documentation formatting/diff checks followed the status update;
application suites were not rerun for documentation-only edits.

## Sequence-2 capital application - 5 December 2026

- Completed the approved separate `declared-successor-capital-net-third-paise-half-up-v1`
  policy and explicit dry-run-first storage v11. Existing capital-outcome POST/GET
  routes and request remain unchanged, with additive sequence-2 response variants.
- Validate complete bounded initialization, sequence-1 closure/charges/outcome,
  advancement, successor origin/purchases/closure/charges and current controls in one
  owned snapshot. New commands require current ACTIVE approved identity matching the
  retained fingerprint; an unchanged frozen snapshot is allowed, mismatch needs review.
- Calculate only successor net, then max(net,0)/3 exactly. Round the increment once
  HALF_UP to integer paise and add it to the verified carried-forward target. Retain
  exact increment and rounding difference. Exactly one outcome is recorded even for
  zero/negative/sub-paise growth; no predecessor profit or proceeds are counted twice.
- Preserve owner isolation, six revision fences, UUID intent retention, exact original
  201 replay and durable unknown-commit recovery. Append outcome/event/receipt atomically;
  increment stream/financial/allocation revisions and technical parent fence once.
  Keep sequence 2/current-position pointer, initial allocation, accepted triggers,
  position/target/charge revisions and all immutable historical evidence.
- Applied accounting is a separate current view. Original closure snapshots,
  accounting assessments and every purchase/sale/charge/capital/advancement receipt
  remain unchanged and readable. New fee amendments require reconciliation after
  application; historical same-key fee receipts still replay exactly.
- Verified maximum predecessor and successor histories together: each has 256 buys
  plus one full sale and 1,024 amendments, independently bounded by 4,194,304 replay
  code units. Retain 1 MiB purchase input, 65,536 additional capital-context code units,
  1,048,576 outcome code units, BSON bounds and unchanged transaction budgets.
  The artificial maximum case carries 61,367 paise, applies only successor net 1,541,
  posts 51,367 paise and reaches 112,734 paise. These are synthetic test values.

Final application verification on 5 December 2026 (Asia/Kolkata):

| Check                                | Actual final result                                                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                           | Passed; exit 0, 89.55s                                                                                                          |
| ESLint                               | Passed; zero warnings, exit 0, 19.70s                                                                                           |
| Complete Vitest                      | **2,993/2,993**, **152 files**, zero failures/skips; 2383.68s Vitest / 2427.31s root                                            |
| Production build                     | Passed; exit 0, 129.72s                                                                                                         |
| Complete compiled Playwright         | **96/96**, **48 desktop / 48 mobile**; zero failures/skips/flaky results/retries/report errors; 556.808s browser / 596.01s root |
| Isolated maximum histories           | **15/15**, 113.46s Vitest / 151.89s root; also passed in the complete Vitest run                                                |
| Final formatting and delivery checks | Passed; full workspace exit 0 (13.76s), explicit ADR check exit 0 (0.28s); diff, credential and preservation checks passed      |

- Added **107 Vitest tests/five test files** and **two compiled browser cases** to
  the dated charge-accounting baseline. Full tests, build and browser checks ran
  sequentially, without competing maximum-history transactions or relaxed limits.
- Earlier attempts: initial shared compilation exposed a first-sequence union
  narrowing error, corrected before testing; focused 88/89 and expanded 264/265
  each exposed a copied expectation (400 instead of 1,060 paise; one ledger instead
  of two). Corrected both assertions; the corrected capacity rerun and complete
  2,993-case suite passed. First browser run was 95/96: an existing desktop accounting
  case hit its 30-second timeout at logout. Its unchanged mobile case and the complete
  unchanged rerun passed; no application or timeout change was used. The initial
  workspace formatting check flagged only this status document updated during tests.
- No new dependency, API route, index or collection. Storage v11 adds only concrete
  successor CapitalLedger/Event/Receipt validators. Exact v10 dry-run/apply upgrades
  are tested without financial-record rewriting; drift and ordinary old-storage use
  fail closed. No automatic startup/read DDL or preparation against Atlas.
- **43 task files: 12 created / 31 existing files modified.** Existing uncommitted
  work is preserved. No four-approved-specification, public UI, application-shell,
  authentication or strict position/capital reducer changes. The generated Next.js
  type-reference file was restored byte-for-byte to its pre-task version.
- Environment preparation remains a separate reviewed operator action: inspect the
  explicit v11 dry-run before any approved --apply. No development/Atlas preparation,
  real records/email, Git delivery or deployment occurred. Sequence 3, reconciliation
  execution, execution corrections, UI and production screening remain excluded.
  Declarations remain USER_DECLARED / UNVERIFIED / UNASSESSED and non-actionable.

- Final delivery checks: all **538** pre-task files remain present, with zero
  changes outside the 43 approved task paths; the original **152** pending paths
  are preserved. Current branch `dev`, HEAD `e9dcc03`, **164 pending paths**,
  zero staged; no commit/push. Tracked diff and task-file whitespace checks passed,
  credential-pattern matches were zero, and environment paths remain Git-ignored.
  Disposable browser servers stopped; loopback ports 3000/4000 are not listening.

Exact files created:

- `docs/adr/0028-declared-successor-capital-outcome.md`
- `packages/contracts/src/declared-successor-capital.test.ts`
- `packages/contracts/src/declared-successor-capital.ts`
- `packages/database/src/portfolio-successor-capital.ts`
- `packages/strategy-core/src/declared-capital/kernel.ts`
- `packages/strategy-core/src/declared-successor-capital/index.test.ts`
- `packages/strategy-core/src/declared-successor-capital/index.ts`
- `tests/e2e/successor-capital.spec.ts`
- `tests/integration/declared-successor-capital-capacity.test.ts`
- `tests/integration/declared-successor-capital.test.ts`
- `tests/integration/successor-capital-api.test.ts`
- `tests/support/declared-successor-capital-fixtures.ts`

Exact existing files modified (relative to the preserved pre-task snapshot):

- `AGENTS.md`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/modules/portfolio/capital.ts`
- `docs/project_status.md`
- `packages/contracts/src/declared-accounting-api.ts`
- `packages/contracts/src/declared-capital-api.test.ts`
- `packages/contracts/src/declared-capital-api.ts`
- `packages/contracts/src/declared-capital.test.ts`
- `packages/contracts/src/declared-capital.ts`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-capital.ts`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-repository.ts`
- `packages/database/src/portfolio-sequences.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/database/src/portfolio-successor-accounting.ts`
- `packages/database/src/portfolio-successor-proof.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/declared-capital/index.ts`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/index.ts`
- `tests/e2e/successor-accounting.spec.ts`
- `tests/e2e/successor-closures.spec.ts`
- `tests/integration/declared-successor-closures.test.ts`
- `tests/integration/declared-successor-purchases.test.ts`
- `tests/integration/successor-closure-api.test.ts`
- `tests/integration/successor-purchase-api.test.ts`

## Sequence-2 charge accounting - 5 December 2026

- Completed the approved charges-only PATCH and both owner-private accounting GET
  extensions under `declared-successor-charge-accounting-v1`. Added browser-safe
  contracts and explicit dry-run-first storage v10; existing requests, indexes,
  authentication and ownership protections are preserved. No dependencies added.
- Fee amendments validate historical identity and complete predecessor/successor
  evidence. New executions and capital operations retain current-reference checks.
  New UUIDs allow mandatory-reason reaffirmation; the same UUID replays the exact
  original receipt before stale fences. No original execution, closure snapshot,
  historical assessment, capital target, trigger or receipt is rewritten.
- Successor net uses its own executions and charges only. Any INCOMPLETE charge
  immediately withdraws net, both fee totals and classification. Declarations remain
  USER_DECLARED / UNVERIFIED / UNASSESSED, non-actionable and capital-unapplied.
- Verified both complete histories: 256 purchases plus one sale and 1,024 amendments
  per position, independent 4,194,304 serialized-code-unit bounds, bounded BSON
  documents, exact historical replay, corruption denial, unknown commits, concurrency,
  owner isolation and no mutation during accounting reads. Limits remain unchanged.

Final application verification on 5 December 2026 (Asia/Kolkata):

| Check                        | Actual final result                                                                                                                   |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                   | Passed; exit 0, 100.58s                                                                                                               |
| ESLint                       | Passed; zero warnings, exit 0, 19.53s                                                                                                 |
| Complete Vitest              | **2,886/2,886**, **147 files**, zero failures or skips; 1891.10s Vitest / 1924.84s root                                               |
| Production build             | Passed; exit 0, 70.92s                                                                                                                |
| Complete compiled Playwright | **94/94**, **47 desktop / 47 mobile**; zero failures, skips, flaky results, retries or report errors; 462.487s browser / 502.88s root |
| Workspace formatting         | Passed; full workspace exit 0, 14.62s; final documentation checked                                                                    |
| Explicit new ADR formatting  | Passed; exit 0, 0.30s                                                                                                                 |
| Isolated maximum histories   | **12/12**; 71.70s Vitest / 73.36s root, unchanged transaction budgets                                                                 |

- Added **101 Vitest tests/five test files** and **two compiled browser cases** to
  the dated full-sale baseline. The final complete Vitest run was sequential, with no
  competing build, and includes all new capacity and historical-receipt assertions.
- No approved specification, public page, application shell, dependency or strict
  position/capital reducer was changed. The existing declared accounting path shares
  an unconditional exact kernel; separate policy validators retain their own gates.
- Additional internal `portfolio-charge-history.ts` and shared contract predicates
  in `declared-accounting.ts` were explained before edits. They avoid duplicated
  validation and recursive predecessor/successor readers. No other scope deviation.
- Development/Atlas storage was not upgraded. An operator must separately review the
  explicit v10 preparation dry-run before applying it. Sequence-2 capital, sequence 3,
  reconciliation execution, transaction correction, UI and production screening remain
  deferred. No real records/email, Atlas access, commit, push or deployment occurred.
- Final delivery checks passed: tracked diff and task-file whitespace checks, zero
  credential-pattern matches, and Git-ignored local environment paths. All **525**
  pre-task paths remain; all **408** out-of-scope TypeScript files, the four approved
  specifications and dependency files match the original hashes. No unexpected new
  or changed paths. Restored original generated Next.js file bytes and retained the
  status document's original historical text/encoding.
- Branch remains `dev`, HEAD `e9dcc03`: **152 pending paths**, **zero staged**.
  Exact task scope is 13 created / 28 modified files listed below. Removed the exact
  task-owned disposable directory after all checks ended. Ports 3000/4000 have no
  listeners. No commit, push or deployment.
- This charge-accounting stage is ready to close within its approved scope. Final
  complete results are **2,886 Vitest / 94 compiled Playwright**, with zero failures
  or skips. Synthetic local verification does not establish production readiness;
  v10 environment preparation and later capital/sequence work need separate approval.

<details>
<summary>Exact task files: 13 created, 28 modified</summary>

**Created**

- `docs/adr/0027-declared-successor-charge-accounting.md`
- `packages/contracts/src/declared-successor-accounting.test.ts`
- `packages/contracts/src/declared-successor-accounting.ts`
- `packages/database/src/portfolio-charge-history.ts`
- `packages/database/src/portfolio-successor-accounting.ts`
- `packages/strategy-core/src/declared-accounting/kernel.ts`
- `packages/strategy-core/src/declared-successor-accounting/index.test.ts`
- `packages/strategy-core/src/declared-successor-accounting/index.ts`
- `tests/e2e/successor-accounting.spec.ts`
- `tests/integration/declared-successor-accounting-capacity.test.ts`
- `tests/integration/declared-successor-accounting.test.ts`
- `tests/integration/successor-accounting-api.test.ts`
- `tests/support/declared-successor-accounting-fixtures.ts`

**Modified**

- `AGENTS.md`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/modules/portfolio/accounting.ts`
- `docs/project_status.md`
- `packages/contracts/src/declared-accounting-api.test.ts`
- `packages/contracts/src/declared-accounting-api.ts`
- `packages/contracts/src/declared-accounting.ts`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-accounting.ts`
- `packages/database/src/portfolio-declared-context.ts`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-repository.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/database/src/portfolio-successor-proof.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/declared-accounting/index.test.ts`
- `packages/strategy-core/src/declared-accounting/index.ts`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/index.ts`
- `tests/e2e/successor-closures.spec.ts`
- `tests/integration/declared-successor-closures.test.ts`
- `tests/integration/declared-successor-purchases.test.ts`
- `tests/integration/successor-closure-api.test.ts`
- `tests/support/declared-accounting-fixtures.ts`

</details>

<details>
<summary>Implementation and verification history - 5 December 2026</summary>

- Owner approved both defaults: historical validated identity for fee amendments and reasoned same-value reaffirmations under a fresh UUID. Same UUID must preserve original receipt replay.
- Implementing separate `declared-successor-charge-accounting-v1`, additive owner-private reads and dry-run-first v10 validators. Preserve original executions, closure snapshots, independent predecessor/successor limits and all existing work.
- Extracted common exact accounting replay and acyclic charge-history verification. No full verification has run for this milestone yet; prior dated results below are not rerun claims.
- No Atlas, real data/email, commit, push, deployment, later capital application or sequence-3 work authorized.
- Shared packages compiled successfully. The first focused run passed 54/65 across three files; 11 failures were synthetic setup/expectation issues (inherited FINAL charges, predecessor-inclusive counts and a test not restoring an inactive stock). Corrected those fixtures. Initial TypeScript found two fixture annotations/variable errors; initial lint found five unused imports after extraction. Corrections and focused/static reruns are in progress; no complete-suite pass is claimed.
- Corrected focused rerun passed **199/199 across eight files** (671.83s root / 670.76s Vitest), including both maximum histories. Zero-warning ESLint passed (26.98s). Final full verification is pending, including the additional final open-history/receipt/size assertions. The second TypeScript attempt identified a test-only union annotation, now narrowed to required revision fields.
- An initial complete run was stopped after the added orphan-audit fixture hit a duplicate trade/revision index before its intended reader assertion. Corrected the synthetic audit trade ID; the isolated case then passed (one selected test, 39 intentionally filtered). Restarting the unfiltered complete suite; no final full pass is claimed yet.
- Final TypeScript passed (100.58s) and production build passed (70.92s). During an overlapping build, two maximum-history checks exceeded the unchanged transaction budget; that full run was stopped. With no competing check, all **12 capacity tests passed** (71.70s Vitest / 73.36s root), including both 256+1 execution / 1024 amendment histories, exact receipts, independent replay-size and BSON bounds. The two earlier failures did not reproduce in isolation. No budget or history limit was changed. Remaining checks are sequential.
- Final zero-warning ESLint passed (19.53s). The complete compiled Playwright suite passed **94/94**, **47 desktop / 47 mobile**, with zero failures, skips, flaky results, retries or report errors. Full unfiltered Vitest is restarting alone; final formatting/diff/preservation checks remain pending.

- Final unfiltered full Vitest run passed 2,886/2,886 across 147 files with zero
  failures or skips. The earlier capacity failures during an overlapping build did
  not recur in isolation or in the final complete run. No cause beyond this observed
  resource sensitivity is asserted, and no application limit was relaxed.

</details>

## Sequence-2 full-sale stage 1 ? 5 December 2026

- Implemented the unchanged POST `/api/v1/trades/sells` request with separate
  `declared-successor-closure-v1`, additive 201/private DTOs and explicit dry-run-first
  storage v9. Require the full open quantity at/above the exact current rational
  target, fresh compatible declared units and matching ACTIVE approved identity.
- Retain USER_DECLARED / UNVERIFIED / UNASSESSED and non-actionable assurance,
  `capitalApplied: false` and `netGainAvailability: NOT_CALCULATED`. Preserve allocation,
  target revision, accepted trigger, sequence-2 origin and the closed-position pointer.
  Verify complete bounded predecessor/successor evidence and preserve exact original
  receipts and owner-private historical reads.
- Final application verification on 5 December 2026:

| Check                        | Final observed result                                                                                                               |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript                   | Passed; exit 0, 208.16s                                                                                                             |
| ESLint                       | Passed; zero warnings, exit 0, 59.20s                                                                                               |
| Complete Vitest              | **2,785/2,785**, all **142 files**, no failures or skips; 1800.39s Vitest / 1852.17s root                                           |
| Production build             | Passed; exit 0, 65.97s                                                                                                              |
| Complete compiled Playwright | **92/92**, **46 desktop / 46 mobile**; no failures, skips, flaky results, retries or report errors; 389.617s browser / 425.59s root |
| Workspace formatting         | Passed; full workspace 20.61s, with final documentation closeout also checked                                                       |
| Explicit ADR formatting      | Passed; exit 0, 5.70s                                                                                                               |

- Added 100 Vitest tests/five test files and two compiled browser cases to the dated
  successor-purchase baseline. The final full run includes both maximum-history
  fixtures: 256 successor purchases plus one full sale, two closed-position reads,
  predecessor accounting and original purchase/sale receipt replay.
- Verification found duplicate predecessor reconstruction in a maximum-history
  position-list read. Added bounded proof reuse within one actor/session-bound read
  snapshot, with at most four entries and fresh proof on every new request. No audit
  truncation, cross-request cache or transaction-budget increase. Also split the
  existing grouped capital-capacity workflow into five independent checks, retaining
  all 19 assertions and unchanged application limits. These additional file changes
  were explained before implementation.
- One earlier complete run reported a failure in the unchanged parser worker's
  post-timeout recovery test. It then passed all seven isolated tests and the final
  complete suite. Parser source/tests remain unchanged; no root-cause fix or guaranteed
  elimination of that transient failure is claimed. Earlier failures and corrections
  are retained in the dated history below.
- Existing environments need separately reviewed explicit v9 preparation; no
  development/Atlas preparation was run. Sequence-2 charge amendments, dedicated net
  accounting, capital application, sequence 3, reconciliation, UI and production
  screening remain deferred. No new dependencies, real records/email, commit, push
  or deployment. The four approved specifications remain unchanged.

- Final delivery checks on 5 December: full-workspace formatting passed (20.61s),
  explicit ADR formatting passed (5.70s), Git diff and task-file whitespace checks
  passed, and the credential-pattern scan found zero matches. Local `.env` paths
  remain Git-ignored. Restored the original generated Next.js file bytes after
  confirming its only differences were production type-generation paths.
- All **512** pre-task file paths are retained. All **394** out-of-scope TypeScript
  files, the four specifications and dependency files match the pre-task hashes.
  No unexpected new/modified paths. Branch remains `dev`, HEAD `e9dcc03`, with
  **139 pending paths** (126 pre-existing plus 13 new) and **zero staged paths**.
  Ports 3000/4000 have no listeners. No commit, push or deployment occurred.
- Stage 1 is ready to close within its approved scope. Final counts are **2,785
  Vitest / 92 compiled Playwright**, with zero failures or skips in those final
  complete runs. The earlier parser-recovery failure remains an observed transient
  limitation, not a claimed parser fix. Subsequent accounting and capital work still
  require separate approval.

<details>
<summary>Implementation and verification history (4?5 December 2026)</summary>

- Owner approved both discovery defaults: unchanged canonical sale request, separate
  declared-successor-closure-v1, additive 201/closed reads, explicit v9 preparation.
  Preserve all 126 pending paths and 512 pre-task file paths; ignored byte archive
  and fingerprints retain the baseline. No Atlas, real records/mail, commit or push.
- Added ADR 0026, contracts, shared unconditional exact-sale validation and successor
  wrapper, owned sale transaction, closed-aware acyclic proof/read/replay and v9
  concrete variants/index compatibility. Initial package compilation found a shared
  helper type/dependency issue; corrected using existing contract types and an explicit
  common closed projection. Shared packages then compiled successfully.
- Added synthetic contract, exact-boundary, repository, API and combined capacity
  tests. Focused and TypeScript verification are in progress; no full pass claimed.
- First focused contract/reducer/repository run passed **86/86 across five files**.
  Full TypeScript exposed test-only legacy result annotations and a capacity variable
  typo; narrowed legacy fixture parsing and corrected the variable. Zero-warning
  ESLint passed (243.70s, exit 0). Static confirmation is pending after those fixes.
- First focused API/capacity run passed 34 tests, failed one obsolete execution-ID
  assertion, and skipped seven capacity assertions after fixture setup failed during
  the final allowed purchase. No capacity pass is claimed. Corrected synthetic IDs;
  rerun is isolated from static workers under unchanged transaction/test budgets.
- Isolated corrected API/capacity run passed **42/42 across three files**, including
  all seven maximum-history assertions (171.36s Vitest). No limits were changed.
- Final review added closure-local revision/fence checks and rejection of unexpected
  successor financial events/capital records. Synthetic damaged-storage cases cover
  these checks even when a content hash is recomputed. The first complete-suite run
  was stopped early because these final cases landed during startup; it is not a
  complete verification result. Stopped only the verified task pipeline/process tree.
  Fixed-source TypeScript/lint/full Vitest/build/browser/format checks are running
  sequentially. No further application-source changes are planned.
- The fixed-source full run reproduced a maximum-history position-list failure in
  the existing successor-capacity regression: the snapshot replayed the large
  predecessor twice and exceeded the unchanged ten-second transaction budget.
  Stopped only its verified task-owned process tree; this run is not a full pass.
  Added portfolio-purchases.ts to scope and introduced actor/session-bound immutable
  proof reuse only inside one read batch. All live controls and complete histories
  are still checked; no cross-request cache or budget increase. Added a regression
  proving a later read detects newly damaged predecessor evidence. Focused maximum
  history rerun passed **55/55 across three files** (236.44s Vitest / 314.69s root),
  including both maximum-history fixtures and the new snapshot-isolation regression.
  Final-source TypeScript passed (94.75s, exit 0) and zero-warning ESLint passed
  (23.03s, exit 0). Complete Vitest/build/browser/format checks remain in progress.
- The complete run then exposed an existing grouped capital-capacity test exceeding
  its unchanged 30-second test budget across several independent requests. Added
  declared-capital-capacity.test.ts to scope and split its workflow into five tests,
  retaining all 19 assertions, synthetic fixtures, history and application limits.
  No capital implementation changed. The broad run finished with **2,780 passed and
  one failed across 142 files**, no skips (3175.89s Vitest / 3212.45s root). Its sole
  failure was that grouped test timeout. Isolated and complete verification are rerunning
  on 5 December; no final complete-suite pass is claimed yet.
- The corrected capital-capacity file passed **5/5**, preserving all 19 assertions
  (68.52s Vitest / 145.03s root). Individual tests took 3.106–5.852 seconds under
  unchanged limits. Final TypeScript/lint/full Vitest/build/browser/format verification
  is running sequentially on the final application and corrected test source.
- Corrected-source TypeScript passed (208.16s) and zero-warning ESLint passed
  (59.20s). The next complete run passed **2,784/2,785 across 142 files**, no skips
  (2091.25s Vitest / 2178.59s root). All closure, API and maximum-history cases passed;
  its sole failure was the existing parser timeout-recovery test's second parse.
  The unchanged parser file then passed **7/7 in isolation** (7.09s Vitest / 63.70s
  root). No parser source/test changes or limit increases. A final complete recheck
  and production/build/browser/format verification are running; retain this transient
  failure as observed evidence rather than claiming it was fixed.

</details>

### Exact sequence-2 closure file inventory

13 new and 29 modified files relative to this task's preserved workspace.

<details>
<summary>Created files</summary>

- `docs/adr/0026-declared-successor-closure.md`
- `packages/contracts/src/declared-successor-closures.ts`
- `packages/contracts/src/declared-successor-closures.test.ts`
- `packages/contracts/tests/declared-successor-closure-fixtures.ts`
- `packages/strategy-core/src/declared-closures/validation.ts`
- `packages/strategy-core/src/declared-successor-closures/index.ts`
- `packages/strategy-core/src/declared-successor-closures/index.test.ts`
- `packages/database/src/portfolio-successor-closures.ts`
- `tests/support/declared-successor-closure-fixtures.ts`
- `tests/integration/declared-successor-closures.test.ts`
- `tests/integration/successor-closure-api.test.ts`
- `tests/integration/declared-successor-closure-capacity.test.ts`
- `tests/e2e/successor-closures.spec.ts`

</details>

<details>
<summary>Modified files</summary>

- `AGENTS.md`
- `docs/project_status.md`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/contracts/src/trade-api.ts`
- `packages/contracts/src/declared-accounting-api.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/index.ts`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/declared-closures/index.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-closures.ts`
- `packages/database/src/portfolio-successor-proof.ts`
- `packages/database/src/portfolio-sequences.ts`
- `packages/database/src/portfolio-declared-context.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/database/src/portfolio-repository.ts`
- `packages/database/src/portfolio-purchases.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/modules/portfolio/purchases.ts`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `tests/support/declared-accounting-fixtures.ts`
- `tests/integration/declared-accounting-capacity.test.ts`
- `tests/integration/declared-capital-capacity.test.ts`
- `tests/integration/declared-successor-purchases.test.ts`
- `tests/integration/successor-purchase-api.test.ts`
- `tests/e2e/successor-purchases.spec.ts`

</details>

## Phase 11D-4C stage 2 successor purchases — 4 December 2026

- Approved all four defaults and recorded ADR 0025. Preserve all 112 pre-existing
  pending paths on `dev`; task baseline hashes/archive retain prior file bytes.
  No Atlas, actual records, mail, development preparation, commit, push or deployment.
- Added separate successor contracts/fold, immutable predecessor/advancement proof,
  one-snapshot transaction integration, historical receipt reconstruction, public DTO
  variants and explicit v8 storage compatibility. Legacy policies remain strict.
- Shared-package build passed (44.06s, exit 0). Initial focused pure run passed
  70/72; two local-revision cases expected a reducer error after schema rejection.
  Corrected the assertions without relaxing validation. Initial repository run passed
  39/41: one fixture timeout and one intentional corruption rejected at BSON validation.
  Corrected the corruption's BSON type; reruns retain unchanged limits.
- Initial full TypeScript identified legacy test helpers annotated with sequence-1-only
  return types. Updated structural command helpers and explicitly parsed sequence-1
  maximum-history setup; application packages compiled. Further checks are pending.
- Added API, combined capacity and compiled-proxy tests using synthetic declarations,
  disposable loopback replica sets and existing mocked mail. Superseded blanket
  second-purchase denials are replaced with fresh-command success or UNKNOWN-unit
  denial; stale-command, owner, session and CSRF coverage remains intact.
- Expanded focused run passed **128/130 across five files**; the two failures revealed
  a current trade-read contract still limited to legacy policies. Added the successor
  current-read variant in declared-accounting-api.ts. All **16/16 API tests** then
  passed, including Admin/Member ownership, 201 replay, privacy, CSRF and later gates.
- Combined-capacity run passed 17/19; two tests grouped multiple full-history operations
  and timed out at the unchanged 30 seconds. Split independent read/receipt assertions
  without removing checks. The focused capacity rerun passed **5/5** (74.83s Vitest),
  with 257 predecessor executions, 1,024 amendments and 256 successor purchases.
  Final permitted posting and purchase-257 denial passed; no budget was increased.
- Latest complete TypeScript passed (219.38s, exit 0), zero-warning ESLint passed
  (39.11s, exit 0). The earlier lint run found four import/unused-type issues, now fixed.
  Full Vitest, production build, compiled Playwright and formatting are in progress.
- Preservation check: **382** out-of-scope TypeScript files match the pre-task hashes;
  only generated next-env remains to restore after builds. Four specifications and
  dependencies are unchanged; task credential-pattern scan found zero matches.
- Final complete Vitest passed **2,685/2,685 across all 137 files**, zero failures or
  skips, native exit 0 (**1,448.98s Vitest / 1486.06s root**). This adds 97 tests
  and five test files to the dated stage-1 baseline. The strengthened v7 dry-run/index
  test, complete capacity cases and all existing authentication/invitation/import/
  strategy/private-portfolio regressions passed together. Production build and full
  compiled Playwright verification are running sequentially; no browser pass claimed yet.
- Production build passed (**59.77s**, native exit 0). Complete compiled Playwright
  passed **90/90**: **45 desktop / 45 mobile**, zero failures, skips, flaky results,
  retries or report errors (**414.115s browser / 455.72s root**, exit 0). New successor
  workflows passed in both projects, with exact 201 replay, predecessor receipt/read
  preservation, private Admin denial, later-operation gates and logout. Existing
  public/auth/invitation/import/responsive/theme regressions also passed.
- Final verification includes unchanged strict reducers, source contracts and all four
  specifications. Original generated next-env bytes restored after browser teardown.
  Only synthetic declarations, disposable replica sets and mocked email were used.
  Existing environments require separately reviewed explicit v8 preparation; no
  development/Atlas preparation was run. No new dependencies, UI, mail, actual records,
  screening activation, commit, push or deployment. Stage 2 is ready to close within
  this approved scope; sequence-2 closure/accounting and later capital remain deferred.
- Final workspace formatting and explicit ADR formatting checks passed; Git diff
  whitespace validation is clean. Task credential-pattern scan found zero matches.
  All **498** pre-task file paths are retained; **382** out-of-scope TypeScript files
  and original next-env bytes match. No unexpected new/modified paths or changes to
  dependencies/specifications. Working branch remains `dev`, **126 pending paths**
  including 112 pre-existing paths and 14 new files; **zero staged paths**. Test ports
  3000/4000 have no listeners. No servers were left running. No Git delivery occurred.
- Earlier milestone results below are dated evidence, not reruns of this implementation.

### Exact stage-2 file inventory

14 new and 28 modified files relative to the preserved pre-task workspace, including
prior uncommitted files modified by this stage. No dependency changes.

<details>
<summary>Files created</summary>

- `docs/adr/0025-declared-successor-purchases.md`
- `packages/contracts/src/declared-successor-purchases.ts`
- `packages/contracts/src/declared-successor-purchases.test.ts`
- `packages/contracts/tests/declared-successor-fixtures.ts`
- `packages/strategy-core/src/declared-purchases/fold.ts`
- `packages/strategy-core/src/declared-successor-purchases/index.ts`
- `packages/strategy-core/src/declared-successor-purchases/index.test.ts`
- `packages/database/src/portfolio-successor-proof.ts`
- `packages/database/src/portfolio-successor-purchases.ts`
- `tests/support/declared-successor-fixtures.ts`
- `tests/integration/declared-successor-purchases.test.ts`
- `tests/integration/declared-successor-capacity.test.ts`
- `tests/integration/successor-purchase-api.test.ts`
- `tests/e2e/successor-purchases.spec.ts`

</details>

<details>
<summary>Files modified</summary>

- `AGENTS.md`
- `docs/project_status.md`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/contracts/src/trade-api.ts`
- `packages/contracts/src/declared-accounting-api.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/index.ts`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/declared-purchases/index.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-capital.ts`
- `packages/database/src/portfolio-accounting.ts`
- `packages/database/src/portfolio-declared-context.ts`
- `packages/database/src/portfolio-sequences.ts`
- `packages/database/src/portfolio-purchases.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/database/src/portfolio-repository.ts`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/modules/portfolio/purchases.ts`
- `apps/api/src/modules/portfolio/service.ts`
- `tests/support/declared-purchase-fixtures.ts`
- `tests/support/declared-closure-fixtures.ts`
- `tests/integration/declared-sequences.test.ts`
- `tests/e2e/sequences.spec.ts`

</details>

## Phase 11D-4C-3 stage 1 advancement - 3 December 2026

- Approved advancement-only scope and all six defaults. New ADR 0024 and storage v7;
  preserve all prior uncommitted work. No Atlas, actual financial records, mail,
  development preparation, commit, push or deployment. Disposable test preparation only.
- Initial package build found TypeScript narrowing issues in the new fail helper;
  corrected using an explicitly declared never-returning function. The next package
  build succeeded. First focused contract/pure run passed **38/38 in four files**.
- First disposable API/repository run passed **50/50 across two files**. Full TypeScript
  passed (136.69s, exit 0); zero-warning ESLint passed (95.91s, exit 0).
- Expanded focused run passed **101/102 across eight files**; the maximum-history
  case exceeded its unchanged 30-second assertion limit after adding advancement and
  historical reads. Moved only artificial maximum-history construction into beforeAll;
  all assertions, individual-test limits and production transaction budgets remain intact.
  Repair passed **1/1** (46.81s Vitest including fixture hooks / 95.58s root, exit 0).
  Complete verification is running. No assertion was skipped or weakened.
- Explicit task file formatting is used to preserve unrelated pending work. Automatic
  approval review rejected a computed formatting list; the explicit-list alternative
  completed safely without additional permission. Task credential scan found no sensitive
  patterns; env files are ignored and specifications/dependencies are unchanged.
- Final complete Vitest passed **2,588/2,588 across all 132 files**, zero failures or
  skips, native exit 0 (1,123.25s Vitest / 1,156.16s root). This adds 91 tests and five
  files to the dated Phase 11D-4C-2 baseline. All 405 frozen TypeScript fingerprints
  and protected strict reducer/purchase/capital contracts match. Final static/build/
  browser checks are pending. Earlier milestone results below remain dated evidence.

- First complete-suite attempt was stopped after reproducing an obsolete closure API
  assertion that still expected the now-implemented canonical advancement route to
  return 404. It is not a complete pass. Explained the additional test-file change
  before editing: require CSRF denial (403) for advancement while retaining 404 for
  unsupported charge aliases. No application or security-assertion weakening. Only
  the verified task-owned test process tree was stopped; unrelated processes retained.
  Focused closure repair passed **20/20** (28.19s Vitest / 66.70s root, exit 0).
  Complete rerun results follow.

- Clean complete rerun finished **2,587 passed / one failed across all 132 files**
  (1,188.01s Vitest / 1,225.92s root, exit 1). The only failure was a second obsolete
  route-absence assertion in capital-api.test.ts, not an application/security defect.
  Repository-wide search found only these two legacy advancement assertions. Explained
  correction before editing: incomplete valid-CSRF command is 422, missing CSRF is
  403, reverse/execution aliases stay unavailable. Focused capital API repair passed
  **19/19** (38.29s Vitest / 77.01s root, exit 0). Final complete Vitest, TypeScript,
  ESLint and production build are running sequentially; no full-suite pass is claimed yet.

- Final static/build confirmation: complete TypeScript passed (104.92s, exit 0),
  zero-warning ESLint passed (39.19s, exit 0), and production build passed (69.34s,
  exit 0). No package/dependency changes. Complete compiled Playwright is running
  sequentially after these checks; browser, formatting and final preservation results
  are pending. No application source changed after the full Vitest pass.

- Complete compiled Playwright passed **88/88**, 44 desktop Chromium and 44 mobile
  Chromium, zero failures/skips/flaky results/retries/report errors. Browser duration
  502.758s; root including compiled startup 547.56s, native
  exit 0. New advancement passed in both projects, including exact 200 replay, old
  receipts/reads, private Admin denial, no second purchase and logout. Existing auth,
  invitations, imports, public pages, keyboard, light/dark and responsive coverage passed.
- Final source/security review: all 405 frozen TypeScript files match; no unrelated
  baseline changes. Four specifications, dependencies and strict reducers are intact.
  Task-scoped credential scan found no sensitive patterns. Generated next-env bytes
  restored exactly. Only synthetic declarations/fixtures and mocked mail were used.
- Remaining boundaries: v6 installations require separately reviewed explicit v7
  preparation; none was run against development/Atlas. Sequence 2 purchases, later
  capital, reconciliation, portfolio UI and production screening remain blocked.
  Complete workspace formatting, explicit ADR formatting and diff checks passed.
- Cleanup/preservation: both browser ports are closed. Removed only the resolved,
  reparse-point-checked task-owned temporary directory; ignored verification logs
  remain. No unrelated process or file was removed. Application checks were not rerun for this documentation-only closeout.
- Delivery: all prior work retained on `dev` at `e9dcc03`; 112 pending paths,
  zero staged, no commit/push/deploy. Stage 1 is ready to close;
  subsequent purchases and later-sequence capital application require separate approval.

- Final closeout: complete workspace formatting, explicit ADR formatting and diff
  checks passed. Task credential/preservation checks passed with 34 task files,
  405 unchanged frozen TypeScript sources, zero unrelated changes and no sensitive
  pattern findings. This final status-only entry does not imply another app rerun.

### Phase 11D-4C-3 stage 1 task inventory

34 task paths (13 created / 21 modified), compared with the retained
start-of-task working tree. No dependency or four-specification changes.

Created:

- `apps/api/src/modules/portfolio/sequences.ts`
- `docs/adr/0024-declared-sequence-advancement.md`
- `packages/contracts/src/declared-sequences.ts`
- `packages/contracts/src/declared-sequences.test.ts`
- `packages/contracts/src/declared-sequences-api.ts`
- `packages/contracts/src/declared-sequences-api.test.ts`
- `packages/database/src/portfolio-sequences.ts`
- `packages/strategy-core/src/declared-sequences/index.ts`
- `packages/strategy-core/src/declared-sequences/index.test.ts`
- `tests/e2e/sequences.spec.ts`
- `tests/integration/declared-sequences.test.ts`
- `tests/integration/sequences-api.test.ts`
- `tests/support/declared-sequence-fixtures.ts`

Modified:

- `AGENTS.md`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/modules/portfolio/service.ts`
- `apps/api/src/routes/v1/portfolios.ts`
- `docs/project_status.md`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-capital.ts`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-purchases.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-repository.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/index.ts`
- `packages/strategy-core/src/index.test.ts`
- `tests/integration/declared-capital-capacity.test.ts`
- `tests/integration/closures-api.test.ts`

- `tests/integration/capital-api.test.ts`

## Phase 11D-4C-2 declared capital application - 2 December 2026

- **Scope:** all four discovery defaults approved. Explicit owner-private first-sequence
  capital outcome POST/GET, ACTIVE server-approved stock identity, exact accounting and
  six revision fences, mandatory reason/confirmation and original 201 receipt replay.
- **Clarification:** the owner confirmed unchanged retained reference fingerprints are
  usable; mismatch requires review. No separate operational freeze flag is introduced.
- **Implementation:** separate declared calculator reuses complete closure/
  charge validation and existing exact HALF_UP arithmetic; v6 extends existing guarded
  CapitalLedger/Event/Receipt branches. Original physical trades, assessments, positions
  and receipts remain immutable. Current accounting has a separate applied read view.
- **Development checks:** initial TypeScript found a stock shape mismatch, then a readonly
  DTO mismatch; both corrected. The next run passed all package/app checks but found two
  test-helper type assumptions after introducing applied views; explicit narrowing fixes
  are in place and the final confirmed checks passed. First focused run passed 116/121 in seven files;
  five failures were incorrect two-share expectations, guard-message matching and an
  invalid synthetic stock symbol. Corrected without weakening assertions or budgets.
- **Final static/focused checks (2 December 2026):** full TypeScript passed (85.86s,
  exit 0); zero-warning ESLint passed (102.25s, exit 0). Expanded focused checks passed
  164/164 across ten files (131.43s Vitest / 159.56s root). Review tightened duplicate
  handling so corrupt stored outcomes are not reported as valid applications and added
  three edge cases. Final focused verification passed 112/112 across seven files
  (98.42s Vitest / 123.39s root). Source is frozen at 393 TypeScript fingerprints.
  Complete verification below supersedes these early static/focused runs.
- **First full Vitest attempt:** 2,494 tests passed and one legacy test failed across
  126 started files (125 passing / one failed). Its superseded capital-route-404
  assertion was updated to require CSRF denial. Separately, dashboard.test.tsx could
  not start because Windows locked undici/lib/web/websocket/util.js (EBUSY), producing
  one unhandled infrastructure error. This is NOT a complete pass: exit 1, 738.06s
  Vitest / 763.48s root. An independent Node read of the unchanged dependency succeeded
  (9,727 bytes). No application source, isolation, timeout or worker policy changed.
- **Repair and complete Vitest rerun (2 December 2026):** corrected closure API and
  previously blocked Dashboard checks passed 22/22 across two files (24.86s / root
  53.16s). Complete rerun then passed **2,497/2,497 across all 127 files**, zero
  failures, skips or unhandled errors, native exit 0. Vitest 674.02s; root command
  699.59s. This adds 92 tests and six files to the dated Phase 11D-4B total.
  All application source was unchanged; the only test change was the explained
  obsolete route assertion. All 393 current frozen TypeScript fingerprints match.
  Native budgets/worker isolation were preserved. Final build/browser results follow.
- **Final static/build confirmation (2 December 2026):** complete TypeScript passed
  after the test-only correction (92.47s, exit 0), zero-warning ESLint passed (63.95s,
  exit 0), and production build passed (54.06s, exit 0). No dependency/version changes.
- **Complete compiled Playwright (2 December 2026):** **86/86 passed**, 43 desktop
  Chromium and 43 mobile Chromium, zero failures, skips, flaky results, retries or
  report errors. Browser duration 359.948s; root including compiled
  server startup 393.16s, native exit 0. New explicit capital workflow passed in both
  projects, including exact growth, 201 replay, current applied reads, original sale/
  charge receipts, post-application edit denial, foreign-Admin isolation and logout.
  Existing authentication, invitations, imports, public pages, themes, keyboard and
  responsive layout regressions passed. Only artificial data and mocked email used.
- **Cleanup:** both owned browser-test ports closed; generated next-env bytes restored
  exactly. Removed only the resolved, reparse-point-checked task-owned disposable
  temporary directory. Retained ignored verification logs/baselines.
- **Final documentation/security/preservation:** workspace formatting passed after the
  final status-table edit was reformatted; initial formatting check flagged only that
  document. Explicit ADR formatting and diff checks passed. Scoped credential scan
  found only two unchanged known placeholder matches; API/web local env files remain
  Git-ignored. All 393 frozen TypeScript files, four specifications, dependency/package
  files and unrelated baseline work are unchanged. Exact task scope is 36 files; the
  accumulated working tree has 99 pending paths, zero staged, on dev at e9dcc03.
  No commit/push/deploy or real financial/provider action. Tests/build were not rerun
  for this final documentation-only result entry; the passing source is unchanged.
- **Preservation/boundaries:** prior pending work retained. No Atlas, real mail/order,
  actual storage preparation, sequence advancement, UI, commit, push or deployment.
  The documented Phase 11D-4B results below are dated evidence, not new runs.

### Phase 11D-4C-2 task inventory

36 task paths (15 created / 21 modified); prior work retained. One additional shared
synthetic contract fixture was added beyond discovery's list to avoid duplicated
setup; this was explained before creation. Full verification also required updating
the old closures-api route-absence assertion, explained before the edit: the new route
requires CSRF (403), while unimplemented aliases still return 404. No application
change or assertion weakening was needed. No dependency/authentication/UI changes.

Created:

- `apps/api/src/modules/portfolio/capital.ts`
- `docs/adr/0023-declared-capital-outcome-application.md`
- `packages/contracts/src/declared-capital-api.test.ts`
- `packages/contracts/src/declared-capital-api.ts`
- `packages/contracts/src/declared-capital.test.ts`
- `packages/contracts/src/declared-capital.ts`
- `packages/contracts/tests/declared-capital-fixtures.ts`
- `packages/database/src/portfolio-capital.ts`
- `packages/strategy-core/src/declared-capital/index.test.ts`
- `packages/strategy-core/src/declared-capital/index.ts`
- `tests/e2e/capital.spec.ts`
- `tests/integration/capital-api.test.ts`
- `tests/integration/declared-capital-capacity.test.ts`
- `tests/integration/declared-capital.test.ts`
- `tests/support/declared-capital-fixtures.ts`

Modified:

- `AGENTS.md`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/modules/portfolio/service.ts`
- `apps/api/src/routes/v1/portfolios.ts`
- `docs/project_status.md`
- `packages/contracts/src/declared-accounting-api.ts`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-accounting.ts`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-purchases.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-repository.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/index.ts`
- `tests/integration/accounting-api.test.ts`
- `tests/integration/closures-api.test.ts`

## Phase 11D-4B charge amendments and accounting - 2 December 2026

- **Authorization:** all five discovery defaults approved. Closed-position charges-only
  PATCH /api/v1/trades/:tradeId and both owner-private position accounting GET routes;
  FINAL to INCOMPLETE is audited and immediately withdraws available current net.
  Accounting assessments remain versioned/revisable. Capital/reinvestment application,
  sequence advancement, financial UI and production screening remain excluded.
- **Implementation:** pure declaredAccounting replay and shared exact net-only arithmetic;
  per-execution original charges/revisions, current views, complete assessment lineage,
  audit history and immutable durable receipts. Initial all-FINAL closure is assessed
  read-only at revision zero. Positive, zero and negative net remain exact; no unknown
  charge is substituted with zero, fee category/rate inferred or new rounding added.
- **Persistence/security:** v5 extends guarded audit/event/receipt branches in existing
  collections. Original physical trades, source declarations, positions, creation and
  closure evidence and old receipts remain unchanged. Owned snapshot transactions
  fence live identity/parent, stream/financial/allocation and current charge/accounting
  revisions. All current reads verify complete original/charge evidence and financial
  control consistency. Current accounting refuses authoritative applied outcomes.
  Admin has no private bypass; shared CSRF, Origin, rate/body limits and no-store remain.
- **History:** 256 purchases plus one sale, 1,024 amendments and 4,194,304 serialized
  JSON UTF-16 code units for complete replay admission; no pruning. Audit pagination
  uses a1_ accounting revisions, independent of distributed ObjectId ordering.
- **Deviation from discovery:** immutable physical trades plus append-only current
  projections replace proposed mutable trade documents. This preserves exact original
  receipt replay and requires only three validator extensions. Separate synthetic
  capacity setup is excluded from production and never populates development/Atlas.
- **Development verification so far:** initial strict narrowing/test import errors and
  refined-Zod DTO pick composition were corrected. First focused run stopped before
  tests due to DTO composition; a rebuilt run passed 112/117 with five API audit
  failures caused by a contract added after that run's package build. Fresh focused
  verification passed 117/118 including capacity; its remaining synthetic capital
  outcome was bound to another position. The next run passed 124/125 and exposed an
  obsolete identifier in that fixture correction. The binding is now explicit and
  asserted. No authorization assertion, transaction budget or timeout was weakened.
  Early workspace TypeScript and zero-warning ESLint passed; the final complete
  results below supersede those development checks. Older results remain dated evidence.
- **Final focused verification:** 126/126 tests across seven files passed (85.73s
  Vitest / 110.30s root command, exit 0), including all 257 executions at amendment
  1024, zero-write rejection of 1025, a 100-trade page, exact net/demotion and private
  access/recovery cases. Final ESLint passed with zero warnings (25.36s, exit 0);
  workspace formatting and scope/credential checks passed. Source is frozen at 379
  TypeScript files; all unrelated task-start files and four specifications match.
- **First complete Vitest attempt:** 2,395 tests across 120 files passed, but one
  worker failed before starting because Windows locked expect-type/dist/branding.js
  (EBUSY). One unhandled infrastructure error, exit 1; this is NOT a complete passing
  run. Duration 891.70s / root 923.30s. An independent Node read of the unchanged
  dependency succeeded. The complete unchanged rerun passed as recorded below; the same
  worker configuration, assertions and budgets were retained. No application fix or
  skip was used for this issue.
- **Complete Vitest rerun (2 December 2026):** **2,405/2,405 tests across 121 files**
  passed, zero failures, skips or unhandled errors, native exit 0. Vitest duration
  1,790.51s; root command 1,866.20s. This adds 106 tests and six files to the dated
  first Phase 11D-4 result. All 379 frozen TypeScript fingerprints remain unchanged.
  Existing purchase/sale, authentication, invitation, import, governance, exact-engine
  and web regressions are included. Final static/build/browser closeout also passed.
- **Final static/build verification (2 December 2026):** workspace TypeScript passed
  (212.64s, exit 0), zero-warning ESLint passed (25.36s, exit 0) and the complete
  production build passed (143.69s, exit 0). No new dependencies or package changes
  were introduced by this task. Formatting/diff and scoped credential checks passed.
- **Complete compiled Playwright verification (2 December 2026):** **84/84 passed**,
  42 desktop Chromium and 42 mobile Chromium, zero failures, skips, flaky results,
  retries or report errors. Browser duration 844.997s; root including compiled-server
  preparation 945.73s, native exit 0. The new charge/net/demotion/receipt/private-read
  workflow passed in both projects, alongside authentication, invitations, imports,
  public pages and existing responsive/theme/keyboard regressions. Isolated loopback
  replica sets, artificial records and mocked mail only; both managed ports closed.
- **Preservation:** all 379 frozen TypeScript source fingerprints match the passing
  checks. All unrelated task-start files, four approved specifications, dependencies
  and package manifests are unchanged. Generated next-env bytes restored exactly.
  Scoped credential scanning found only two unchanged pre-existing placeholders;
  local API/web environment files remain Git-ignored. No secrets were printed.
  Both managed test ports closed; only the resolved, reparse-point-checked task-owned
  disposable temporary directory was removed. Prior logs/baselines remain ignored.
- **Operational limits:** no actual private storage preparation or Atlas access.
  Recognized v4 upgrades are explicit and dry-run-first; unknown drift and runtime
  repair refuse. Charges remain USER_DECLARED/UNVERIFIED/UNASSESSED and non-actionable.
  No real email/order, source import, commit, push or deployment.

### Phase 11D-4B exact task inventory

37 task paths (14 created / 23 modified); all prior work preserved.

Created:

- `apps/api/src/modules/portfolio/accounting.ts`
- `docs/adr/0022-declared-charge-revisions-and-accounting.md`
- `packages/contracts/src/declared-accounting-api.test.ts`
- `packages/contracts/src/declared-accounting-api.ts`
- `packages/contracts/src/declared-accounting.test.ts`
- `packages/contracts/src/declared-accounting.ts`
- `packages/database/src/portfolio-accounting.ts`
- `packages/strategy-core/src/declared-accounting/index.test.ts`
- `packages/strategy-core/src/declared-accounting/index.ts`
- `tests/e2e/accounting.spec.ts`
- `tests/integration/accounting-api.test.ts`
- `tests/integration/declared-accounting-capacity.test.ts`
- `tests/integration/declared-accounting.test.ts`
- `tests/support/declared-accounting-fixtures.ts`

Modified:

- `AGENTS.md`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/modules/portfolio/service.ts`
- `apps/api/src/routes/v1/portfolios.ts`
- `apps/api/src/routes/v1/trades.ts`
- `docs/project_status.md`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/contracts/src/trade-api.ts`
- `packages/contracts/tests/declared-fixtures.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-declared-context.ts`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-purchases.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-repository.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/index.ts`
- `packages/strategy-core/src/math/portfolio.test.ts`
- `packages/strategy-core/src/math/portfolio.ts`

## First Phase 11D-4 stage: declared full sale - 2 December 2026

- **Scope:** POST `/api/v1/trades/sells`, existing owner-private trade/audit/position
  reads and initial closed accounting status. Complete bounded history supports 256
  purchases plus one full sale, with no truncation or synthetic verification. All
  records remain USER_DECLARED, UNVERIFIED, UNASSESSED and non-actionable.
- **Calculation:** separate pure closure fold reuses purchase folding and exact
  rational arithmetic. Full quantity, exact at/above-target price, explicit compatible
  declared units, strictly ordered actual execution instants and six revision fences
  are required. Strict position/capital reducers remain unchanged. No target-touch
  evidence is fabricated; no cash solvency, tick, fee or rounding rule is added.
- **Accounting boundary:** CLOSED_AWAITING_CHARGES or READY_TO_FINALIZE reports
  initial per-execution completeness only. Net gain remains NOT_CALCULATED and
  capitalApplied false. Allocation amounts, accepted trigger and sequence stay
  unchanged. No charge mutation, outcome application or advancement route exists.
- **Persistence/security:** storage v4 adds concrete guarded closure variants and
  unique sale/closure constraints. Known v3 upgrades are explicit/dry-run-first;
  ordinary reads and requests never repair storage. Transactions preserve live
  session/active membership/owner checks, receipt-before-stale recovery, atomic
  audit/event/receipt writes and full execution evidence validation. Admin has no
  ownership bypass. Missing purchase trade/audit evidence fails before sale writes;
  closed reads validate all purchases plus the sale.
- **Complete Vitest verification (2 December 2026):** **2,299/2,299 tests across
  115 files** passed with zero failures, skips or unhandled errors, native exit 0.
  Vitest duration 1,447.67s; root command including package builds 1,474.49s.
  This is 94 additional tests and five additional files compared with the dated
  Phase 11D-3 full run. The capacity test posts a full sale after 256 complete
  synthetic purchases and reads all 257 executions/audits without pruning or
  capital application. Existing authentication, invitations, imports, approval,
  strategy and purchase regressions remain covered. No assertions, transaction
  budgets or timeouts were weakened.
- **Development verification:** focused contract/pure/purchase regressions passed
  76/76. Integration plus existing portfolio checks initially passed 155/156; its
  sole failure was the superseded sales-404 assertion, corrected because this route
  now exists. Capacity plus corrected regressions passed 78/78. Initial extraction
  import errors were corrected before full verification. Review added pre-sale
  complete trade/audit checks and two failure cases; the final full run includes them.
  Final workspace TypeScript passed (79.70s, exit 0), zero-warning ESLint passed
  (47.02s, exit 0) and the complete production build passed (46.03s, exit 0).
  Older results below remain explicitly dated evidence.
- **Compiled browser verification (2 December 2026):** **82/82 Playwright tests**
  passed together (41 desktop / 41 mobile), zero failures, skips, flaky outcomes,
  retries or top-level errors. Report duration 381.382s; root command including
  compilation/server startup 408.49s, exit 0. New full-sale/private-accounting workflow
  passed through compiled Next in both projects, including original purchase/sale
  receipts, second-sale denial, foreign-Admin denial, absent charge endpoint and
  logout. Existing authentication, invitation, import, keyboard and 360/390/768/1440px
  light/dark regressions passed. No new UI or manual visual-review claim is made.
- **Scope deviations:** shared declared context extraction avoids duplicate receipt,
  history and ownership handling. Added a separate maximum-history fixture/test to
  verify 257 retained execution/audit records under unchanged transaction budgets.
  Existing API tests changed only superseded route-absence expectations; security
  coverage is retained. No dependencies, frontend or approved specification changes.
- **Operational limits:** actual private storage still requires separately reviewed
  v4 preparation and approved stock references. No real database was prepared. Only
  the first declared sequence is supported. Corrections, charges, capital posting,
  new sequences, UI and production screening remain deferred. No Atlas, real email,
  order, commit, push or deployment.

- **Final closeout (2 December 2026):** repository-wide formatting, explicit ADR
  formatting, whitespace/diff, credential and scope checks passed. All 366 verified
  TypeScript source fingerprints, the four approved specifications and all 419
  task-start paths outside this task remain unchanged. Generated Next declarations
  are restored to exact task-start bytes. Two credential-pattern matches are unchanged
  recognized example/test URI placeholders; environment files remain ignored.
  Branch `dev` and HEAD `e9dcc03` are unchanged; 70 accumulated pending paths remain,
  with zero staged. All prior uncommitted work is preserved. Task ports 3100/4100
  are closed; only the resolved, verified task-owned disposable database directory
  was removed. No Atlas, actual order, real email, commit, push or deployment.

### First Phase 11D-4 stage exact task inventory

37 task files (12 created / 25 modified), preserving all prior work.

Created:

- `docs/adr/0021-declared-full-sale-and-accounting-lifecycle.md`
- `packages/contracts/src/declared-closures.test.ts`
- `packages/contracts/src/declared-closures.ts`
- `packages/database/src/portfolio-closures.ts`
- `packages/database/src/portfolio-declared-context.ts`
- `packages/strategy-core/src/declared-closures/index.test.ts`
- `packages/strategy-core/src/declared-closures/index.ts`
- `tests/e2e/closures.spec.ts`
- `tests/integration/closures-api.test.ts`
- `tests/integration/declared-closures-capacity.test.ts`
- `tests/integration/declared-closures.test.ts`
- `tests/support/declared-closure-fixtures.ts`

Modified:

- `AGENTS.md`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/modules/portfolio/purchases.ts`
- `apps/api/src/modules/portfolio/service.ts`
- `apps/api/src/routes/v1/trades.ts`
- `docs/project_status.md`
- `packages/contracts/src/declared-purchases.ts`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/contracts/src/trade-api.test.ts`
- `packages/contracts/src/trade-api.ts`
- `packages/contracts/tests/declared-fixtures.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-purchases.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/index.ts`
- `tests/integration/portfolio-api.test.ts`
- `tests/integration/portfolio-repository.test.ts`
- `tests/integration/trades-api.test.ts`
- `tests/support/declared-purchase-fixtures.ts`

## Phase 11D-3 declared purchases and private reads - 1 December 2026

- **Implementation:** separate declared-purchase fold and additive browser-safe
  record/receipt/API contracts; owner-private POST buys plus trade/list/audit/position
  reads. Initial and additional purchases use shared exact arithmetic; declarations
  remain USER_DECLARED, UNVERIFIED, UNASSESSED and non-actionable. Allocation targets
  and accepted trigger references are unchanged. UNKNOWN units fail without writes;
  an explicit positive initialized allocation is required. Sales, charge updates,
  capital application, financial UI and production screening remain excluded.
- **Persistence:** explicit storage v3 supports strict and declared records in existing
  private collections, guarded model writes, bounded full-ledger replay, live membership,
  six revision checks, atomic receipts/audits and durable unknown-commit recovery.
  Recognized v1/v2 upgrades remain dry-run-first/operator-controlled; no Atlas command
  was run. ADR 0020 records canonical API additions and the supported 256-buy history.
- **Final application verification (1 December 2026):** workspace TypeScript,
  zero-warning ESLint and production build passed. **2,205/2,205 Vitest across
  110 files** passed, including **77 new tests** (22 contracts, 15 pure-fold,
  38 repository/API and two storage-upgrade cases). Zero failures, skips or unhandled
  errors; duration 635.36s, native command exit 0. **80/80 compiled Playwright**
  passed (40 desktop / 40 mobile), zero failures/skips/flaky outcomes/retries or
  top-level errors; report duration 327.104s, native command duration 356.19s, exit 0.
  The new purchase/additional-buy/receipt/private-read/audit/foreign-Admin-denial/logout
  workflow passed through Next in both projects. Existing 360/390/768/1440px,
  light/dark, keyboard, login, authorization, invitation and import regressions passed.
  Full production build command duration 72.23s. No dependencies or public UI changed.
- **Development fixes:** initial Zod DTO-composition and strict test-type errors were
  corrected. A focused run passed 48/49; its failure attempted a Mongoose-immutable
  family change, corrected using explicit disposable native setup. A broader run
  passed 167/168; unimplemented sales returned 401 due to router-wide guards, fixed
  by guarding only implemented trade routes. Initial lint's unused test import was
  removed. No assertion, production budget or timeout was weakened.
- **First full run:** 2,196 tests across 109 files passed, but the login-page test
  worker failed to start because OneDrive locked the installed undici dependency
  (`EBUSY`). Vitest reported one unhandled infrastructure error and exit 1; this
  is not a complete passing run. The dependency is independently readable again.
  The full unchanged rerun passed as recorded above; no assertion, timeout or budget
  was weakened.
- **Preservation:** prior Phase 11C/11D-2 work remains uncommitted on `dev`; four
  specifications and strict reducers/authentication runtime/lockfile match their
  task-start fingerprints. Credentials are not printed. Environment files remain
  ignored; credential scan matches are only existing placeholders/synthetic test URI.
  No Atlas access, real data, email, broker order, commit, push or deployment.

- **Final closeout:** **39 task files (18 created / 21 modified)**; full workspace
  formatting, explicit ADR formatting, whitespace/diff and credential checks passed
  on 1 December 2026. All 355 verified TypeScript fingerprints and four approved
  specifications match; generated Next declarations are restored exactly. Two scan
  matches are recognized existing example/test URI placeholders; no new credentials.
  All other task-start paths remain unchanged. Zero staged files; branch `dev` and
  HEAD `e9dcc03` unchanged. Task ports 3100/4100 are closed and only the verified
  task-owned disposable database directory was removed. No Atlas operation or delivery.
- **Limitations:** real private storage still needs separately reviewed v3 preparation
  and server-approved stock references. No actual database was prepared. Only the first
  declared open sequence and at most 256 purchases are supported. Non-null trigger
  links, UNKNOWN units, incompatible references/strict streams, incomplete accounting
  or corrupt history fail closed. No purchase UI, sales, charge corrections/finalization,
  capital application or production screening is enabled.

### Phase 11D-3 exact task file inventory

- `AGENTS.md`
- `apps/api/src/app.ts`
- `apps/api/src/cli/portfolio-prepare.test.ts`
- `apps/api/src/middleware/error-handler.ts`
- `apps/api/src/modules/portfolio/README.md`
- `apps/api/src/modules/portfolio/http-security.ts`
- `apps/api/src/modules/portfolio/purchases.ts`
- `apps/api/src/modules/portfolio/service.ts`
- `apps/api/src/routes/v1/portfolios.ts`
- `apps/api/src/routes/v1/trades.ts`
- `apps/api/tests/portfolio-fixture.ts`
- `docs/adr/0020-declared-purchase-persistence.md`
- `docs/project_status.md`
- `packages/contracts/src/declared-purchases.test.ts`
- `packages/contracts/src/declared-purchases.ts`
- `packages/contracts/src/index.ts`
- `packages/contracts/src/portfolio.ts`
- `packages/contracts/src/trade-api.test.ts`
- `packages/contracts/src/trade-api.ts`
- `packages/contracts/tests/declared-fixtures.ts`
- `packages/database/README.md`
- `packages/database/src/portfolio-models.ts`
- `packages/database/src/portfolio-purchases.ts`
- `packages/database/src/portfolio-record-schemas.ts`
- `packages/database/src/portfolio-repository.ts`
- `packages/database/src/portfolio-storage.ts`
- `packages/strategy-core/README.md`
- `packages/strategy-core/src/declared-purchases/index.test.ts`
- `packages/strategy-core/src/declared-purchases/index.ts`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/index.ts`
- `tests/e2e/purchases.spec.ts`
- `tests/integration/declared-purchases.test.ts`
- `tests/integration/portfolio-api.test.ts`
- `tests/integration/portfolio-repository.test.ts`
- `tests/integration/portfolio-storage.test.ts`
- `tests/integration/trades-api.test.ts`
- `tests/support/auth-api-server.ts`
- `tests/support/declared-purchase-fixtures.ts`

## Phase 11D-2 policy and arithmetic foundation - 1 December 2026

- **Final implementation:** ADR 0019 records all eight approved defaults. Browser-safe
  declared-recording contracts remain separate from strict/persisted schemas. Shared
  exact purchase/target, gain/reinvestment and serialization arithmetic is reused by
  strict reducers without changing evidence, session, chronology, target-touch or
  closure gates. No declaration reducer, financial API, storage upgrade, trade,
  declared closure, charge mutation or capital application is activated.
- **Final application verification:** **2,128/2,128 Vitest across 105 files**, including
  **55 new tests (35 contracts / 20 arithmetic and strict regressions)**; **78/78
  compiled Playwright (39 desktop / 39 mobile)**. Both final suites have zero failures
  or skips; browser run has zero flaky outcomes/retries. Vitest duration **1019.18s**;
  browser report duration **369.40s**, command duration **405.05s**, native exit 0.
  Workspace TypeScript, final strategy types, full/final scoped zero-warning ESLint
  and production build passed. No UI, locator, timeout or production-budget change
  was made for the earlier intermittent failures, which are retained below.
- **Final scope:** 15 Phase 11D-2 files (five created, ten modified), within 38 pending
  repository paths including preserved Phase 11C work. No new dependency, API route,
  database model/index/validator or configuration change. Four approved specifications
  are unchanged. Next.js generated declarations were restored exactly; test ports
  are closed and the exact task-owned disposable D: directory has been removed.
- **Closeout:** full workspace formatting, explicit ADR formatting, whitespace/diff,
  credential-pattern and source-preservation checks passed on 1 December 2026.
  All 28 tested TypeScript fingerprints remain unchanged; four approved specification
  hashes match; local environment files remain ignored/untracked; zero staged paths
  and credential-pattern matches. Branch `dev` and HEAD `e9dcc03` are unchanged.
  No Atlas access, real records/import/email, commit, push or deployment.

### Phase 11D-2 files

Created:

- `docs/adr/0019-user-declared-transaction-recording.md`
- `packages/contracts/src/manual-recording.ts`
- `packages/contracts/src/manual-recording.test.ts`
- `packages/strategy-core/src/math/portfolio.ts`
- `packages/strategy-core/src/math/portfolio.test.ts`

Modified:

- `AGENTS.md`
- `docs/project_status.md`
- `packages/contracts/src/index.ts`
- `packages/strategy-core/src/index.ts`
- `packages/strategy-core/src/index.test.ts`
- `packages/strategy-core/src/positions/index.ts`
- `packages/strategy-core/src/capital-allocation/index.ts`
- `packages/strategy-core/README.md`
- `packages/database/README.md`
- `apps/api/src/modules/portfolio/README.md`

The export-inventory test is an explained verification-driven addition: it retains
an exact expected namespace list and reserved-strategy checks, adding only the
approved arithmetic namespace and function assertions. Module guides were updated
to remove stale policy-approval blockers; their financial implementations stay deferred.

### Verification chronology (including earlier unsuccessful attempts)

- Owner explicitly approved all eight Phase 11D-1 recommended defaults. ADR 0019
  documents the separate user-declared bookkeeping policy, exact units/evidence
  boundaries, declared full-closure policy and later explicit capital outcome.
- Implementation scope is additive browser-safe contracts, shared pure arithmetic
  extraction and regression tests. No APIs, financial state transitions, storage
  upgrade, declarations, closures or capital application are implemented here.
- Existing 29 pending Phase 11C paths were fingerprinted before edits and preserved.
  Verification was pending at the implementation start; older Phase 11C results
  below remain dated evidence, separate from this phase's actual results.
- Initial focused verification passed 349/349 tests across six files. Workspace
  TypeScript and zero-warning ESLint passed; formatting, explicit ADR and diff checks
  passed. A local log-wrapper Unicode output issue was corrected; native TypeScript
  itself exited 0. Windows newline conversion in edited Markdown was also corrected.
- First full Vitest run: **1,837 passed / 28 failed / 263 skipped out of 2,128**,
  **89 passed / 16 failed files out of 105**, 853.88s test duration, native exit 1.
  All 55 new tests passed. Fourteen integration files encountered MongoDB's explicit
  524,288,000-byte minimum-disk-space check on C:. An existing replay permission
  subprocess exceeded its unchanged 10s test budget. The explicit root export inventory
  also needed the newly approved portfolioArithmetic namespace; its exact list and
  function assertions were updated without removing reserved-module checks.
- Complete recovery uses the same application code and assertions with the corrected
  export inventory and task-owned D: fixture temporary storage. No transaction/parser/
  test budgets or production configuration changed. Only two verified regenerable
  Next.js cache directories were removed to recover system-drive build space;
  all source/specifications and existing project changes were preserved.
  Full recovery, production build and compiled Playwright were pending at that point.
- First D: recovery completed **2,127 passed / one failed / zero skipped out of
  2,128**, **104 passed / one failed files out of 105**, 897.09s test duration,
  native exit 1. Disk-space setup failures cleared; all 55 new tests, the corrected
  export catalog and the unchanged replay permission test passed. The only failure
  was the existing import-runner preview setup returning 503 instead of 200.
- That exact runner case passed unchanged in an isolated diagnostic (one passed,
  17 intentionally filtered tests, 8.10s). A final complete, unfiltered D: run now
  uses the same 28 fingerprinted TypeScript sources and already-built packages;
  no application change or limit increase was made for the intermittent 503.
- Final complete unfiltered Vitest passed **2,128/2,128 tests across 105 files**,
  **zero failures/skips/pending/TODO**, **1019.18s** test duration, native exit 0.
  All 55 new tests and all prior failures passed together. The final run used the
  unchanged 28 TypeScript source fingerprints, including the exact export inventory
  correction, on disposable D: storage. No application code, timeout, assertion or
  production budget was altered to clear environmental failures. Final targeted
  types/lint, production build, compiled browser verification and closeout checks
  are now running/pending; earlier failed attempts remain recorded above.
- Final strategy-package TypeScript and scoped zero-warning ESLint passed after
  the export-test correction (12.39s and 28.28s). Complete workspace production build
  passed, native exit 0, 99.17s. It retains the existing route inventory and no new
  financial HTTP route. Full compiled Playwright is now running with retries disabled,
  cached Chromium, mocked email and disposable D: fixtures.
- First complete compiled Playwright run: **76 passed / two failed / zero skipped**,
  retries disabled, native exit 1 (833.61s command duration; browser summary 13.3m).
  Both failures were existing desktop import tests: the mocked blocked-preview
  assertion found a request still in progress before its button rendered, and an
  anonymous page navigation exceeded the unchanged 30s test limit. Their mobile
  counterparts and the direct import/proxy/authorization cases passed. No UI, locator,
  application code or timeout changes were made. A second complete compiled run is
  being executed unchanged; first-run diagnostics are retained under ignored tooling.
- No Atlas access, real records/import/email, commit, push or deployment.

## Phase 11C private planning APIs — 1 December 2026

- **Final outcome:** Seven private planning/metadata routes implemented with explicit
  DTOs, live server-owned identity, owner/family/parent isolation, CSRF/Origin/no-store,
  revision fencing and durable UUID receipts. Exact initial targets reuse the pure
  initializer, require approved ACTIVE stock references, and create no trades,
  positions, capital outcomes or accepted triggers. Storage preparation stays explicit.
- **Final verification:** 2,073/2,073 Vitest across 103 files and **78/78 compiled
  Playwright** (39 desktop/39 mobile) passed. Playwright duration **428.19s / 7.1m**,
  native exit 0, with zero failures/skips/flaky tests/retries. Existing four widths
  (360/390/768/1440), both themes, keyboard and auth/invitation/import proxy flows
  remain verified. Workspace production build, TypeScript, post-harness tools check,
  zero-warning ESLint, workspace/ADR formatting and whitespace checks passed.
  Prior failed/incomplete attempts and the startup-only fixture fix are retained below.
- Both task-owned browser ports closed; generated Next declarations restored.
  Final audit confirms all 21 tested source fingerprints unchanged, exactly 29 pending
  paths, no staged paths, no credential-pattern matches, and no approved-specification
  or frontend diffs. Local environment files remain ignored/untracked. The two
  explicitly verified task-owned temporary test directories were cleaned after all
  their database processes stopped; unrelated processes/files were preserved.
  No Atlas access, real preparation/records/import/email, commit, push or deployment.
  No frontend/source-specification edits or new external dependencies. Only the internal
  database-to-strategy workspace link was added. This is locally verified planning
  infrastructure, not production trading readiness.

- Started from clean `dev` at `e9dcc03`. Implementing owner-private portfolio
  create/list/detail/rename and initial stock-allocation APIs. No destructive lifecycle,
  portfolio UI, transaction recording or production screening activation.
- Reusing existing session/CSRF/Origin and owned database runtime, transactional
  fences/receipts and exact capital policy. Extracted the existing pure initial-target
  projection so planning needs no invented execution/calendar basis. Added one
  internal database-to-strategy workspace dependency; pnpm reused installed packages
  (zero downloads). No external dependency/version changes.
- Stock initialization requires ACTIVE metadata and an exact server-owned approved
  reference fingerprint. No synthetic reference seeding or screening requirement.
  Native audit validators gain a recognized explicit v1-to-v2 preparation upgrade;
  ordinary requests fail closed until storage is prepared. No Atlas command was run.
- Verification is in progress; earlier Phase 11B results below are dated evidence,
  not a claim that this implementation has passed those checks.
- First focused run passed **222/222 across seven files in 214.67s**, native exit 0.
  First TypeScript run failed on the CLI test's old storage-version literal; updated
  the fixture for v2 and the additive upgrades report. Additional live-revocation,
  uncertainty, empty-stream and pagination tests were added after this focused run;
  their final verification is still pending.
- Second TypeScript run passed all package/application checks but found two
  integration-helper type errors (unknown request body and inferred UUID-literal key).
  Corrected only those helper annotations. Final complete `pnpm typecheck` and
  zero-warning `pnpm lint` passed, native exit 0. Full serial Vitest is now running.
- Scope is 28 files (seven created, 21 modified), excluding generated Next declaration
  noise, which will be restored after compiled verification. Preliminary scoped
  credential-pattern review found no matches; four approved specifications and all
  frontend source are unchanged. This is not a production readiness claim.
- First complete serial Vitest run: **2,066 passed / three failed out of 2,069
  collected tests**, **99 passed / four failed files out of 103**, **1,098.28s**,
  native exit 1. A workspace component file failed to load with an EBUSY dependency
  read, omitting its four tests. Existing import/generation preview requests returned
  503 in two tests; an existing reference idempotency test hit a MongoDB commit time
  limit. All **59 new Phase 11C tests passed**, including 39 API tests. Investigating
  unchanged affected files before a full rerun; no guards/budgets/assertions weakened.
- Unchanged four-file diagnostic: **68 passed / one failed out of 69 tests**, three
  passed/one failed files, **320.00s**, native exit 1. All original failures passed;
  a different existing generation-reader case exceeded its unchanged 30s test budget.
  No application/security/assertion change was justified by these non-repeating
  failures. Complete unchanged Vitest rerun now uses task-owned D: temporary storage
  for disposable fixtures; already-built packages and all source fingerprints remain
  identical. No test is filtered/skipped and no time/resource limit is increased.
- The D: rerun passed all generation tests, but the next replica-set process failed
  its default 10s launch deadline (loopback ECONNREFUSED), preventing 33 import tests
  from starting. Interrupted that already-invalid task-owned run; it is not a passing
  result. Installed library declarations confirm `instanceOpts.launchTimeout` is the
  process-start allowance. Added an explicit **60s disposable test-process startup**
  allowance in `tests/support/mongo.ts`; this is an explained extra test-harness file.
  Production transaction/commit, parser and 30s individual-test budgets are unchanged.
  Full verification must rerun after this test-only change.
- Final complete serial Vitest passed **2,073/2,073 tests across 103 files in
  678.99s**, native exit 0, with **zero failures, skipped/pending or TODO tests**.
  All 59 new Phase 11C tests passed: 39 API, 18 contract, one pure initialization
  and one shared-runtime lifecycle case. All earlier failures passed together in
  this complete run. No production code, assertion or production budget was changed
  to address those environmental failures; only disposable process startup changed.
  Complete workspace production build passed, native exit 0. Browser and final audit
  results were still pending at that point and are now recorded in the final outcome.
- Final application/package TypeScript remains passed; post-harness `tsc -p
tsconfig.tools.json --noEmit` and full zero-warning ESLint also passed, native exit 0.
  The new full run fingerprints all 21 changed TypeScript/TSX files. Final scope is
  **29 files (seven created, 22 modified)** including the explained startup fixture.
  - Created `apps/api/src/modules/portfolio/service.ts`,
    `apps/api/src/modules/portfolio/README.md`, `apps/api/src/routes/v1/portfolios.ts`,
    `packages/contracts/src/portfolio-api.ts`, `packages/contracts/src/portfolio-api.test.ts`,
    `tests/integration/portfolio-api.test.ts` and
    `docs/adr/0018-private-portfolio-and-allocation-apis.md`.
  - Modified `AGENTS.md`, `docs/project_status.md`, `apps/api/src/app.ts`,
    `apps/api/src/server.ts`, `apps/api/src/middleware/error-handler.ts`,
    `apps/api/src/modules/README.md`, `apps/api/src/modules/auth/runtime.ts`,
    `apps/api/src/modules/auth/runtime.test.ts`, `apps/api/src/cli/portfolio-prepare.test.ts`,
    `packages/contracts/src/capital-allocation.ts`, `packages/contracts/src/portfolio.ts`,
    `packages/contracts/src/index.ts`, `packages/database/README.md`,
    `packages/database/package.json`, `packages/database/src/portfolio-models.ts`,
    `packages/database/src/portfolio-repository.ts`, `packages/database/src/portfolio-storage.ts`,
    `packages/strategy-core/src/capital-allocation/index.ts`,
    `packages/strategy-core/src/capital-allocation/index.test.ts`, `pnpm-lock.yaml`,
    `tests/integration/portfolio-repository.test.ts` and `tests/support/mongo.ts`.

## Git delivery — 1 December 2026

- Reviewed the accumulated 47-file Phase 10D/10E-2/10F-2 and Phase 11B bundle on
  `dev`, starting at `ab48943`. User explicitly authorized commit/push after review.
  Committed as `706c02e` — `feat: add manual trading engines and private portfolio storage`.
  Pushed to GitHub `origin/dev` and independently verified the exact remote hash
  `706c02ee6e09ac211bee739dac721c3e72085124`. Working tree was clean after that push;
  this follow-up status record documents the observed delivery. `main` remains unchanged.
- All 37 tested pending TypeScript/TSX sources match the final Phase 11B test-start
  fingerprints. Retained the actual 1 December results: 2,014/2,014 Vitest and
  78/78 compiled Playwright, TypeScript, ESLint and production build passed.
  Application suites are not rerun for this delivery-only status update.
- Delivery diff/credential-pattern review passed. No local environment, original
  market/workbook data, generated outputs, caches, reports or credentials are in the
  delivery set. Approved specifications, application routes/UI and lockfile are unchanged.
- Delivery workspace/ADR formatting and staged whitespace, 47-path scope and
  credential-pattern checks passed. No deployment, Atlas operation, email or
  production activation occurred. The current CI triggers main pushes/PRs, so a
  direct dev push does not establish a remote CI pass; none is claimed.

## Phase 11B private storage foundation — 1 December 2026

- Explicitly approved foundation only. Preserved all 28 pre-existing pending files on
  `dev` at `ab48943` with an ignored local fingerprint manifest. Added private contracts,
  ten model definitions, explicit preparation/verification and internal session-owned
  metadata/stream-control repositories. No portfolio/trade HTTP route or financial
  command adapter is implemented. Phase 11D user-declared recording policy remains deferred.
- Existing metadata/BSON mapping receives optional private ID/Decimal128 mapping;
  defaults remain unchanged. Existing transaction logic and canonical hashing are reused.
  Earlier dated evidence below is retained separately from this phase's checks.
- Focused verification: **125/125 tests across five files passed in 24.48s**, native
  exit 0. The first focused run had two CLI mock failures (61/63 passed); corrected
  the Promise-returning disconnect mock. The next had four assertion-message failures
  (118/122 passed): existing insertMany guards correctly refused writes; aligned the
  tests with their actual static error. No production guard was weakened. Added native
  non-finite Decimal128 rejection. An initial tools typecheck caught two optional
  validator accesses in tests; corrected the tests. Final workspace TypeScript and
  zero-warning ESLint passed, native exit 0. Complete serial Vitest passed
  **2,014/2,014 tests across 101 files in 630.30s**, native exit 0, with **zero
  failures, skipped/pending or TODO tests**. All 125 new Phase 11B tests passed.
  Workspace production build passed, native exit 0. Complete compiled Playwright
  passed **78/78** (39 desktop, 39 mobile) in **318.55s / 5.3 minutes**, native exit 0,
  with **zero failures, skips, flaky tests or retries**. Browser checks retain both
  roles, responsive widths 360/390/768/1440, both themes, keyboard controls,
  authentication/invitation flows and import/proxy regressions. Test servers closed
  ports 3001/4001; generated Next declarations were restored.
- Added ADR 0017 and database module guidance. Receipts are parent-scoped even for
  CREATE recovery through a server-derived owner/family/key ID namespace; all other
  private queries retain authorized parent scope. Unknown commits use durable reads
  and retain the original UUID/intent. Only technical stream fences can advance;
  financial revisions, allocation targets and accepted triggers are not posted.
- Storage lifecycle is explicit/dry-run-first, with read-only metadata verification,
  strict native validators, unique/partial indexes and no audit/receipt TTL. All
  ordinary model writes are blocked. Synthetic fixture adapters alone insert financial
  examples in owned disposable replica sets; no real account, trade or reconciliation
  was created. Representation/evidence labels are not approval or broker verification.
- No dependencies or lockfile changes. The four specifications, existing strategy
  implementations and public/private UI remain unchanged by Phase 11B. No Atlas
  access, real preparation/import, email, production screening activation, commit,
  push or deployment. Real storage preparation, backup/restore, financial command
  adapters, recording policy and reconciliation remain unverified/deferred.
- Phase 11B is ready to close; Phase 11C metadata API implementation requires
  separate scope approval. Production readiness is not claimed.
- Final workspace formatting, explicit ADR formatting and Git whitespace/diff checks
  passed, native exit 0. Scoped credential-pattern checks found no matching secrets
  across all 47 pending paths; local environment files remain ignored/untracked.
  All 37 tested pending TypeScript/TSX sources retain their test-start fingerprints.
  Of the 28 prior pending files, 25 are byte-identical; only the guide, status and
  additive contracts export changed as intended. No approved-specification, lockfile,
  authentication/runtime composition or UI diff was introduced by this phase.
  Nothing is staged; branch remains `dev`. No test server was left running.
- Phase 11B inventory: **22 files** (14 created, eight modified), excluding generated
  Next declaration noise, which is restored after compiled verification.
  - Created `packages/contracts/src/portfolio.ts`,
    `packages/contracts/src/portfolio.test.ts`,
    `packages/contracts/tests/portfolio-fixtures.ts`,
    `packages/database/src/portfolio-models.ts`,
    `packages/database/src/portfolio-models.test.ts`,
    `packages/database/src/portfolio-storage.ts`,
    `packages/database/src/portfolio-repository.ts`,
    `packages/database/README.md`, `apps/api/src/cli/portfolio-prepare.ts`,
    `apps/api/src/cli/portfolio-prepare.test.ts`,
    `tests/support/portfolio-fixtures.ts`,
    `tests/integration/portfolio-storage.test.ts`,
    `tests/integration/portfolio-repository.test.ts` and
    `docs/adr/0017-private-portfolio-storage-foundation.md`.
  - Modified `packages/contracts/src/index.ts`, `packages/database/src/index.ts`,
    `packages/database/src/models/market-contract-schema.ts`,
    `packages/database/src/market-validators.ts`, root `package.json`,
    `apps/api/package.json`, `AGENTS.md` and this status record. Existing pending
    strategy source/fixtures and ADRs 0014–0016 remain unchanged by Phase 11B.

## Phase 10F-2 synthetic replay — 30 November–1 December 2026

- Preserved the existing uncommitted Phase 10D/10E-2 bundle on `dev` at `ab48943`.
  Added a pure single-stock multi-week/multi-sequence replay, additive browser-safe
  contracts, excluded synthetic fixtures, narrow read-only trigger/capital validators,
  ADR 0016 and development guidance. No dependencies, application/API/database changes
  or approved-specification edits.
- Results explicitly retain SYNTHETIC_REVISED_HISTORY and false point-in-time,
  actionable and production-screening flags. Underlying algorithms/reducers are reused.
  Each calculation receives a historical prefix, and RAW execution observations keep
  their own lineage/unit binding. Supplied synthetic gates are mathematically checked;
  no authority or production READY evidence is manufactured by the replay.
- Explicit ordered envelopes and prerequisite IDs preserve idempotency and conflicts.
  Manual position/capital synchronization is atomic in the proposed state; failed
  steps retain the last consistent prefix and original failed/unprocessed tail.
  Existing history bounds remain intact, with no pruning or unrestricted five-year claim.
- First focused run: **36 passed, one failed** across 37 strategy tests in **23.51s**,
  native exit 1. The assertion expected 105.70 instead of the existing weekly engine's
  canonical 105.7; corrected the fixture expectation without changing financial rules.
  Expanded run: **402 passed, one failed across seven files** in **39.91s**, native
  exit 1. The stale fixture incorrectly had equal latest/expected sessions and was
  correctly rejected by the existing contract; corrected the fixture. Initial TypeScript
  passed, native exit 0. Final expanded run passed **409 with one timeout across
  410 tests/seven files** in **144.50s**: the complete audit-catalogue scenario exceeded
  the five-second default at 7.3s, then passed alone (one run, 49 filtered/skipped).
  Its local deadline is now 15s, with assertions and production/history bounds unchanged.
  The 30 November workspace TypeScript check passed, native exit 0. ESLint found two
  unused imports; removed them and the corrected lint run passed with zero warnings.
  Workspace formatting also passed. Complete final verification is recorded below.
- Verification caught and fixed a replay orchestration defect: historical evaluation
  must retain the supplied calendar completion watermark, never advance it to a
  requested session. Added separate weekly-candidate and RAW-execution regressions;
  failure preserves the accepted reference and synchronized position/capital prefix.
- First complete run: **1,872 passed, four failed out of 1,876 collected tests**,
  **90 passed/four failed files**, **two worker startup errors**, in **1,374.86s**,
  native exit 1. All 86 new replay tests passed. Existing failures were a read-only
  snapshot assertion, a MongoDB operation time limit and two component deadlines;
  locked dependency reads prevented two files from loading. No skipped/TODO tests
  were reported, but this was not a complete pass.
- An isolated disposable diagnostic reproduced the snapshot race: two synthetic
  sessions valid under the frozen authority clock were already expired under the
  host clock; MongoDB TTL deleted both (2 -> 0). Corrected only the shared test
  fixture expiry to remain valid under both clocks. This additional file is an
  explained verification-driven deviation; application auth, TTL indexes and
  authorization checks are unchanged. A complete rerun is underway, retaining
  existing application-test deadlines and worker isolation.
- Complete corrected Vitest rerun on 30 November passed **1,889/1,889 tests across
  96 files** in **645.15s**, native exit 0: **zero failures, skips, TODOs or worker
  errors**. All 86 new tests (50 replay, 36 contracts) and the existing 1,803 passed
  together. The two existing component deadlines and worker isolation were unchanged;
  previously locked files loaded and passed. Verification paused when automatic
  approval review could not run because of a credit limit, before the next command
  executed. Resumed on 1 December: all 22 tested TypeScript fingerprints still match.
  TypeScript/build/lint and compiled Playwright were pending at the pause; their
  dated completion results follow.
- On 1 December, final workspace TypeScript, production build and ESLint passed,
  each native exit 0, with zero lint warnings. First compiled Playwright run passed
  **77/78**, with one mobile CSV case failing a five-second confirmation-button
  assertion while the captured page still showed validation in progress. Duration
  **399,123.778 ms**, native exit 1: no skips, flaky results, automatic retries or
  global errors. No application or test changes were made for this failure; a full
  compiled rerun used disposable 3001/4001 servers with unchanged deadlines.
- Final compiled Playwright rerun on 1 December passed **78/78** (**39 desktop,
  39 mobile**) in **373,607.949 ms**, native exit 0: **zero failures, skips,
  flaky results, retries or global errors**. No application/browser-test changes
  were needed after the transient CSV assertion timeout. Existing light/dark,
  360/390/768/1440px, keyboard/focus/overflow, authentication, invitation and import
  regressions passed. No new UI or separate manual visual review is claimed.
  Both test ports were released and the generated Next declarations were restored.
- Workspace and explicit ADR formatting, diff and scoped security/isolation checks
  passed on 1 December, native exit 0. All **28 pending files**, including preserved
  Phase 10D/10E-2 work, have **zero high-confidence credential matches**. All **22
  tested TypeScript fingerprints** remain unchanged. No prohibited runtime/float
  patterns, application replay consumers or built test-authority producers were found.
  The four approved specifications, application/database/dependency files are unchanged;
  backend `.env` remains ignored and untracked. No files are staged or delivered.
  Final documentation-only status edits do not imply application suites reran afterward.
  Phase 10F-2 is ready to close; Phase 11 requires separately approved discovery/scope.
- Verified golden first-sequence amounts in the initial focused run: cost 408.50,
  mean 102.125, exact target 108.2525, proceeds 436, charges seven, net 20.50,
  increment 41/6, posted 6.83, allocation 1000 -> 1006.83. A second synthetic sequence
  adds two to reach 1008.83. These are mathematical fiction, not real trading results.
- No Atlas, real imports/signals/trades, emails, commit, push or deployment. Real
  point-in-time evidence, execution/charge authority, persistence/CAS, private replay
  storage/APIs, reconciliation, compaction and production activation remain deferred.
- Phase 10F-2 changes 17 files (six created, 11 modified), including the explained
  disposable-fixture correction and preserving the prior Phase 10D/10E-2 bundle:
  - Created `packages/contracts/src/replay.ts`,
    `packages/contracts/src/replay.test.ts`,
    `packages/strategy-core/src/replay/index.ts`,
    `packages/strategy-core/src/replay/index.test.ts`,
    `packages/strategy-core/tests/replay-fixtures.ts` and
    `docs/adr/0016-synthetic-trading-replay.md`.
  - Modified `packages/contracts/src/index.ts`,
    `packages/strategy-core/src/index.ts`, `packages/strategy-core/src/index.test.ts`,
    `packages/strategy-core/src/darvas/index.ts`,
    `packages/strategy-core/src/darvas/index.test.ts`,
    `packages/strategy-core/src/darvas/lifecycle.ts`,
    `packages/strategy-core/src/capital-allocation/index.ts`,
    `tests/support/governance-fixtures.ts`, `packages/strategy-core/README.md`,
    `AGENTS.md` and `docs/project_status.md`.

## Phase 10E-2 capital accounting — 30 November 2026

- Preserved the existing uncommitted Phase 10D changes on `dev` at `ab48943`.
  Added pure capital initialization/reduction, quantity and closed-sequence assessment,
  additive browser-safe charge/accounting contracts and ADR 0015. No dependencies,
  application/API/database changes or approved-specification edits.
- Reuse the existing position ledger fold through a read-only validation helper.
  Planning allocation includes actual buy charges; missing/incomplete charges remain
  unknown. Suggestions use exact whole-share flooring and explicit total-order charge
  estimates, with signed remaining allocation and nonbinding over-allocation warnings.
- Full manual closure plus final actual charges permits explicit once-per-position
  outcome application. Exact positive net gain/3 posts HALF_UP to integer paise once,
  retaining exact fractions and rounding differences without residual pooling.
  Position averages/6% targets and the separate accepted trigger remain unchanged.
- First focused run passed **284/284 across five files** in **16.00 seconds**, native
  exit 0, covering new capital checks and existing position/contracts/export regressions.
  Corrected/expanded focused verification passed **294/294 across five files** in
  **15.99 seconds**, native exit 0: 114 new capital tests plus the existing 180
  position/contracts/export checks. Evidence reuse in later first/additional fills,
  capacity/duplicate recovery, cumulative targets and precise rounding are covered.
- TypeScript passed, native exit 0. Final ESLint passed with zero warnings and workspace
  formatting passed, native exit 0. One follow-up invocation accidentally put
  worker flags after a literal `--`; it was stopped without a completion result and
  rerun correctly. No test deadlines/configuration or application code were changed
  to mask it.
- Complete serial Vitest passed **1,803/1,803 across 94 files** in **670.96 seconds**,
  native exit 0, with zero failures, skips or TODOs. All **114 new capital tests**
  (54 strategy, 60 contracts) and the existing 1,689 tests passed together. Production
  build and the final tools/test-configuration TypeScript check passed, native exit 0.
  Final compiled Playwright passed **78/78** (**39 desktop, 39 mobile**) in
  **388,272.268 ms**, native exit 0: **zero failures, skips, flaky results, retries
  or global errors**. Existing light/dark, 360/390/768/1440px, keyboard/focus/overflow,
  authentication, invitation and import regressions passed without test changes.
  No new UI or separate manual visual review is claimed. Test servers released
  ports 3001/4001, and generated Next declarations were restored.
- Workspace formatting and explicit ADR formatting passed. Final diff and scoped
  credential checks passed across all **18 pending files**, including preserved
  Phase 10D work, with **zero high-confidence credential matches**. All **13 tested
  TypeScript fingerprints** remain unchanged. Application/database/dependency files
  and the four approved specifications are unchanged; backend `.env` stays ignored
  and untracked. No runtime capital consumer or prohibited runtime/float patterns
  were found. Final documentation-only status edits do not imply application checks
  were repeated afterward. Phase 10E-2 is ready to close.
- Phase 10E-2 changes 13 files (five created, eight modified), preserving the earlier
  Phase 10D bundle:
  - Created `packages/contracts/src/capital-allocation.ts`,
    `packages/contracts/src/capital-allocation.test.ts`,
    `packages/strategy-core/src/capital-allocation/index.test.ts`,
    `packages/strategy-core/tests/capital-fixtures.ts` and
    `docs/adr/0015-capital-allocation-and-reinvestment.md`.
  - Modified `packages/contracts/src/index.ts`,
    `packages/strategy-core/src/capital-allocation/index.ts`,
    `packages/strategy-core/src/positions/index.ts`,
    `packages/strategy-core/src/positions/index.test.ts`,
    `packages/strategy-core/src/index.test.ts`, `packages/strategy-core/README.md`,
    `AGENTS.md` and `docs/project_status.md`.
- Original external Adani exports remain unchanged and byte-identical (SHA-256
  `3062fa2d05476be603a556b266a53087200435c6948203a8d50da08817c002f7`).
  Approximate fee notes establish no exact charges, source formula or accounting parity.
- No Atlas, real transactions, email, commit, push or deployment. Real evidence authority,
  persistence/CAS, APIs/UI, post-application reconciliation, corporate-action restatement
  and production screening remain deferred.

## Phase 10D manual position engine — 30 November 2026

- Initial `dev` working tree was clean at delivered commit `ab48943`. Added pure
  position initialization and purchase/target-observation/full-sale reduction, additive
  browser-safe Zod contracts and exact immutable accounting. No dependency, application,
  database or approved-specification changes. Signal/reference state remains separate.
- Purchases use explicit manual fill evidence, exact whole-share quantities and
  executed prices; average is total purchase notional/quantity and target is exact
  average × 53/50. New purchases advance target revision and invalidate old touches.
  Standard full sales require fresh position revision, current target evidence,
  complete quantity and actual fill at/above target. Fees/net gains remain deferred.
- Verified RAW bars must match actual execution units and the frozen corporate-action/
  reference/calendar epoch. Same-day ordering and backdated insertion fail closed
  unless the standard flow has independent compatible chronology. No adjusted-price
  conversion, real evidence provider, downward exit or target-based automatic sale.
- ADR 0014, root/module guidance and status document the bounded event ledger,
  applied-command idempotency, evidence conflicts, exact serialization and later
  Phase 10E requirements. First focused check passed 121/121 tests (120 new strategy
  cases and root export regression). Expanded focused verification passed **176/176**
  across three files: **121 new strategy + 54 new contract tests**, plus the existing
  root-export test, in **7.21 seconds**, native exit 0. The independent 3,338 + 3,500
  case yields average 3,419 and target 3,624.14; recurring means, strict boundaries,
  same-day chronology and exact fractions beyond decimal-display limits pass.
- Workspace TypeScript passed, native exit 0. Scoped credential/diff checks passed:
  no high-confidence matches, no application consumer, no clock/environment/network
  or floating-point price-conversion calls in the position module. Backend environment
  is ignored/untracked and the approved specifications are unchanged. These were
  preliminary checks; final corrected-source results are recorded below.
- ESLint passed with zero warnings, native exit 0. First full serial Vitest attempt
  ended with 90 passed files, one failed suite and one uncollected file: **1,658 passed,
  18 skipped**, zero failed assertions, one unhandled worker error, native exit 1 in
  **1,207.44 seconds**. The existing import-runner replica set missed its unchanged
  10,000ms startup deadline, so its 18 tests did not run. The existing Login UI worker
  missed startup, leaving nine tests uncollected; auth API also logged slow worker
  termination. All **175 new position/contract tests passed**. No code or test-limit
  change was made to mask these failures. Recovery and complete rerun results follow.
  Failed reports remain under ignored `.tools`.
- Isolated recovery passed **50/50 across three files** in **148.21 seconds**, native
  exit 0: import runner 18, auth API 23 and Login UI 9. Their existing limits and
  application code were unchanged for recovery.
- Separate review reproduced a concrete position-engine chronology defect: a same-day
  observation could contradict the purchase's session opening frame under the same
  calendar version and incorrectly bypass the ordering guard. Added same-day session/
  opening-frame consistency validation and four regression cases, including changed
  closing times and equivalent UTC timestamp formatting. This is a Phase 10D defect
  correction, separate from the test-environment recovery. Corrected-source verification
  began with **180/180 focused tests across three files**, **125 strategy + 54 contract
  cases** and the existing root export test, in **2.85 seconds**, native exit 0. The
  independent compiled reproduction now rejects the inconsistent frame with
  SESSION_EVIDENCE_CONFLICT. The earlier full run did not cover these four new cases;
  the final complete run below includes them.
- Corrected-source TypeScript and ESLint passed, native exit 0. Complete serial Vitest
  passed **1,689/1,689 across 92 files**, **0 failures, skips or TODOs**, in **904.78
  seconds**, native exit 0. All **179 new tests** (125 strategy, 54 contracts) and all
  1,510 existing tests passed together with no unhandled errors. All eight changed
  TypeScript source fingerprints match the versions captured for this run.
- Phase 10D changes 12 files (six created, six modified):
  - Created `packages/contracts/src/positions.ts`, `packages/contracts/src/positions.test.ts`,
    `packages/strategy-core/src/positions/index.ts`,
    `packages/strategy-core/src/positions/index.test.ts`,
    `packages/strategy-core/tests/position-fixtures.ts` and
    `docs/adr/0014-manual-position-lifecycle.md`.
  - Modified `packages/contracts/src/index.ts`, `packages/strategy-core/src/index.ts`,
    `packages/strategy-core/src/index.test.ts`, `packages/strategy-core/README.md`,
    `AGENTS.md` and `docs/project_status.md`.
- Production build passed, native exit 0. First complete compiled Playwright run
  finished **76/78 passed**, **two failures**, **0 skips/flaky results/global errors**,
  in **629,422.871 ms**, native exit 1. Desktop Member logout remained Signing out
  when its existing 5,000ms navigation assertion expired; mobile CSV preview was
  still validating when its existing 5,000ms review-button assertion expired. The
  corresponding Member mobile and XLSX flows passed. Failure artifacts show pending
  operations, not wrong-role/data responses. No auth/import/UI or test-deadline changes
  were made. A fresh complete compiled rerun passed as recorded below. First reports and both
  failure contexts are preserved under ignored `.tools`.
- Final complete compiled Playwright passed **78/78** (**39 desktop, 39 mobile**) in
  **493,932.073 ms**, native exit 0, with **zero failures, skips, flaky results,
  retries or global errors**. Both initially timed-out flows passed in this run.
  Existing responsive checks cover 360/390/768/1440px, both themes and keyboard/
  focus/overflow behavior; no new UI or separate manual visual inspection is claimed.
  Managed test servers closed ports 3001/4001 afterward. Generated Next declarations
  were restored; the eight tested TypeScript source fingerprints remain unchanged.
- Final workspace formatting, explicit ADR formatting and diff checks passed, native
  exit 0. The scoped credential audit scanned all **12 changed/new files** with **zero
  high-confidence matches**; the actual backend environment remains ignored/untracked,
  approved specifications unchanged and all eight tested TypeScript fingerprints
  unchanged. No runtime consumer or prohibited runtime/float calls were found in the
  position module. Phase 10D is locally verified and ready to close; Phase 10E still
  requires separate approval. Real broker/source/calendar authority, adjusted-unit conversion,
  fee/tax/paise policy, capital/reinvestment, exception/correction workflows, persistence
  and runtime/UI integration remain outside this phase.
- No Atlas, real transactions, emails, commits, pushes or deployment.

## Phase 10B/10C delivery review — 30 November 2026

- Owner explicitly authorized committing and pushing the pending 17-file bundle to
  the existing `dev` branch. Remote fetch confirmed no divergence before delivery.
- Reviewed source edits predate the final passing 1,510/1,510 Vitest and 78/78 compiled
  Playwright runs recorded below. TypeScript, ESLint and production-build evidence
  remains the same-date implementation verification; these application checks are
  not rerun for this Git/documentation task. Formatting, diff and credential checks
  are refreshed for delivery. The initial file-lock failure and passing recovery
  remain recorded rather than being removed from the verification history.
- All 17 changed/new files passed the credential scan with zero high-confidence
  matches. Actual environment files, local tools/reports, generated files and source
  workbooks are excluded. The four approved specifications are unchanged.
- Source commit `61477ef87b8905ec5ecd98314ddf86a0d5de088d` contains the reviewed
  17-file Phase 10B/10C bundle and was pushed to `origin/dev`. An independent
  `git ls-remote` read verified the exact source commit on the remote branch.
- This follow-up documentation record captures the completed delivery. Delivery
  formatting, staged diff and credential checks passed. Application tests were not
  rerun for this documentation-only record; the passing implementation results above
  and below remain explicitly dated evidence. No
  deployment, Atlas access, real email or production screening activation is involved.
  The current workflow does not run on a direct `dev` push; no remote CI result is claimed.

## Phase 10C first-touch lifecycle — 30 November 2026

- Added browser-safe lifecycle contracts and pure candidate creation, full-prefix
  breakout observation and trigger reduction. First qualifying touch accepts the
  candidate price without a purchase; failed eligibility/timing terminally blocks
  the week. References persist across weeks and modeled external exits.
- Explicit owner/portfolio/state identity, exact inclusive Phase 10B band, pinned
  lineage, original gate/timing evidence, deterministic IDs, bounded chained history
  and frozen output clones. UNKNOWN reference history fails closed. Real EOD timing
  cannot be backdated into an intraday touch; the positive timing fixture is explicitly
  artificial. No production eligibility/timing adapter or runtime consumer is added.
- ADR 0013 and module/root guidance document causality, expiry, duplicate handling,
  capacity and deferred Phase 10D decisions. No external dependency or application,
  API, database, public-page or approved-specification changes.
- Focused verification passed 193/193 tests before three additional lifecycle cases.
  Early checks exposed TypeScript readonly/control-flow issues and two invalid STALE
  fixture shapes; corrected without weakening validation.
- Workspace TypeScript, ESLint and production build passed, native exit 0. Scoped credential checks
  found zero high-confidence matches; actual backend environment is ignored and
  untracked. The four specifications are unchanged and neither app consumes the
  lifecycle functions.
- First complete Vitest attempt: 89/90 files passed, 1,493 executed assertions passed,
  zero failed/pending/TODO assertions, native exit 1 in 1,061.31 seconds. The existing
  `apps/api/src/cli/market-reference-tools.test.ts` suite failed before collecting its
  17 tests because Windows returned EBUSY opening a `whatwg-url` dependency. All
  102 new tests passed (77 strategy, 25 contracts). No application, dependency or
  test-budget changes were made. Isolated recovery passed **17/17** in **2.33 seconds**,
  native exit 0, and the complete rerun below passed without source changes.
  Initial root formatting flagged only the edited status table; its formatting is
  corrected in the final documentation pass. Failed-run reports are retained under
  ignored `.tools` alongside the passing recovery/final-suite reports.
- Final complete serial Vitest run passed **1,510/1,510 across 90 files**, **0 failures,
  skips or TODOs**, in **550.65 seconds**, native exit 0. All **102 new tests**
  (77 strategy, 25 contracts) and all 1,408 existing tests passed together. Exact
  HIGH equality, both inclusive band boundaries, just-outside values, terminal
  first-touch blocking, reference persistence, matching lineage, special-session
  expiry, causality failures, duplicates, immutable output and capacity checks pass.
- Complete compiled Playwright passed **78/78** (**39 desktop, 39 mobile**), **0 failures,
  skips, flaky tests, retries or global errors**, in **377,144.847 ms**, native exit 0.
  Existing 360/390/768/1440px light/dark, keyboard/focus, overflow, authentication,
  ownership, invitation and import regressions passed. No new UI or manual visual
  inspection is claimed. Test-owned ports 3001/4001 are closed.
- Phase 10C touches 13 files relative to discovery (six created, seven updated),
  preserving all 11 pre-existing Phase 10B paths; the combined reviewed bundle is 17 files:
  - Created `packages/contracts/src/darvas-lifecycle.ts`,
    `packages/contracts/src/darvas-lifecycle.test.ts`,
    `packages/strategy-core/src/darvas/lifecycle.ts`,
    `packages/strategy-core/src/darvas/lifecycle.test.ts`,
    `packages/strategy-core/tests/trigger-fixtures.ts` and
    `docs/adr/0013-darvas-trigger-lifecycle.md`.
  - Updated `packages/contracts/src/index.ts`,
    `packages/strategy-core/src/darvas/index.ts`,
    `packages/strategy-core/src/darvas/index.test.ts`,
    `packages/strategy-core/src/index.test.ts`, `packages/strategy-core/README.md`,
    `AGENTS.md` and `docs/project_status.md`.
- Final root and explicit ADR 0012/0013 formatting, diff and scoped credential checks
  passed, native exit 0. All 17 combined changed/new files were scanned with zero
  high-confidence credential matches. Backend environment remains ignored/untracked;
  the four specifications are unchanged. Generated Next declarations are restored
  to discovery state. No
  functional code changed after the passing complete Vitest run began. Pure state
  metadata is not authority: real provenance/calendar/EOD and attainable causal
  timing evidence remain external gates. Persistence/CAS, history retention beyond
  256 events, transaction/quantity/target/fees/capital rules, corporate-action and
  exceptional-sale reconciliation, live-state adoption and replay remain later scope.
- No Atlas, real data/signals/trades/emails or deployment. The implementation task
  itself made no commits or pushes; the separately authorized delivery is recorded above.

## Phase 10B weekly primitives — 30 November 2026

- Approved Monday–Sunday buckets with Friday labels, verified special-session inclusion,
  complete expected HIGH coverage and immediate previous-week candidates. Wholly
  closed/incomplete/unknown source weeks have no candidate without older fallback.
- Added pure non-actionable weekly and exact inclusive band primitives, additive Zod
  contracts, explicit KNOWN/UNINITIALIZED/UNKNOWN references and synthetic tests.
  Reuses context validation and rational arithmetic. No dependencies, database/API/UI
  changes, signal acceptance, portfolio mutation, replay or production activation.
- ADR 0012 and module/root guidance record policy and deferred decisions. Focused
  verification passed 90/90 tests, including the namespace regression. Earlier focused
  checks exposed Zod's refined-object pick restriction and an unavailable-result
  validation branch; both corrected. Four additional week/future-data cases bring
  the new coverage to 93 (67 calculation, 26 contract tests). TypeScript and ESLint
  passed. The first full serial run executed 1,408 tests across 88 files: 1,407
  passed, one existing governance test failed because its extra disposable MongoDB
  instance did not start within the existing 10,000ms deadline (1,065.20 seconds,
  native exit 1). All 93 new tests passed. No checks were skipped. Governance recovery
  passed 42/42 in 104.55 seconds, native exit 0. A second complete run passed
  1,407/1,408 across 88 files (560.32 seconds, native exit 1): the earlier startup
  case passed, but an existing import-runner case received HTTP 503 from preview
  before publication assertions. All 93 new tests passed again. Complete import-runner
  recovery passed 18/18 in 74.36 seconds, native exit 0. No application or test-limit
  change was made for these recoveries; the earlier failures remain recorded evidence.
- Final complete serial Vitest run passed **1,408/1,408 across 88 files**, **0 failures,
  skips or TODOs**, in **614.08 seconds**, native exit 0. All 93 new tests and all
  1,315 existing tests passed together. Exact lower/upper boundaries are ignored;
  just-outside lower/higher values remain OUTSIDE_BAND. Long exact calculated bounds
  retain precision beyond source Decimal128 limits, with no floating-point decisions.
- Production build passed, native exit 0. Complete compiled Playwright passed
  **78/78** (**39 desktop, 39 mobile**), **0 failures/skips/flaky tests/retries/global
  errors**, in **453,522.321 ms**, native exit 0. Existing 360/390/768/1440px light/dark,
  keyboard, focus, overflow, authentication, invitation and import checks passed.
  No new UI or manual visual review is claimed. Test-owned ports 3001/4001 are closed.
- Exactly 11 files changed (five created, six modified):
  - Created `packages/contracts/src/darvas.ts`, `packages/contracts/src/darvas.test.ts`,
    `packages/strategy-core/src/darvas/index.test.ts`,
    `packages/strategy-core/tests/darvas-fixtures.ts` and
    `docs/adr/0012-darvas-weekly-primitives.md`.
  - Modified `packages/contracts/src/index.ts`,
    `packages/strategy-core/src/darvas/index.ts`, `packages/strategy-core/src/index.test.ts`,
    `packages/strategy-core/README.md`, `AGENTS.md` and `docs/project_status.md`.
- Root formatting, explicit ADR formatting, diff and scoped credential checks passed,
  native exit 0. Scanning all 11 changed/new files found zero high-confidence matches;
  compiled Darvas imports only contracts, context validation and exact arithmetic,
  with no clock/random/process/network/logging or floating-point price conversions.
  No application/API consumer or source-code change after the final full run began.
  The approved specifications and original reviewed workbook remain unchanged; no
  source artifacts entered Git. Generated Next declarations are restored to discovery
  state. Ignored `.tools/phase10b-*` reports retain both earlier full failures,
  isolated recoveries and the final passing full-suite/browser results.
- At Phase 10B closeout, touch/acceptance transitions, later same-week gate
  reconsideration and additional-buy gating were deferred; the explicit Phase 10C
  approval above resolves those policies. Execution, quantity planning,
  target/fee/reinvestment rounding, corporate actions, exceptional sales and historical
  replay remain later phases. Real provenance/calendar/EOD and production activation
  gates are unchanged. Pure input metadata/flags establish no real-world authority.
- No Atlas, real source publication, real signals/trades/emails, commits, pushes or deployment.

## Git delivery — 30 November 2026

- Owner approved committing and pushing the pending Phase 9E-3B/3C/3D bundle.
  Source commit `10961df` contains all 40 reviewed files and was pushed to `origin/dev`;
  an independent remote-ref read verified the exact full commit hash after the push.
  This documentation-only delivery record follows that source commit.
- Delivery review confirmed no code changes after the passing full Vitest run began.
  The recorded 1,315/1,315 Vitest and 78/78 compiled Playwright results, TypeScript,
  ESLint and production build remain the same-date implementation evidence; those
  application checks were not rerun for this Git/documentation task. Formatting and
  staged diff checks are rerun for this status update.
- Credential scanning of the 40-file source bundle found no high-confidence matches.
  Actual environment files, ignored tools/reports and generated output were excluded;
  the four approved specifications are unchanged. No Atlas access, real email,
  market-data execution or deployment. Remote CI results are not claimed; the existing
  workflow does not run on a direct dev push alone.

## Phase 9E-3D synthetic acceptance — 30 November 2026

- Added a test-only continuous published-generation → original source/methodology
  evidence → separate authorized review → calendar/final EOD → exact DMA/CAR →
  trusted assessment/current-receipt validation → combined eligibility harness.
  Source CSV, methodology and EOD originals are artificial temporary files, hashed
  independently and checked through the existing artifact verifier. All database
  records/grants are in an owned disposable loopback replica set.
- Production code/contracts are unchanged. No real completion provider, READY or
  ELIGIBLE activation, runtime flag, public route or indicator persistence is added.
  Tests distinguish valid negative classifications from unavailable evidence and
  verify unchanged diagnostics plus zero database writes during read-only analysis.
- TypeScript and zero-warning ESLint passed. The initial
  focused run passed 21/25; four new assertions were corrected for decimal-string DMA
  DTOs and audit event fields/counts. The focused rerun passed 25/25. Typecheck also
  caught the deliberate invalid runtime-input test's expected static rejection and
  its misplaced annotation after formatting; the annotation is now stable.
- The first full run passed 1,312 tests across 85 files, but Windows EBUSY prevented
  dependency loading for the existing three-test import-pages component suite. That
  run failed (437.79 seconds, native exit 1); no assertion failed and no test was
  intentionally skipped. Isolated recovery passed those 3/3 in 3.77 seconds, exit 0.
  Complete serial rerun passed **1,315/1,315 tests across 86 files**, with **0 failures,
  skips or TODOs**, in **400.15 seconds**, native exit 0. All **25 new acceptance
  cases** and all 1,290 prior tests passed together. No application change was needed.
- Production build passed, native exit 0. Full compiled Playwright passed **78/78**
  (**39 desktop, 39 mobile**), **0 failures/skips/flaky tests/retries/global errors**,
  in **307,175.114 ms**, native exit 0. Existing 360/390/768/1440px light/dark,
  keyboard, focus, overflow, authentication, invitation and import regressions passed.
  No new manual visual review is claimed; no UI changed in this phase.
- Artificial complete cases verified BULL + BUY_AVERAGE_OUT → ELIGIBLE;
  BULL + AVOID_HOLD, BEAR + BUY_AVERAGE_OUT and UNCONFIRMED + AVOID_HOLD →
  NOT_ELIGIBLE. Positive exact evidence includes CMP 101, all three SMAs 100 and
  final anchored mean 193/2 with nine strict increases. Full 365-day CAR calendar
  coverage includes 200 explicit artificial open sessions; two artificial exceptional
  closes are 13:00 and 18:00, not claims about actual NSE schedules.
- Missing/revoked approval, changed generation hash, missing prices, unknown/stale
  freshness, missing final EOD, RAW/mixed adjustment versions, anchor ties, original
  artifact corruption and unauthorized operations withhold test eligibility. Interleaved
  publication and approval supersession invalidate final authority. Replayed/forged or
  changed-instant receipts fail revalidation. Full collection-state hashing (including
  date values) confirms zero application-document writes during read-only acceptance.
- Exactly seven Phase 9E-3D files changed (all prior uncommitted work retained):
  - Created `tests/support/synthetic-screening-acceptance.ts` and
    `tests/integration/synthetic-screening-acceptance.test.ts`.
  - Updated `tests/support/synthetic-readiness.ts`,
    `tests/support/governance-fixtures.ts`, `apps/api/src/modules/analysis/README.md`,
    `AGENTS.md` and `docs/project_status.md`.
    No production application code, dependency, API or database-schema change.
- Formatting, diff and scoped credential/boundary checks passed; no high-confidence
  credential match or synthetic-adapter import in production source/build output.
  Approved specifications remain unchanged; actual API env remains ignored/untracked.
  Test-owned ports 3001/4001 are closed and generated Next declarations restored.
  Ignored reports/logs are `.tools/phase9e3d-*`; the first failed file-lock run is
  preserved separately. Earlier results below remain explicitly dated evidence.
- No Atlas, genuine NSE imports, real capability grants/approvals, emails, commits,
  pushes or deployments. Real ADJUSTED provenance, approved references/calendar,
  dated TCS CAS/closing convention, independent completed-session/final EOD evidence
  and permitted use remain separate unresolved gates.

## Phase 9E-3C trusted readiness — 30 November 2026

- Added explicit versioned completion/EOD, prerequisite evaluation, disabled production
  assessment and coherence-receipt contracts. Pure prerequisite evaluation reuses
  exact DMA/CAR, validates full retained history plus each calculation window, and
  distinguishes complete negative classifications from insufficient or untrusted data.
- Internal service takes a stock ID only; context and provider come from server
  composition. No real provider is implemented/registered. Production cannot emit
  READY/ELIGIBLE even with passing prerequisites. The only new READY/eligibility
  adapter is excluded test support. No environment flag or caller override exists.
- Governance `captureReadiness` pins publication, approval/event/package, source and
  reference/control bindings in one primary snapshot. Reuses the package-internal
  published-analysis reader; its public diagnostic API still owns its transaction.
  One bounded final authority/provider/context validation detects intervening changes.
  Assessments perform no writes, DDL, repair, indicator persistence or external action.
- ADR 0011 and analysis-module guidance document provider obligations, versioned timing
  and security-specific CAS evidence, EOD finality, snapshot limits and consumer
  revalidation. December CAS rules cannot be backdated. Real provenance, reference,
  calendar, TCS closing convention and final EOD gates remain unresolved.
- Intermediate focused runs passed 108 tests including existing publication/governance
  regressions, then 70 new contract/core/service/database tests before adding the
  full-history gap and missing-EOD distinction cases. Early readonly DTO annotations
  were corrected. Final results are recorded below. No Atlas, real grants/imports, email,
  public routes/UI, commits, pushes or deployment.
- First full run on 30 November: 1,286 passed, one stale strategy namespace-export
  assertion failed, and a worker-start error left the existing three-test
  `market-generations.test.ts` file unexecuted (84 files reported). The expected export
  list now includes the authorized readiness namespace and checks its function.
  Targeted recovery passed 76/76 across six files, including all 72 new tests, the
  corrected export assertion and the previously unexecuted three tests. Full rerun
  uses explicit serial files; no checks are skipped and application code is unchanged.
- Final TypeScript and zero-warning ESLint passed after the export-test correction.
  Complete serial Vitest rerun passed **1,290/1,290 tests across 85 files**, with
  **0 failures, skips or TODOs**, in **329.33 seconds**, native exit code 0 and all
  files executed. The **72 new tests** comprise 38 prerequisite-engine, 11 contract,
  11 service and 12 disposable database integration cases. The namespace test and
  all 1,218 existing tests remain covered. Production build passed with native exit
  code 0. Complete compiled Playwright passed **78/78** (39 desktop, 39 mobile),
  **0 failures/skips/flaky tests/retries/global errors**, in **311,823.098 ms**, native
  exit code 0. Existing 360/390/768/1440px light/dark, keyboard, shell, authentication,
  invitation and import regressions passed. No new manual visual review is claimed.
  Test-owned servers stopped; generated Next declarations restored to discovery state.
  Reports/logs remain ignored `.tools/phase9e3c-*` artifacts; no source changed after
  the final suite. No production READY or real ELIGIBLE result is enabled.
- Exact Phase 9E-3C inventory (11 created, 8 modified; preserves all prior Phase
  9E-3B uncommitted work):
  - Created `packages/contracts/src/trusted-readiness.ts`,
    `packages/contracts/src/trusted-readiness.test.ts`,
    `packages/strategy-core/src/readiness/index.ts`,
    `packages/strategy-core/src/readiness/index.test.ts`,
    `packages/strategy-core/tests/readiness-fixtures.ts`,
    `apps/api/src/modules/analysis/readiness.ts`,
    `apps/api/src/modules/analysis/readiness.test.ts`,
    `apps/api/src/modules/analysis/README.md`,
    `tests/support/synthetic-readiness.ts`, `tests/integration/trusted-readiness.test.ts`
    and `docs/adr/0011-trusted-readiness-foundation.md`.
  - Modified `packages/contracts/src/index.ts`, `packages/strategy-core/src/index.ts`,
    `packages/strategy-core/src/index.test.ts`, `packages/database/src/published-analysis.ts`,
    `packages/database/src/market-governance.ts`, `tests/support/governance-fixtures.ts`,
    `AGENTS.md` and this status record. No dependencies, lockfile, public UI, approved
    specifications, authentication implementation or publication schemas changed.
- Remaining external interfaces: real `CompletionAuthorityProvider.resolve/isCurrent`
  and trusted server context/provider registration are not implemented. A valid DTO,
  hash, issuer ID or VERIFIED label is not independent source approval. Real ADJUSTED
  provenance/reference activation, complete calendar evidence, TCS CAS/closing-time
  conventions, final EOD availability and the latest independently verified session
  remain unresolved. November 2026 cutoff and third-party circular limitations persist.
  No source/provider gate was waived. The foundation is ready for separately approved
  Phase 9E-3D planning; production READY/ELIGIBLE needs explicit contract/code approval.
- Root formatting and diff checks passed. Scoped credential scanning covered all 38
  changed/new files (including preserved Phase 9E-3B work) with zero high-confidence
  matches. The actual API env remains ignored/untracked; approved specifications and
  generated Next declarations match discovery state. Production-source checks found
  no import of the test-only READY adapter. Test-owned ports 3001/4001 are closed.
  Earlier Phase 9E-3B files remain uncommitted and preserved; no Git delivery.

## Phase 9E-3B approval authority — 29 November 2026

- Added generation-bound evidence/approval/capability contracts, immutable package and
  append-only event models, fenced authority controls, internal session-authorized
  repositories, original-artifact verification and an explicit dry-run-first operator
  capability-policy command. ADR 0010 and operator/module guidance record the trust
  boundary, independent review, exact-package grants and single-owner exception.
- Default capability policy has no grants. Approval rechecks original artifacts,
  settled published-generation identity, all contributing batches and reference
  bindings; stock/reference/global fences serialize decisions with publication and
  policy changes. Revocation/supersession retain history and immutable policy snapshots.
  Durable actor-scoped UUID receipts support uncertainty recovery without blind replay.
- No approval/analysis routes, real evidence, calendar/EOD providers, READY state or
  diagnostic integration were added. Public UI, authentication behavior and the four
  approved specifications are preserved. Atlas, real email, real imports, commits,
  pushes and deployment were not performed.
- Intermediate verification: initial focused contracts/database tests passed 54/54.
  An intermediate full run recorded 1,211 passed / 3 failed across 81 files: two
  preparation-command mocks needed the new governance preparation dependency, and
  an archive test observed an intermediate fixture version. Fixtures/mocks have been
  corrected, and original price-file artifact bindings were tightened. These
  intermediate results are superseded by the final verification below.
- Final verification on 29 November 2026: TypeScript and zero-warning
  ESLint passed. Final full Vitest JSON reports success=true: **1,218/1,218 tests
  across 81 files**, **0 failures, skips or TODOs**, in **353.77 seconds**. The **76
  new tests** are 23 contract, 42 disposable database integration, 3 artifact-verifier
  and 8 policy-CLI cases. Focused verification passed **86/86**, including the ten
  existing preparation tests with their governance mocks/assertions updated. The
  production build passed with native exit code 0. Full compiled Playwright passed
  **78/78** (39 desktop, 39 mobile), **0 failures/skips/flaky tests/retries/global
  errors**, in **305,296.66 ms**, with native exit code 0. Existing 360/390/768/1440px
  light/dark, keyboard, shell, authentication, invitation and import regressions
  passed; no new manual visual inspection is claimed. Reports/logs are ignored
  `.tools/phase9e3b-*` artifacts. Managed servers stopped and ports 3001/4001 closed.
  PowerShell wrapped pnpm status stderr as NativeCommandError/nonzero shell status
  on the uncaptured full-test invocation; Vitest's JSON/log show all tests passed,
  with no lifecycle failure. Explicit native exit capture confirms lint/build status
  and is used for subsequent checks. No test failure is hidden by this wrapper note.
- Root formatting and diff checks passed. Final scoped credential scanning covered
  all 24 changed/new files with zero high-confidence pattern matches; actual API env
  remains ignored/untracked. Approved specifications and generated Next declarations
  match their discovery state. No application source changed after final verification.
- Exact implementation inventory (13 created, 11 modified; generated Next declaration
  noise was restored to its clean discovery state):
  - Created `packages/contracts/src/market-governance.ts`,
    `packages/contracts/src/market-governance.test.ts`,
    `packages/contracts/tests/governance-fixtures.ts`,
    `packages/database/src/market-governance-storage.ts`,
    `packages/database/src/market-governance.ts`,
    `apps/api/src/cli/market-approval-policy.ts`,
    `apps/api/src/cli/market-approval-policy.test.ts`,
    `apps/api/src/modules/governance/artifacts.ts`,
    `apps/api/src/modules/governance/artifacts.test.ts`,
    `apps/api/src/modules/governance/README.md`,
    `tests/support/governance-fixtures.ts`, `tests/integration/market-governance.test.ts`
    and `docs/adr/0010-market-data-approval-authority.md`.
  - Modified `packages/contracts/src/index.ts`, `packages/database/src/index.ts`,
    `packages/database/src/market-validators.ts`, `apps/api/src/cli/market-data-prepare.ts`,
    `apps/api/src/cli/market-data-prepare.test.ts`,
    `apps/api/src/modules/imports/reference-artifacts.ts`, `package.json`,
    `apps/api/package.json`, `AGENTS.md`, `docs/runbooks/market-data-operations.md`
    and this status record. No dependency versions or lockfile changes.
- Remaining gates: no real capability grants, original-source approvals, production
  archive mapping, ADJUSTED reference activation, EOD/calendar authority or trusted
  readiness provider exists. RAW-pilot tooling is unchanged. November 2026 cutoff,
  TCS adjustment/CAS/closing-time gaps and third-party circular limitations remain.
  Authority receipts are conservatively unavailable during active imports; the
  published reader and existing diagnostics are unchanged. This foundation is ready
  for Phase 9E-3C design/implementation approval, not real-market screening or deployment.

## Git delivery — 29 November 2026

- User authorized committing/pushing the accumulated reference governance/tooling,
  NSE parser adapter, exact arithmetic/DMA/CAR/eligibility and read-only published
  diagnostic work to `dev`. Fetch confirmed local HEAD and origin/dev matched before
  delivery. The 69 candidate files contain no detected credential patterns, actual
  environment files, generated artifacts or original market-source files. Local
  API/web environment files and test reports remain ignored. The four approved
  specifications are unchanged.
- Existing 29 November application evidence remains **1,142/1,142 Vitest** and
  **78/78 compiled Playwright**, plus passing typecheck/lint/build/format/diff.
  No application code changed for this delivery step; application suites were not
  rerun. Documentation formatting and staged diff checks are run for the delivery.
- Implementation commit `71d20c07a5180d17a0c269c247e18efb7c3240ec` contains the 69
  reviewed files and was pushed normally to origin/dev. `git ls-remote` confirmed
  that exact remote hash. Main was not changed; no force push, deployment, Atlas
  operation or real email occurred. This documentation-only follow-up records the
  observed delivery. Direct dev pushes do not trigger the current CI workflow;
  no remote CI success is claimed.

## Phase 9E-2 published diagnostics — 29 November 2026

- Added frozen-bundle/load-result/diagnostic contracts, a backend-owned primary
  snapshot loader, pure `analysis.analyzePublishedSnapshot` orchestration and an
  internal service. Reuses the lazy connection owner, publication reader, existing
  storage/reference checks and DMA/CAR/eligibility engines. No public route, startup
  analysis, DDL/repair or alternative connection owner is introduced.
- Loader checks full generation identity/hash/capacity and unique ordered rows before
  mapping, reads stock/reference/control/source receipts in the same snapshot, and
  verifies storage read-only before/after. Receipts exclude private import
  administration. Time/EOD/reference context is explicitly server-supplied; missing
  evidence is not invented. Freshness is reassessed; stale prices do not cause a
  silent fallback and future publications are unavailable.
- Provenance stays literally UNATTESTED and processing DEFERRED. Stored VERIFIED text
  or source-policy matching cannot set CAR's verification flag. Mathematical DMA
  diagnostics may run; CAR preserves its missing-attestation failure. Eligibility
  is always UNAVAILABLE and results actionable=false. Direct-engine CAR positive/
  negative/tie test fixtures cannot promote production readiness. ADR 0009 records
  these boundaries and the unconfigured real evidence providers.
- API/root integration tests add strategy-core workspace links only. Offline
  lockfile/link updates added no external package/version. Initial focused attempts
  exposed test import resolution and required native fixture timestamps; corrected
  fixtures/links without weakening validation. A source-array typing annotation was
  fixed. Focused checks passed **54/54 tests across four files**. Final TypeScript
  and zero-warning ESLint passed. Full Vitest passed **1,142/1,142 tests across 77
  files**, with **0 failures, skips or TODOs**, in **382.70 seconds** on 29 November 2026. This includes **54 new tests**: 30 pure analysis, 10 contracts, 4 service and
  10 disposable database integration cases. Report: ignored
  `.tools/phase9e2-vitest-results.json`. Production build passed. Complete compiled
  Playwright passed **78/78 tests** (39 desktop, 39 mobile) with **0 failures,
  skips, flaky tests, retries or global errors**, in **336,263.027 ms**. Report:
  ignored `.tools/phase9e2-playwright-results.json`. Existing 360/390/768/1440px
  light/dark, keyboard, auth, invitation, import and shell regressions passed.
  No additional manual visual review is claimed. Root/ADR formatting, diff and
  scoped credential-pattern checks passed (ten new files, zero pattern matches).
  Managed test servers stopped; generated Next declaration noise restored to its
  clean discovery state. Earlier work and approved specifications are preserved.
- Phase 9E-2 creates ten files: `packages/contracts/src/published-analysis.ts`,
  `packages/contracts/src/published-analysis.test.ts`,
  `packages/database/src/published-analysis.ts`,
  `packages/strategy-core/src/analysis/index.ts`,
  `packages/strategy-core/src/analysis/index.test.ts`,
  `packages/strategy-core/tests/published-analysis-fixtures.ts`,
  `apps/api/src/modules/analysis/service.ts`,
  `apps/api/src/modules/analysis/service.test.ts`,
  `tests/integration/published-analysis.test.ts` and
  `docs/adr/0009-published-analysis-diagnostics.md`.
  It modifies twelve existing files: `packages/contracts/src/index.ts`,
  `packages/database/src/index.ts`, `packages/strategy-core/src/index.ts`,
  `packages/strategy-core/src/index.test.ts`, `packages/strategy-core/README.md`,
  `apps/api/src/modules/auth/runtime.ts`, `apps/api/package.json`, `package.json`,
  `pnpm-lock.yaml`, `README.md`, `AGENTS.md` and `docs/project_status.md`.
- No original sources, four approved specifications, real reference/price records,
  publication flags, UI, trading or notification behavior changed. No Atlas access,
  real email, commit, push, deployment or actionable real-market screening.

## Phase 9D combined eligibility — 29 November 2026

- Added browser-safe eligibility input/result/readiness contracts and pure
  `eligibility.calculateEligibility` composition under `eligibility-adjusted-exact-v1`.
  Reuses existing DMA/CAR result contracts without recalculating either algorithm.
  Only valid, complete, fresh, matching READY evidence plus BULL and BUY_AVERAGE_OUT
  yields ELIGIBLE. No relative SMA ordering or optional suitability veto was added.
- Independent readiness binds stock/evaluation/published revision/content identity,
  calendar/reference/adjustment versions, ADJUSTED provenance, completion and quality.
  DEFERRED/UNKNOWN derived processing cannot pass. Existing DEFERRED-only publication
  storage and all APIs remain unchanged; READY is library evidence requiring a future
  trusted adapter, not a production readiness service or implicit approval.
- Status precedence is UNAVAILABLE for lineage/context/provenance/ties/staleness/
  deferred processing, then INSUFFICIENT_DATA for known gaps/short history/missing
  calculations, then NOT_ELIGIBLE for fully calculated valid negatives. Preserve
  complete indicator DTOs and their detailed reasons/diagnostics. Unknown policy
  versions and malformed DTOs fail schema validation, never qualify. ADR 0008
  records the approved four library states without replacing legacy WAIT_* API
  or persistence contracts. No wall-clock, I/O, rounding or side effects added.
- Focused eligibility/contracts/DMA/CAR/export checks passed **203/203 tests across
  five files** before two additional gap/precedence cases. Typecheck found a test
  helper incorrectly constrained to DMA's policy literal; corrected it to shared
  lineage. Final TypeScript, zero-warning ESLint and production build passed.
  Full Vitest passed **1,088/1,088 tests across 73 files** with **0 failures,
  skips or TODOs**, in **378.94 seconds** on 29 November 2026. This includes **97
  new cases** (75 engine, 22 contract), all preserved DMA/CAR/arithmetic tests and
  existing application/database regressions. Report: ignored
  `.tools/phase9d-vitest-results.json`. Complete compiled Playwright passed
  **78/78 tests** (39 desktop, 39 mobile) with **0 failures, skips, flaky tests,
  retries or global errors**, in **332,425.426 ms**. Report: ignored
  `.tools/phase9d-playwright-results.json`. Existing responsive 360/390/768/1440px
  light/dark, keyboard, authentication, invitation, authorization and import
  regressions passed. No new manual visual review is claimed. Root/ADR formatting,
  diff and scoped credential-pattern checks passed. Managed test servers stopped;
  tracked Next declaration generation noise restored to its clean discovery state.
- Phase 9D creates six files: `packages/contracts/src/eligibility.ts`,
  `packages/contracts/src/eligibility.test.ts`,
  `packages/strategy-core/src/eligibility/index.ts`,
  `packages/strategy-core/src/eligibility/index.test.ts`,
  `packages/strategy-core/tests/eligibility-fixtures.ts` and
  `docs/adr/0008-stock-eligibility-policy.md`. It modifies seven existing files:
  `packages/contracts/src/index.ts`, `packages/strategy-core/src/index.ts`,
  `packages/strategy-core/src/index.test.ts`, `packages/strategy-core/README.md`,
  `README.md`, `AGENTS.md` and `docs/project_status.md`. Root README's stale
  boundaries-only/deferred-calculation wording was corrected without overwriting
  earlier work. No dependencies, four approved specifications or web/API application
  code changed in this phase. Existing DMA/CAR algorithms remain unchanged.
- No dependency, API, UI, existing DMA/CAR algorithm modification, indicator persistence, real signal,
  Atlas operation, commit, push or deployment is introduced. Real reference/calendar/
  adjustment/completion approvals and full native spreadsheet parity remain separate.

## Phase 9C exact CAR — 29 November 2026

- Implemented the explicitly approved `car-adjusted-exact-v1` pure library and
  additive browser-safe contracts. ADR 0007 records completed-session evaluation,
  inclusive [D-364 calendar days,D] HIGH search, complete verified calendar/HIGH
  coverage and unresolved maximum-HIGH ties. No calendar or source approval is
  inferred from caller flags, hashes or price-file observations.
- Require one consistent approved ADJUSTED HIGH/CLOSE version and dataset lineage.
  Every expected anchored CLOSE is required; nine genuine observations yield
  INSUFFICIENT_DATA, while missing input/context and ties yield UNAVAILABLE. No
  headers, zeros, fallback dates, future observations or skipped sessions qualify.
  Newest-ten exact reduced rational means retain the entire anchor prefix; nine
  strict comparisons determine BUY_AVERAGE_OUT versus AVOID_HOLD. Display formatting
  remains separate. Shared context validation is extracted from DMA without changing
  DMA's policy, including its different inert-future-row behavior.
- Initial focused build exposed a missing TypeScript array annotation, corrected
  before testing. Focused CAR/contracts/DMA/package regression run passed 141/141
  tests across four files before one additional contract-count case. Full Vitest
  passed **991/991 tests across 71 files** with **0 failures, skips or TODOs**, in
  **632.18 seconds** on 29 November 2026. This includes **82 new CAR cases** (48
  engine and 34 contract tests), the preserved 59 DMA/44 arithmetic cases and all
  existing API, database and frontend regressions. Report: ignored
  `.tools/phase9c-vitest-results.json`. Final TypeScript, zero-warning ESLint and
  production build passed. Root formatting and explicit ADR formatting checks
  passed. The first browser launch exited before testing because PowerShell split
  an unquoted comma in the reporter argument; corrected quoting required no code
  change. Complete compiled Playwright passed **78/78 tests** (39 desktop, 39 mobile),
  with **0 failures, skips, flaky tests, retries or global errors**, in
  **343,791.968 ms**. Report: ignored `.tools/phase9c-playwright-results.json`.
  Existing 360/390/768/1440px light/dark, keyboard, authentication, authorization,
  invitation and import regressions passed. No additional manual visual review is
  claimed. Test-owned servers stopped; generated Next declaration noise restored
  to its clean discovery content. Final formatting, diff and scoped credential
  pattern checks passed. The approved specifications and all web/API application
  code are unchanged by this phase; all earlier uncommitted work is preserved.
- Phase 9C creates six files: `packages/contracts/src/car.ts`,
  `packages/contracts/src/car.test.ts`, `packages/strategy-core/src/car/index.test.ts`,
  `packages/strategy-core/src/indicator-context.ts`,
  `packages/strategy-core/tests/car-fixtures.ts` and
  `docs/adr/0007-car-calculation-policy.md`. It modifies eight existing files:
  `packages/contracts/src/index.ts`, `packages/strategy-core/src/car/index.ts`,
  `packages/strategy-core/src/dma/index.ts`, `packages/strategy-core/src/index.ts`,
  `packages/strategy-core/src/index.test.ts`, `packages/strategy-core/README.md`,
  `AGENTS.md` and `docs/project_status.md`. No dependency changes in Phase 9C.
- Native Google Sheets header/query alignment, equal-HIGH selection and feed date
  behavior remain unverified. No full spreadsheet parity, real-data readiness or
  combined eligibility is claimed. No external dependency, API, UI, database
  persistence, Atlas access, real signal, commit, push or deployment was added.

## Phase 9A exact arithmetic and DMA — 29 November 2026

- Added pure scaled-BigInt/reduced-rational arithmetic and DMA50/100/200 calculations,
  with inclusive Bull/Bear distance bands and strict CMP-to-each-SMA comparisons.
  CMP is the completed evaluation-session close. No SMA ordering rule was added.
- Additive browser-safe contracts retain stock/dataset/content identity, calendar and
  reference versions, adjustment/version policy, partial windows, explicit reasons,
  exact rational percentage evidence and deterministic decimal SMA text. They do not
  authenticate source approval or mark MongoDB derived data ready.
- ADJUSTED-only policy uses verified caller-provided calendar continuity/completion;
  missing sessions are never skipped. Future observations are excluded, malformed
  numbers are rejected, and mixed identity/basis/version or duplicate past dates fail
  closed. Incomplete history is INSUFFICIENT_DATA, never UNCONFIRMED. Counts remain
  null when the calendar context is unknown. No wall-clock or external I/O is used.
- The only new dependency edge is existing @darvas/contracts via workspace:*;
  offline lockfile update added no external package/version. General means and ratios
  retain recurring fractions exactly. Explicit display formatting is separate and
  does not approve a global monetary/UI/persistence rounding policy.
- Initial focused run found one rational-schema refinement error on malformed input;
  explicit syntax/length guards fixed it. The rerun passed 130/130 tests across four
  files before two added cases. A test-only Node typing error was corrected without
  changing production compiler types. Final TypeScript and zero-warning ESLint passed.
  Full Vitest passed **909/909 tests across 69 files**, with no skips, in **450.67
  seconds** on 29 November. This includes 131 new cases and the preserved regressions.
  Production build passed. Complete compiled Playwright passed **78/78 tests**, 39
  desktop and 39 mobile, with **0 failures, skips, flaky tests, retries or global
  errors**, in **316,019.611 ms**. It includes existing authentication, invitation,
  import and responsive 360/390/768/1440px light/dark regressions. No new UI/manual
  visual verification is claimed. Final formatting, whitespace and scoped credential
  checks passed; the four approved specifications and unapproved strategy modules
  are unchanged. Report: ignored `.tools/phase9a-playwright-results.json`.
- Original external Nifty workbook formulas/hash were rechecked without changes.
  Standalone CAR 365-day versus main-sheet 364-day offsets, endpoint/header/tie
  behavior, frozen native examples and price-basis alignment remain Phase 9B gates.
  No CAR, combined gate, trading signals, API/UI integration or persistence was added.
- C: had under 100 MiB free at discovery and filled during verification. Cleared
  ignored generated Next build cache and temporarily preserved an unused Node
  download archive on D:; installed tools and source files were unchanged. Verification
  uses process-local temporary storage on D: for disposable fixtures/caches; no machine
  defaults or database configuration changed. The original download archive was
  restored with matching SHA-256, disposable scratch removed and test-owned servers
  stopped. The unrelated Next-generated declaration diff was reverted. C: free space
  recovered to approximately 1.6 GiB after cleanup; no personal files were deleted.
  No Atlas, real data publication, runner enablement, emails,
  commits, pushes or deployment. The four specifications remain unchanged.
- Commands: `pnpm typecheck`, `pnpm lint`, `pnpm test --maxWorkers=1`, `pnpm build`,
  `pnpm test:e2e --workers=1 --retries=0 '--reporter=list,html,json'`,
  `pnpm format:check` and `git diff --check`. Compiled E2E used `E2E_PRODUCTION=1`
  and managed test ports 3001/4001, owned disposable MongoDB and mocked email.
- Twelve independently specified threshold cases passed (all four exact bounds and
  eight adjacent inside/outside cases), together with equality/mixed-ordering cases,
  a 34-significant-digit rounding trap, required-history boundaries and a compiled
  permission-denied-side-effects smoke test. This is synthetic rule verification,
  not approval of real NSE inputs or native spreadsheet golden parity.

### Phase 9A file manifest

Created (7):

```text
packages/contracts/src/indicators.ts
packages/contracts/src/indicators.test.ts
packages/strategy-core/src/math/exact.ts
packages/strategy-core/src/math/exact.test.ts
packages/strategy-core/src/dma/index.test.ts
packages/strategy-core/tests/dma-fixtures.ts
packages/strategy-core/README.md
```

Modified (8), preserving earlier changes where present:

```text
packages/contracts/src/index.ts
packages/strategy-core/src/dma/index.ts
packages/strategy-core/src/index.ts
packages/strategy-core/src/index.test.ts
packages/strategy-core/package.json
pnpm-lock.yaml
AGENTS.md
docs/project_status.md
```

## Phase 8F-3B NSE historical CSV compatibility — 29 November 2026

- Added explicitly selected `NSE_SECURITY_ARCHIVES_CSV_V1` at the bounded parser-library
  boundary. Generic CSV/XLSX behavior and existing HTTP/UI contracts remain unchanged.
  The fixed mapping validates Symbol and Series and uses Close Price/Total Traded
  Quantity, never Last Price/Deliverable Qty. No dependencies or schema/storage changes.
- Normalizes exact English DD-Mmm-YYYY dates and strictly validated Indian grouping
  using string operations and existing exact-decimal/OHLC contracts. No price rounding,
  floating-point conversion, inferred adjustment basis or automatic source detection.
  Western multi-group conventions remain unsupported. All existing resource limits,
  duplicate/conflict handling and calendar/provenance blocking remain in effect.
- Parser-only NSE date diagnostics preserve bounded original sourceDate text, separate
  from static messages. The public import diagnostic schema remains unchanged. Raw
  date evidence is not logged, stored or forwarded by existing HTTP routes.
- Synthetic fixtures test dates, grouping, identity, exact precision, ordering, fixed
  mapping, worker propagation, generic regressions and security/resource limits.
  Focused checks passed 206/206 tests across five files. Full Vitest passed
  **778/778 tests across 66 files**, with no skips, in 306.91 seconds on 29 November.
  Workspace TypeScript, zero-warning ESLint, production build, root formatting,
  whitespace and scoped credential-pattern checks passed. No dependencies added.
- Authorized read-only source-worker and compiled-worker checks of the external original TCS CSV normalized
  all 1,241 rows with zero invalid/duplicate rows, spanning 2021-11-29 to 2026-11-27.
  Generic parsing still rejected all 1,241 rows. UNKNOWN_PRICE_BASIS and
  CALENDAR_UNAVAILABLE kept confirmation false and freshness UNKNOWN. Calendar and
  expected completed session were null; the in-memory inspection ID was not a stored
  stock or reference approval. Original SHA-256 remained unchanged; no original data
  was copied into Git, written to a database or represented as golden strategy data.
- Two compiled Playwright attempts failed before running tests because C: lacked
  MongoDB's required 500 MiB free space after disposable fixture startup. No application
  defect was observed. The complete rerun used process-local TEMP/TMP on D: for
  disposable fixtures only, without changing application code or database configuration.
- Complete compiled Playwright passed **78/78**, **39 desktop and 39 mobile**, with
  **0 failures, skips, flaky tests, retries or global errors** in **305,751.24 ms**.
  Command: `pnpm test:e2e --workers=1 --retries=0 '--reporter=list,html,json'`, with
  `E2E_PRODUCTION=1`, `E2E_WEB_PORT=3001`, `E2E_API_PORT=4001`. The existing regressions
  cover authentication, invitations, imports and responsive 360/390/768/1440px layouts
  in both themes. No new UI or manual visual inspection is claimed. Final report is
  ignored `.tools/phase8f3b-playwright-results.json`; test-owned servers stopped.
- Removed the unrelated declaration diff generated by Next type generation; public
  pages and application runtime code remain unchanged. The four approved specifications,
  dependency lockfile and pre-existing uncommitted milestone work are preserved.
- Price adjustment documentation, dated TCS CAS applicability, final closing-time
  convention, complete reviewed calendar, independent completed-session EOD evidence,
  overlapping source update and permitted-use review remain unresolved. CMTR57285 and
  CMTR60338 remain third-party copies with corroborated central amendments and unresolved
  attachment/provenance limitations. No calendar or reference manifest was approved.
- Created `apps/api/src/modules/imports/parsing/nse-security-archives.ts`, its adjacent
  test and `apps/api/tests/nse-parsing-fixtures.ts`. Modified parser normalization,
  diagnostics/core, parsing contracts/tests, module README, this status and AGENTS.md.
  No API/UI/authentication changes, Atlas access, runner enablement, commit, push or
  deployment. Existing tests continue to use owned disposable databases and mocked mail.

## Phase 8F-2 reference inspection/import tooling — 29 November 2026

- Preserved all seven uncommitted Phase 8F-1 files and the delivered Phase 8E baseline.
  Added read-only inspection and locally verified, dry-run-first reference application.
- Explicit preparation adds the technical marketReferenceControl collection, independent
  of normal market/auth readiness. A singleton fence and existing stock version writes
  serialize reference application against concurrent application/import confirmation.
  No stock/session schema or backend API contract changed. No runtime policy activation.
- Full Vitest on 29 November passed **689/689 tests across 65 files** in 296.34 seconds,
  including **50 new Phase 8F-2 tests**, with no skips. Final TypeScript, zero-warning
  ESLint and production build passed. Initial test-only TypeScript annotations and an
  unused hash-helper binding were corrected; a formatting-only test issue was fixed.
- Complete compiled Playwright passed **78/78**, **39 desktop and 39 mobile**, with
  **0 failures, skips, flaky tests, retries or global errors** in 285,717.041 ms.
  Command: `pnpm test:e2e --workers=1 --retries=0 '--reporter=list,html,json'`, with
  `E2E_PRODUCTION=1`, `E2E_WEB_PORT=3001`, `E2E_API_PORT=4001`. Evidence is under
  ignored `.tools/phase8f2-playwright-results.json` and corresponding check logs.
  Existing import/auth/invitation/shell/public regressions include responsive
  360/390/768/1440px light/dark checks. No new UI or manual visual verification is claimed.
  Test-owned servers and disposable MongoDB processes stopped; unrelated services remain.
- Artifact verification uses local bounded reads, real SHA-256/byte-count comparisons,
  independent reviewer/name/content-hash trust and approved metadata. Network manifest
  paths, traversal, linked/absolute artifact paths and alternate streams are refused.
  Missing/changed files or approval mismatches fail before connecting. Arbitrary provider
  and source-reference text is excluded from CLI logs; only a policy-candidate digest is printed.
- Reference dry-run is a snapshot read with no stored changes. Apply requires --apply
  and --plan-hash; it rejects changed plans, incompatible active imports, conflicting
  records, foreign/unbound identities, aliases and calendar replacements. Identical
  repeated application, including an original-plan retry, verifies without writes.
  Existing stock publication fields, prices, audit history, identity and private resources
  are preserved; technical stock __v is the deliberate concurrency fence.
- Tests prove active-import exclusion, concurrent identical/incompatible application,
  confirmation snapshot retry, stored fingerprint/policy-corruption refusal, finite
  historical membership, unprepared read-only inspection and unchanged identity/private
  sentinels. All databases are owned loopback fixtures; files contain synthetic bytes.
- Inspector reports core/index/validator and generation readiness, reference coverage/
  approval conflicts, active imports and safely available storage/BSON usage. Legacy
  indexes indicate review, not safe migration. Missing statistics are unavailable,
  not zero. Cluster quota, backup, real NSE accuracy and screening readiness are unverified.
- New technical storage is explicit and independent of ordinary auth/market readiness.
  No command was invoked against Atlas. No real source acquisition, reference seeding,
  price execution, migration, runner configuration, real email or Git delivery occurred.
  No dependencies, public API contracts, existing stock/session schemas or UI changed.
- Final root formatting, explicit ADR/runbook formatting and whitespace checks passed.
  Reviewed all 24 cumulative changed files for scope/credential patterns: no credential
  flags; the existing example URI contains only known password/host placeholders.
  Actual environment files, tools, build output and test reports remain ignored.
  The four approved specifications and dependency lockfile are unchanged. No commit,
  push or deployment; HEAD remains 290a14b and all milestone work remains uncommitted.

### Phase 8F-2 file manifest

Created in this phase:

- `packages/database/src/reference-storage.ts`
- `packages/database/src/market-inspection.ts`
- `packages/database/src/market-reference-repository.ts`
- `apps/api/src/modules/imports/reference-artifacts.ts`
- `apps/api/src/modules/imports/reference-artifacts.test.ts`
- `apps/api/src/cli/market-data-inspect.ts`
- `apps/api/src/cli/market-data-references.ts`
- `apps/api/src/cli/market-reference-tools.test.ts`
- `tests/support/reference-fixtures.ts`
- `tests/integration/market-references.test.ts`

Modified in this phase, preserving the existing Phase 8F-1 work:

- `packages/database/src/index.ts`
- `apps/api/src/cli/market-data-prepare.ts`
- `apps/api/src/cli/market-data-prepare.test.ts`
- `apps/api/.env.example` (placeholder comments only; actual environment unchanged)
- `apps/api/package.json`
- `package.json`
- `AGENTS.md`
- `README.md`
- `docs/adr/0006-market-data-reference-governance.md` (Phase 8F-2 addendum)
- `docs/runbooks/market-data-operations.md`
- `docs/project_status.md`

The three Phase 8F-1 contracts/export files remain unchanged by Phase 8F-2. Generated
Next.js declarations were restored. The cumulative working tree contains 24 intended
files: 21 touched in Phase 8F-2 plus the three preserved Phase 8F-1 contract/export files.

## Phase 8F-1 reference governance and contracts — 29 November 2026

- Repository started clean on dev; the previously verified Phase 8E changes were
  already committed and delivered. Preserved existing runtime behavior and the four
  approved specifications. No pending Phase 8E changes needed reconstruction.
- Added ADR 0006 and the market-data operator runbook. Added browser-safe reference
  manifest, provenance, evidence, identity, membership, calendar, approval, price-source,
  pilot and observation schemas through the existing contracts package export.
- The pilot remains 1–3 active stable EQ snapshot members, unknown historical
  membership outside verified periods, one frozen reviewed calendar and RAW prices.
  Existing models, fingerprint algorithms, APIs, UI and runner configuration are unchanged.
- Validation is not hash verification, reviewer authentication or reference activation.
  Actual source artifacts, permissions, verified historical references, database inventory,
  restore evidence and real-file acceptance remain outstanding. No source datasets,
  Atlas access, non-test database writes, real emails, migration, commit, push or deployment.
- Verification on 29 November: full `pnpm typecheck`, zero-warning `pnpm lint`,
  `pnpm test --maxWorkers=1` and `pnpm build` passed. Full Vitest passed **639/639
  tests across 62 files**, including **56 new reference-contract tests**, with no
  skips (346.70 seconds). The final focused contract run also passed **56/56**.
  An initial no-control-regex lint error in the new filename validator was corrected
  using equivalent character-code checks; final full lint passed. Filename validation
  preserves exact original spelling and rejects paths/control characters.
- Complete compiled Playwright passed **78/78**, **39 desktop and 39 mobile**, with
  **0 failures, skips, flaky tests, retries or global errors** (335,426.93 ms).
  Coverage includes existing imports, authentication, authorization, invitations,
  public pages and shell; existing 360/390/768/1440px light/dark checks passed.
  No new UI or manual visual/screen-reader verification is claimed.
- Browser command: `pnpm test:e2e --workers=1 --retries=0 '--reporter=list,html,json'`
  with `E2E_PRODUCTION=1`, `E2E_WEB_PORT=3001`, `E2E_API_PORT=4001`. Evidence is
  under ignored `.tools/phase8f1-playwright-results.json` and verification logs.
  All database fixtures were owned loopback replica sets with synthetic data;
  email was mocked. No source datasets were downloaded. Task-owned test servers
  and disposable databases stopped; unrelated services were preserved.
- Existing models/contracts remain compatible. Hash fields validate representation,
  not original-byte equality; ISIN checks are syntactic, not independent identity
  certification. Reviewer authority, source rights and actual artifact checks remain
  future operator responsibilities. No command or runtime activation is implemented.
- Files created: `docs/adr/0006-market-data-reference-governance.md`,
  `docs/runbooks/market-data-operations.md`,
  `packages/contracts/src/market-references.ts` and its `.test.ts`.
  Modified: `packages/contracts/src/index.ts`, `AGENTS.md` and this status document.
  No dependencies, API/DB/UI behavior, environment settings or approved specifications changed.
- Final root formatting, explicit new ADR/runbook formatting and `git diff --check`
  passed. Generated Next.js declarations were restored. The final change set is
  exactly seven Phase 8F-1 files, uncommitted on dev.

## Phase 8E delivery review — 28 November 2026

- User authorized committing and pushing the verified Phase 8E changes to origin/dev.
  Reviewed all 24 pending files; application, test and guidance hashes match the
  complete compiled Playwright run's baseline. Only this status document had changed
  after that run. The report confirms 78 passed, zero failed, skipped or flaky tests.
- Prior 28 November evidence remains 583/583 Vitest tests plus passing TypeScript,
  ESLint and production build. These application checks were not rerun for delivery.
  The delivery review found no blocking issue or credential-pattern flags. Environment
  files, local tools, build output and browser reports remain ignored and excluded.
- Phase 8F remains read-only discovery with implementation awaiting approval. No
  Atlas access, reference seeding, real email, runner enablement or deployment.
- Successfully committed all 24 reviewed files as `63571fa` and pushed dev to
  origin/dev on 28 November. Root `pnpm format:check` and staged whitespace checks
  passed during delivery. No application files changed after their verified run.
- The workflow currently runs on main pushes and pull requests, not a direct dev
  push. No remote CI result or deployment is claimed. This follow-up records the
  confirmed delivery outcome in project status.

## Phase 8E complete compiled Playwright closeout — 28 November 2026

- Reran the entire compiled suite after the locator corrections, with both Chromium
  projects, no test filters, one worker and zero retries. All tests passed together
  in one uninterrupted final run: **78 passed, 0 failed, 0 skipped, 0 flaky and
  0 retries**. Desktop and mobile each passed **39/39** tests.
- The machine-readable report confirms 78 individual `passed` results, all on their
  first attempt, with zero global errors. Reported duration: **325,350.964 ms**
  (the CLI summary reports 5.4 minutes). Evidence is generated under ignored
  `.tools/phase8e-final-playwright-results.json` and
  `.tools/phase8e-final-complete-playwright.log`; the HTML report is under ignored
  `playwright-report/`.
- Command: `pnpm test:e2e --workers=1 --retries=0 '--reporter=list,html,json'`,
  with `E2E_PRODUCTION=1`, `E2E_WEB_PORT=3001` and `E2E_API_PORT=4001`.
  Shared packages and Express were rebuilt; the harness rebuilt and started the
  production Next.js app with the same fixed API proxy origin. Coverage includes
  all four corrected CSV/XLSX workflows, authentication, authorization, invitations,
  Dashboard/shell, public pages, keyboard controls and responsive light/dark layouts.
- Two preliminary invocations stopped before any test ran: PowerShell reporter
  argument quoting, then a Windows `EPERM` while Next replaced generated output.
  Corrected the command quoting and removed only the verified, ignored `.next`
  directory after confirming no linked descendants or running app servers. The
  fresh build and complete suite then passed; no application or test code was changed.
- Verified all 24 pre-existing changed files retained their exact content before
  this authorized status update. Restored the generated Next.js declarations to
  their pre-run bytes. This follow-up changes only `docs/project_status.md`; all
  application, test, configuration and other documentation changes are preserved.
- Used owned loopback MongoDB replica-set fixtures, synthetic files/accounts and
  mocked email. No Atlas access, real email, migration, commit, push or deployment.
  Task-owned servers and disposable database processes stopped after verification.
- The complete-suite requirement for Phase 8E closeout is satisfied. Existing
  reference-data, production-readiness and deferred-indicator limitations remain.
  Earlier 28 November TypeScript, ESLint and 583-test Vitest results remain dated
  evidence; those checks were not rerun for this browser-verification follow-up.
- This status update passed its Prettier formatting check and `git diff --check`.
  A final hash comparison confirms every other pre-existing changed file is
  byte-for-byte preserved.

## Phase 8E Admin Market Data Import UI — 28 November 2026

- Implemented guarded `/admin/imports` and `/admin/imports/jobs/[jobId]` in the
  existing private shell, enabling only the Admin Market Data Import navigation.
  Reused the existing typography, emerald/light/dark tokens, Button and Radix Dialog.
  Retrieved and inspected all four approved Stitch upload/preview/results references;
  removed unsupported trading/indicator claims, fabricated metrics and operator controls.
- Approved NSE stocks means ACTIVE and referenceApproved, not verified Nifty 100
  membership. Canonical mappings are editable defaults. The editable 200-session
  history-warning threshold is separate from DMA/eligibility. Expected completed
  session defaults to null unless explicitly supplied by the Admin.
- Typed same-origin requests reuse CSRF and no-store, multipart browser boundaries
  and existing envelopes. Explicit confirmation requires a historical correction
  reason when requested. Preview input changes discard capabilities/confirmation keys.
  Uncertain actions retain their original UUID/payload in memory; duplicate submissions
  are excluded. No browser storage, URL token, worker identifier or raw log exposure.
- Job pages show real states/counters/quality, family history/deep links, manual refresh
  and backend-eligible retries. Serialized visible-page polling stops for terminal/
  unavailable execution, denied sessions and unmount. Disabled execution is honestly
  operator-controlled; completion is price-only and indicators remain deferred.
- Added API-client, page/guard, form/preview, polling/recovery tests and compiled-browser
  flows with disposable synthetic CSV/XLSX/reference data and mocked email. The only
  API-side edit expands startup-only synthetic stock fixtures to isolate parallel UI tests.
- Verification on 28 November: frontend suite **114/114** passed; root production build passed.
  Full Vitest rerun (`pnpm test --maxWorkers=1`) passed **583/583 tests across 61 files**
  in 980.86 seconds. Full TypeScript, zero-warning ESLint, production build, root
  formatting and whitespace checks passed. Scope/credential-pattern review covered
  **24 changed files**, with zero credential-pattern flags; generated next-env changes
  were restored, and the four approved specifications remain unchanged.
  Initial lint/type errors were corrected. The first concurrent full run hit one new
  component timeout plus three existing runner-test failures; it was stopped and
  rerun serially without weakening application/test budgets. Input setup was shortened.
  The first compiled-browser attempt failed during the disposable MongoDB fixture's
  existing 10-second startup deadline, before any browser test ran. The serial full
  compiled Playwright run completed **74 passed / 4 failed**: all four failures were
  a new assertion matching both the form error and Next's route announcer. Scoped
  that assertion to main content and reset screenshot scroll position. The targeted
  compiled rerun then passed **4/4 desktop/mobile CSV/XLSX workflows** (2.5 minutes).
  That initial aggregate evidence was subsequently superseded by the complete
  **78/78** compiled rerun recorded above. Application code was unchanged during
  the final verification follow-up.
- Upload and job layouts passed automated overflow/theme checks at **360, 390, 768
  and 1440px**, light and dark, in both Chromium projects. Inspected representative
  mobile/desktop screenshots and actual completed-import quality rendering. Keyboard
  checks cover input navigation, modal focus trapping/Escape/restoration and shell
  controls. Screen-reader semantics were tested through accessible queries; no
  manual NVDA/VoiceOver, Firefox or Safari verification is claimed.
- Real synthetic CSV/XLSX flows exercise preview diagnostics/expiry, confirmation,
  lost-response idempotency recovery, completed jobs, history/deep links and foreign-
  family denial. Queued-disabled and retry-feedback browser states use explicit
  network fixtures; backend execution/retry correctness uses the isolated Vitest
  integration suite. No real operator configuration was enabled. Task-owned
  verification servers and disposable databases stopped after checks.
- Remaining limits: real source compatibility/reference approvals and production
  readiness are unverified; no Nifty 100 certification, indicators or live dashboard
  data are added. The existing job DTO omits source filename/operator/stock label,
  so direct job pages show the verified job identity rather than invented metadata.
  Recovery UUIDs/capabilities remain memory-only; after reloading an uncertain action,
  inspect family history/status before starting another logical action.
- No backend API/schema/dependency, environment setting, approved specification, public
  UI, Atlas data, real email, commit, push or deployment change. Real source/master/
  calendar approval, operational execution and production readiness remain separate.

### Phase 8E file manifest

Created:

```text
apps/web/app/(private)/admin/imports/page.tsx
apps/web/app/(private)/admin/imports/jobs/[jobId]/page.tsx
apps/web/components/imports/import-workspace.tsx
apps/web/components/imports/import-upload-form.tsx
apps/web/components/imports/import-preview.tsx
apps/web/components/imports/import-history.tsx
apps/web/components/imports/import-job.tsx
apps/web/components/imports/import-diagnostics.tsx
apps/web/components/imports/imports.module.css
apps/web/components/imports/import-workspace.test.tsx
apps/web/components/imports/import-job.test.tsx
apps/web/components/imports/import-pages.test.tsx
apps/web/lib/api/imports.ts
apps/web/lib/api/imports.test.ts
apps/web/lib/imports/server.ts
apps/web/lib/imports/server.test.ts
```

Modified:

```text
apps/web/components/shell/navigation.ts
apps/web/components/shell/shell.test.tsx
apps/api/tests/import-fixture.ts
tests/e2e/imports.spec.ts
tests/e2e/application-shell.spec.ts
AGENTS.md
README.md
docs/project_status.md
```

## Phase 8D-2B delivery — 28 November 2026

- User authorized committing and pushing the existing verified Phase 8D-2B work.
  Reviewed all 35 pending implementation/documentation paths on dev. The fetched
  origin/dev matched the local baseline before delivery; main is not a delivery target.
- Delivery review passed whitespace, excluded-path and credential-pattern checks
  (zero flagged files). Actual environment files remain ignored, and the four
  approved specifications and frontend source are unchanged.
- Reviewed the existing 28 November verification evidence: 537 passing Vitest tests
  across 56 files, 70 compiled Playwright tests, TypeScript, zero-warning ESLint,
  production build and formatting. Application code has not changed since that
  verification; application checks are not rerun for this Git/documentation task.
- Committed the 35 reviewed paths as `3e3e875`
  (`feat: add bounded transactional market import runner`) and pushed to origin/dev.
  GitHub's dev branch hash matched the full local implementation commit hash after
  the push. This documentation follow-up records the observed delivery.
- No Atlas operation, migration, real market data, email or deployment occurred.
  At that delivery, Phase 8E had only a discovery report. Its later approved
  implementation is recorded above. Direct dev pushes do not trigger the current
  main/PR CI workflow; no remote CI success is claimed.

## Phase 8D-2B transactional runner — 28 November 2026

- Added bounded claims/leases/fencing, sequential atomic price/audit chunks and
  durable checkpoints using the existing generation planner and published readers.
  Publication revalidates complete candidate content, provenance, calendar and
  quality. No-op imports avoid unnecessary generations. Private trading collections
  remain untouched; price completion retains DEFERRED and screeningEligible=false.
- Added opt-in in-process coordination, bounded recovery, scoped UUID-idempotent
  Admin retry, dry-run-first development operator resume and completed-payload
  retirement. Default execution/startup recovery are disabled. Healthy slices
  release ownership without consuming failure-recovery budget. Runtime readiness
  stays read-only; execution metadata needs explicit operator storage preparation.
- Added ADR 0005 and updated operator/agent guidance. All tests use disposable
  loopback replica sets and synthetic data; email remains mocked. No dependency
  additions, Atlas access, live migration, real data, mail, commit, push or deployment.
- Final verification on 28 November 2026: `pnpm typecheck`, zero-warning
  `pnpm lint`, `pnpm test --maxWorkers=4` (**537/537 tests across 56 files**) and
  `pnpm build` passed. Compiled `pnpm test:e2e --workers=2` passed **70/70 tests**
  on isolated ports 3001/4001, including Admin execution through the Next proxy,
  Member/cross-family retry denial, authentication/invitations and
  360/390/768/1440px light/dark responsive regressions. No final tests were skipped.
- Added 24 tests across four files. The five-year fixture imports 1,305 synthetic
  weekday rows followed by five incremental rows, with at most 100 output rows per
  transaction. Tests also cover atomic price/audit rollback, no-op/correction,
  exact decimals, partial ranges, crash checkpoints, takeover fencing, duplicate
  retries, simulated unknown commit acknowledgements, corrupt/reference-invalid
  candidates, publication isolation, staging retirement, exhausted-claim cleanup
  and preservation of portfolios/trades/positions/triggerStates sentinels.
- Public quality DTOs explicitly omit content/reference hashes. Runtime execution
  remains disabled by default; old job validators require explicit operator
  preparation. Cooperative budgets may overrun on a slow driver call. Verified
  real source/master/calendar data, production topology, pruning and import UI
  remained pending at that milestone. Phase 8E is recorded above; no production or
  verified NSE/provider compatibility is claimed.
- Draft verification found missing job recovery DTO output, test CSRF setup issues,
  a redundant TypeScript narrowing branch and a legacy fixture carrying a new
  optional field. One intermediate run used a prior compiled retry DTO; a clean
  rebuild corrected the artifact mismatch. The tightened public schema initially
  used unsupported omit() on a refined Zod object; the production build caught it
  and it was replaced with an explicit validated field list. The final full suite
  and production build passed after those corrections.
- One production build encountered Windows/OneDrive EPERM on generated .next
  output; only the verified workspace build cache was removed and the build rerun
  successfully. The first compiled browser startup exceeded the disposable MongoDB
  fixture's existing ten-second startup timeout (zero browser tests ran); one fresh
  retry passed all 70 tests without increasing budgets or changing the harness.
  Previous dated milestone evidence below is retained as history.
- Repository formatting, explicit ADR formatting, whitespace/diff and changed-file
  credential-pattern checks passed (zero flagged files). The four approved
  specifications and all frontend source remain unchanged; generated Next
  references were restored. Task-owned servers/disposable databases stopped,
  no listeners remained on 3000/3001/4000/4001, and the pre-existing MongoDB process
  was preserved. The 35 paths were uncommitted at implementation verification;
  their subsequent delivery is recorded above. No remote CI result is claimed.

### Phase 8D-2B file manifest

Created (11):

```text
apps/api/src/cli/imports-resume.test.ts
apps/api/src/cli/imports-resume.ts
apps/api/src/modules/imports/runner.test.ts
apps/api/src/modules/imports/runner.ts
docs/adr/0005-transactional-import-runner.md
packages/contracts/src/import-execution.ts
packages/database/src/generation-context.ts
packages/database/src/import-runner-repository.ts
packages/database/src/market-transaction.test.ts
packages/database/src/market-transaction.ts
tests/integration/import-runner.test.ts
```

Modified (24):

```text
AGENTS.md
apps/api/.env.example
apps/api/package.json
apps/api/src/modules/auth/runtime.ts
apps/api/src/modules/imports/README.md
apps/api/src/modules/imports/service.ts
apps/api/src/routes/v1/imports.ts
apps/api/src/server.ts
docs/project_status.md
package.json
packages/contracts/src/imports.ts
packages/contracts/src/index.ts
packages/contracts/src/market-api.test.ts
packages/contracts/src/market-api.ts
packages/database/src/index.ts
packages/database/src/market-generations.ts
packages/database/src/market-repository.ts
packages/database/src/market-storage.ts
packages/database/src/market-types.ts
packages/database/src/market-validators.ts
README.md
tests/e2e/imports.spec.ts
tests/integration/market-generation-migration.test.ts
tests/support/auth-api-server.ts
```

## Completed work

| Area                   | Current implementation                                                                                                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Monorepo               | pnpm workspaces with `apps/web`, `apps/api`, and four shared packages                                                                                                                           |
| Frontend foundation    | Next.js App Router, strict TypeScript, Tailwind, shadcn/ui Button/Card primitives, emerald theme tokens                                                                                         |
| Public landing page    | Route `/`, responsive header and mobile menu, approved hero copy, illustrative preview, three feature cards, four-step workflow, educational footer                                             |
| Login UI               | Route `/login`, preserved design, real login with local validation, password toggle, remembered sessions, disabled recovery and static preview                                                  |
| Appearance             | Light, dark, and system themes with persistence; locally hosted Geist/Inter fonts and licenses                                                                                                  |
| Backend foundation     | Express, Zod environment validation, structured redacted logging, security middleware, request IDs, centralized errors                                                                          |
| Health endpoint        | `GET /api/v1/health`; works without MongoDB                                                                                                                                                     |
| API routing            | Same-origin Next.js rewrite from `/api/v1/*` to the local Express API                                                                                                                           |
| Contracts              | Shared Zod health/error and identity contracts, normalized email, roles/statuses and safe user DTO allowlist                                                                                    |
| Strategy-core          | Pure arithmetic, DMA, CAR, eligibility, Darvas/lifecycle, manual positions/targets, capital/charges/reinvestment and read-only diagnostics; runtime integration and suitability remain deferred |
| Database package       | Identity plus seven market/import model definitions, explicit native validators/indexes, dry-run-first preparation and atomic bootstrap; no automatic DDL                                       |
| Market-data foundation | Browser-safe Zod price/import/API contracts, exact Decimal128, provenance, scoped metadata, durable jobs and explicit publication states; opt-in transactional price execution                  |
| Market-file parsing    | Worker-isolated CSV/XLSX reading, exact normalization, duplicate classification, bounded diagnostics and operator-approved reference assessment                                                 |
| Import preview APIs    | Admin CSV/XLSX upload, durable hashed-token staging, atomic idempotent confirmation to QUEUED, scoped job/history and shared stock lookup; runner opt-in                                        |
| Admin import UI        | Guarded upload/preview/confirmation, family history, job quality/status and eligible retry pages; final Phase 8E verification recorded above                                                    |
| Admin bootstrap        | Interactive development-only CLI; one-time Family/Admin transaction; user reports successful development workspace/Admin creation                                                               |
| Authentication         | Login/current-user/logout/CSRF, hashed sessions, centralized active/Admin/ownership guards and protected workspace; isolated Stage 4 verification passed                                        |
| Family invitations     | Admin creation/listing/revoke/resend, 72-hour hash-only links, transactional Member acceptance and Resend adapter; development indexes prepared                                                 |
| Application shell      | Shared authenticated layout, collapsible desktop sidebar, grouped role-aware navigation, header/account controls and mobile bottom navigation/More sheet                                        |
| Main Dashboard UI      | Six unavailable metrics and five data-status panels inside the existing shell; server-rendered, responsive, themed and role-aware; no business data APIs                                        |
| Atlas diagnostic       | Explicit development-only `pnpm db:ping`; configuration guarded and credentials redacted; live ping succeeded against `advanced_darvas_dev`                                                     |
| Test fixtures          | Structure and provenance guidance for future verified golden tests; no fabricated historical market data                                                                                        |
| Quality tooling        | ESLint, Prettier, Vitest, React Testing Library, Supertest, and Playwright                                                                                                                      |
| CI                     | GitHub Actions configured for Linux/Windows checks and Linux Chromium tests; no cloud deployment                                                                                                |
| Project guidance       | Root `AGENTS.md` and this status tracker                                                                                                                                                        |

Reference governance is documented in ADR 0006 and the operator runbook, with
browser-safe reviewed manifests and synthetic validation. No reference loader,
activation workflow, real reference dataset or Atlas operation is implemented.

## Landing-page decisions and boundaries

- Approved Stitch project: `7871198770128109512`.
- Desktop reference: `c5c59502d9bd43d9a11e909aad659beb`.
- Mobile reference: `56d4657467e44785920baf4d357e8eb9`.
- Exact headline: **Smarter Stock Screening. Disciplined Swing Trading.**
- Supporting copy uses the approved mobile text on every breakpoint.
- Landing Sign In actions navigate to `/login`, which connects the real authentication API.
- The mock illustration is labeled **Illustrative Preview — Not Live Market Data**.
  Its values are presentation examples, not current prices, calculated signals,
  performance results, or verified historical fixtures.
- The landing page makes no runtime API or market-data requests. Its sections are
  Server Components; theme interaction reuses the existing client components.
- The landing milestone added no business APIs, trading calculations, or dependencies. The older scaffold dashboard component remains
  in the codebase but is not routed from `/`.
- The four approved files under `docs/` remain byte-for-byte unchanged.

## Login UI decisions and boundaries

- Stitch project `7871198770128109512`: desktop
  `5de95a5aee7742ecbfd81148778d0b36`, mobile
  `475f8dea45524831a58d501e04ca0133`.
- `/login` is public and now connects real authentication. The approved split desktop and single-column mobile
  structure uses the landing page's shared brand, Geist/Inter fonts, emerald
  palette, borders, and existing light/dark/system theme infrastructure.
- Stitch supplies dark login references only. Light mode uses the existing public
  palette. Prototype state controls, credentials, recovery/success simulations,
  live-feed indicators, and unsupported financial/security claims were omitted.
- Email and password are required; email format is validated locally. Inline errors
  are associated with their inputs, values survive validation, and the first invalid
  field receives focus. Password visibility and Remember Me are interactive.
- Remember Me requests a persistent session lasting up to seven days. Forgot
  Password is disabled with Coming soon. There is no public signup.
- Valid local submission obtains CSRF protection and posts to the real login API,
  then confirms `/auth/me` before `/dashboard` navigation. Loading lasts only for real
  requests; attempted passwords are cleared and email survives errors. No credential
  or token browser-storage write, artificial delay or fake success is used.
- Native form controls remain disabled until hydration; the no-JavaScript notice
  explains that JavaScript is required and credentials are not submitted without it.
- The desktop panel reuses the landing illustration and fixed stock examples,
  labeled **Illustrative Preview — Not Live Market Data**. DMA/CAR labels and
  weekly trigger values are mock presentation content, not calculations.
- The landing content and layout remain preserved; its two Sign In actions open
  `/login`. Stage 3 changes auth behavior only; no trading dashboard is implemented.

## Phase 8D-1/8D-2A Git delivery — 28 November 2026

- Committed the 55 reviewed implementation/documentation paths as `19ec655`
  (`feat: add secure import APIs and versioned market storage`) and pushed to
  `origin/dev`. GitHub's branch hash matched the full local implementation commit
  hash after the push. This documentation follow-up records the observed delivery.
- Delivery review passed root/ADR formatting, staged whitespace, path-scope and
  credential-pattern checks. Actual environment files, local tools, generated output
  and test reports were excluded. Frontend source and the four approved specifications
  remain unchanged; `main` was not modified.
- The preceding implementation verification remains **513 passing Vitest tests
  across 52 files**, **70 compiled Playwright tests**, TypeScript, zero-warning ESLint
  and production build, all dated 28 November 2026. Delivery changes status
  documentation only; application tests were not rerun for this Git operation.
- No Atlas operation, migration, reference seeding, real email or deployment occurred.
  Queued imports remain non-executable pending a separately approved runner milestone.
  Direct dev pushes do not trigger the current main/PR CI workflow; no remote CI
  success is claimed.

## Phase 8D-2A generation storage foundations — 28 November 2026

- Implemented approved generation storage in the same seven collections: daily
  prices are unique by stock/revision/session, correction identities include the
  dataset generation, and the allocator stays monotonic when candidates fail.
  Jobs carry nullable base/candidate/build/quality metadata. Existing preview and
  confirmation API envelopes remain unchanged; new queued jobs keep null metadata.
- Added immutable published-generation snapshot readers and a bounded pure candidate
  merge planner that retains unaffected sessions. Publication primitives recheck
  confirmed payloads, current reference approvals, actual candidate content, audits,
  counters and build state. Live Admin/family and lease owner/version/expiry are
  enforced. Job completion and pointer publication commit together; abandonment
  preserves the old pointer and never reuses an allocated revision number.
- Valid stale/raw/short histories publish only with explicit warnings; all reader
  and assessment results retain screeningEligible=false and derived processing is
  DEFERRED. Verified calendar coverage is required; unavailable current-date coverage
  yields Unknown freshness rather than a fabricated current-session claim.
- Capacity bounds are 20,000 rows/32 MiB per price generation, 16 KiB per row and
  128 MiB of retained price/audit BSON per stock. Read-only diagnostics report usage;
  there is no automatic generation deletion, reference seeding or TTL on prices.
- Added ADR 0004 and an offline development-only generation migration command.
  Dry-run is the default; apply requires explicit offline and verified-backup
  attestations. Only known storage is migrated; ambiguous datasets and unknown audit
  lineage are refused. Recognized interrupted DDL can resume forward. The tool does
  not create backups or prove restore readiness and was not invoked against Atlas.
- Corrected market subdocument version-key configuration after rollback tests exposed
  strict-schema transaction recovery errors. Root optimistic concurrency remains.
  Legacy fixtures now use real generation hashes and explicitly owned synthetic
  insertion rather than bypassing immutable published-data behavior in application code.
- Final verification on 28 November 2026: TypeScript, zero-warning ESLint and
  production build passed. The clean four-worker full Vitest run passed **513/513
  tests across 52 files**, including 44 new tests across five files. Compiled
  Playwright passed **70/70 tests** on isolated ports 3001/4001, including auth,
  invitations, import confirmation/proxy, keyboard navigation and
  360/390/768/1440px light/dark layouts. Root formatting, both additive ADR checks,
  whitespace and credential-pattern checks passed. No tests were skipped.
- Earlier draft checks found legacy fixture/index assumptions and market subdocument
  rollback errors; these were corrected. An initial full run had 512 passes and one
  large BSON-capacity test timeout. Capacity rejection now stops early, and that
  fixture has an explicit 15-second budget. A subsequent run passed 502 tests but
  could not load 11 identity-model tests because of a Windows EBUSY dependency-file
  lock. The final four-worker rerun passed all tests with no application workaround.
- No runner/coordinator, automatic claims, chunk executor/price-write orchestration,
  retry endpoint, resume command, scheduler, indicator calculations or import UI exists.
  Attached staging retains its no-TTL protection; lifecycle retirement is deferred.
  No dependencies added, Atlas access, real email, commit, push or deployment.
  Task-owned servers and disposable databases stopped; the pre-existing MongoDB
  process was preserved. No app/test listeners remained on 3000/3001/4000/4001.
  Generated Next references were restored; frontend source and all four approved
  specifications remain unchanged.

## Phase 8D-1 import preview and confirmation — 28 November 2026

- Implemented Admin-only POST `/api/v1/imports/preview` and `/imports/commit`,
  family-scoped Admin GET `/imports/jobs/:jobId` and `/imports/batches`, and active
  Member/Admin GET `/api/v1/stocks`. All responses are no-store and allowlisted;
  mutation routes reuse the existing shared Origin/CSRF/session protections.
- Added bounded memory-only multipart transport, existing worker-parser integration,
  exact stored-price comparison, immutable preview context, and transaction adapters.
  Preview tokens are opaque, hash-only in storage and scoped to the Admin/family.
  Confirmation rechecks references, policy, logical expiry, identity, revision and
  every chunk. Actor/key and global active-stock unique indexes arbitrate races.
  One transaction creates the batch/job and removes every attached TTL deadline;
  a late failure rolls back attachments, job, batch and the technical Stock.__v fence.
- Server-only `MARKET_REFERENCE_APPROVALS` defaults to no approvals. Missing, changed
  or ambiguous reference coverage blocks confirmation. No real stock/calendar/source
  approvals are supplied automatically. Approved source policy does not authenticate
  an uploaded file: persisted upload provenance remains DECLARED. Unknown/mixed basis
  and adjustment-version conflicts stay blocked; historical changes require a reason.
- Added ADR 0003 for additive API/context/approval decisions. Explicit dry-run-first
  market preparation recognizes only the known prior Phase 8B context-validator
  upgrade; HTTP/Login/health never prepare storage. Fixed the existing Mongoose
  metadata adapter to allow diagnostic row=null while preserving integer bounds.
  The original 404 scaffold test now uses an actually missing route rather than stocks.
- Pinned necessary multipart dependency busboy 1.6.0 and development-only
  @types/busboy 1.5.5; lockfile changes contain only their dependency graph.
- Verification on 28 November 2026: workspace TypeScript, zero-warning ESLint,
  production build, root formatting, explicit ADR formatting and diff checks passed.
  Full Vitest **469/469 tests across 47 files passed**, including 44 added cases:
  33 import integration, five contract, four configuration, one model and one explicit
  legacy-validator upgrade test. The first full run had one stale scaffold expectation
  (468 passed/one failed); that assertion was corrected and the full rerun passed.
  Targeted import/contract/storage verification also passed **68/68 tests**.
- Compiled Playwright **70/70 tests passed** on isolated ports 3001/4001, including
  six new proxy cases (anonymous denial, valid-CSRF Member denial/shared stock access,
  Admin preview/confirmation/idempotent replay/scoped reads, on both projects).
  Existing Login/Logout, invitations, authorization, navigation, keyboard and
  360/390/768/1440px light/dark regressions passed. Task-owned servers and disposable
  MongoDB processes stopped; the pre-existing MongoDB process was preserved. No app/test
  listeners remained on ports 3000/3001/4000/4001. Generated Next references were restored.
- Production audit: zero advisories. Full audit retains the pre-existing moderate,
  development-only minimatch advisory via shadcn/ts-morph (GHSA-g3hv-75wg-m249).
  No unrelated dependency upgrade or new advisory was introduced.
- Tests use disposable loopback MongoDB 8.2.6, synthetic references/credentials and
  mocked email. No app environment files, Atlas preparation/seeding, real account,
  provider send or production data were used by fixtures. The four specifications
  and frontend source/designs remain unchanged. No commit, push or deployment.
- **Queued imports cannot execute yet.** No daily prices, price revisions, publication
  fields/revisions, indicators, trades or notifications are written. Active queued
  payloads remain retained and block another import for that stock; no runner,
  cancellation or automatic active-job cleanup exists. Real source examples,
  reviewed stock/calendar records and operational limits remain unverified.

## Phase 8B/8C Git delivery — 27 November 2026

- Committed the 49 reviewed Phase 8B/8C files as `1241ebb`
  (`feat: add market-data foundation and bounded file parsing`) and pushed to
  `origin/dev`. GitHub's branch hash was verified against the full local commit hash
  on 27 November 2026. This documentation follow-up records the observed delivery.
- The milestone's dated verification remains 425 passing Vitest tests, 64 compiled
  browser regressions, two compiled parser smoke cases, TypeScript, ESLint and build.
  This delivery task changes status documentation only and does not rerun those
  application checks. Formatting, ADR formatting, whitespace, staged-scope and
  credential-pattern checks passed for all 49 staged files before committing.
  No credential-pattern findings or unexpected staged paths were detected.
  The existing development-only minimatch
  advisory remains documented; no production dependency finding was reported.
- Actual environment files and generated output are excluded. The four approved
  specifications, public/private UI and authentication implementation are preserved.
  `main` was not changed. No deployment, Atlas operation or additional email occurred.
  A direct dev push does not trigger the current main/PR CI workflow; no remote CI
  success is claimed.

## Phase 8C parsing and validation — 27 November 2026

- Added backend-only CSV/XLSX readers, pure normalization/duplicate classification,
  explicit mappings/provenance/date modes, additive browser-safe result schemas and
  trusted-calendar snapshot validation. The selected stock remains caller-resolved
  against a verified master; no reference sources are invented or loaded automatically.
- Exact OHLC/volume validators and mapping/range schemas reuse Phase 8B contracts.
  Unknown basis can retain observed preview rows but blocks confirmation. BOTH cannot
  be inferred from one OHLC series; no raw/adjusted counterpart is fabricated.
- Enforced file/MIME/content, row/column, ZIP size/ratio/integrity/path, XML depth,
  cell/record and diagnostic bounds. Formula/cached-value, macro, encryption, external
  relationship and DTD rejection is explicit. A single owned worker has memory and
  execution limits; capacity rejects excess requests instead of retaining a queue.
- Pinned csv-parse 7.0.3, yauzl 3.4.0, @rgrove/parse-xml 5.2.0 and development-only
  @types/yauzl 3.4.0 after checking engines, dependency/lifecycle metadata and upstream
  documentation. No unrelated upgrades or install-script policy changes.
- Final verification on 27 November 2026: **425/425 Vitest tests across 44 files passed**,
  including **117 new parser/contract tests** and all earlier authentication, invitation,
  authorization and database tests. Full workspace TypeScript, zero-warning ESLint and
  production builds passed after the final source-worker fix. Root formatting and
  whitespace/diff verification passed; generated Next references were restored.
- Compiled Playwright **64/64 regressions passed** using isolated ports 3001/4001,
  disposable MongoDB and mocked email. Coverage includes both roles, Login/Logout,
  invitation acceptance, private/public navigation and 360/390/768/1440px themed layouts.
  Two additional compiled-parser smoke cases (CSV/XLSX with real JS workers) passed.
  Task-owned servers were stopped; no frontend/test listeners remained on ports
  3000/3001/4001, and the existing port-4000 backend health remained OK.
- An additional plain-Node source-worker check exposed source URL query/loader
  resolution failure outside Vitest. Fixed pathname detection and resolved the existing
  API-owned tsx loader explicitly. A new standalone subprocess test removes NODE_PATH
  and verifies correct worker startup/results. All seven worker-execution tests and
  the final full suite passed. Earlier strict inference/type-only import and encrypted
  ZIP fixture issues were corrected; no final application-test failures remain.
- Production dependency audit reports zero advisories. Full audit identifies one
  pre-existing moderate minimatch 10.2.6 development advisory through shadcn/ts-morph
  (GHSA-g3hv-75wg-m249); its version already exists in HEAD and remains unchanged.
  No production dependency finding or known new parser advisory was reported.
- All new data is synthetic, including the test calendar; these tests establish no
  real NSE calendar accuracy, source-workbook parity or provider-format compatibility.
  Actual source files, verified reference data and adjustment provenance remain needed.
- No parser stage loads app environment files, accesses Atlas, sends mail, persists
  previews, writes prices/revisions, exposes routes, seeds data or starts jobs. Existing
  auth/invitations/public UI/shell/Dashboard and the four specifications remain preserved.
  No commit, push or deployment. See the imports module README for supported profiles
  and resource limits. This supersedes the broad future-8C scope discussed in ADR 0002:
  persistence/API/runner/UI work remains deferred to separately approved phases.

## Phase 8B market-data foundation — 27 November 2026

- Added ADR 0002, browser-safe Zod market/import contracts, seven connection-scoped
  models, explicit native validators/indexes and development-only dry-run-first
  market-storage preparation. No parser dependencies or lockfile changes.
- Exact decimal strings/Decimal128, explicit raw/adjusted provenance, family-scoped
  import metadata, append-only audit, per-stock active-job exclusion, durable
  checkpoints/fencing, partial TTL staging and separate publication states are defined.
  Transaction guards cover payload attachment/release and dataset publication.
- No upload/preview/commit API, runner, stock/calendar seed, Admin UI, strategy
  calculation or Dashboard integration. Authentication readiness remains independent.
- Verification on 27 November 2026: full workspace TypeScript, zero-warning ESLint,
  full Vitest **308/308 tests across 40 files** (53 new foundation tests), production
  build, root formatting, explicit ADR formatting and whitespace/diff checks passed.
  Additional tooling/test TypeScript checking passed after the final adversarial cases.
- Compiled Playwright **64/64 regressions passed** on isolated ports 3001/4001,
  including Login/Logout, session denial, role authorization, invitation acceptance,
  shell and public/Dashboard theme/responsive checks. The first browser startup was
  blocked by a Windows EPERM while deleting generated Next output (zero tests ran);
  the unchanged retry passed. No application/configuration workaround was added.
- Task-owned browser servers and disposable MongoDB processes were stopped after
  verification. The pre-existing backend on port 4000 remained healthy; no task-owned
  frontend server was left running.
- Isolated tests cover native BSON constraints, exact decimal precision, duplicate
  identities/idempotency, concurrent stock exclusion, optimistic versions, ordered
  lifecycle/checkpoints, family-bound payload attachment, publication guards, active
  payload TTL safety and index/validator drift. Initial BSON boolean-alias, portable
  declaration and strict fixture typing/lint issues were fixed without weakening checks.
- All database tests use owned disposable loopback replica sets and explicitly
  synthetic records, never app `.env` or Atlas settings. CLI tests mock connectivity;
  the live preparation command was not invoked, even in dry-run. No reference data
  downloads/seeds, production access, real email, commit, push or deployment.
- No dependencies or lockfile changes; no auth/invitation behavior, runtime routes,
  frontend source or approved-specification changes. Generated Next references were
  restored. Model/native validation is a foundation, not an implemented import service;
  privileged raw-driver mutations remain a trusted operator capability. Phase 8C
  still needs audited transaction adapters, reference verification, parsers/APIs,
  resumable runner and UI. No production/trading readiness is claimed.

## Shell and Dashboard Git delivery — 27 November 2026

- Committed the reviewed Milestone 6 application shell and Milestone 7A Dashboard UI
  as `59e664c` (`feat: add authenticated application shell and dashboard UI`) and
  pushed to `origin/dev`. GitHub's remote branch hash matched the local commit.
- Reviewed all 26 staged paths, scoped diffs, credential patterns and whitespace.
  Root formatting and diff checks passed. Actual environment files, local tools,
  generated outputs and test reports were excluded. The four approved specifications,
  backend, shared packages and public pages remain unchanged; `main` was untouched.
- No application code changed during delivery. The earlier 27 November results
  remain the evidence: 255 Vitest tests across 35 files, 64 compiled Playwright
  tests, TypeScript, ESLint and production build passed. These application checks
  were not rerun solely for Git delivery. No deployment or remote CI success is
  claimed; a direct `dev` push does not trigger the current workflow.

## Milestone 7A Main Dashboard UI — 27 November 2026

- Implemented the approved desktop/mobile Stitch section hierarchy inside the existing
  shell, with six metrics, Portfolio Overview, Eligible Stocks Summary, Positions
  Approaching 6% Target, Recent Activity and Market Data Freshness panels.
- Values are explicitly unavailable (`—`, Not connected, Unknown). No stock values,
  balances, chart curves, events, refresh timestamps or empty-result claims are
  fabricated. Only the existing authenticated identity is real data on this screen.
- Reused Card/Button, brand, fonts and theme tokens; added small Badge/EmptyState
  primitives and typed metric availability. Dashboard content remains server-rendered;
  existing layout/page guards, authentication and invitation functionality are preserved.
- No business API calls, backend/schema/contracts changes, calculations, dependencies,
  Atlas writes, real email, specification edits, commit, push or deployment.
- Verification on 27 November 2026: workspace `pnpm typecheck`, zero-warning
  `pnpm lint`, full `pnpm test --maxWorkers=2` (255/255 tests across 35 files),
  `pnpm build`, and compiled `pnpm test:e2e --workers=2` (64/64 tests) passed.
  Browser tests rebuilt Next under the selected API origin and used ports 3001/4001,
  disposable loopback MongoDB, synthetic identities and mocked email delivery.
- New browser checks verify both Admin and Member at 360/390/768/1440px in light
  and dark themes, metric/section availability, responsive table/grid behavior,
  no horizontal overflow, no business/external API requests, keyboard skip/focus,
  disabled trade action and real Logout. Existing session denial, role escalation,
  invitation acceptance and public-page regression coverage remains intact.
- Reviewed representative mobile, tablet and desktop screenshots in both themes,
  including Member and Admin views. Preserved Geist/Inter, emerald tokens, existing
  shell/account/navigation behavior, and the single main landmark. No unsupported
  trading/performance/freshness claims or illustrative financial values were copied
  from Stitch. The five new component tests include SSR and identity escaping.
- Fixed an initial strict optional-prop typing failure in the new EmptyState;
  subsequent typecheck and production compilation passed. Non-failing jsdom
  performance advice and Playwright color-environment notices remain informational.
  Browser verification used Chromium emulation; physical devices, Safari/Firefox
  and an actual screen-reader session were not exercised.
- No deviation from the approved file list. Existing Milestone 6 uncommitted work
  is preserved; generated Next route-type references were restored. Real Dashboard
  metrics, historical signals, portfolio values and data freshness remain unavailable
  until separately authorized backend and domain milestones.
- Final root formatting and whitespace/diff checks passed. Backend/shared packages,
  public pages/styles and the four approved specifications are unchanged. Task-owned
  servers on 3001/4001 and disposable MongoDB processes stopped; no frontend server
  was left running. The pre-existing backend on 4000 remains healthy and the
  pre-existing MongoDB process is preserved. No remote CI result is claimed.

## Milestone 6 application shell — 27 November 2026

- Added a shared dynamic `(private)/layout.tsx` and reusable shell around Dashboard
  and invitation administration. Identity comes from the existing server-side
  session check; only display name and role cross into client chrome. Existing
  page/data/API guards remain intact, and unavailable validation renders no private
  shell or children. No authentication, backend, database or API-contract changes.
- Reused SiteBrand, Geist/Inter, public emerald/theme tokens, ThemeToggle,
  LogoutButton, installed Radix primitives and Lucide. Desktop navigation collapses
  in memory for the mounted layout, survives private navigation and resets on reload.
  No sidebar preferences or identity/role flags are persisted. No dependencies added.
- Implemented the approved Overview/Analysis/Trading/Activity/Administration/Account
  groups. Only Dashboard and Family Management link to implemented routes; future
  entries are disabled and visibly marked Coming soon. Administration is omitted
  for Members. Header page title and active-route states track client navigation.
- Below 1024px, Dashboard/Screener/Portfolios/Alerts/More bottom navigation and a
  scrollable modal More sheet use safe-area padding. Verified focus trapping,
  Escape/close dismissal, route-change dismissal and focus restoration; crossing
  the desktop breakpoint closes More and focuses the visible account trigger.
  The account popover and More sheet both reuse the real Logout behavior.
- Selected and inspected Stitch references `13580afd125a432a8f2d8eef02d5aee4`
  (desktop) and `852fdff541564acfb5545e28a77ebe2f` (mobile). Adapted their shell
  structure to the existing palette/branding and approved navigation; omitted
  financial widgets, fake identities/portfolio switches, counters, status/engine
  claims and prototype controls. Dashboard and invitation contents are preserved
  with duplicate outer chrome/main elements removed. Public pages are unchanged.
- Verification on 27 November 2026: workspace TypeScript, zero-warning ESLint,
  full Vitest 250/250 across 34 files, production build and compiled Playwright
  60/60 passed. Two additional focused compiled browser checks passed after
  explicitly testing Member Logout from the mobile More sheet. Existing login,
  invitation acceptance and authorization regressions passed with account-menu
  interactions. Server/layout composition tests retain both page and layout guards
  and assert a single main landmark. Initial strict Link handler typing was fixed;
  focused shell tests passed without the earlier jsdom navigation diagnostic.
- Reviewed shell/More screenshots across 360/390/768/1440px in light/dark themes;
  automated overflow and keyboard checks passed for both private pages. Tests use
  disposable loopback MongoDB and synthetic credentials with mocked email, never
  the development Atlas database or real provider sends. No commit/push/deployment.
- Root formatting and whitespace/diff checks passed. Source/hash checks confirmed
  no unexpected changes: backend, public pages/styles, approved specifications and
  local environment are unchanged. Credential scanning found no local secrets in
  Git candidates. Restored the generated Next type references. Test servers on 3001/4001
  and test-owned MongoDB stopped; the pre-existing backend on 4000 and pre-existing
  MongoDB process were preserved; the backend health check passed. No frontend
  development server was left running.
- Remaining scope is unchanged: no full Dashboard, screener, portfolios, imports
  or trading features. Navigation availability is UI only; Express remains the
  authorization authority. The long More sheet scrolls on smaller viewports.
  Browser verification used Chromium; physical-device Safari/Firefox testing was
  not run. Color-environment and jsdom performance notices were non-failing.

## Git delivery — 27 November 2026

- Committed the reviewed Stage 4 authorization and Stage 5 invitation work,
  Resend configuration examples, tests and project guidance in `d6f8346`
  (`feat: enforce authorization and implement family invitations`). All 59 staged
  paths matched the reviewed set. Push to `origin/dev` succeeded and the GitHub
  branch hash was verified directly. No main-branch push, force-push or deployment.
- Local `apps/api/.env` remains ignored and untracked. Credential/pattern scans
  found no secrets in candidate files, and the four approved specifications remain
  unchanged. Staged whitespace and root formatting/diff checks passed for
  this delivery record; application tests were not repeated for Git/documentation
  operations. The 237-test/54-browser verification below is dated application evidence.
- A direct dev push does not trigger the current main/pull-request workflow;
  no remote CI result is claimed. Production sender, real-recipient delivery and
  hosting/proxy readiness remain pending as recorded below.

## Stage 5 verification closeout — 27 November 2026

- Added explicit integration coverage for Member invitation creation with valid
  session-bound CSRF (403 FORBIDDEN, no writes or email), accepted Member family
  assignment in storage and authenticated profile, and cross-family Admin resend
  denial (404, no token rotation or email). Existing expiry/replay/concurrency,
  authorization, duplicate-account and delivery-error checks remain intact.
- Added component tests for FAILED and UNCONFIRMED delivery feedback, automatic
  list refresh, fresh-invitation resend and confirmed revocation. Provider acceptance
  remains distinct from inbox delivery. No application behavior or visuals changed.
- Browser tests now cover the continuous Admin Login -> Create Invitation ->
  Accept Invitation -> Member Login -> Protected Dashboard -> Logout workflow using
  the exact Admin-created invitation. Verified the accepted account's email,
  MEMBER role and Admin's family, denied Admin-only APIs, and confirmed logout
  prevents subsequent authenticated access. This passed on desktop and mobile.
- After explicit approval to extend the four-file scope, updated only the existing
  test fixture with an in-memory mock-mail capture and one-time redirect. It requires
  a validated active Admin session and matching family, accepts only loopback links,
  sends no real email and never returns a token in API JSON or persists mock mail.
  Added integration coverage for anonymous/Member/cross-family denial, one-time
  retrieval, hash correspondence and absence from production application routes.
  Scoped browser revoke actions to each test's invitation to avoid parallel-test ambiguity.
- Verification on 27 November 2026: targeted component tests 11/11, targeted
  invitation integration tests 24/24 before adding the fixture-access test; final full Vitest suite 237/237 across 32 files,
  workspace TypeScript, zero-warning ESLint, production build and compiled
  Playwright 54/54, root formatting and whitespace/diff checks passed. Final test/tool TypeScript checking also passed. An initial TypeScript check caught unsupported exact
  options in newly added Testing Library queries; corrected those test options
  and the full TypeScript rerun passed. No application-code fix was needed.
- Both themes and 360/390/768/1440px invitation layouts passed automated overflow
  checks; reviewed acceptance and invite-dialog screenshots across these sizes.
  Tests used disposable loopback MongoDB and synthetic credentials with mocked
  email. No Atlas writes, real email, dependency changes, commit, push or deployment.
- A Windows pnpm lifecycle warning appeared during browser-server shutdown after
  successful tests; the Playwright runner exited zero. No failed browser checks or
  application defect required a code fix. Test ports 3001/4001 are closed and
  test-owned MongoDB processes stopped; the pre-existing backend on port 4000 and
  pre-existing MongoDB process were preserved.
- Only the four approved test/fixture files and this status record were intentionally
  changed. Existing application code, schemas, contracts, approved specifications,
  local environment and unrelated uncommitted work are preserved. Stage 5 is ready
  to close as a locally verified development milestone. Real-recipient delivery,
  verified production sender/domain, reachable HTTPS links and deployment/proxy
  hardening remain separate operational work; the approved outbox deferral remains.

## Controlled Resend provider test — 27 November 2026

- Explicitly authorized one generic email from
  `Advanced Darvas Box <onboarding@resend.dev>` to `delivered@resend.dev` with the
  exact approved integration-test subject and body. Resend accepted the request
  with HTTP 200 and provider message ID `01a21cd1-968d-76b0-a62a-a6f5ce2bb4e2`.
- Reused the backend Node environment-file loader, environment validation and
  existing invitation sender in an isolated in-memory harness. The harness replaced
  invitation content with the generic message and made failures terminal to prevent
  the adapter's normal retries. Exactly one provider request was made; zero retries.
- No invitation/user records were created. No tokens, personal data or credentials
  were included in the message or exposed. Application files were unchanged; no
  additional sends, commit or push. The existing key and environment file were
  unchanged. Provider acceptance does not establish inbox
  delivery, real-recipient behavior or production-domain readiness.
- Updated only this status record. Earlier application/regression checks below
  were not rerun for this manual provider test. Any further send requires approval.

## Resend development configuration — 27 November 2026

- Configured the ignored backend environment with the bare development sender
  `RESEND_FROM_EMAIL=onboarding@resend.dev`. The reusable adapter adds the display
  name `Advanced Darvas Box`. The user reports rotating the API key; this task
  preserved it and every other local environment setting. Fresh server-side
  configuration validation confirms the key loads and the transport is configured;
  it does not verify provider credentials, permissions or inbox delivery.
- Replaced outdated sender-variable references in the example and README with
  canonical `RESEND_FROM_EMAIL`. Documented development versus production senders,
  backend reloads and separate approval for any real provider test. Added mocked
  tests for the exact From header, incomplete configuration and safe failure handling.
- Checks passed on 27 November 2026: 8 targeted mocked email tests, all 232 tests
  across 32 files, workspace TypeScript checks, zero-warning ESLint and production
  build, root formatting check and whitespace/diff check. Automated email remained mocked and integration databases were disposable;
  no Atlas or real email operation was used. Browser tests were not rerun for this
  configuration-only update; the older Stage 5 browser results below remain dated evidence.
- No backend was listening initially. Started Express fresh on port 4000 with the
  updated environment; its health check passed, and this task-owned backend is left
  running. Frontend processes and authentication implementation were not changed.
- Confirmed local environment files remain ignored and untracked. A credential scan
  of Git candidate files found no local secrets. Preserved existing uncommitted
  Stage 4/5 work; no dependency changes, real sends, accounts, commit or push.
- At this configuration review, live provider verification awaited separate approval.
  The subsequently approved single generic test is recorded above. Production still
  requires a verified sender domain and a reachable HTTPS application origin.

## Authentication Stage 5 — 27 November 2026

- Implemented family-scoped Admin invitation creation/listing, token verification,
  transactional Member registration, revocation and fresh-token resend. Registration
  uses invitation-owned email/family, the existing Argon2id policy, verified email
  timestamps and no automatic session. Concurrent acceptance/revoke/resend and
  duplicate-account rollback are tested against isolated MongoDB replica sets.
- Tokens are opaque 32-byte values stored only as SHA-256 hashes and expire after
  exactly 72 hours. A partial unique pending-recipient index arbitrates issuance;
  a 60-second cooldown and three sends per family/recipient/day survive rotation.
  Retention is 90 days after expiry, with an explicit development-only preparation
  CLI. Login readiness is independent of invitation migration; HTTP never runs DDL.
- Added protected `/admin/invitations`, an Admin invite dialog for Member access and a public
  `/accept-invitation` flow with valid/invalid/expired/consumed/revoked states. The
  browser removes URL fragments and retains tokens only in memory. Added one
  verified-Admin workspace link. Existing Landing/Login designs are preserved.
- Reused the approved Stitch invitation references with existing branding, fonts,
  palette and themes, removing prototype controls, false security/trading claims,
  role selection and conflicting expiry/password rules. API/database amendments
  and the approved synchronous-email/outbox exception are recorded in
  `docs/adr/0001-family-invitations.md`; the four baseline specifications remain intact.
- Resend uses server-only optional configuration, a verified sender and WEB_ORIGIN.
  Provider acceptance is distinguished from delivery failure/uncertainty. Bounded
  retries reuse provider idempotency keys; no recoverable token/email body is stored.
  Missing mail configuration does not break health/login. Automated email is mocked.
- Verification passed on 27 November 2026: workspace typecheck, zero-warning lint,
  227 tests across 32 files, root production build, and all 52 compiled-app browser
  checks on isolated ports 3001/4001. Two additional targeted dialog checks passed
  after expanding both-theme visual coverage. Final tool/test TypeScript checking
  also passed. Reviewed acceptance and invitation dialog screenshots at
  360/390/768/1440px; automatic overflow checks passed in light/dark themes.
- Fixed an older test's expiry-TTL expectation, same-page invitation-fragment
  re-verification and stale asynchronous response handling. Added a regression
  test. Expanded E2E traffic initially shared an IP rate budget; test-only cookie
  partitions now use prebuilt application instances. Production limits are unchanged,
  and the rate-limiter construction warning is resolved. Earlier browser failures
  are superseded by the successful full and targeted reruns.
- Ran explicit development index preparation after reviewing a dry run showing the
  expected legacy TTL and zero duplicate active invitations. Apply succeeded and
  verified the required indexes; a post-apply read-only report showed no legacy
  expiry index and zero duplicate groups. This operation targets only
  advanced_darvas_dev; it creates no users or emails. Automated tests remained on
  disposable databases, with synthetic credentials and mocked email delivery.
- No real email or live Admin credential was used; no development account was
  created, and no commit/push/deployment occurred. User development applications
  remain running on 3000/4000 (both HTTP checks returned 200); test servers stopped.
  Live Resend/domain verification, reachable HTTPS invitation links, production
  proxy/TLS hardening and a durable outbox remain pending. Synchronous delivery
  and its explicit retry limitations are documented in the approved amendment.

## Authentication Stage 4 — 27 November 2026

- Centralized `requireAuthenticated`, `requireActiveAccount` and `requireAdmin`
  reuse the existing MongoDB session lookup, including expiry/revocation and active
  User/Family validation. Only middleware-established response-scoped identity
  grants access; client body/query/header identity and response-local lookalikes
  are ignored. Current database roles apply to each protected backend request.
- Ownership helpers require session-derived owner scopes and server-loaded
  metadata, with family checks where available. Admin has no private ownership
  bypass. Invalid authentication returns 401, role denial 403, and inaccessible
  private resources 404 per API Design. No portfolio or other business API exists.
- `/dashboard` calls a reusable server-side guard, retains dynamic/no-store
  validation and unavailable-service feedback, and displays the verified name and
  role with the existing Logout, brand and theme controls. Public Landing/Login
  visuals and authenticated `/login` redirects are preserved. No full navigation
  shell or broken Admin links were added.
- Cookie parsing is application-wide; centralized errors support authorization
  outside `/auth/*` without changing the health contract. Test-only routes live
  outside production composition/builds, with disposable synthetic identities,
  cookie-only test sessions and isolated resource fixtures. No Atlas connection,
  real Admin credential use, dependency/schema/index change, commit or push.
- Verification passed on 27 November 2026: workspace typecheck, zero-warning lint,
  all 183 tests across 26 files, production build, and all 40 compiled-app Chromium
  checks using disposable MongoDB and default local ports 3000/4000. Targeted lint
  also passed after simplifying error handling. Security tests cover all requested
  scenarios, current-role changes, middleware-order failure and absence of fixture
  routes from production application composition.
- Browser checks cover both roles, invalid sessions and logout, no-JavaScript
  server protection, private response no-store headers, and existing public-page
  regressions. Inspected workspace screenshots at 360/390/768/1440px across light
  and dark themes; automated overflow checks passed at each size. Workspace
  formatting and whitespace checks passed. Test-owned HTTP/MongoDB processes
  stopped; the pre-existing MongoDB process was preserved. Restored the generated
  Next type-reference file to its original development form. Production proxy/TLS
  deployment remains unverified. Older 26 November results below are historical.
  No remote CI result is claimed.

## Authenticated login-route redirect — 26 November 2026

- The `/login` Server Component now verifies the incoming session through the
  existing no-store `/auth/me` helper and redirects authenticated visitors to
  `/dashboard` before rendering the form. It is explicitly dynamic; cookie
  presence alone does not grant authentication or trigger a redirect. Anonymous,
  invalid/revoked and unavailable-validation cases retain the public login form.
- Kept the approved Login Page components and visual styles unchanged. Extended
  the real-session browser regression to cover direct `/login` navigation, the
  landing Sign In link, JavaScript-disabled authenticated navigation, and replayed
  revoked cookies without a redirect loop. Existing logout behavior is preserved.
- Typecheck, zero-warning lint, all 149 tests across 22 files, production build,
  formatting and whitespace checks passed. All 24 compiled-app browser checks passed
  on isolated ports 3001/4001, including the new authenticated redirect scenarios in
  both desktop and mobile projects. `/login` is now dynamic; `/` remains static.
  Documentation records this behavior; older static-login results below are historical.
- Two initial build attempts failed removing a read-only OneDrive generated Next
  manifest directory. Removed only that verified ignored production artifact;
  the subsequent root build and browser-run production rebuild passed. Development
  output and user processes were preserved. Test-owned servers were stopped.
- No backend endpoints, models, credentials, dependencies, approved specifications,
  commits or pushes were changed by this follow-up. Tests use isolated synthetic
  accounts, not the real Admin or development database.

## Production browser-test origin fix — 26 November 2026

- Fixed the reviewed alternate-port isolation issue: production Playwright startup
  now builds Next under the selected `API_INTERNAL_ORIGIN` before starting it under
  the same environment. Compiled rewrites and server-side session reads therefore
  use the same disposable backend. Production startup allows three minutes for the
  build; development startup retains its existing timeout and behavior.
- Reran workspace typecheck, zero-warning lint and all 149 tests across 22 files:
  passed. Ran `pnpm test:e2e --workers=2` with `E2E_PRODUCTION=1`, web port 3001 and
  API port 4001: all 24 desktop/mobile checks passed, including real fixture login
  and logout. The runner rebuilt shared packages, Express and the production
  frontend; a separate root `pnpm build` was not rerun for this configuration fix.
- Inspected the generated routes manifest and confirmed `/api/v1/*` rewrites to
  port 4001. The existing development applications on 3000/4000 were not stopped.
  Test-owned alternate-port servers were cleaned up. Formatting and whitespace
  checks passed. Documentation now explains build-time origins and rebuilding
  normal production artifacts after a custom-port browser run.
- Only Playwright configuration and workflow/status documentation changed in this
  follow-up. Application behavior, dependencies, environment credentials and four
  approved specifications were preserved. Prior uncommitted work remains intact;
  no commit, push, Atlas login or real-account test was performed.

## Prior Authentication Stage 3 — 26 November 2026

- User confirmed the first Family/Admin was created with the CLI after Stage 2.
  This is user-reported state, not a new database inspection. Stage 3 tests never
  use the real Admin password, development database, or that account.
- Implemented POST `/api/v1/auth/login`, GET `/api/v1/auth/me`, POST
  `/api/v1/auth/logout`, and approved support GET `/api/v1/auth/csrf`. New auth
  envelopes follow the API Design's `{data}`/`{error}` format; legacy health stays
  unchanged. Input is Zod-validated and normalized, password verification reuses
  Argon2id with comparable unknown-account work, and disabled User/Family responses
  do not enumerate account state. Bootstrap email verification is not required.
- Sessions use opaque 32-byte tokens, SHA-256 hashes only in MongoDB, active
  membership checks, explicit expiry/revocation and login rotation. Eight-hour
  absolute normal lifetime; Remember Me uses seven days and a persistent cookie.
  Cookies are HttpOnly, SameSite=Lax, Path=/, host-only; production uses Secure and
  `__Host-` names. Logout revokes before clearing cookies/reporting completion.
- Signed double-submit CSRF binds to an anonymous nonce before login and the session
  hash afterward. Mutations require exact Origin plus X-CSRF-Token. Production auth
  requires HTTPS WEB_ORIGIN and stable server-only CSRF_SECRET. Local development
  can use an ephemeral key. Auth endpoints and protected reads are no-store.
- Login has process-local account/transport-IP limits. Forwarded IPs are not trusted
  automatically. Auth connects lazily using existing backend configuration and verifies
  indexes read-only; missing config/storage fails closed. No HTTP DDL is performed.
  Owned connections close on shutdown. Added cookie-parser, csrf-csrf and cookie
  parser types with exact pins and lockfile updates; no competing auth framework.
- The existing form preserves styling, layout, theme controls and local validation;
  submits through the unchanged Next rewrite, confirms authentication, and navigates
  to a minimal Server Component `/dashboard` shell. Server-side session validation
  gates that page; logout is functional. No trading screens or services were added.
- Final checks passed on 26 November 2026: workspace typecheck, zero-warning ESLint,
  149 tests across 22 files (including 23 Stage 3 HTTP integration cases and lazy
  runtime/read-only readiness tests), production build, formatting and whitespace
  checks. `/` and `/login` remain static; `/dashboard` is dynamic and authenticated.
  First HTTP test failures came from constructing POST requests
  before the test agent obtained CSRF cookies; corrected that ordering. Type checks
  found a test model-union call and missing ESM extension; corrected both.
- First Playwright run had four request-level passes; Chromium was absent from its
  default cache. Reused existing ignored local browser cache. The next run passed
  20 browser checks, including real desktop/mobile login/logout; four failures were
  obsolete UI-only expectations or an ambiguous Next route-announcer selector.
  Corrected those tests; final compiled-app Chromium run passed all 24 checks across
  desktop/mobile, including real login/logout through Next, cookie forwarding,
  revocation replay, protected navigation, keyboard focus, light/dark/system themes,
  branding and no-overflow checks. Screenshots reviewed at 1440px dark, 768px dark,
  390px light and 360px light; automation covers both themes at all these widths.
- Test databases are generated and loopback-only on a disposable replica set;
  Playwright seeds a synthetic Admin and never loads app `.env`. Compiled-app browser
  checks use compiled Express/Next with HTTP test cookies; HTTPS production cookie
  attributes are verified separately. No real Admin credentials, account/session
  writes in Atlas, production connection, approved specification edits, commit or
  push are part of this task. Prior milestone results below remain historical.
  Test-owned servers/connections were stopped, ports 3000/4000 left unused, and an
  unrelated pre-existing MongoDB process preserved. No remote CI or cloud HTTPS
  deployment was verified. Firefox, Safari and real-device testing were not run.

## Prior Authentication Stage 2 — 26 November 2026

- Added connection-scoped identity models and explicit index preparation. User email
  is globally unique after trim/lowercase normalization; roles are ADMIN/MEMBER and
  account states ACTIVE/DISABLED per the approved request, superseding the older
  INVITED user state. Family retains baseline creator/status fields and uses its
  ObjectId as the unique workspace identifier. Display name is required.
- Password/token hashes are excluded from default queries and document serialization;
  `toPublicUser` applies an explicit DTO allowlist for selected/lean records. Sessions
  and invitations have unique hash indexes and expiry TTL indexes plus synchronous
  validity helpers. No session or invitation workflow is connected.
- `pnpm admin:bootstrap` builds the API dependency graph and loads the existing
  backend environment file. It requires development mode and target, an interactive
  terminal and hidden matching password entries, rejects arguments/production,
  prepares identity DDL explicitly, and writes the first Family/Admin transactionally.
  A permanent unique Family marker arbitrates concurrent attempts. Existing identity
  data, missing indexes or unavailable transactions fail closed. Email verification
  remains unset. Errors are sanitized and owned connections close.
- Added Argon2id (64 MiB, three passes, parallelism one, random salt), hidden Inquirer
  prompts, and a disposable MongoDB replica-set test harness. Manifests and pnpm
  lockfile changed together; only Argon2's reviewed native install step was added to
  the build allowlist. `db:ping` now builds its contracts dependency too. No global
  tools were changed.
- Eight real MongoDB integration cases passed, including four concurrent bootstrap
  attempts yielding exactly one linked Family/Admin, rollback after User-write
  failure followed by safe retry, global email uniqueness, token uniqueness and
  missing-index refusal. Final checks passed: workspace typecheck, ESLint with no
  warnings, 116 tests across 19 files (including all eight integration cases),
  production build, formatting and whitespace diff checks. Public pages remain
  static. Playwright was not rerun because no UI, proxy or theme behavior changed;
  earlier browser evidence remains explicitly historical. Remote CI was not run.
- Earlier checks exposed a connection-model identity issue and two strict typing
  issues; corrected them. The first full test run had 105 passing tests, the old
  model assertion failure, and eight integration cases skipped because the initial
  Windows binary download exceeded the three-minute hook timeout. Increased the
  bounded first-run timeout to ten minutes; the isolated integration retry and final
  full suite passed. A later test-only lint import issue was fixed before the final
  clean lint run.
- Integration tests use generated test database names on a test-owned loopback
  MongoDB 8.2.6 replica set, never the application environment file or Atlas. Only
  synthetic test records were written. No actual development/production account,
  collection or index was provisioned during this milestone. No approved
  specification, public page, backend HTTP behavior, commit or push was changed.
  Test-owned MongoDB processes were stopped; an unrelated existing process was
  preserved. Environment files were not edited and the local API environment remains
  ignored/untracked. The root `admin:bootstrap` command was not invoked against Atlas.

## Prior MongoDB diagnostic verification — 26 November 2026

- Sanitized `apps/api/.env.example`: its MongoDB password and hostname are placeholders;
  the requested database is `advanced_darvas_dev`. The credential-bearing local
  example edit was never staged or committed.
- Preserved the existing connection value in ignored `apps/api/.env`, normalized
  the URI database path, and set `MONGODB_DB_NAME=advanced_darvas_dev`. Existing
  Node/tsx environment-file loading conventions remain in use. No credentials or
  complete URI are stored in this status record.
- Added `pnpm db:ping`, which builds the existing database package and reuses its
  configuration, connection, and shutdown utilities. It rejects unsupported modes,
  placeholders, invalid URIs, and database mismatches before connecting; sends only
  `{ ping: 1 }` with a command timeout; and closes the owned connection.
- **Latest live result: passed.** On the latest user-requested retry on 26 November
  2026, `pnpm db:ping` exited successfully against `advanced_darvas_dev`. The check
  closed its owned connection after `{ ping: 1 }`. No database writes or environment
  edits were performed. Only this status record changed; application checks were
  not rerun for this retry. Status formatting and whitespace checks passed.
- **Earlier attempts: failed, including the first local credential-update retry.**
  The ordinary command returned a sanitized failure.
  A guarded diagnostic retry identified **AUTHENTICATION_FAILED**. A read-only DNS
  check confirmed Atlas supplies the expected admin authentication source.
  The latest successful retry above supersedes this connectivity blocker.
- The user previously confirmed a local credential update. `pnpm db:ping` and a guarded
  diagnostic retry still failed with `AUTHENTICATION_FAILED`. Safe checks confirmed
  that the URI and database name match the development target, the loaded values
  match the local file, the expected development username is present, and Atlas DNS
  supplies the admin authentication source. No raw error, hostname, or credential
  was printed. Local password and URI-encoding verification was recommended at
  that point. This task did not rotate Atlas credentials.
  Do not put real values back into the tracked example or paste them into chat.
- No database records, collections, indexes, users, or accounts were created,
  modified, or deleted. Application startup still does not connect automatically.
- Checks actually run: targeted database tests passed (20 tests); full Vitest suite
  passed (56 tests across 10 files); root typecheck, ESLint, and production build
  passed, as did formatting and whitespace diff checks. An initial type-only import lint error in the new test was corrected and
  ESLint reran successfully.
- Playwright was not rerun for this CLI/configuration change. The prior login UI
  browser results below remain historical evidence, not a new browser run.
- The Landing Page, Login Page, four approved specifications, backend request
  handling, dependency graph, and lockfile are unchanged. No packages were installed,
  no application server was started/stopped, and no commit or push was performed.

The first credential-update follow-up reran the guarded ping and sanitized diagnostics
only; application code was unchanged and the earlier 56-test/typecheck/lint/build
results above were not rerun for that follow-up.

The earlier approved configuration review on **26 November 2026** restored MongoDB
placeholders in the tracked example again and preserved the current local `.env`
byte-for-byte. Verified that the local file is Git-ignored and untracked, and both
database settings target `advanced_darvas_dev`. Reused the existing `pnpm db:ping`;
no duplicate command or dependency was added. The live command failed and a sanitized
diagnostic confirmed `AUTHENTICATION_FAILED`; connectivity was blocked at that time.
Workspace typecheck and all 20 database tests across two files passed on
this review. Formatting and whitespace checks also passed. Full application tests,
lint, build, and browser tests were not rerun for this example/status-only follow-up;
their earlier results above remain historical. No data writes, UI/specification
changes, commits, or pushes were performed.

## Prior login application verification

Verified on **26 November 2026 (Asia/Kolkata)** for the login UI milestone:

| Check                                                                  | Outcome                                                                                                                                                                                            |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm typecheck`                                                       | Passed                                                                                                                                                                                             |
| `pnpm lint`                                                            | Passed                                                                                                                                                                                             |
| `pnpm test --maxWorkers=2`                                             | Passed: 38 tests across 9 files                                                                                                                                                                    |
| `pnpm build`                                                           | Passed; `/` and `/login` prerendered as static content                                                                                                                                             |
| `pnpm format:check`                                                    | Passed                                                                                                                                                                                             |
| `pnpm test:e2e` with isolated QA config, 2 workers, `E2E_PRODUCTION=1` | Passed: 20 Chromium checks across desktop/mobile projects; temporary isolated QA configuration                                                                                                     |
| Responsive checks                                                      | No page overflow at 320, 360, 390, 768, 1024, or 1440px; preview hidden below 1024px                                                                                                               |
| Interaction checks                                                     | Empty/invalid-email/missing-password validation, preserved values, password visibility, Remember Me, keyboard/Enter submission, recovery availability, home links, and landing navigation          |
| Appearance/accessibility                                               | Light/dark/system themes and persistence, keyboard focus/error associations; light/dark screenshots reviewed at 1440, 768, 390, and 360px; input boundary contrast at least 3:1 against field/card |
| Privacy checks                                                         | No credential API/external requests, browser-storage writes of credentials, session cookies, or fake authenticated redirect; controls disabled without JavaScript                                  |
| Regression/integrity                                                   | Landing tests and API proxy smoke checks passed; four approved specification hashes unchanged; dependencies, backend, and shared packages unchanged                                                |

During the earlier implementation, the initial server-HTML assertion and browser
notice selector needed corrections.
Final assertions pass. A later unconstrained test-script rerun encountered a Windows
`EBUSY` lock while reading an Undici dependency; the two-worker rerun above passed
without changing dependencies or test configuration.

Historical landing delivery on the same date passed 31 tests and 8 browser checks.
The latest milestone expands that coverage; no remote CI result has been verified.
CI runs on `main` pushes and pull requests, not a direct `dev` push.

## Login QA review — 26 November 2026

- Compared the retrieved approved Stitch desktop/mobile screenshots with the actual
  login page and existing landing design. Layout/copy follow the approved references;
  shared logo, fonts, palette, borders, and spacing remain consistent. Stitch has no
  separate light login reference; light mode retains the existing public palette.
- Found low-contrast input boundaries: approximately 1.17:1 in light mode and 1.50:1
  in dark mode against the field background. Fixed only the login input border using
  a blend of existing theme colors. Browser regression checks now require at least
  3:1 contrast against both the input fill and surrounding card in both themes.
- Added a missing-password unit case and browser checks for the complete keyboard
  flow, visible input/button focus, branding equality, and rendered border contrast.
  Screenshot coverage now explicitly includes 1440, 768, 390, and 360px in both themes.
- Browser tests now derive their origin from Playwright's configured base URL.
  This allowed isolated compiled-app QA on port 3001 without stopping the user's
  existing frontend on 3000. The initial temporary configuration inherited port
  3000; corrected the override and reran successfully. Persistent configuration and
  application ports remain unchanged.
- Final checks: typecheck, lint, 38 tests, production build, and 20 production
  Chromium browser checks passed. Formatting and whitespace diff checks also passed.
- No fake auth, credential storage/transmission, session cookie, broken recovery
  link, or nonexistent auth-service call was observed. Recovery remains disabled,
  Remember Me is UI state only, and valid submit gives the availability message.
- Verification uses Chromium desktop/mobile emulation. No Safari/Firefox or actual
  screen-reader session was exercised. Authentication remains intentionally absent.
- This review changed only login styling, relevant tests, and this tracker. Landing
  components, approved specifications, backend, dependencies, and shared packages
  were preserved; no commit or push.

## Latest Git delivery — 26 November 2026

Authentication models, the secure first-Admin CLI, read-only Atlas ping utility,
real login/session/logout, and the authenticated login redirect were committed as
`8adda68` and pushed to `origin/dev`. GitHub's remote branch hash matched the local
commit. The delivery includes the production E2E origin and alternate-port fixes.

All 69 staged files were reviewed; credential scans, formatting, and staged
whitespace checks passed during delivery. Actual environment files and generated
artifacts were excluded. The four approved specifications and `main` were unchanged.
The earlier 26 November verification remains the application evidence: 149 tests,
24 compiled browser checks, typecheck, lint, and production build passed. Application
checks were not rerun for this Git-only delivery. No remote CI result is claimed;
the current workflow does not run on a direct `dev` push. No deployment was performed.

## Prior login Git delivery — 26 November 2026

The reviewed login milestone was committed as `fb7995c` and pushed to
`origin/dev`. GitHub's remote branch hash matched the local application commit.
Delivery preparation verified formatting, whitespace, staged paths, and credential
patterns across the 19 milestone files. Approved specifications, dependencies,
backend, shared packages, and `main` were preserved. Ignored local tools, actual
environment files, build output, and browser reports were excluded.

Application code was unchanged during this Git delivery task, so application tests
were not rerun solely for committing and pushing. The latest verified results remain
38 tests and 20 production browser checks. A `dev` push does not trigger the current
CI workflow; no remote CI success is claimed. This documentation update records the
verified application delivery.

## Documentation maintenance history

On **26 November 2026**, added this tracker, required same-task status updates in
`AGENTS.md`, and included only this living document in formatting checks under
`docs/`. Markdown formatting and `git diff --check` passed. The four specification
hashes remained unchanged. Application tests were not rerun for this documentation-only
update; their most recent verified results are recorded above.

The subsequent Git delivery task reran the formatting check and reviewed staged
paths, whitespace, and credential patterns. The landing-page source was unchanged;
application tests were not rerun solely for committing and pushing this work.

## Repository and delivery snapshot

- Working branch: `dev`, tracking `origin/dev`. Phase 11C/11D-2/11D-3 work remains
  uncommitted; Phase 11D-3 made no Git delivery and left HEAD `e9dcc03` unchanged.
- Latest implementation delivery: Phase 10D/10E-2/10F-2 and Phase 11B in `706c02e`,
  pushed to `origin/dev` on 1 December 2026; exact remote hash verified. Local
  2,014 Vitest and 78 compiled Playwright results are retained as dated evidence;
  delivery-only documentation does not imply another application-suite run.
- Last committed scaffold milestone: `68718ae` — `chore: scaffold Phase 1 pnpm monorepo`.
  That scaffold commit was pushed to `origin/dev`; `main` was left unchanged.
- Landing-page work, licensed fonts, the agent guide, and the initial status tracker
  were committed and pushed to `origin/dev` in `aaebdce` — `feat: add approved Stitch
landing page and project guidance`. The remote branch hash was verified after
  the push. Later documentation-only commits may update this delivery record.
- Login UI and accessibility QA were committed and pushed to `origin/dev` in
  `fb7995c` — `feat: implement themed login UI and accessibility QA`. The remote
  branch hash was verified after the push; `main` was left unchanged.
- No cloud deployment is configured or published.
- Authentication and database milestones, including the authenticated login redirect,
  were committed and pushed to `origin/dev` in `8adda68`; the remote hash was verified.
- The QA production servers on 3001/4000 were task-owned and stopped after review.
  A pre-existing frontend on 3000 was preserved; recheck before reporting its status.
- The configured Stitch connection was verified for read access to the approved
  designs. Credentials are user-level configuration, not repository content.

## Local development

Use Node.js **26.13.1** and pnpm **12.23.0**, as pinned in the repository. See
[README.md](../README.md) for setup and environment-file instructions.

```powershell
pnpm dev:web
# Public landing page: http://localhost:3000
# Login UI: http://localhost:3000/login
```

Use `pnpm dev` for both applications, or `pnpm dev:api` for Express on port 4000.
The public pages and health endpoint do not require MongoDB or future feature
secrets. Local ignored tools are optional; fresh clones should follow the README.

## Pending implementation

| Area                        | State                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Invite-only authentication  | Login/session/logout/CSRF, authorization and invitations implemented; recovery and actual business APIs remain pending                                                                                                                                                                                                                                                                                                                                                                                |
| Persistence                 | Identity/market/import and private portfolio storage plus owner-private metadata/initial-allocation APIs implemented; declared purchases/full sales, audited closed-charge amendments, private versioned net-accounting reads and explicit sequence-1 and sequence-2 capital application implemented; first-to-second and second-to-third advancement implemented; sequence-3 purchases/full closure implemented; third charges/net accounting/capital, later APIs and real references remain pending |
| Market-data imports         | Contracts/parser/preview/confirmation, versioned storage, bounded runner and Admin import UI implemented and locally verified; independently reviewed reference provisioning remains pending                                                                                                                                                                                                                                                                                                          |
| Screening and strategies    | Pure engines and read-only published diagnostics implemented; real source/derived-readiness authority, public integration, persistence and native parity remain pending                                                                                                                                                                                                                                                                                                                               |
| Private application screens | Authenticated shell and unavailable-state Dashboard UI complete; live Dashboard data, screener, watchlists, stock detail, portfolio and trades pending                                                                                                                                                                                                                                                                                                                                                |
| Portfolio accounting        | Pure positions/capital/replay, private storage and initial planning-allocation APIs implemented; declared purchases/full sales and revisable exact net accounting with audited charges and sequence-1/sequence-2 capital application implemented; first-to-second and second-to-third advancement implemented; sequence-3 purchases/full closure implemented; third charges/net accounting/capital, reconciliation and UI remain pending                                                              |
| Notifications               | Invitation-only synchronous Resend adapter implemented; trading notifications, durable outbox and scheduled digest remain pending                                                                                                                                                                                                                                                                                                                                                                     |
| Operations                  | No Vercel/Render deployment, production configuration, backup/restore verification, or operational monitoring                                                                                                                                                                                                                                                                                                                                                                                         |
| Later research              | Bounded synthetic revised-history replay implemented; historically faithful backtests and strategy comparisons remain deferred                                                                                                                                                                                                                                                                                                                                                                        |

Live market-data feeds and broker order execution are not part of the current
approved milestone. Do not introduce them implicitly.

## Open decisions and risks

- Development Atlas connectivity was verified by ping; the user subsequently
  confirmed successful workspace/Admin bootstrap. Stages 3/4 use isolated tests only. Rotation of credentials
  previously exposed in the example/output has not been independently confirmed;
  this task did not change Atlas users or passwords.

- Login/session protection and invitations exist, but password recovery, business-resource tenancy and
  production deployment hardening are incomplete. Do not represent this release as
  a production-ready private trading application. Process-local limits reset on
  restart and can share proxy IPs; Vercel/Render TLS and trust topology remain unverified.
- The database document's stated 25 collections versus its 26-item inventory remains
  inconsistent. Stage 2 adds no collection beyond its four named identity collections;
  the technical bootstrap marker resides on Family.
- Phase 10D follows the later full-position-sale and no-shared-cash designs over
  older PRD partial-exit/cash passages. Partial/below-target executions and exceptional
  reconciliation still require separate approved policy; the specifications are unchanged.
- CAR ties fail closed under ADR 0007 until separately approved native evidence or
  a versioned policy change. Source adjustment provenance, monetary rounding/tick-size
  policy and exceptional sale reconciliation remain gates for dependent feature work.
- Referenced LLD and ERD image remain unavailable. Both Nifty GTT exports and the
  standalone MAHESH CAR export were inspected externally without modification; no
  native Sheet is connected and frozen header/endpoint/tie parity remains unresolved. A genuine
  TCS historical CSV has been reviewed and its opt-in format compatibility checked;
  it does not establish approved adjustment provenance, exchange-calendar completeness
  or historical strategy parity. Reviewed golden strategy fixtures remain outstanding.
- Review production cookie/proxy behavior, Atlas access, hosting limits, and
  backup/recovery before deployment. The free-hosting budget is a target, not an SLA.

## Recommended next milestone

Capacity investigation/design review for the third charge-accounting closeout is required
before further implementation or renewed verification. Two complete standalone capacity
runs passed, but the full-suite capacity run failed two ten-second transaction budgets.
Preserve all evidence and limits. Third capital application is not the current next
implementation step until this blocker is resolved and all gates actually pass.

Strict position/capital
reducers retain their original independent evidence requirements. Correction/rebuild,
corporate-action/exceptional-sale reconciliation, audit checkpointing and production
backup/retention remain future work. Historically faithful replay, live-state integration
and production activation remain separate decisions. Pure financial proposals and
storage-ready schemas do not activate these capabilities.
Indicator persistence remains
deferred. Native CAR parity still needs frozen
HIGH/CLOSE cases, header/date evidence and adjusted-basis alignment; pure synthetic
eligibility does not approve real market-data sources or calendar evidence.

Controlled real-file disposable acceptance still requires separate approval, using
the Phase 8F-1 contracts and verified Phase 8F-2 operator tooling. The TCS baseline
is format-compatible through the explicit Phase 8F-3B library profile; obtain an
overlapping update, price-basis/use evidence, dated TCS CAS applicability and independently
reviewed stock/calendar manifests before actual imports. HTTP/UI source-profile wiring
and the daily completion-time convention remain separately scoped. Artifact
hash/authority verification, real reference provisioning, Atlas inventory, tested restore,
capacity and target-version compatibility remain outstanding. Dashboard
source APIs and production proxy/TLS verification remain separate future work. The development sender is configured;
one approved generic provider test was accepted. Additional sends require approval. Production invitation email
needs a verified sender domain and a reachable HTTPS application origin. This recommendation does not
authorize starting another milestone or deploying the application.

## Recent progress

9 December 2026: Owner-authorized GitHub checkpoint delivery committed all 207 pending
project files and pushed implementation commit `e75dc52ab8109e259b4a038a2e8cd4c9f4c62d00` to origin/dev; remote head
verified. No application checks were rerun for delivery. Capacity closeout remains
BLOCKED with both failures and unrun build/browser gates preserved above.

9 December 2026: Added approved third charge accounting under ADR 0032/v15. Focused
118/118 and standalone capacity 57/57 twice passed; final TypeScript/lint passed before
browser-only fixture review. Full Vitest was stopped for mandatory capacity review:
55/57 capacity cases passed, two TRANSACTION_BUDGET failures. Build/compiled browser
gates did not run. No performance workaround, real storage, Atlas, email or Git delivery.
See the current section for exact evidence, limitations and required owner decision.

8 December 2026: Completed owner-approved declared third full-sale closure and
private reads under ADR 0031/v14. Final complete Vitest 3,291/164 files, compiled
Playwright 102/102 and capacity 41/41 passed with unchanged limits. Initial Windows
EBUSY full-gate failure is retained above; unchanged full rerun passed. TypeScript,
lint, build, format, diff, credentials and preservation checks passed. No real DB
preparation, Atlas, real email, Git delivery or deployment. Next: separately approved
read-only discovery for third-sequence charge finalization and net accounting.

5 December 2026 sequence-2 capital: 43 task files (12 created / 31 modified) add
explicit successor-only one-third/HALF_UP application, v11 preparation, applied views
and complete historical receipt recovery. Full Vitest 2,993/2,993 across 152 files and
compiled Playwright 96/96 passed with zero failures/skips/retries; maximum histories
passed with unchanged budgets. TypeScript, zero-warning lint and production build
passed. Final formatting/diff, credential and preservation checks passed. No Atlas, non-test writes,
real email, sequence 3, reconciliation execution, UI, commit, push or deployment.

2 December 2026 Phase 11D-4C-2: 36 task files (15 created / 21 modified) add
owner-private explicit capital POST/GET, declared exact one-third/HALF_UP outcome
calculation, guarded v6 storage, applied accounting and immutable audit/receipt recovery.
Full Vitest 2,497/2,497 across 127 files and compiled Playwright 86/86 passed with zero
failures/skips; browser retries/flaky results/report errors were zero. Final TypeScript,
zero-warning ESLint, production build, formatting/diff and scoped credential/preservation
checks passed. First full attempt exposed an obsolete
route-absence assertion and Windows dependency EBUSY; targeted repair and the complete
rerun passed without application or budget/isolation changes. The shared synthetic
fixture and legacy test update are documented deviations. Prior work/specifications
remain preserved. First sequence only; all declarations remain USER_DECLARED/UNVERIFIED.
Actual v6 preparation requires separate operator approval. No Atlas, real email/order,
sequence advancement, reconciliation execution, UI, commit, push or deployment.

2 December 2026 Phase 11D-4B: 37 task files (14 created / 23 modified) add
charges-only PATCH, both private accounting GETs, immutable audited charge history,
exact revisable net, FINAL-to-INCOMPLETE withdrawal and both hard history bounds.
Full Vitest 2,405/2,405 across 121 files and compiled Playwright 84/84 passed with
zero failures/skips; Playwright had no retries/flaky results/report errors. TypeScript,
zero-warning ESLint, production build, formatting/diff and scoped credential/preservation
checks passed. An initial full Vitest attempt hit a Windows dependency EBUSY lock;
the complete unchanged rerun passed. Previous work and all four specifications are
preserved. Storage v5 requires separate explicit operator preparation; none was run.
All declarations remain USER_DECLARED/UNVERIFIED/UNASSESSED and non-actionable.
Capital application, reinvestment, sequence advancement, UI and production screening
remain deferred. No Atlas, real mail/order, commit, push or deployment.

2 December 2026 first Phase 11D-4 stage: declared full-sale posting and private
closed/accounting-status reads completed in 37 task files (12 created / 25 modified),
preserving prior work. Full Vitest 2,299/2,299 across 115 files and compiled
Playwright 82/82 passed with zero failures/skips/retries; TypeScript, zero-warning
ESLint, production build, formatting/diff and scoped credential/preservation checks
passed. Complete 256-buy-plus-sale history is supported. Declarations remain
USER_DECLARED/UNVERIFIED; net accounting, charge editing, capital application,
sequence advancement, UI and screening remain deferred. Actual storage needs separate
v4 preparation. No Atlas, real email/order, commit, push or deployment.

1 December 2026 Phase 11D-3: 39-file declared purchase/private-read milestone
completed with prior work preserved. Full Vitest 2,205/2,205 (77 new) and compiled
Playwright 80/80 passed; TypeScript, zero-warning lint, build, formatting/diff,
credential and source-preservation checks passed. Initial OneDrive EBUSY worker
failure cleared on a complete unchanged rerun. All declarations remain USER_DECLARED
and UNVERIFIED; sales, charge corrections and capital application remain deferred.
No Atlas, real email/order, screening activation, commit, push or deployment.

1 December 2026 Phase 11C: 29-file private planning API milestone completed; 59 new
tests, final full Vitest 2,073/2,073 across 103 files and compiled Playwright 78/78
passed with zero failures/skips. TypeScript, ESLint, build, formatting/diff and scoped
security checks passed. Earlier resource failures and the explicit test-only 60s
MongoDB startup allowance are documented above. No actual transaction recording,
Atlas, real email/import, production screening, commit, push or deployment.

1 December 2026 delivery: reviewed and committed the 47-file trading-engine/replay
and private-storage bundle as `706c02e`, pushed to `origin/dev`, and verified its
exact remote hash. Delivery formatting, staged scope/whitespace and credential checks
passed; the earlier 2,014 Vitest / 78 compiled Playwright results remain dated evidence.
Main unchanged; no deployment, Atlas, email or production activation.

Phase 11B — 1 December 2026: private storage foundation completed in 22 files with
125 new tests; full Vitest 2,014/2,014 across 101 files and compiled Playwright 78/78
passed without failures/skips. TypeScript, ESLint and production build passed.
Existing pending work preserved; no financial endpoints/posting, Atlas, real email
or Git delivery. Final formatting and scoped security results are recorded above.

- **1 December 2026:** Phase 10F-2 bounded synthetic replay completed in 17 scoped
  files, preserving prior work. Full Vitest passed 1,889/1,889 on 30 November;
  all 22 source fingerprints still match. Final TypeScript/lint/build and compiled
  Playwright 78/78 passed on 1 December, with formatting/diff/security checks.
  Corrected the completion-watermark defect and disposable-fixture TTL race;
  transient timeouts/locks cleared on complete reruns. No production activation,
  Atlas access, real trades/imports, email, commit, push or deployment.

| Date (Asia/Kolkata) | Update                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 25 November 2026    | Monorepo scaffold implemented and verified; `dev` created from `main` and scaffold pushed                                                                                                                                                                                                                                                                                                                                                                   |
| 26 November 2026    | Approved Stitch landing page implemented; application checks and 8 browser tests passed                                                                                                                                                                                                                                                                                                                                                                     |
| 26 November 2026    | Added this living status record and agent instructions to maintain it with project updates                                                                                                                                                                                                                                                                                                                                                                  |
| 26 November 2026    | Landing page and project guidance committed and pushed to `origin/dev` in `aaebdce`; `main` left unchanged                                                                                                                                                                                                                                                                                                                                                  |
| 26 November 2026    | Login UI implemented and verified locally: 37 tests and 16 browser checks passed; no dependencies, commit, or push                                                                                                                                                                                                                                                                                                                                          |
| 26 November 2026    | Login QA: fixed input boundary contrast, added missing-password/keyboard/design checks; 38 tests and 20 production browser checks passed                                                                                                                                                                                                                                                                                                                    |
| 26 November 2026    | Login milestone committed and pushed to `origin/dev` as `fb7995c`; remote hash verified and `main` unchanged                                                                                                                                                                                                                                                                                                                                                |
| 26 November 2026    | Sanitized Atlas example, added guarded read-only db:ping; 56 tests/typecheck/lint/build passed; live ping rejected authentication, credentials pending                                                                                                                                                                                                                                                                                                      |
| 26 November 2026    | Retried development ping after confirmed local credential update; Atlas still rejected authentication; safe configuration checks passed                                                                                                                                                                                                                                                                                                                     |
| 26 November 2026    | Restored example placeholders while preserving local env; existing ping still fails authentication; workspace typecheck and 20 database tests passed                                                                                                                                                                                                                                                                                                        |
| 26 November 2026    | User-requested Atlas retry succeeded with pnpm db:ping against advanced_darvas_dev; connection closed, no database writes or environment edits                                                                                                                                                                                                                                                                                                              |
| 26 November 2026    | Authentication Stage 2 models and secure dev bootstrap CLI implemented; 116 tests including atomicity/concurrency passed, typecheck/lint/build verified; no Atlas writes or push                                                                                                                                                                                                                                                                            |
| 26 November 2026    | Stage 3 real login/session/logout and protected shell implemented; 149 tests, 24 compiled browser checks, typecheck/lint/build passed; no real-account tests, commit or push                                                                                                                                                                                                                                                                                |
| 26 November 2026    | Fixed production E2E build/start origin mismatch; 149 tests and 24 compiled browser checks passed on 3001/4001; development services preserved, no commit or push                                                                                                                                                                                                                                                                                           |
| 26 November 2026    | Added server-verified /login redirect for authenticated users; 149 tests and 24 compiled browser checks passed, including no-JS and revoked-cookie regressions; no commit or push                                                                                                                                                                                                                                                                           |
| 26 November 2026    | Authentication/database milestones and login redirect committed and pushed to origin/dev as 8adda68; remote hash verified, secret/format/diff checks passed, main unchanged                                                                                                                                                                                                                                                                                 |
| 27 November 2026    | Stage 4 guards/ownership conventions and verified workspace role completed; 183 tests, 40 compiled browser checks, typecheck/lint/build passed; no Atlas use, commit or push                                                                                                                                                                                                                                                                                |
| 27 November 2026    | Stage 5 invitations implemented and verified: 227 tests, 52 compiled browser checks plus two theme checks, typecheck/lint/build passed; development indexes migrated and verified, no real email or accounts created; no commit/push                                                                                                                                                                                                                        |
| 27 November 2026    | Resend development sender configured with existing key preserved; 8 mocked email tests and all 232 regression tests passed, typecheck/lint/build passed; backend started and health verified; no real email or Git delivery                                                                                                                                                                                                                                 |
| 27 November 2026    | Approved single generic Resend test accepted (HTTP 200); one request, zero retries, no database writes or application changes; provider ID recorded above; no further sends, commit or push                                                                                                                                                                                                                                                                 |
| 27 November 2026    | Stage 5 closeout completed: 237 Vitest tests and 54 compiled browser checks passed, including continuous Admin-created invitation acceptance/login/logout; approved memory-only mock-mail fixture added; no Atlas writes, real email or Git delivery                                                                                                                                                                                                        |
| 27 November 2026    | Stage 4/5 and Resend work committed as d6f8346 and pushed to origin/dev; GitHub branch hash verified; reviewed 59 staged paths and secret/whitespace checks passed; main and local environment unchanged; no deployment or remote CI claim                                                                                                                                                                                                                  |
| 27 November 2026    | Milestone 6 authenticated shell implemented: 250 Vitest tests, 60 full compiled browser checks plus 2 More-sheet Logout checks passed; role-aware navigation, responsive/keyboard/theme checks verified; no backend changes, Atlas writes, real email, commit or push                                                                                                                                                                                       |
| 27 November 2026    | Milestone 7A unavailable-state Dashboard UI implemented: 255 Vitest tests across 35 files, 64 compiled Playwright tests, typecheck/lint/build passed; both roles and all requested viewports/themes verified; no APIs, dependencies, Atlas writes, real email or Git delivery                                                                                                                                                                               |
| 27 November 2026    | Milestones 6/7A committed as 59e664c and pushed to origin/dev; remote hash verified, 26 staged paths and credential/format/diff checks passed; main unchanged, no deployment or remote CI claim                                                                                                                                                                                                                                                             |
| 27 November 2026    | Phase 8B contracts/seven market models, native indexes/validators and explicit dry-run preparation implemented; 308 Vitest tests, 64 compiled regressions, typecheck/lint/build/format/diff passed; no parser/API/UI, Atlas access, seed, dependencies or Git delivery                                                                                                                                                                                      |
| 27 November 2026    | Phase 8C bounded CSV/XLSX parsing implemented; 425 Vitest tests (117 new), 64 compiled browser regressions and two compiled parser smoke cases passed; source-worker portability fixed; no Atlas writes, parser routes/persistence, real email or Git delivery                                                                                                                                                                                              |
| 27 November 2026    | Phases 8B/8C committed as 1241ebb and pushed to origin/dev; remote hash verified, 49 staged paths passed scope/credential-pattern/format/diff review; implementation's 425 tests and 64 compiled regressions retained as dated evidence; main unchanged, no deployment or remote CI claim                                                                                                                                                                   |
| 28 November 2026    | Phase 8D-1 secure preview/confirmation and read APIs implemented; 469 Vitest and 70 compiled Playwright tests passed with TypeScript/lint/build/format/diff checks. Queued jobs cannot execute; no Atlas use, real mail, commit or push                                                                                                                                                                                                                     |
| 28 November 2026    | Phase 8D-2A generation storage/readers/publication foundations and dry-run offline migration completed; 513 Vitest tests across 52 files, 70 compiled Playwright tests, typecheck/lint/build/format/diff passed. Runner remains deferred; no Atlas access, dependencies, email, commit or push                                                                                                                                                              |
| 28 November 2026    | Phases 8D-1/8D-2A committed as 19ec655 and pushed to origin/dev; remote hash verified, 55 staged paths passed scope/credential/format/diff checks; prior 513 Vitest and 70 compiled browser results retained as dated evidence; main unchanged, no deployment or remote CI claim                                                                                                                                                                            |
| 28 November 2026    | Phase 8D-2B transactional runner, retry/resume and safe staging retirement implemented; 537 Vitest tests across 56 files and 70 compiled Playwright tests passed, with TypeScript/lint/build. No Atlas, real data/email, commit, push or deployment.                                                                                                                                                                                                        |
| 28 November 2026    | Delivered the 35 reviewed Phase 8D-2B paths as 3e3e875 to origin/dev; GitHub branch hash verified. Delivery formatting, staged diff and credential-pattern checks passed; existing 537 Vitest / 70 compiled Playwright results retained as dated evidence. No deployment or Atlas operation.                                                                                                                                                                |
| 28 November 2026    | Phase 8E Admin import UI implemented in 24 files; 583 Vitest tests passed, compiled Playwright 74 passed plus 4/4 corrected targeted reruns, TypeScript/lint/build/format/diff passed. Both themes and all four widths checked. No Atlas, real email, dependencies, commit, push or deployment.                                                                                                                                                             |
| 28 November 2026    | Phase 8E complete compiled Playwright rerun passed all 78 tests together (39 desktop, 39 mobile), with 0 failures, skips, flaky tests or retries. Existing changes preserved; only this status record updated. No application/test edits, Atlas, real email or Git delivery.                                                                                                                                                                                |
| 29 November 2026    | Phase 8F-1 governance, runbook and browser-safe reference contracts completed; 56 new contract tests, 639/639 full Vitest and 78/78 compiled Playwright passed with typecheck/lint/build. No real reference acquisition, Atlas, non-test writes, dependencies or Git delivery.                                                                                                                                                                              |
| 29 November 2026    | Phase 8F-2 read-only inspection and dry-run-first reference tooling completed; 50 new tests, 689/689 full Vitest and 78/78 compiled Playwright passed with typecheck/lint/build. Operator control storage and fencing added; no Atlas, real source acquisition/imports, migrations, runner enablement or Git delivery.                                                                                                                                      |
| 29 November 2026    | Phase 8F-3B opt-in NSE CSV parser adapter completed; 778/778 Vitest and 78/78 compiled Playwright passed with typecheck/lint/build/format/diff checks. Read-only source/compiled workers accepted all 1,241 TCS rows, unchanged hash; unknown basis/calendar still block confirmation. Two browser-start attempts hit C: disk limits; disposable D: temp rerun passed. No Atlas, real imports, API/UI wiring or Git delivery.                               |
| 29 November 2026    | Phase 9A exact arithmetic/DMA completed: 131 new cases, 909/909 full Vitest and 78/78 compiled Playwright passed with typecheck/lint/build/format/diff checks. Exact thresholds, adjusted/versioned input and calendar completion guards implemented. CAR and combined eligibility remain unimplemented. C: cache pressure handled with disposable D: temp storage; archive restored. No Atlas, real price publication, API/UI integration or Git delivery. |

Keep this history concise. Replace stale current-state statements when work ships;
retain only useful milestone evidence and unresolved decisions. Never record secrets
or claim approval, test success, commits, pushes, or deployments without evidence.

| 29 November 2026 | Phase 9C exact CAR completed: 82 new synthetic cases; 991/991 full Vitest across 71 files and 78/78 compiled Playwright passed, with no failures/skips. Final typecheck/lint/build/format/diff passed. ADR 0007 fixes completed-session and inclusive HIGH-window policy; ties remain unavailable. No full native spreadsheet parity, Atlas access, runtime integration, Git delivery or deployment. |

| 29 November 2026 | Phase 9D combined eligibility completed: 97 new cases; 1088/1088 Vitest across 73 files and 78/78 compiled Playwright passed without failures/skips. Typecheck/lint/build/format/diff passed. ADR 0008 defines independent readiness, lineage fences and four library statuses; no persisted READY state or legacy API status change. Existing work preserved; no Atlas, real signals, runtime integration or Git delivery. |

| 29 November 2026 | Phase 9E-2 completed: owned read-only published snapshot loader and pure non-actionable diagnostics. 54 new tests; 1142/1142 Vitest across 77 files and 78/78 compiled Playwright passed with typecheck/lint/build/format/diff checks. Source attestation remains absent, CAR unavailable and processing DEFERRED. Two workspace links only; no external packages, Atlas, public endpoints, screening enablement or Git delivery. |

| 29 November 2026 | Authorized accumulated Phase 8F?9E-2 delivery: 69 reviewed files committed as 71d20c0 and pushed to origin/dev; exact remote hash verified. Environment files, generated artifacts and original market-source files excluded; no credential patterns detected. Documentation formatting/diff checks passed; existing 1142/1142 Vitest and 78/78 compiled Playwright evidence retained without rerunning application suites. Main unchanged; no deployment or remote CI claim. |

| 29 November 2026 | Phase 9E-3B approval/audit foundation completed in 24 files: 76 new tests, 1218/1218 full Vitest and 78/78 compiled Playwright passed, with typecheck/lint/build/format/diff/security checks. Exact-package global capabilities default to none; immutable evidence, audit policy snapshots, transactional fencing and revocation/idempotency are implemented. Diagnostics remain UNATTESTED/DEFERRED/non-actionable. No real approval, Atlas access, email, import, commit, push or deployment. |

| 30 November 2026 | Phase 9E-3C internal trusted-readiness foundation completed in 19 scoped files, preserving 9E-3B work: 72 new tests; final serial Vitest 1290/1290 across 85 files and compiled Playwright 78/78 passed with zero failures/skips. Typecheck/lint/build/format/diff/security checks passed. Initial export assertion corrected and one worker-start failure cleared on complete rerun. Real completion authority remains unimplemented; production READY/ELIGIBLE is disabled, diagnostics unchanged and persistence DEFERRED. No Atlas, real grants/imports, email, commit, push or deployment. |

6 December 2026 sequence-2-to-3 advancement: 36 task files (11 created / 25 modified),
explicit v12, complete retained-history proof and exact legacy/successor receipts.
Final verification: 3,094 Vitest tests/156 files, 98 compiled browser tests and 22
maximum-capacity tests passed, plus TypeScript, ESLint and production build. No new
financial operation, Atlas access, email, Git delivery or deployment. Formatting and
final preservation review are recorded in the current milestone section.
