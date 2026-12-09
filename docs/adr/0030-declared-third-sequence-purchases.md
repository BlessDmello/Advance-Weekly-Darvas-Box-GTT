# ADR 0030: Owner-declared third-sequence purchases

- Status: Owner-approved policy; purchase implementation passed complete synthetic capacity, Vitest and compiled browser verification on 7 December 2026. Final closeout gates are recorded in project status; real storage activation remains unapproved.
- Date: 6 December 2026 (Asia/Kolkata).
- Policy: `declared-third-sequence-purchases-v1`.
- Storage: `private-portfolio-declared-third-sequence-v13`.
- Baseline: ADRs 0017?0029. The four approved specifications are unchanged.

## Authority and scope

Extend only the existing owner-private POST /api/v1/trades/buys and purchase/trade/
audit/position reads. Keep the request unchanged; derive literal sequence 3, origin,
stock identity and policy from server history. An additive 201 response carries
USER_DECLARED / UNVERIFIED / UNASSESSED, screeningReady false and actionable false.
Declarations are not broker verification, execution orders or trusted market signals.
Third sales, charge amendments, dedicated accounting, capital, advancement to 4,
reconciliation, UI and production screening remain unsupported.

## Approved chronology and units

The first third execution must be strictly after the retained second sale. It may
predate bookkeeping advancement, but may only be recorded after that advancement.
Do not compare its execution time against advancement as an execution constraint.
Recording chronology and all subsequent purchase execution ordering remain explicit;
no OHLC inference, trading-session approval or synthetic target-touch proof is added.

Retain the original declared unit scope and frozen stock fingerprint across both
advancements. Require a fresh compatible-unit declaration per execution. Require
current ACTIVE server-approved stock identity matching the retained fingerprint for
new purchases; an unchanged frozen snapshot is usable, and mismatch requires review.
Historical private reads and original receipts use retained evidence, not current
reference approval. UNKNOWN units and non-null untrusted trigger links fail closed.

## Proof, persistence and exact calculation

Validate initialization, complete first executions/closure/charge/outcome history,
first advancement, second origin/executions/closure/charges/outcome and second
advancement in one live owner/family/session snapshot. Bind the third origin to the
second position, applied outcome, original sale time, second origin hash, advancement
proof, applied revisions, targets, reference fingerprint and unit scope. Hashes and
labels alone are not proofs. Keep immutable reconstruction separate from live control
attachment so the dependency graph is acyclic.

The pure third wrapper reuses the unchanged exact purchase kernel. Local third
position/target revisions start at zero before the first buy; stock counters continue
from the second advancement. Only third executions contribute to quantity, notional,
weighted average and exact 6% target. Allocation initial/current targets and accepted
trigger state are unchanged. No cash-solvency, budget deduction, fee estimate, price
tick or new rounding policy is introduced.

Inside one bounded transaction atomically fence parent/stock controls and write the
third declaration, projection, creation audit, financial event and UUID receipt.
Derive authorization from live Session/User/Family and owned parent, including for
Admins. Preserve six revisions, reconciliation exclusion, owner-wide execution UUID
uniqueness, original-string retention, same-intent replay before stale fences and
durable unknown-commit recovery. Never return internal origin hashes in public DTOs.

Historical first/second receipts retain their original response bodies. Their reads
also validate current third controls through the complete chain. Same-snapshot proof
reuse remains bounded to four immutable entries; it never crosses requests or writes
and never replaces live authorization/control checks. All operations remain sequential
inside transaction callbacks with no external I/O.

## Storage and capacity release gate

v13 adds explicit OPEN-only third Position/Trade/CREATED Audit/BUY Event/Receipt
variants in existing collections and a separate partial unique third-origin index.
Legacy literal-1 and literal-2 shapes, receipts and indexes remain intact. Exact known
v12 metadata is upgraded only by explicit operator-reviewed dry-run-first preparation.
Ordinary requests refuse old/drifting storage and never repair it. No record rewrite,
startup/HTTP DDL, Atlas access or actual operator preparation is authorized here.

Retain each predecessor's 256 purchases plus sale, 1,024 amendments and 4,194,304
serialized charge replay code units. Third history permits 256 buys only. Preserve
existing input, BSON, transaction, commit and API budgets without pruning. Benchmark
posting, receipt replay and owner-private reads with all three histories at capacity.
If the complete evidence cannot fit current limits, stop for design review; do not
raise limits, omit evidence or claim release readiness.

## Verification and remaining limits

Use independently specified synthetic arithmetic, owned disposable replica sets,
contract/reducer/repository/API tests and compiled desktop/mobile proxy regressions.
Exercise chronology, all revisions, authorization, corrupted evidence, concurrency,
unknown commits, rollback, exact old/new receipts, current-reference rejection,
explicit storage upgrade and maximum histories. Record actual results and capacity
measurements in docs/project_status.md. No authentic market prices, credentials,
Atlas data, real email, production screening or verified financial authority is used.

The verification-first closeout changes tests and documentation only. Both original
advancement requests and responses are retained and replayed exactly after all three
histories reach capacity, without additional receipts, events or capital outcomes.
Fixture construction, individual repository calls and the 257th-purchase rejection
are measured separately under unchanged limits. The earlier setup failure remains
dated diagnostic evidence; successful reruns do not establish its masked cause.
