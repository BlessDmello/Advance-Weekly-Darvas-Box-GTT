# ADR 0010 — Market-data approval authority and audit foundation

- Status: implemented for Phase 9E-3B foundation and synthetic verification only.
- Date: 29 November 2026 (Asia/Kolkata).
- Authority: explicit Phase 9E-3B approval; extends ADRs 0002–0009.
- The four approved specifications remain unchanged.

## Scope and immutable evidence

`market-provenance-v1` packages bind one settled published stock generation to its
complete content hash, range/count, immutable NSE symbol/series, verified-reference
ISIN binding, every contributing import batch and original/normalized hash. Each
batch includes its contributing row count and canonical session-array hash. Every
original CSV/XLSX also resolves to a preserved artifact with the same byte hash,
so byte verification covers price inputs as well as methodology documents. Source
receipts must match every published row; preserved rows can originate in older
batches. No missing batch, alias inference or mixed adjustment version is accepted.

Packages explicitly require ADJUSTED OHLC with a named adjustment version and a
methodology interval covering the full generation. Evidence identifies preserved
official artifacts, locators, acquisition/effective dates, permitted private use,
identity review and exact approved stock/calendar/runtime-policy fingerprints.
Reuse reference artifact contracts; this foundation supports their NSE/Nifty
publisher restrictions, not arbitrary new providers. SHA-256 identifies bytes and
does not establish authenticity, licensing or adjustment methodology by itself.

Package identity is `marketFingerprint(parsed content)`; the outer packageHash and
application observations are excluded. Arrays retain their reviewed order, with
batch IDs strictly sorted. Bounds: 20,000 generation rows, 512 contributing batches,
50 artifacts, 20 locators per evidence category and 1 MiB serialized package. Capacity
overflow fails closed. Original artifacts are kept outside Git and MongoDB packages.
The server archive verifier reuses bounded original-file reads: per-file 64 MiB,
total 128 MiB, exact byte count/name/hash and change checks, no URL fetching.

Schema parsing, a VERIFIED source string or configured source-policy tuple never
proves independent review. Exact-package capability provisioning must follow human
authenticity/methodology/permission review. New proposals and approvals additionally
require an independently configured original-byte verifier; the default refuses.
Tests inject a clearly synthetic verifier. There is no real archive registration,
NSE approval or screening activation in this phase.

## Storage and lifecycle

Three explicitly named collections are introduced:

- `marketEvidencePackages`: immutable content, hash, authenticated proposer and time;
  unique packageHash.
- `marketApprovalEvents`: append-only proposal, approval, supersession, revocation
  and operator-policy events; unique eventId and `(actorKey,idempotencyKey)`, plus
  stock/time history index. Decision events link preceding stock decision/package.
- `marketTrustControl`: unique controlId, monotonic fence and decision pointers;
  one global `authority-v1` policy control and one per-stock authority control.

No audit TTL, automatic deletion or mutable approval label. A new approval replaces
the active pointer transactionally and records SUPERSEDED if applicable. Revocation
clears the active pointer and retains all history. Reapproval needs a new explicit
decision with the current expected head; replaying an old receipt never reactivates
it. New/corrected generations never inherit approval. The former package remains
historical evidence and is not overwritten. An identical import that creates no
generation does not change bindings.

Models register without DDL and prohibit save/query/bulk insertion, update or delete.
The repository is an explicit audited native adapter with Zod/model validation and
strict BSON validators. These are application integrity controls, not protection
against a privileged raw-database administrator. No cryptographic signer or WORM
audit storage is claimed. Backup/restore and database least privilege remain
separate operational requirements.

`market-data:prepare` includes governance storage in its existing dry-run/default,
development-target-only operator process. It creates no grants or evidence, changes
no published prices and refuses unknown validator/index drift. Runtime repositories
verify storage read-only; startup, health, Login and analysis never call preparation.

## Identity, capability and independent review

Internal repository mutations accept a session-token hash through server composition,
not userId/role/reviewer input. Each operation re-reads an unexpired, unrevoked session,
ACTIVE ADMIN and ACTIVE Family inside its transaction. Session hashes never enter
evidence, audit records, receipts or logs. There are no new HTTP routes or runtime
mounts. Future HTTP exposure requires existing session/Admin/Origin/CSRF guards.

