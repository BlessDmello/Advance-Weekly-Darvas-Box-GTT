# Market-data operations runbook

Status: Phase 8F reference governance/tooling and Phase 9E-3B approval foundation,
29 November 2026 (Asia/Kolkata). Trusted screening readiness is not activated.

## Phase 9E-3B approval authority (not screening readiness)

See [ADR 0010](../adr/0010-market-data-approval-authority.md). Governance collections
are included in the explicit `pnpm market-data:prepare` dry-run/apply process. Never
invoke it against development Atlas without separate authorization. Preparation
creates neither capabilities nor approval records. Normal reads/startup do no DDL.

Capability provisioning is an OS/operator privilege, not a family Admin action:

1. Preserve the originals outside Git. Independently review source authenticity,
   adjustment methodology/effective interval, identity and permitted use. Recompute
   every artifact byte hash and exact parsed evidence-content hash. A valid manifest
   or source-policy tuple does not substitute for these reviews.
2. Create an access-controlled local policy JSON matching `marketApprovalPolicySchema`:
   version, authorizedBy, reason, UTC effectiveAt/expiresAt and grants. Each grant
   names an existing ACTIVE ADMIN userId, exact packageHashes, explicit PROPOSE/
   APPROVE/REVOKE actions and nullable singleOwnerException. Default grants are empty.
   Use separate proposer/reviewer IDs. An exception requires independently authorized
   authorizationId/reason for that exact grant, not a browser checkbox or blanket role.
3. With separate authorization for the named environment, run the dry-run:
   `pnpm market-data:approval-policy --policy C:\operator-archive\approval-policy.json`.
   This example is not permission to create that path or operate on Atlas.
4. Review the returned policyHash and planHash against the exact file and current
   authority. Apply only with a reviewed plan and one retained UUID:
   `pnpm market-data:approval-policy --policy C:\operator-archive\approval-policy.json --apply --plan <planHash> --idempotency-key <UUID>`.
   The backend loader/connection owner is reused. Production and unintended database
   targets are refused. A changed plan requires a fresh review, never blind reapply.
5. Keep policy files out of Git, do not publish grants or connection settings, and
   retain the event receipt. The operator's OS access protects this command; free-text
   authorizedBy is attribution, not independently authenticated human identity.
6. Configure a trusted archive mapping and verifier through internal server composition
   only when separately authorized. No production mapping, route or approval UI exists
   yet. The default repository refuses evidence without an artifact verifier. Policy
   capability alone does not bypass original-byte verification.
7. For uncertain outcomes, retain the exact UUID/payload and recover its durable receipt.
   A historical receipt does not mean approval is still active. Revocation, supersession,
   new generations, changed references, policy replacement/expiry and stale authority
   fences prevent reuse. Preserve all old packages/events, including policy snapshots.

No real evidence has been approved by this implementation. Existing diagnostics remain
UNATTESTED, publication stays DEFERRED, and combined eligibility stays UNAVAILABLE.
Do not infer TCS ADJUSTED basis, CAS applicability, final EOD, calendar completeness or
latest completed session. Keep the November 2026 cutoff and third-party circular
limitations. Trusted readiness and real-data acceptance require separate approval.

Read [ADR 0006](../adr/0006-market-data-reference-governance.md) and ADRs 0002–0005.
The four approved specifications remain authoritative. Inspection and initial-reference
tooling exist; real-file price acceptance is a future phase. Procedures below are gates
for separately approved operations, not evidence that real references, Atlas preparation
or a restore have happened. Automated verification uses disposable data only.

## 1. Define and authorize the pilot

Record the operator, intended environment, exact date range, 1–3 stable active EQ
securities and planned verification evidence. Use a dated official Nifty 100 snapshot,
one frozen reviewed NSE calendar and RAW prices. Leave historical membership UNKNOWN
outside verified periods. Do not introduce inferred aliases, dates or adjustments,
automatic reference replacement, generation pruning or new runner settings.

Phase 8F-1 permits contracts, documentation and synthetic tests only. Development
Atlas reads/writes, DDL, migration, seeding, real-file execution and real emails each
require the applicable separate authorization. Never reuse test-only reference helpers
to populate a developer database. Do not ask for credentials in chat.

