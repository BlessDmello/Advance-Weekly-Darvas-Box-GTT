# ADR 0025 — Declared second-sequence purchases

Status: approved for Phase 11D-4C stage 2; 4 December 2026 (Asia/Kolkata).

## Scope and policy

Use the separate `declared-successor-purchases-v1` policy for an OPEN sequence-2
position. Preserve the sequence-1 purchase, closure, accounting, capital and
advancement contracts and their original receipts. No policy alias, verification
switch or relabeled sequence-1 fold is introduced. The extracted private purchase
kernel provides shared exact arithmetic and chronology checks to both wrappers.

Declarations remain USER_DECLARED, UNVERIFIED, UNASSESSED and non-actionable.
Compatible units are an owner assertion, not independent broker, exchange,
calendar or corporate-action verification. Production screening remains disabled.

## Accepted defaults

1. An applied, independently reconstructed predecessor outcome and the existing
   explicit sequence-1-to-2 advancement are mandatory. Zero-growth outcomes qualify.
   The server derives the successor origin; a caller cannot nominate its lineage.
2. Retain the predecessor's declared unit scope and frozen stock identity. Every
   new execution requires fresh DECLARED_COMPATIBLE confirmation. UNKNOWN blocks
   writes. An ACTIVE server-approved identity must match the retained fingerprint;
   an unchanged frozen snapshot is usable, while a changed fingerprint needs review.
3. The first successor execution must be strictly after the predecessor sale.
   It may precede later bookkeeping advancement. Its recording instant must not
   precede advancement. Further executions must be strictly ordered and cannot be
   future-dated. Original timestamp/price strings are retained separately from
   normalized UTC instants and exact rational projections.
4. Validate the entire bounded predecessor and successor histories in one owned
   snapshot. Retain the 256-purchase limit per position, predecessor full sale,
   1,024 charge-amendment / 4,194,304 serialized-code-unit bounds, 1 MiB purchase
   input bound, and existing transaction/commit/retry budgets. Do not prune history,
   relax budgets, or substitute mutable controls for historical proof.

## API and revision semantics

Keep `POST /api/v1/trades/buys` and its existing strict request. First successor
purchase uses `positionId: null`, local position/target revisions zero and the
advanced stock stream/financial/allocation revisions. It creates a distinct
position identity. Further purchases name that position and all current counters.
Add a matched successor trade/position variant to the existing 201 response.
Owner-private trade, audit and position reads support both policies using explicit
DTOs, omitting internal origin hashes, owner/family identifiers and proof payloads.

Retain UUID/intent after uncertainty. Read the original owned receipt before stale
revision/current-reference checks. Validate that receipt against its historical
event prefix and original response, not the latest position projection. Return
the identical original 201 result after later purchases or metadata renames.
Existing capital/advancement receipts keep their original 201/200 responses.

Only the new position costs determine its weighted average and exact 6% target.
Purchases never change initial/current capital targets, create reinvestment,
advance accepted triggers or enforce shared brokerage-cash solvency. Stock
stream/financial/allocation and local position/target counters increment once;
only the parent technical mutation fence changes.

## Acyclic evidence and concurrency

Separate immutable predecessor reconstruction from live-control validation:
predecessor purchases/full sale → charge history → applied capital proof →
advancement event/receipt → successor origin/events/projection → current control.
The historical predecessor read can validate the successor control using its
already reconstructed proof; it must not recursively reload the predecessor.

An origin binds prior position/outcome/advancement IDs, evidence hashes, prior sale
and advancement times, original/current allocation, retained stock/unit scope and
advance counters. Store the full compact origin only on the first successor event;
subsequent events bind its hash and advancement ID. Verify physical executions,
CREATED audits, intents and complete event hashes. Historical proof does not depend
on today's mutable market approval policy. New commands do.

Reuse live Session/User/Family/parent authorization in the existing transaction.
Admin has no private-data bypass. Fenced parent, stream and position writes plus
unique indexes serialize competing first/additional commands. Unknown commit
acknowledgements require durable same-key receipt reads, never blind posting.
No external I/O occurs in a transaction callback.

## Storage v8 and compatibility

`private-portfolio-declared-successor-v8` adds explicit variants in the existing
Position, Trade, TradeAudit, Event and Receipt validators. A partial unique
`private_successor_origin` event index permits one first purchase for a retained
advancement. Existing indexes and legacy record policies remain intact.

Normal requests fail closed on old/drifting storage. Only operator-reviewed,
dry-run-first `pnpm portfolio:prepare` may upgrade exact recognized v7 metadata
and add the index with `--apply`. No records or old receipt bodies are rewritten.
This implementation's preparation runs only against disposable loopback fixtures;
it grants no development Atlas authorization. Rollback needs operational review
once successor records exist; never install validators that reject retained data.

## Deferred work

Sequence-2 sales, charge amendments, accounting/capital application, reconciliation,
sequence-3 advancement, portfolio UI, broker verification and production screening
remain unavailable. Existing strict reducers and four approved specifications are
unchanged. Synthetic tests establish application invariants, not actual trades or
independently approved NSE evidence.