An Admin alone has no global approval capability. An operator-managed, expiring,
versioned policy grants individual existing active Admin IDs explicit actions and
exact reviewed package hashes. Preparation leaves policy null. Proposer/approver
must differ unless that exact grant includes a separately authorized exception ID
and reason; the approval event retains the exception. No privileged bootstrap
account or automatic grant is created. Revocation needs the matching explicit grant.

`pnpm market-data:approval-policy --policy <absolute local path>` dry-runs a bounded
policy file. Apply requires `--apply --plan <reviewed planHash> --idempotency-key <UUID>`.
The reviewed plan binds the prior policy hash/fence. The command reuses backend
environment/connection ownership, refuses production/unintended targets, logs only
sanitized plan/hash/count/receipt information, and closes its connection. The policy
file and command are an OS/operator privilege boundary: secure their access and
independently review authorizedBy/reason. Those strings are attribution, not proof
that an arbitrary person owns that identity. No application user can provision it.

Policy replacement, expiry or removal invalidates authority from the old policy;
history remains. Existing grants must be provisioned explicitly again as needed.
Role/status/session changes block subsequent mutations. Historical actor identity
is preserved; compromise handling uses explicit capability/approval revocation.
Family roles never confer cross-family portfolio or private administrative access.
Returned operation receipts contain only event/package IDs, outcome and timestamp.

## Transactions, fencing and uncertainty

Reuse owned primary snapshot/majority transactions and bounded Core API retries.
Artifact I/O occurs outside retry callbacks. Inside each new proposal/approval:

1. Re-derive live identity and read the active exact-package capability policy.
2. Resolve and hash the entire published generation, original batch receipts,
   active reference bundle, identity and complete calendar; compare every binding.
3. Require settled PUBLISHED/no active import; use technical Stock.__v CAS writes
   against the pinned revision/hash and increment the reference-control fence.
4. Append the event and update stock/global authority fences atomically.

Existing publication/reference paths write these same documents, preventing the
write-skew possible with a snapshot read alone. No published row or domain publication
field changes. Global authority fencing serializes capability changes with decisions;
it conservatively invalidates captured receipts even for unrelated governance work.
Expired or stale expected heads never overwrite a newer decision. Revocation can
retire an old active approval even after its price generation has changed.

Durable idempotency is actor-scoped, payload-hashed and uniquely indexed. Same payload
returns its original event; changed payload conflicts. Unknown commit outcomes are
resolved through fresh durable receipt reads, never blind callback replay. If reads
cannot establish the outcome, report APPROVAL_OUTCOME_UNCERTAIN; retry the exact same
key/payload. Operator-policy uncertainty likewise requires same-key recovery.

Read-only authority receipts bind stock/global fences, active event/package, revision
and content hash. A fresh boundary validation rejects a receipt after revocation,
publication, reference or policy changes. A snapshot is a statement at that instant,
not perpetual authorization; a revocation after validation cannot retroactively
rewrite a returned snapshot. Infrastructure failures propagate, never become approval.
The foundation conservatively withholds authority receipts while an import is active;
this does not erase the old approval or change published-reader visibility. A future
trusted-readiness phase may separately review use of the still-pinned old generation.

## Readiness remains deferred

Authority receipts explicitly retain derivedStatus DEFERRED and actionable false.
The existing diagnostic bundle stays UNATTESTED, CAR remains blocked and eligibility
remains UNAVAILABLE. Neither the analysis loader/service nor engines adopt these
approvals. No production READY variant, derived-status mutation, indicator persistence,
public API, scheduler, trading action or notification is introduced.

Future on-demand readiness must separately verify EOD/calendar authority, freshness
at an explicit instant, complete calculation coverage, policy versions, available
DMA/CAR and matching lineage before composing eligibility. A valid negative result
can be ready; it is not eligible. Implementation needs separate Phase 9E-3C approval.

Preserve the November 2026 evidence cutoff. Do not backdate December 2026 CAS rules.
TCS adjustment basis, dated CAS applicability, final daily-bar convention, calendar
approval and independent EOD completion remain unresolved. Third-party copies of
CMTR57285/CMTR60338 retain their attachment/provenance limitations. A complete native
spreadsheet parity claim is still unsupported. No synthetic evidence resolves these.