## 2. Acquire official stock references and preserve originals

1. Obtain the dated constituent artifact through the official
   [Nifty 100 resource page](https://www.niftyindices.com/indices/equity/broad-based-indices/nifty-100).
2. Obtain matching security identity evidence from
   [NSE security-master resources](https://www.nseindia.in/static/market-data/securities-available-for-trading).
3. Preserve original downloaded bytes without editing, in an access-controlled archive
   outside tracked source. Retain publication notices and permitted-use evidence.
4. Record source URL, publisher, original filename, media type, byte count, acquisition
   UTC timestamp, publication date if known, effective date and artifact ID.
5. Calculate lowercase SHA-256 locally. A Windows example, after acquisition is approved:

   ```powershell
   (Get-FileHash -LiteralPath 'C:\operator-archive\original.csv' -Algorithm SHA256).Hash.ToLowerInvariant()
   (Get-Item -LiteralPath 'C:\operator-archive\original.csv').Length
   ```

6. A reviewer checks the byte hash against the preserved file and records verification
   notes, permitted private use and redistribution restrictions. Rechecking must read
   the original bytes, not an Excel-saved replacement. Do not log private credentials,
   tokens or financial records. The manifest stores metadata, not artifact contents.

The example archive path is illustrative. Do not create or download a real artifact
as part of automated contract tests. Official URLs identify sources, not approval.

## 3. Reconcile security identity and dated membership

- Match exchange, exact symbol, series, company name and ISIN to official evidence.
  Check the effective date; acquisition date does not define membership validity.
- Resolve duplicate identities/ISINs and record symbol/series/company changes. An
  unresolved alias can remain in a draft, but it blocks approval. Exclude those cases
  from the stable pilot rather than guessing a mapping or changing ACTIVE status.
- For each pilot security, cite the membership artifact locator and classification
  on the snapshot date. A subset is not a verified complete Nifty 100 master.
- Add historical intervals only with dated official support; both endpoints are finite
  and inclusive. Reject overlaps and contradictions with the snapshot. No open-ended
  membership is inferred from a current list. Missing historical evidence stays UNKNOWN.
- Current models have no ISIN/alias storage. Any future DTO mapping must preserve
  existing stock IDs and immutable identity. Do not silently add fields to database
  models or convert a single snapshot into years of membership.

## 4. Review the NSE calendar and detect missing coverage

1. Review cash-equity holiday schedules, ordinary timing evidence and dated exception
   circulars through [NSE timings and holidays](https://www.nseindia.in/resources/exchange-communication-holidays).
   Check the exact market segment and all years in the required range.
2. Include special weekend sessions, partial sessions and unexpected closures. Do not
   confuse settlement holidays with trading closures. Preserve the relevant notices.
3. Enter every calendar date explicitly as open or closed. Weekdays alone, absence
   of uploaded prices and another exchange's calendar are insufficient evidence.
4. Use real YYYY-MM-DD dates and Asia/Kolkata close times. Closed records have null
   closeTimeLocal. SPECIAL/PARTIAL open sessions have a reviewed final closing time;
   do not default every session to 15:30. Archive multi-window schedule details.
5. Attach artifact locators to every classification and additional explicit evidence
   for special, partial and exceptional-closure classifications.
6. Verify ascending unique dates, inclusive count `(to - from) / 86400000 + 1`, uniform
   source/version and no uncovered dates. Contract validation rejects gaps; it must
   never generate the missing rows to make a calendar pass.
7. Coverage must include the entire retained history after a partial import, not just
   the new interval. Ensure exactly one runtime approval can cover the range. Missing
   current coverage leaves freshness UNKNOWN; it does not certify today's completion.

One row per exchange/date currently prevents coexistence of calendar revisions.
Do not overwrite a calendar to fix a conflict. Stop and request separately approved
calendar-version reconciliation. Listing/suspension/no-trade gaps require separate
verified stock-availability rules; do not invent missing bars.

## 5. Review price provenance and source compatibility

Obtain untouched native CSV and XLSX samples if both formats are to be certified,
a five-year sample for a security listed throughout that period, an overlapping
update and a genuine correction. Include corporate-action examples and provider
documentation. No such real file is supplied by Phase 8F-1.

Record provider/reference, original bytes/hash, INR price units, share-volume units,
date/Excel interpretation, raw versus adjusted basis and permitted use. The pilot is
RAW with null adjustmentVersion. Do not derive adjusted OHLC from Adjusted Close,
apply undocumented split factors, copy raw into adjusted fields or infer adjustment
from a filename. Any later ADJUSTED source needs a versioned method for all supplied
OHLC fields. Reviewed policy still leaves uploaded provenance DECLARED.

Respect existing one-stock, 3 MiB, 5,000-row, 32-column and parser deadline bounds.
Mapping defaults are editable, not autodetection. Prices cross contracts as exact
decimal strings; reject unsupported precision instead of rounding. Missing volume
is unknown/null, not zero. Formula workbooks and ambiguous dates remain rejected.
If a source needs normalization, propose a separately reviewed adapter and retain
its original plus transformation record; do not relax the parser opportunistically.

## 6. Prepare and review a manifest

Use the exported `stockReferenceManifestSchema` and `tradingCalendarManifestSchema`:

- Set schemaVersion `reference-manifest-v1`, bundleVersion, effectiveDate and nullable
  supersedes content hash. Preserve the exact reviewed version and array ordering.
- Populate the artifact catalog and publisher-specific evidence references. Stock
  identity points to NSE; Nifty membership points to Nifty Indices; calendar evidence
  points to NSE. Unknown artifacts or unverified provenance are rejected.
- Draft approval has status DRAFT and null reviewer/decidedAt/reviewedContentSha256/
  reason. A reviewed decision has status APPROVED or REJECTED and all four fields.
  Approval must follow acquisition. Record a stable reviewer ID without credentials.
- The approved schema rejects drafts/rejections. A valid shape does not authenticate
  the reviewer or verify real hashes. Future tooling must independently verify both.
- reviewedContentSha256 is the existing canonical marketFingerprint of the parsed
  manifest excluding only approval. The artifact byte hash is a different value.
  A supersedes pointer uses the preceding content hash. The 8F-2 tools verify these
  hashes independently; use the exported referenceContentHash in offline reviewer
  tooling after contract parsing, excluding only approval as specified in ADR 0006.
- Keep runtime observations separate using referenceObservationSchema. Do not insert
  observation times or database results into signed-off source metadata.

Validate the assembled pilot using `initialReferencePilotSchema`: matching bundle
versions, 1–3 active EQ snapshot members, approved manifests and an approved RAW source
whose evidence resolves to an NSE artifact in the stock manifest. Validation is
read-only and does not generate MARKET_REFERENCE_APPROVALS or activate anything.

## 7. Review a future dry-run and authorize changes

The Phase 8F-2 commands below reuse apps/api/.env and require explicit development
mode plus advanced_darvas_dev in both URI path and database name. They refuse other
targets and production; tests exercise the underlying adapters only with owned
advanced_darvas_test_<uuid> loopback databases. Do not run these CLIs against Atlas
without separate authorization, even in read-only/dry-run mode.

Prepare a local archive envelope at an absolute path. Its shape is:

```text
{
  "pilot": { "stocks": <reviewed stock manifest>, "calendar": <reviewed calendar manifest>,
             "priceSource": <reviewed RAW policy> },
  "artifactFiles": [ { "artifactId": "<catalog ID>", "path": "original.csv" }, ... ]
}
```

This is schematic, not runnable JSON. Include exactly one relative local path per
unique catalog artifact. Same-ID artifacts in stock/calendar catalogs must agree
exactly. Original basenames must match, and paths must remain inside the manifest
archive. URLs, traversal, absolute artifact paths, alternate streams and linked paths
are refused. No network acquisition occurs. Bounds are 8 MiB envelope, 50 artifacts,
64 MiB each, 128 MiB total and 3,660 calendar dates. Oversized input fails, never truncates.

Before application, independently authorize reviewer identity and exact content digests
outside the envelope. Configure MARKET_REFERENCE_REVIEWERS only in the ignored backend
environment. Example placeholder format (not valid authority):

```dotenv
MARKET_REFERENCE_REVIEWERS='[{"reviewerId":"REVIEWER_ID","displayName":"REVIEWER_NAME","approvedContentHashes":["STOCK_CONTENT_SHA256","CALENDAR_CONTENT_SHA256","RAW_POLICY_CONTENT_SHA256"]}]'
```

Only enter digests after reviewing original bytes, source authenticity, rights,
effective dates and claims. Never copy manifest assertions into trust configuration
merely to pass validation. This allowlist authenticates an operator decision relative
to locally trusted configuration; it is not a digital signature or independent source
verification. Privileged configuration access remains an explicit trust boundary.

After separately approved connection access and explicit storage preparation:

```powershell
pnpm market-data:inspect
pnpm market-data:references --manifest 'C:\operator-archive\manifest.json'
```

Inspect the bounded readiness/coverage/capacity diagnostics. Missing statistics remain
unavailable; legacy-generation indications require the existing reviewed migration
dry-run, not automatic migration. No output certifies backup or screening readiness.
The reference dry-run hashes original bytes and verifies review authority before
connecting, then returns create/unchanged/conflict counts, active-import state and a
planHash. It writes nothing. Missing control/core storage fails closed for explicit
preparation rather than creating it.

An authorized operator reviews the named plan and separately approves explicit apply.
The initial policy is create-or-verify-identical; conflicting data must not be replaced
automatically. Never treat a successful parser result or manifest approval as database
write authorization. No HTTP request may seed references or create indexes.

For the exact independently approved plan, and only after separate database-write
authorization, use:

```powershell
pnpm market-data:references --manifest 'C:\operator-archive\manifest.json' --apply --plan-hash '<EXACT_REVIEWED_PLAN_HASH>'
```

The placeholder is not a valid digest. State drift requires a new dry-run and review.
The operation accepts only one frozen initial pilot; existing unbound identities,
published legacy identities without reviewed bindings, supersession or calendar
replacement are refused. It transactionally serializes the singleton control record
and existing stock versions against import confirmation, writes only reviewed stock/
calendar records, and verifies stored fingerprints before and after commit. Identical
repeats, including recovery with the original plan, verify without writes. They can
coexist with compatible active imports; a changing application cannot.

The CLI reports policyCandidateHash and policyCandidateAvailable, not arbitrary
provider/reference text. The policy is available in the control record and trusted
library result for independently reviewed operator configuration, not terminal logs.
This is not runtime activation: the tool never edits .env or MARKET_REFERENCE_APPROVALS
and never enables a runner. A separate quiescent review is required before configuring
the candidate and restarting the API.

Before policy activation, quiesce imports across all families/processes. Account for
QUEUED/RUNNING/RETRY jobs, retained staging, in-flight previews and uncertain commits.
Disabling the runner does not resolve queued work. The entire policy hash is pinned,
so unrelated changes can invalidate jobs. With no cancellation workflow, escalate
stranded work; never delete staging or edit a job to bypass integrity checks.

Archive the approved plan, prior policy/manifests, artifacts and activation evidence.
Supersession requires a new review and preserved lineage. Prior-policy restoration
is permissible only after reviewing data and job bindings; it is not a price rollback.
Never reuse allocated revisions, delete published/audit-referenced generations or
rewrite historical evidence. Forward recovery may be required after new writes.

## 8. Database inventory and verified restore prerequisites

Actual Atlas state is unknown until separately authorized inspection. Record target,
server version/FCV, collection options, validators, indexes, active jobs, publication
integrity, data/index/storage sizes and available capacity without credentials or rows
in diagnostic logs. Test compatibility with the actual target server version.

Existing commands are development-only and connect using apps/api/.env. Even their
read-only modes must not be run against Atlas without authorization:

| Existing command                       | Behavior                                    |
| -------------------------------------- | ------------------------------------------- |
| `pnpm market-data:prepare`             | Dry-run storage plan; no reference seeding  |
| `pnpm market-data:migrate-generations` | Dry-run recognized generation compatibility |
| `pnpm imports:resume --job <jobId>`    | Read-only job inspection                    |

Explicit --apply is a separate mutation. Generation migration also requires
separately approved offline preparation. The prepare command now also creates the
strict marketReferenceControl collection and its fixed-ID fence, without reference
rows. Inspection/application require this prepared state and never provision it.
Known empty control storage after interrupted preparation can be explicitly initialized;
unknown constraints, validators or nonempty inconsistent state require manual review.
No preparation command was executed against Atlas during Phase 8F-2.

Generation migration requires
--offline-confirmed and --backup-confirmed. Those flags neither create a backup nor
verify restoration. Unknown constraints or legacy lineage must fail closed.

Before any approved storage mutation, record the actual backup method/time and
restore it into a separate database. Compare collections, validators, indexes, counts,
reference policy and published content hashes. Mark a restore verified only after
these checks actually succeed. No backup or restore has been performed by 8F-1.
For logical backups, establish consistency while writers are offline. Check current
managed-tier backup support rather than assuming it exists; see
[Atlas Free limitations](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/).

Measure all prices/generations, audits, staging, indexes and identity data, including
candidate peak usage and retention growth. Existing per-generation/per-stock limits
do not prove cluster capacity. There is no automatic pruning or guaranteed free-tier
capacity. Missing market storage, current generation storage and recognized legacy
storage need different preparation/migration decisions based on the actual inventory.

## 9. Controlled disposable acceptance

After separately approved tooling and real artifacts are available:

1. Use an owned loopback replica set and unique test database, never the API .env.
2. Prepare storage through library functions and load only the explicitly reviewed
   artifacts under the disposable harness's ownership checks. Do not use the guarded
   development CLI to reach a test database by weakening its environment checks.
3. Use synthetic Admin/Member accounts and mocked email. Review manifest fingerprints
   independently before the Admin UI upload/preview/confirmation workflow.
4. Keep automatic execution disabled; inspect the queued job, then explicitly invoke
   test-owned bounded runner slices. No production operator HTTP route is needed.
5. Compare every published daily OHLCV row with independent expected source values.
   Verify unchanged historical sessions, exact decimals and provenance.
6. Reimport identical input; require no unnecessary generation/audit. Import a genuine
   correction with reason; verify complete before/after audit and publication lineage.
7. Interrupt chunks and publication, test unknown commit outcomes and expired leases,
   then prove recovery cannot duplicate writes or publish an incomplete candidate.
8. Test unauthorized/Member, CSRF, cross-family and disabled-account cases. Confirm
   imported price completion leaves indicators DEFERRED and screening unavailable.
9. Record real-file parser compatibility, row counts, timings, memory, peak storage,
   failures and operator interventions. Synthetic results alone are not this evidence.

Local acceptance, development Atlas readiness and production readiness are separate
gates. No Atlas pilot follows automatically from passing disposable tests.

## 10. Recovery and escalation

Inspect recorded job state and reference bindings before choosing retry. Keep an
uncertain logical action's original idempotency key; inspect durable status before
new mutation. Manual retry remains Admin/family scoped and backend-authorized.

An explicitly approved `pnpm imports:resume --job <jobId> --apply` executes one bounded
development slice, not a scheduler. Run only for the separately authorized target.
Do not change runner flags, claim jobs, resume queued Atlas work or delete attached
staging during verification. Expiry/TTL is not authorization or a recovery mechanism.

Escalate missing coverage, changed policy, corrupted payloads, mismatched hashes,
expired authority, basis/version conflicts, unknown migration drift, capacity limits
and exhausted retries. Record sanitized diagnostics, job IDs and verified checkpoints;
never record credentials, worker capabilities or private price/account data in chat.
Use a corrected review/new preview or approved forward recovery rather than weakening
checks. Retain published generations and audit history. Update project status only
with operations/checks actually performed and their date; do not claim readiness,
backup, delivery or restoration on the strength of a plan.
