# Advanced Darvas Box â€” Agent Guide

This file applies to the entire repository. Keep it aligned with the implementation
when project boundaries, commands, or workflows change. Record durable instructions
here; keep installation details in `README.md`, requirements in the four approved
specifications, and current implementation status in `docs/project_status.md`.

## Required project-status maintenance

- Read `docs/project_status.md` at the start of project work alongside this guide.
- After every project update, update `docs/project_status.md` in the same task,
  before the completion report. This includes code, UI, tests, dependencies,
  configuration, documentation, and project decisions that change the recorded state.
- Update the last-updated date using `Asia/Kolkata`, completed/current milestone,
  pending work, material decisions or blockers, and a concise recent-progress entry.
  Record Git/delivery outcomes when those actions are part of the authorized task.
- Record only checks actually run, with their outcomes and date. Preserve older
  application results as explicitly dated evidence; do not imply they reran after
  a documentation-only update. State failures, skipped checks, and limitations.
- Keep current state separate from planned work and recommendations. Remove stale
  pending items as they are completed; do not mark a feature complete prematurely.
- Do not add secrets, private financial records, or machine-specific credentials.
  Read-only inspections without project changes do not need a new progress entry.
- This maintenance rule authorizes updating the status record, not rewriting the
  four approved specifications, implementing another milestone, committing, or pushing.
- Keep the canonical filename `docs/project_status.md`; do not create a duplicate
  `projecta_status.md`. It is a living status document, not a requirements baseline.

## Project and current scope

Advanced Darvas Box is a private, invite-only NSE stock-screening and manual
swing-trading management application. It is a pnpm modular monolith.

Phase 1 scaffolding, the public landing page at `/`, and the login UI at `/login`
are implemented. Public pages share the brand, palette, theme provider, local
Geist/Inter fonts, and static chart illustration. Express provides a health API;
shared packages, tests, and CI are established. Identity models and a development-only
first-Admin CLI exist. Real email/password login, MongoDB sessions, logout, CSRF
and a protected `/dashboard` UI with unavailable business data are connected. Central active-account,
Admin and private-ownership guards exist. Family invitations, Member registration,
verification, revocation and fresh-token resend are implemented. Phase 11C adds owner-private
portfolio metadata and initial allocation planning APIs; Phase 11D-3 adds declared
purchase posting and owner-private trade/audit/position reads. The first Phase 11D-4
stage adds declared full sales and closed/initial-accounting reads; Phase 11D-4B
adds audited closed-position charges and revisable net accounting. Phase 11D-4C-2 adds explicit first-sequence declared capital outcomes. Phase 11D-4C-3 adds explicit first-to-second sequence advancement; stage 2 adds separately validated second-sequence purchases and private reads. ADRs 0026 and 0027 add successor full closure and charge accounting. ADR 0028 adds sequence-2 capital application. ADR 0029 adds explicit advancement from sequence 2 to 3. ADR 0030 adds separately validated third-sequence purchases and private reads; ADR 0031 adds declared third full sales and initial charge-completeness reads; third charge accounting is the approved current implementation milestone; capital and advancement to 4 remain deferred. Do not describe this release
as production-ready or the workspace shell as a completed trading dashboard.

The authenticated application shell lives in `apps/web/app/(private)/layout.tsx`
and `apps/web/components/shell`. It wraps Dashboard, invitation and import administration;
public Landing, Login and invitation acceptance retain their own layouts. Reuse the
existing brand, public palette/fonts, theme controls and LogoutButton. Sidebar collapse
is state for the mounted shell only; do not persist sidebar state or identity/role
flags. Preserve the existing theme preference behavior.
Dashboard, Family Management and Admin Market Data Import have implemented navigation destinations.
Future entries are disabled with Coming soon labels and no href; Administration is
omitted for Members. Keep the canonical navigation definition in `shell/navigation.ts`.
Use the selected Stitch Main Trading Dashboard references `13580afd125a432a8f2d8eef02d5aee4`
and `852fdff541564acfb5545e28a77ebe2f` for shell structure, with the approved navigation
groups and Alerts mobile tab. Do not copy sample financial values, hardcoded identities,
portfolio switching, market-status badges, prototype controls or engine claims.

The Main Dashboard UI lives in `components/dashboard/main-dashboard.tsx`, rendered
by the guarded `/dashboard` Server Component inside the existing shell. Its six
metrics and portfolio, eligible-stock, target, activity and freshness panels use
explicit unavailable states until business APIs exist. Use `â€”`, Not connected and
Unknown; missing integration is not evidence of zero holdings or no eligible stocks.
Do not add illustrative financial values, performance curves, fake events or refresh
timestamps. Preserve both layout- and page-level session guards. Future financial
data must remain owner-scoped, including for Admins; signals and manually recorded
transactions must remain distinct. No business API or calculation is implemented
by this UI milestone. Reuse the existing shell and avoid nested main elements.

The public landing and login pages may show fixed mock stock values only inside an explicitly
labeled "Illustrative Preview â€” Not Live Market Data" illustration. These values are
presentation examples, never golden-test inputs, current prices, performance claims,
or computed signals. The landing page must not fetch API or market data. Login may
call only the same-origin authentication endpoints; previews never fetch data. Landing Sign In
actions navigate to `/login`.

Approved landing references are in Stitch project `7871198770128109512`: desktop
screen `c5c59502d9bd43d9a11e909aad659beb` and mobile screen
`56d4657467e44785920baf4d357e8eb9`. Use the mobile supporting copy on all breakpoints;
preserve the shared headline. Do not copy live-data badges, execution guarantees,
institutional claims, or unsupported performance statistics from the design export.

Login references in the same Stitch project: desktop screen
`5de95a5aee7742ecbfd81148778d0b36` and mobile screen
`475f8dea45524831a58d501e04ca0133`. Preserve the split desktop/single-column mobile
layout while matching the landing page's exact shared palette, brand, and fonts.
The references only supply dark variants; light mode uses the existing public palette.
Do not copy design-review controls, prefilled credentials, fake authentication or
recovery confirmations, live-feed badges, fabricated session IDs, or security claims.

The login form performs local required/email-format validation and submits through
the same-origin auth API with CSRF protection. It confirms `/auth/me` before
navigation to `/dashboard`, clears attempted passwords, preserves email on failure,
and shows loading only during real requests. Never persist passwords or place tokens
in localStorage/sessionStorage; session tokens belong only in HttpOnly cookies.
Keep native form controls disabled until hydration
so credentials cannot submit through a fallback browser navigation. Forgot Password
is disabled with a visible Coming soon explanation; no reset or public signup route exists.
The dynamic `/login` Server Component verifies existing sessions through `/auth/me`
and redirects authenticated visitors to `/dashboard` before rendering the form,
including without JavaScript. Cookie presence alone must not trigger a redirect.
Invalid/revoked sessions or unavailable validation leave the public form accessible.

Implement only the user's requested milestone. Business-resource APIs,
screening integration, Darvas calculations, portfolio accounting, trading
notification delivery, scheduled jobs, and cloud deployment remain deferred until requested.
Existing scaffold and landing-page maintenance do not require reapproving Phase 1.

Phase 8B adds market-data contracts and the seven market/import model definitions;
Phase 8C adds bounded, backend-only CSV/XLSX parsing and validation. Phase 8D-1 adds
Admin preview/confirmation, family-scoped job/batch reads and active-member stock
lookup. Phase 8D-2B adds bounded transactional price execution and explicit recovery;
Phase 8E adds the Admin import UI; reference seeding remains deferred. See
`docs/adr/0002-market-data-import-foundation.md` for additive storage decisions.
`createMarketModels` only registers models. `verifyMarketStorage` is read-only;
`prepareMarketStorage` is explicit and dry-run by default. The development-only
`pnpm market-data:prepare` command owns its connection and needs `--apply` for DDL.
Never invoke it against Atlas as part of automated tests or ordinary app startup.
Do not couple market readiness to Login/health or seed real reference data implicitly.
Prices use exact Decimal128/string contracts; never cast JS Number prices or round
imports. Staging ATTACHED records have no TTL deadline, and release requires a
matching terminal job in a transaction. Dataset publication changes require the
matching job and transaction. Model query/bulk mutations are intentionally blocked;
future persistence work must supply explicitly audited transaction adapters before writes.
Price-import completion always leaves derived processing DEFERRED. Public state
labels and schema fields are not proof of an implemented import/calculation service.

Phase 8D-1 routes use the same verified session/active/Admin middleware and CSRF
context as authentication/invitations. Keep multipart reading after authorization,
Origin and CSRF checks. `marketRepository()` reuses the existing owned connection
with a separate read-only market-readiness check; Login/health never prepare market
storage. See `docs/adr/0003-import-preview-and-confirmation.md` for additive fields.
`MARKET_REFERENCE_APPROVALS` is bounded, server-only operator configuration. Empty,
missing or mismatched real reference approvals must never become verified data.
Clients cannot set actor/family/role or provenance verification. Approved source
policy does not authenticate uploaded prices; uploaded provenance stays DECLARED.
Keep preview capabilities hashed in storage and scoped to actor/family. Confirmation
verifies every durable chunk, rechecks approvals/revision, and creates the batch/job
and removes all staging TTL deadlines in one transaction. Only a technical Stock.__v
fence changes; publication fields and dataset revisions remain untouched in 8D-1.
Queued imports retain attached payloads until successful completion. No HTTP route may
seed references or create indexes/validators. Explicit preparation recognizes only
the known additive preview-context and execution-metadata validator upgrades; arbitrary drift fails
closed. The E2E import reference helper is disposable startup-only test code, excluded
from production, and must never be used to populate Atlas or manual development data.

Phase 8D-2A adds versioned storage/publication foundations only. See ADR 0004.
Daily prices are unique on stockId/datasetRevision/sessionDate; correction audit
identity also includes datasetRevision. Stock publication.revision is a monotonic
allocator; publishedRevision is the reader pointer and may be lower after failures.
Always use readPublishedPrices for published data: it resolves the pointer and rows
in a single snapshot, checks complete content integrity and never falls back to
candidates. Candidate planning preserves unaffected history. Published generations
are immutable and never pruned automatically. Price publication remains explicitly
ineligible for screening, including stale/raw/short-history data with warnings.
Generation repository primitives require a live lease/fence and verified confirmed
payload. Phase 8D-2B uses createImportRunnerRepository for claims, checkpoint-fenced
100-row maximum transactional chunks/audits, final publication and completed-payload
retirement. See ADR 0005. Reuse the connection owner; runtime readiness remains
read-only. IMPORT_RUNNER_ENABLED defaults false; IMPORT_RUNNER_RESUME_ON_STARTUP is separately
opt-in. Never execute queued development jobs as part of tests or ordinary startup.
Automatic recovery is bounded and persisted; explicit Admin retry is family-scoped,
CSRF-protected and UUID-idempotent. Unknown commit outcomes require durable reads
before further writes. Keep operations sequential in transactions, preserve exact
decimals, and never mutate published prices/private trading data. RETRY payloads
have no TTL. Only successful completion permits seven-day staging retirement.
Use `pnpm imports:resume --job <jobId>` for inspection; mutation requires --apply
and runs one bounded development-only slice. Do not run it against Atlas during
automated tests. Scheduler, pruning and strategy execution stay deferred.
The offline market-data:migrate-generations command is dry-run-first and development
only; --apply additionally needs --offline-confirmed and --backup-confirmed. These
attestations do not create or verify a backup. Only this explicit migration may
replace the recognized old price uniqueness indexes; ordinary preparation must
refuse legacy generation storage and unrelated drift. Never invoke it against Atlas
as part of testing. Ambiguous legacy publication or audit lineage must fail closed.

Phase 8E routes `/admin/imports` and `/admin/imports/jobs/[jobId]` use page-level
requireAdminUser guards in addition to the private layout and backend guards. Reuse
the same-origin typed import client and existing CSRF flow. Stocks are selectable
only when ACTIVE and referenceApproved; label them Approved NSE stocks, never a
verified Nifty 100 list. Canonical mappings are editable defaults, not detection.
The default 200-session history-warning threshold is editable and independent of
DMA/screening readiness. Expected completed session stays null unless explicitly set.
Keep preview capabilities, files and action UUIDs in memory, never URLs or storage.
Every logical confirmation/retry retains its UUID and payload after uncertain
responses. Preview-input changes invalidate the preview/key. Lock uncertain action
inputs and offer same-action recovery plus history/status checks; do not silently
resubmit with a new key. Serialized polling pauses on hidden pages, unavailable
execution, terminal states, denied access and unmount. Disabled execution means
awaiting operator-controlled execution, not automatic processing. Only backend
recovery eligibility permits retry. Completion is price-only with indicators deferred;
candidate counters do not establish publication. Never expose worker/hash/log fields
or add runner enablement, operator commands, price parsing or reference seeding to UI.
Synthetic CSV/XLSX and stock/calendar fixtures remain disposable test-only data.

Phase 8F-1 adds browser-safe reference manifests in packages/contracts/src/market-references.ts,
ADR 0006 and docs/runbooks/market-data-operations.md. Manifest shape validation is
not artifact hash verification, authenticated reviewer approval or runtime activation.
Preserve original bytes and independently review official source/use evidence. Keep
runtime observations separate from signed-off metadata. The pilot is 1â€“3 stable active
EQ snapshot members, unknown membership outside verified periods, a frozen complete
calendar and explicitly reviewed RAW prices. Never infer aliases, holidays or prices.
Existing stock/session models and runtime fingerprint definitions remain unchanged.
Phase 8F-2 adds read-only `market-data:inspect` and dry-run-first
`market-data:references --manifest <path>`. Reference application requires --apply
and the reviewed --plan-hash. Before connecting, verify local original artifact bytes,
manifest content hashes and the independently managed MARKET_REFERENCE_REVIEWERS
allowlist of reviewer identities and exact approved content hashes. Do not place the
trust allowlist in the manifest or treat its assertions as proof of real NSE authenticity.
Explicit `market-data:prepare --apply` additionally prepares marketReferenceControl;
inspection/application never performs DDL. The singleton fence plus all existing stock
version fences serialize application and concurrent import confirmation. Only the first
frozen pilot is supported; identical repeats verify without writes. No replacements,
aliases, price writes or automatic runtime policy/environment changes are supported.
CLI output contains only a candidate-policy digest; reviewed policy stays in the
control record/library result. Its configuration activation requires a separate
reviewed, quiescent operation. Do not print arbitrary provider/source-reference text.
Real reference seeding, Atlas operations and real-file price execution still require
separate approval. Calendar replacement needs reviewed reconciliation:
current storage is unique by exchange/date, not calendar version. Changing any entry
in the approval policy can invalidate pending work; quiesce imports before activation.

Use `apps/api/src/modules/imports/parsing/parser.ts` for bounded parser execution;
see the module `README.md` for source profiles, limits and dependency decisions.
Phase 8F-3B adds the explicit parser-library `NSE_SECURITY_ARCHIVES_CSV_V1` profile
and fixed NSE mapping; omitted/GENERIC selection retains existing behavior. It accepts
CSV only, exact DD-Mmm-YYYY English dates and strictly validated Indian-grouped or
ungrouped decimal text without floating-point conversion. Check both Symbol and
Series. Never auto-detect the profile or substitute Last Price/Deliverable Qty.
Only this profile's bounded parser date diagnostics may retain original `sourceDate`
text; keep messages static and never log that untrusted value or forward it into
public API diagnostics. HTTP/UI profile selection and durable profile wiring remain
deferred. No source-format choice certifies RAW basis, calendar coverage, licensing,
reference approval, CAS eligibility or a completed exchange session. Preserve original
provider files outside Git; real-file checks use UNKNOWN basis and a null calendar,
never synthetic calendars presented as real evidence or connections to Atlas.
Reuse shared decimal/date/OHLC validators. Never convert financial cell text through
Number/parseFloat, infer adjustment basis from Adjusted Close, or evaluate formulas.
Unknown basis and absent/unverified calendar coverage block confirmation. Resolve the
selected stock and calendar snapshot from trusted reference sources in API
integration; uploaded values cannot certify their own master/calendar provenance.
The result's eligibility is parser readiness, not authorization or an import commit.
Tests use synthetic stock/session fixtures only; they establish no real NSE calendar
or provider compatibility. No parser stage may connect to MongoDB, load app `.env`,
write files/records, call external URLs or seed reference data. Keep worker admission,
memory, decompression and hard deadline safeguards when adding future preview APIs.

## Requirements baseline

Phase 9E-3C adds the internal on-demand readiness foundation under ADR 0011. Use the
governance repository's owned `captureReadiness` snapshot for prices, approval history,
sources and reference/control bindings together, then one bounded fresh authority
validation after calculation. The diagnostic public loader still owns its transaction;
its shared session reader remains package-internal. Assessment performs no writes/DDL.
Server composition alone supplies explicit asOf/policy context and completion authority.
No real NSE completion provider is implemented. The provider interface must verify
whole effective schedule/CAS/EOD evidence, not IDs, hashes or VERIFIED flags alone.
Production assessment has no READY/ELIGIBLE variant or enablement flag; preserve false
screening/actionability and persisted DEFERRED. Pure prerequisite evaluation reuses
DMA/CAR and returns PREREQUISITES_SATISFIED/INSUFFICIENT_DATA/UNAVAILABLE. Only excluded
test-support code maps synthetic prerequisites to READY and composed eligibility.
Never import that test adapter into production. Receipts need fresh validation at use,
are not trading capabilities, and never remove the hard production-disabled boundary.
Phase 9E-3D acceptance lives only in `tests/support/synthetic-screening-acceptance.ts`
and its integration test. It owns a disposable loopback replica set and temporary
artificial CSV, methodology and EOD originals. Hash original bytes independently;
use the real artifact verifier, separate synthetic approvers and current authority
checks before test-only eligibility composition. Never register this completion
authority in application composition, exports, environment settings or user inputs.
Synthetic exceptional close times and reference records establish no real NSE facts.
Retain the November 2026 cutoff and do not backdate December CAS rules. Real evidence,
provider activation, READY contracts, routes, persistence and screening need approval.

Phase 9E-3B governance uses `marketEvidencePackages`, append-only `marketApprovalEvents`
and fenced `marketTrustControl`; see ADR 0010. Prepare storage only through the explicit
market operator process, never startup/reads. Capability policy defaults null/no grants.
`market-data:approval-policy` is an OS/operator-controlled, development-only dry-run/apply
command; exact package hashes/actions, expiring grants, reviewed plan and retained UUID
are required. Do not invoke it against Atlas in tests or grant every Admin implicitly.
Repository mutations re-derive live session/active Admin/Family and require a separately
provisioned global capability. Independent proposer/approver is mandatory unless a
server-authorized exact-grant exception is recorded. Source authenticity/use review and
original-byte hashing are distinct; default artifact verification refuses. No source
metadata, hash or VERIFIED label grants authority alone. Fence stock/reference/global
controls and append audit/idempotency events atomically; original files stay outside
Git and transaction callbacks. Preserve policy snapshots and all revoked/superseded
events. Authority receipts are snapshot-bound, non-actionable and DEFERRED; revalidate
before any future assessment. Existing diagnostics remain UNATTESTED with eligibility
UNAVAILABLE. Do not wire approvals into screening, add routes or create READY evidence
without separate approval. Preserve November 2026 CAS/EOD and provenance limitations.

Read the relevant approved specifications before changing domain behavior:

- `docs/PRD_v1_2.md`: requirements, strategy decisions, approved eligibility amendment.
- `docs/SYSTEM_DESIGN_v1_1.md`: architecture, trust boundaries, module separation.
- `docs/DATABASE_DESIGN_v1_0.md`: persistence, tenancy, revisions, and concurrency.
- `docs/API_DESIGN_v1_0.md`: canonical `/api/v1` routes and HTTP contracts.

Preserve these documents unless the user explicitly requests a specification edit.
Do not rewrite or reformat them while editing application code. They are excluded
from Prettier. Treat them as the user-approved baseline despite historical status
labels within some documents. Explicit user instructions and approved amendments
take precedence over superseded passages.

Known issues to resolve before the corresponding feature work:

- The collection inventory lists 26 collections while its introduction says 25.
- Earlier PRD passages mention partial exits and cash constraints; later designs
  specify full-position exits and no shared-cash solvency checks.
- Native CAR tie/header/date parity, adjustment provenance, monetary rounding outside
  ADR 0015's approved capital posting, instrument tick-size policy, and
  exceptional sale reconciliation require verified decisions or source fixtures.
- Original workbooks/CSV and supporting LLD/ERD are not committed to this repository.
  Reviewed local exports do not establish complete native parity, executable fills,
  exact charges or independently approved market data.

Raise a contradiction when it materially affects the requested implementation.
Do not invent a trading rule or block unrelated scaffold maintenance over it.

## Architecture and dependency boundaries

Phase 11D-2 documents the approved user-declared recording policy in ADR 0019.
`contracts/src/manual-recording.ts` is an additive browser-safe contract foundation,
not active posting, closure or outcome APIs. USER_DECLARED remains UNVERIFIED;
confirmation, unit declarations and shape validation grant no independent authority.
Unknown units block consolidation; independent calendar/epoch versions stay null.
Use the shared pure `portfolioArithmetic` helpers for exact financial math only.
Strict position/capital reducers retain all evidence, chronology and target-touch
checks; never add a verification-off flag or synthesize proof to reuse them.
Declared full closure, per-execution final charges and explicit exactly-once outcome
policy are approved for later implementation, not enabled by these contracts.
Phase 11D-3 adds the separate purchase fold and explicit storage v3 described below.

Phase 11C adds only owner-private portfolio metadata and initial allocation APIs
under ADR 0018, `contracts/src/portfolio-api.ts` and `apps/api/src/modules/portfolio`.
POST/list/detail/PATCH portfolios and allocation list/detail/initial PUT are implemented.
PATCH renames only; no type/status/archive/delete or financial execution workflows.
All mutations retain UUID receipts and same-origin session-bound CSRF; PATCH/PUT
require strong quoted integer If-Match. PUT also names stream/financial revisions.
Never submit a new UUID to hide an uncertain response or retry a stale new command.
Expose only explicit public DTOs; foreign parents return 404 without versions.
Reuse the live Session/User/Family repository checks; Admin has no owner bypass.

Allocation planning uses exact positive owner-defined INR text (two fractional
digits maximum) and integer-paise serialization, with no default budget/rebase.
Reuse `capitalAllocation.initializeCapitalTarget`; the database has an internal
workspace strategy-core dependency. Do not invent execution/calendar basis or weaken
position reducers just to initialize planning. Stock identity must be ACTIVE and
match the server-owned approved reference fingerprint. Missing approvals fail closed;
no price/screening readiness is needed or granted. Planning creates no trade, position,
capital outcome or accepted reference; new reference controls stay UNKNOWN.

Storage `private-portfolio-planning-v2` adds only the allocation operation/reason to
audit validators. Ordinary requests refuse known v1 validators without repair.
Explicit dry-run-first portfolio preparation may upgrade only their exact recognized
shapes with separately reviewed --apply; arbitrary drift still fails. No automatic
startup DDL, cache bypass or Atlas preparation is authorized by allocation planning.
ADR 0019 records the approved Phase 11D policy; Phase 11D-3 implements purchases
only. Sales, charge changes, capital posting, UI and reconciliation remain deferred. Earlier Phase 11B restrictions below describe its foundation.

Phase 11B adds private portfolio storage under ADR 0017. Reuse browser-safe
`contracts/src/portfolio.ts` and the database package's explicit models/storage/repository
foundation. All private records bind owner/family/parent. Repositories derive identity
from live Session/User/Family records inside each transaction; Admin has no private
ownership bypass. Existing-resource, audit and receipt reads require the authorized
parent. CREATE derives its parent ID from the live owner/family/key namespace for
scoped recovery; IDs and evidence labels are never authentication.
The original foundation implements metadata create/rename and empty control fences;
streams start with null allocation and UNKNOWN trigger history. No financial posting,
real accepted trigger, public route or user-declared recording policy is authorized
by this foundation. ADR 0019 establishes manual-record evidence rules; future posting
adapters must preserve strict position reducers and never manufacture broker verification.

`pnpm portfolio:prepare` is development-only and dry-run by default; `--apply` needs
explicit operator review. Never run it against Atlas in automated work. Registration
and verification do no DDL; missing/drifting storage fails closed without repair.
Verification inspects metadata only, not other owners' financial records. Login/health
stay independent. Optional private schema mappings must preserve market defaults.
Ordinary model writes are blocked. Future financial persistence needs a reviewed
transaction adapter with owner/parent checks and separate revision fences. Preserve
exact strings, Decimal128 original price text and reduced rational evidence; no new
rounding, tick or fee policy. Keep receipts/audits append-only without TTL/pruning.
Retain UUID/intent after uncertainty, check original receipts before stale revisions,
and recover durable outcomes without blind mutation replay. Reuse bounded sequential
transactions; no external I/O inside callbacks. Corrections, reconciliation execution,
financial routes and UI remain separately approved work. See `packages/database/README.md`.

| Path                     | Responsibility                                                                |
| ------------------------ | ----------------------------------------------------------------------------- |
| `apps/web`               | Next.js App Router, React, Tailwind, application-owned shadcn/ui components   |
| `apps/api`               | Express REST API, configuration, middleware, application composition          |
| `packages/contracts`     | Browser-safe Zod schemas, JSON DTOs, inferred TypeScript types                |
| `packages/strategy-core` | Framework-independent, deterministic strategy calculations when authorized    |
| `packages/database`      | Explicit lifecycle, identity/market models, storage preparation and bootstrap |
| `packages/test-fixtures` | Development-only verified golden data and provenance                          |
| `tests/e2e`              | Playwright browser smoke tests                                                |

- Web may consume contracts; never import API, Mongoose, database, or fixture code
  into the frontend. Keep secrets out of client bundles.
- API routes call application services; services use repository interfaces and
  pure strategy functions. Future modules belong in `apps/api/src/modules`.
- Strategy-core must not access HTTP, MongoDB, React, Express, or process environment.
- Test fixtures are development-only. Do not fabricate historical golden results
  or commit private portfolio records or unapproved source workbooks.
- Shared packages use `workspace:*`, ESM, explicit `dist` exports, and declarations.
  Do not bypass package exports with sibling-source aliases or deep imports.
- Keep strict TypeScript. Libraries/API use NodeNext; web uses bundler resolution.
  Use `.js` extensions for relative runtime imports in emitted NodeNext packages.
- Retain the modular monolith. No Docker, Redis, Kafka, microservices, or additional
  infrastructure without a specific requirement.

## Declared purchase posting (Phase 11D-3)

Reuse ADR 0020 and the separate `declaredPurchases.foldPurchases` path. Declarations
remain USER_DECLARED, UNVERIFIED, UNASSESSED and non-actionable; strict reducers keep
their original evidence gates. Positive initialized allocation and compatible owner
declared execution units are required. UNKNOWN units fail without writes. No default
budget or shared-cash check; purchases do not change allocation targets or accepted
trigger references. Non-null trigger links fail closed until server authority exists.

Private `recordPurchase` derives live actor/parent inside transactions, checks original
receipts before stale fences, and atomically writes the declaration/projection/audit/
event/receipt. Preserve six revisions and owner isolation including Admins. Additional
purchases require the complete bounded (256 maximum) canonical history, frozen stock
reference and exact shared arithmetic. Never truncate history or round target values.
Retain original price/time strings and null/incomplete charge evidence. Normalize UUIDs
and UTC instants separately. Uncertain outcomes need same-key durable receipt recovery.

Storage v3 uses explicit strict/declared validators in existing private collections;
ordinary requests refuse old storage. `portfolio:prepare` dry-run/apply is the only
recognized upgrade path, never automatic DDL or implicit Atlas authorization. Private
trade/audit/position DTOs omit internal receipts, hashes and family scope. Shared
owner mutation budget, Origin/CSRF and no-store remain required. Sales, closures,
charge corrections, capital application, sequence advancement, financial UI and
production screening stay outside this phase. Test setup is disposable loopback only.

## Declared full sales (first Phase 11D-4 stage)

ADR 0021 adds POST `/api/v1/trades/sells` and private SELL/audit/CLOSED-position
reads through existing endpoints. Reuse `declaredClosures.closePosition` and shared
`portfolio-declared-context` verification; never manufacture target-touch, calendar,
corporate-action or broker evidence to call strict reducers. Keep USER_DECLARED,
UNVERIFIED, UNASSESSED and all screening/actionability flags false.

Require the exact full quantity, price at least the exact rational target, compatible
declared units, current stock-reference approval and six matching revisions. Execution
times must strictly follow purchases and not exceed recordedAt. Same-instant offsets
remain ambiguous; never infer session hours or chronology from OHLC. Preserve original
price/time strings, nullable initial charges and all historical purchase receipts.

Allow 256 buys plus one separate sale. CLOSED has zero open quantity and one more
position revision, but retains the purchase target revision and exact financial values.
Complete closed reads verify all purchase events, the closure, every trade and creation
audit in one owned snapshot. No truncated history or old receipt reinterpretation.

Closure atomically updates the current position, initial charge-completeness phase,
stock/portfolio fences, sale, audit, event and durable receipt. Allocation amounts,
sequence pointer and accepted Darvas reference stay unchanged. READY_TO_FINALIZE
means initial charges are FINAL, never capital or screening activation. capitalApplied
stays false and netGainAvailability NOT_CALCULATED. No capital-ledger write, charge
edit, new sequence, standalone accounting endpoint or financial UI is authorized.

Storage v4 retains strict/v3 variants and adds concrete guarded closure variants;
known v3 preparation remains explicit/dry-run-first. Never feed arbitrary unions to
the concrete Mongoose mapper, repair storage from requests, prepare Atlas implicitly,
prune audit data or introduce TTL. Maximum-capacity fixtures are schema-validated,
loopback-owned test setup only and excluded from production composition.

## Declared charge accounting (Phase 11D-4B)

ADR 0022 governs charges-only PATCH /api/v1/trades/:tradeId and both owner-private
position/accounting GET routes. Allow only CLOSED declared positions before any
applied outcome; FINAL to INCOMPLETE requires a reason and withdraws current net.
Reuse declaredAccounting.foldAccounting and shared net-only portfolioArithmetic.
All results remain USER_DECLARED, UNVERIFIED and non-actionable. Never call strict
capital reducers with fabricated evidence or post reinvestment in this stage.

Keep physical trades, source charges, creation/closure evidence and original receipts
immutable. Current trade/charge read revisions derive from append-only amendments;
position/target execution revisions remain frozen. Current net lives in the separate
accounting DTO, not the at-closure position.accounting snapshot. Check complete original
and charge audit chains; original receipt replay is historical, not current readiness.
Each mutation fences live ownership, stream/financial/allocation and charge/accounting
revisions. Keep same UUID/payload after uncertainty. Admin has no private bypass.

Storage v5 adds guarded audit/event/receipt variants only; known v4 upgrades are explicit
and dry-run-first. No runtime DDL or Atlas test writes. Retain 256 buys plus one sale,
1024 amendments and a 4194304-code-unit complete replay admission bound. Never prune.
Accounting audit cursors use fenced a1_ revisions. Capital outcomes, sequence advancement,
execution corrections, reconciliation, UI and production screening remain deferred.

## Declared first-sequence capital outcomes (Phase 11D-4C-2)

ADR 0023 governs owner-private POST/GET at
`/api/v1/portfolios/:portfolioId/positions/:positionId/capital-outcome`. Require
explicit confirmed true, nonempty reason, retained UUID, strong portfolio If-Match,
six revisions and exact accounting revision. Revalidate live Session/User/Family,
owned parent, complete closure/charge history and initialization event/receipt proof.
Current ACTIVE Stock must match server approvals and the retained reference fingerprint;
an unchanged frozen snapshot is valid, mismatch requires review. Do not introduce a
new freeze flag, market freshness/calendar prerequisite or broker verification.

Reuse declaredCapital.calculateOutcome and portfolioArithmetic.closedSequenceArithmetic.
Strict capital/position reducers retain all gates and limits. Only sequence 1 applies;
FINAL charges on every execution are required. Preserve exact net, positive-net third,
once-per-outcome HALF_UP paise posting and signed rounding difference. Record zero-growth
outcomes for zero/negative gain or a rounded-zero increment. No residual pooling.

Atomically append the concrete declared CapitalLedger, audit Event and original Receipt,
CAS parent/stream/financial/allocation controls and update current planning target/phase.
Unique closed-position application and live fences prevent double posting. Preserve
position/target/charge revisions, sequence/current-position pointer and accepted trigger.
Matching original receipts precede stale/reference/state checks; uncertainty uses fresh
owned durable reads, never blind mutation replay or a fresh UUID.

Current accounting has an explicit APPLIED view; original assessments, closure snapshots
and receipts remain historical and immutable. Read-only applied proof validates retained
history, calculation, ledger/event/receipt bindings and current controls. It grants no
amendment permission. New fee amendments after application require reconciliation;
old committed amendment receipts remain readable. Never add a verification-off switch.

Storage v6 admits guarded declared capital/event/receipt variants while preserving strict
and v1-v5 records. Exact recognized preparation is explicit/dry-run-first, never HTTP,
startup or Atlas testing. Charge replay retains 257 executions, 1024 amendments and
4194304 code units; command/control context is separately bounded by 65536 code units,
and compact outcome by 1048576. Do not duplicate whole histories into every outcome or
prune old evidence. Advancement-only behavior is defined below under ADR 0024. Later
purchases/capital, reconciliation execution, UI and production screening remain deferred.
All declarations remain UNVERIFIED/non-actionable.

## Domain invariants for future work

Phases 9A/9C/9D implement `strategy-core` exact arithmetic, `dma.calculateDma`,
`car.calculateCar` and `eligibility.calculateEligibility`, with additive browser-safe
contracts in `contracts/src/indicators.ts`, `car.ts` and `eligibility.ts`. Runtime Darvas
integration, runtime trading and indicator persistence remain deferred.
Use scaled BigInt/reduced fractions for decisions. SMA text is exact and canonical;
percentage evidence is a JSON-safe reduced numerator/denominator pair. Display
formatting requires an explicit policy and must never feed classification.
The `dma-adjusted-exact-v1` policy requires consistent ADJUSTED closes/versions,
caller-established reference/calendar context and completed evaluation sessions.
Never infer approval from input flags or hashes. Future adapters must reuse the
published-generation reader and independently establish authority/completion.
Missing expected sessions produce unavailable windows, not skipped rows or zeros;
never call unavailable data Unconfirmed. These library results do not change price
publication's DEFERRED/false flags or authorize real NSE calculations. See
`packages/strategy-core/README.md`; synthetic calendars are test-only evidence.

Phase 10B implements Darvas weekly primitives under ADR 0012 and
`darvas-weekly-adjusted-exact-v1`. Reuse indicator context validation, exact arithmetic
and additive `contracts/src/darvas.ts` schemas. Weeks are Mondayâ€“Sunday; Friday is
only a display label. Explicit verified weekend sessions belong to their actual
bucket. Require complete calendar classifications and completed HIGH observations;
never infer sessions, completion or source approval from dates, flags or quotes.
Candidate is the immediate prior bucket's HIGH, never the current or an older fallback
week. Empty/incomplete/unknown weeks expose no candidate. Future rows remain inert.
Ignore bounds use last accepted trigger Ã— 389/400 and Ã— 411/400 inclusively, with
exact fractions/decimal text. Explicit UNINITIALIZED differs from UNKNOWN/missing
history. Preserve reference lineage across normal generations; incompatible adjustment/
reference/calendar evidence requires review. No primitive accepts a signal, mutates
a reference, executes trades or changes production readiness.

Phase 10C adds pure lifecycle functions `darvas.createTriggerState`, `observeBreakout`
and `reduceTriggerState`, additive `darvas-lifecycle.ts` contracts and ADR 0013 under
`darvas-first-touch-exact-v1`. Reuse weekly/band/exact primitives. Verify a complete
active-week HIGH prefix; touch is HIGH >= candidate. Every first touch requires the
same trusted ELIGIBLE gate, including additional-buy opportunities. A failed gate or
unknown causality terminally blocks that week and preserves original reasons.
Accept only matching stock/session/generation/hash/reference/calendar/ADJUSTED lineage
and recognized policies, with independently verified timing. EOD availability is not
intraday first-touch evidence; never backdate eligibility. Synthetic simultaneous
completion/assessment/touch is a mathematical boundary, not real NSE/provider evidence.
Authority flags and evidence IDs are future server-owned assertions, not authentication.
No production adapter, READY activation or real signals exist. Acceptance proposes a
new reference at candidate price without a purchase; exits never reset it. Expiry
needs the verified final active-week session, not Friday or a clock. Keep deterministic
event IDs, original gate/timing evidence, chained prior events and frozen output clones.
Seven observations and 256 cumulative events are hard bounds; never silently prune.
Future persistence requires ownership checks and atomic CAS/unique events. Runtime
execution, quantity suggestions, capital, persisted portfolio state and replay remain
separately approved work; pure position/target math is added in Phase 10D below.

Phase 10D adds `positions.createPositionState` and `positions.reducePositionState`
under `position-manual-exact-v1`, additive `contracts/src/positions.ts` and ADR 0014.
Keep owner/portfolio/position/stock identity and frozen execution-unit/corporate-action/
reference/calendar basis explicit. Only manually confirmed, individually evidenced
purchases change quantity; weighted average uses executed-price notional before fees.
Target is exact average Ã— 53/50. New purchases create new target revisions, even when
price is unchanged; old target touches cannot satisfy the new revision. HIGH touches
are observations, never sales. The standard sale needs current target evidence,
manual confirmation, the exact full quantity and an actual fill at/above the target.
No partial/below-target/exceptional-sale path or automatic downside exit is added.
Actual execution text remains unchanged; whole-share quantities are exact strings.
Compare verified RAW bars only in the same actual execution units/epoch; do not
silently compare adjusted historical prices with unadjusted fills or infer conversions.
Use explicit session bounds/as-of instants, never assumed close times or the clock.
All same-day evidence must agree on the session/opening frame under the frozen calendar.
Same-day touch/transaction ordering requires independent evidence; reject unknown
or equal ordering and backdated insertion into assessed intervals. Preserve original
applied command payload/UUID and individual-fill evidence identity on retries. Validate
the supplied bounded 256-event ledger; never prune or silently rewrite transactions.
Every applied command increments position revision, purchases alone target revision.
Frozen proposed state is not proof of ownership or actual execution. No production
provider, API, persistence, UI, quantity recommendation, fee accounting, reinvestment
or replay orchestration is introduced. Closing a position never resets Darvas state.

Phase 10F-2 adds `replay.runReplay` under ADR 0016 and additive replay contracts.
Keep its mode SYNTHETIC_REVISED_HISTORY and all output pointInTimeVerified/actionable/
productionScreeningEnabled flags false. It composes existing calculators/reducers;
never copy formulas, synthesize manual fills or manufacture READY evidence. Synthetic
authority producers stay in excluded tests, with no runtime switch or registration.
Pin analytical ADJUSTED and execution RAW snapshots separately, with explicit reviewed
unit bindings; all evaluation inputs are prefixes through D, including CAR. Hashes/
verification fields are caller-bound synthetic assertions, not real approval or identity.
Preserve the supplied calendar completion watermark; an evaluation request must never
advance it or make a future session complete.
Validate initial full histories via read-only trigger/position/capital helpers. Keep
the accepted reference, executed positions and capital separate. New events need stable
UUIDs, increasing ordinals, monotonic event times and consumed prerequisite IDs; never
sort, infer intraday order, auto-fix late confirmations or turn UNKNOWN into initial state.
Preserve first-touch terminal blocking. Only explicit manual commands change holdings;
only explicit capital outcome commands add reinvestment. Purchase/sale and capital
synchronization must succeed together on local copies. Failures return the last
consistent prefix plus failed/unprocessed input, without partial successful state.
Retain closed position and capital histories; explicit new-position initialization needs
prior full closure/accounting advancement. No automatic quantity execution or cash checks.
Bound replay to 128 envelopes/32 weeks and the documented input/output sizes; preserve
all existing 256/256/128 leaf limits. Stop at capacity without pruning or ID reset.
Disposable governance fixtures have a frozen authorization clock but a real MongoDB
TTL clock. Keep valid fixture sessions unexpired under both; do not relax production
session lifetimes or disable TTL cleanup to avoid a test race.
Do not persist private replay fills/fees/P&L into shared stock replay collections.
Real point-in-time evidence, providers, persistence/API/UI, corrections, checkpoint
compaction and production screening/trading remain separately approved work.

Phase 10E-2 adds the pure `capitalAllocation` engine and additive capital contracts
under `capital-net-third-paise-half-up-v1`; see ADR 0015. Initial positive INR targets
are owner-defined integer-paise strings, never a hardcoded budget or broker cash.
Reuse `positions.validatePositionAccounting` to fold real supplied ledger structure;
neither CLOSED text nor browser identity/verification flags prove actual authority.
Used allocation is confirmed purchase notional plus FINAL actual buy charges. Missing
or incomplete fees are unknown, never zero. Keep negative remaining allocation and
over-allocation warnings without erasing manual fills. Quantity uses exact floor of
(remaining - explicit total-order charge estimate)/proposed price, clamped to zero.
No rate/tick inference, cash solvency check or automatic trade is introduced.
Charges bind position/individual fill evidence, policy, revision and explicit time;
FINAL needs an actual nonnegative amount and evidence, including explicit zero.
Net gain subtracts every actual buy/sell charge from actual full-sale gross gain.
Only an explicit outcome command after validated full manual closure and complete
charges applies max(net,0)/3 once per closed position. Round that increment once
HALF_UP to paise; retain exact fractions and posted-minus-exact difference, with no
fractional-paise pooling. Never round Phase 10D averages/6% targets by this policy.
Outcomes bind exact charge/position/allocation revisions; applied UUID replay is
idempotent and a fresh UUID cannot reapply a closed sequence. New sequences require
completed accounting and explicit advancement; cumulative target persists. Charge
corrections after application require separate reconciliation, not silent rebuilds.
Bound capital history to 128 events and 4,194,304 JSON UTF-16 code units; never prune.
Keep all library output non-actionable; ownership/evidence providers, persistence,
durable CAS, APIs/UI, refunds, corporate actions and downstream rebuilds remain deferred.

CAR policy `car-adjusted-exact-v1` is recorded in ADR 0007. Use completed D and the
inclusive HIGH interval [D-364 calendar days,D], with complete verified coverage.
Equal maximum HIGHs yield ANCHOR_TIE_UNRESOLVED; never choose earliest/latest or use
CLOSE as the anchor. Require consistent approved ADJUSTED HIGH/CLOSE and ten genuine
anchored closes; each newest-ten mean retains its full prefix. Nine exact strict
increases pass, equality fails. Missing inputs cannot become AVOID_HOLD or passing
zeros. CAR rejects future rows. Ratios are exact reduced integer strings; recurring
decimal text is null. Input provenance flags are caller-bound evidence, not approval
authority. Do not claim native spreadsheet parity; tie/header/endpoint fixtures are
still missing. CAR alone implies no combined gate, persistence or runtime integration.

Combined eligibility policy `eligibility-adjusted-exact-v1` is recorded in ADR 0008.
Compose recognized DMA/CAR DTOs; do not duplicate their algorithms or infer CAR
coverage from 200 DMA rows. Require independent valid/complete/fresh readiness,
matching stock/session/published revision/hash/calendar/reference/ADJUSTED versions,
completion/provenance evidence and READY derived processing. DEFERRED/UNKNOWN is
unavailable; do not mutate the persisted DEFERRED-only schema. Lineage/context/ties/
staleness failures take UNAVAILABLE precedence over known-gap INSUFFICIENT_DATA.
Only fully ready calculated negatives are NOT_ELIGIBLE; only BULL plus
BUY_AVERAGE_OUT passes. Retain detailed nested reasons. These additive pure-library
states do not silently replace WAIT_* API/persistence states. Input verification
flags are not authority; no enabled production readiness provider or API/UI adapter exists.

Phase 9E-2 adds read-only published diagnostics under ADR 0009. Reuse the lazy
connection owner's `publishedAnalysisRepository`; the loader owns primary snapshot
transactions and never accepts a supplied session, prepares storage or repairs drift.
Pin and verify the full published generation, with stock, references/control and
allowlisted source receipts in the same snapshot. Frozen DTOs are not provenance
authority. Keep family/uploader/worker metadata out of analysis evidence. Unknown
storage prerequisites produce load failures, not empty history or fabricated lineage.

`analysis.analyzePublishedSnapshot` is pure. Server-provided time/reference context
has no wall-clock/EOD defaults. Latest-session-only evaluation rejects future
publications and reassesses stale/unknown freshness. Never fall back to old price
dates or turn RAW/BOTH/UNKNOWN into ADJUSTED. Provenance stays literally UNATTESTED,
CAR verification stays false and derived processing stays DEFERRED. Diagnostics
are non-actionable and eligibility UNAVAILABLE, including synthetic passing DMA.
Direct-engine trusted CAR fixtures cannot promote adapter readiness. Real source/
derived-readiness authority, context providers, endpoints, persistence, UI and
schedulers require separate approval.

These are design constraints, not permission to implement deferred features:

- New-entry eligibility requires valid/fresh data AND Bull Run AND CAR Buy/Average
  Out. Legacy 52-week suitability is an independent optional filter.
- Weekly candidates use the prior completed NSE trading week's high. The ignore
  band around the last accepted trigger is inclusive at both Â±2.75% boundaries.
- A qualifying trigger touch is a signal, not an executed trade. Accepted reference
  advances on the signal and persists across completed position sequences.
- Purchases and sales are manually confirmed. No broker execution, compulsory
  stop-loss, forced bearish exit, or assumed fill may be introduced.
- The approved position target is 6% above weighted average executed purchase price.
  One-third of positive net realized capital gain grows the per-stock/per-portfolio
  target once a successful sequence is fully closed.
- Historical replay and source corrections must not silently change real trades
  or live portfolio trigger references.
- Preserve ownership boundaries between shared market data and private portfolios.
- Money crosses HTTP boundaries as decimal strings. Use exact arithmetic for
  financial calculations; do not use binary floating point at rule boundaries.
- NSE session dates are `YYYY-MM-DD` in `Asia/Kolkata`; timestamps are separate UTC
  values. Missing/stale inputs must not become fabricated actionable signals.

## Toolchain and local development

Use the versions pinned in `.node-version`, `package.json`, workspace manifests,
and `pnpm-lock.yaml`. Check those files rather than assuming a global tool version.

- Node.js: 26.13.1 LTS; root engines restrict the supported major to 26.
- pnpm: 12.23.0. Use pnpm only; do not introduce npm/yarn lockfiles.
- TypeScript 6.0.3 and ESLint 9.39.5 are intentional compatibility pins. Recheck
  typescript-eslint and Next's lint-plugin peers before upgrading their majors.
- Do not change the machine's global Node/pnpm installation without authorization.
  An ignored `.tools/` directory may contain checkout-local tools, but fresh clones
  must work using the prerequisites documented in `README.md`.
- Use Windows/PowerShell-compatible commands and cross-platform package scripts.
  Do not assume Bash, WSL, or Unix-only environment assignments.
- For Next.js changes, consult relevant version-matched documentation under
  `apps/web/node_modules/next/dist/docs/` when APIs or behavior are uncertain.
  Keep `agentRules: false` in Next configuration so this root guide remains owned
  by the project rather than regenerated by the development server.

Run from the repository root:

| Command                                | Purpose                                                               |
| -------------------------------------- | --------------------------------------------------------------------- |
| `pnpm install --frozen-lockfile`       | Install the existing dependency graph reproducibly                    |
| `pnpm dev`                             | Build shared packages, then watch packages and run both apps          |
| `pnpm dev:web` / `pnpm dev:api`        | Build packages and start one application                              |
| `pnpm build:packages`                  | Emit shared JavaScript and declarations                               |
| `pnpm db:ping`                         | Explicit read-only Atlas connectivity check for `advanced_darvas_dev` |
| `pnpm market-data:migrate-generations` | Explicit offline generation migration; dry-run by default             |
| `pnpm admin:bootstrap`                 | Interactive one-time development Family/Admin initialization          |
| `pnpm typecheck`                       | Check package/app types plus test and tool configuration              |
| `pnpm lint`                            | ESLint with zero allowed warnings                                     |
| `pnpm test`                            | Vitest, React Testing Library, and Supertest checks                   |
| `pnpm build`                           | Production builds in dependency order                                 |
| `pnpm test:e2e`                        | Desktop/mobile Chromium smoke tests with managed local servers        |
| `pnpm format` / `pnpm format:check`    | Format or verify implementation files                                 |

For intentional dependency updates, update manifests and the pnpm lockfile together,
verify peer/engine compatibility, and review install-script policy changes. Do not
disable strict peers, ignore engine failures, or regenerate the lockfile needlessly.

Frontend uses port 3000; Express uses port 4000. Browser calls use relative
`/api/v1` paths, rewritten by Next.js to the server-only `API_INTERNAL_ORIGIN`.
`GET /api/v1/health` must work without MongoDB and return:

```json
{
  "success": true,
  "data": { "status": "ok", "service": "advanced-darvas-api" }
}
```

## Configuration and data safety

- Web loads `apps/web/.env.local`; API loads `apps/api/.env`. Root `.env.example`
  is a reference, not an environment loader. Commit examples only.
- Current defaults keep startup/health functional without actual environment files.
  Auth connects lazily and returns a sanitized 503 when unavailable. Do not require
  Atlas or Resend credentials for isolated tests. Database index readiness is
  verified read-only on first real auth use; HTTP requests never provision indexes.
- Database imports must not open connections. Connect explicitly, close owned
  connections on shutdown, and keep automatic collection/index creation disabled.
  Identity DDL is explicit through `prepareAuthStorage`, used by the bootstrap CLI
  and disposable integration tests. Never use `syncIndexes()` to drop indexes.
- `pnpm db:ping` explicitly loads `apps/api/.env` with Node's environment-file loader
  and reuses the database connection utility. It permits development/test mode only,
  requires `advanced_darvas_dev` in both the URI path and `MONGODB_DB_NAME`, rejects
  placeholders, sends only the `ping` command, and closes the owned connection.
  Keep driver errors and complete URIs out of diagnostic output. This command does
  not create records, models, collections, indexes, or accounts and is never run by CI.
- `pnpm admin:bootstrap` builds the API dependency graph, loads `apps/api/.env`, and
  requires an interactive terminal, no arguments, explicit development mode, and
  `advanced_darvas_dev` in both database settings. Production is refused without a
  bypass flag; it needs separately approved implementation. Never invoke the live
  bootstrap for testing or ask for its password in chat.
- Bootstrap creates only the first Family/Admin in a transaction. A permanent,
  uniquely indexed Family marker arbitrates concurrent attempts; never remove or
  expire it. Pre-existing identity data blocks initialization. Unsupported
  transactions or missing indexes fail closed; retries never overwrite accounts.
- Email identity is trimmed/lowercase and globally unique; dots/plus tags remain.
  User states are ACTIVE/DISABLED per the approved Stage 2 request, superseding the
  older INVITED user state. Family `_id` is the workspace identifier. CLI creation
  leaves `emailVerifiedAt` unset. Roles do not confer private portfolio ownership.
- Passwords use Argon2id (64 MiB, three passes, parallelism one, random 16-byte salt).
  CLI entry is hidden with reveal disabled; no password arguments, persistence or
  logging. Secret fields use default query exclusion and serialization redaction;
  always use `toPublicUser`/the DTO allowlist, including for explicitly selected lean
  records. Token hashes are SHA-256 of opaque 32-byte random tokens, never passwords.
- Session/invitation validity must check expiry and revocation/consumption at use
  time. TTL indexes are asynchronous cleanup, not authorization. Sessions use opaque
  32-byte tokens with SHA-256 hashes in MongoDB, active User/Family checks and fresh
  browser-session tokens at login. Normal absolute lifetime is eight hours; Remember
  Me is seven days with a persistent cookie. Logout revokes before reporting success.
- Auth cookies are HttpOnly, SameSite=Lax, Path=/, host-only, and Secure with `__Host-`
  names in production. Production auth requires HTTPS WEB_ORIGIN and a stable random
  server-only CSRF_SECRET (at least 43 characters). Development uses an ephemeral
  signing secret if absent. Do not weaken production flags for local browser tests.
- GET `/api/v1/auth/csrf` is the approved Stage 3 support endpoint. Signed double-submit
  CSRF tokens bind to an anonymous nonce before login and session hash afterward.
  Mutations require exact configured Origin plus X-CSRF-Token; no CORS credential
  bypass or forwarded-host-derived origin. CSRF tokens may be returned to memory;
  session tokens must never appear in JSON, URLs or logs. Keep request logging redacted.
- Auth uses the API Design's `{data}`/`{error}` envelopes; the legacy health/scaffold
  success discriminator stays intact. Login input validation is distinct from new
  password policy; unknown accounts receive comparable Argon2 verification work.
  Disabled accounts/families receive the same generic credential error.
- Login limits are process-local, per normalized account plus transport-IP backstop.
  Keep proxy trust disabled unless topology is explicitly verified. Behind Next,
  IP backstops can be shared; these limits are not a distributed production defense.
- The workspace Server Component forwards cookies to Express using a server-only
  fixed API origin and no-store fetch. Never grant access based on cookie existence
  or a client-side guard. Failed backend validation renders no private user content.
- `requireAuthenticated` establishes request-scoped identity through the existing
  live session lookup, including active User/Family checks. Use `authenticatedUser`
  to read it; `response.locals`, headers, query and body identity are not proof of
  authentication. `requireActiveAccount` and `requireAdmin` fail closed without
  that context. Current roles are reloaded on each protected backend request.
- Use `privateResourceScope` for future owner-constrained reads and writes, with
  authorized parent IDs and family constraints where supported by the collection.
  `authorizeOwnedResource` checks server-loaded metadata and gives Admin no
  ownership bypass. Return 401 for invalid authentication, 403 for role denial,
  and 404 for inaccessible private resources per the authoritative API Design.
- Private pages call `requireCurrentUser` at the page/data boundary. A shared
  layout alone does not protect child rendering or RSC payloads. Backend outages
  render only unavailable feedback; framework redirects must propagate normally.
- The private layout validates identity for shell chrome and passes only display
  name and role to client controls. Keep page-level and API guards when adding routes:
  Next layouts persist across client navigation, and menu visibility grants no access.
  Shell popovers/sheets must retain focus trapping where modal, Escape dismissal,
  focus restoration and accessible labels. Desktop starts at 1024px; smaller screens
  use safe-area-aware bottom navigation and More. Use account-menu Logout rather
  than duplicating the authentication flow. Public-page CSS must remain unchanged.
- Never expose server configuration through `NEXT_PUBLIC_*` or log credentials,
  raw environment objects, request bodies, cookies, or private financial records.
- Invitation contracts are recorded in `docs/adr/0001-family-invitations.md` as
  explicitly approved amendments. Use the existing `/api/v1/invitations` routes,
  POST verification/acceptance, and family-scoped Admin revoke/resend operations.
  Sharing a CSRF context across auth and invitation routers is mandatory.
- Invitation tokens are opaque 32-byte values, SHA-256 hashed, single use and valid
  for exactly 72 hours. Registration derives family/email from the invitation,
  always creates an ACTIVE MEMBER and never issues a session. Current family and
  issuing Admin status are validated. Existing accounts are never transferred.
- Resend creates a replacement row because token hashes remain immutable; old links
  stop working. Keep persisted recipient cooldowns/quotas across replacements and
  transactionally arbitrate acceptance versus revoke/resend. TTL is only cleanup.
- Invitation retention uses purgeAt, 90 days after expiry. `invitations:prepare`
  defaults to a dry-run, requires explicit --apply and refuses production. Never
  drop unrelated indexes or run identity DDL from HTTP/startup. Login readiness is
  independent of invitation index migration. See README for the operator workflow.
- Resend delivery uses server-only RESEND_API_KEY/RESEND_FROM_EMAIL and WEB_ORIGIN.
  RESEND_FROM_EMAIL is the canonical bare-address setting. Development uses
  onboarding@resend.dev; the adapter adds the Advanced Darvas Box display name.
  Production needs an address on a verified sender domain. Restart the backend
  after local environment changes, and keep real provider sends separately approved.
  Synchronous sending with persisted delivery states is the approved temporary
  exception to the future outbox design. ACCEPTED means provider acceptance, not
  inbox delivery. Never persist email bodies or recoverable invitation tokens.
- Use fragment invitation links, remove the fragment after reading into memory,
  send tokens only in JSON request bodies, and apply no-referrer on the acceptance
  page. Do not add analytics or tracking to invitation links. All automated email
  delivery must be mocked; test setup never returns tokens in API JSON responses.
- Use dedicated development/test databases for authorized integration work. Do
  not run migrations, seed data, or perform writes against production implicitly.
- Preserve generated request IDs, centralized errors, security headers, request
  size limits, and structured redacted logging when extending the backend.

## Verification and working practices

- Inspect branch/status and relevant files before editing; preserve unrelated work.
- Make focused changes within the requested scope. Ask questions only for unresolved
  choices that materially affect the work and cannot be resolved from the baseline.
- Run checks appropriate to the change. For application/dependency changes, run
  `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, and `pnpm format:check`.
  Documentation-only changes normally need formatting and diff checks, not app tests.
- On memory-constrained Windows machines, run full Vitest, production builds and
  compiled Playwright sequentially. `pnpm test --maxWorkers=1` and
  `pnpm test:e2e --workers=1` reduce concurrent load. Do not weaken production
  transaction budgets or silently skip security tests to hide resource failures.
- Resolve insufficient fixture disk space with a spacious task-owned local temporary
  directory and task-local TEMP/TMP settings. Preserve test/production budgets and
  application database configuration. Verify owned paths before cleanup; preserve
  unrelated temporary files and processes.
- Add or update meaningful tests for changed behavior. Do not create dummy checks,
  empty success scripts, invented golden data, or unnecessary implementation mirrors.
- Database integration tests start a test-owned loopback MongoDB replica set using
  `mongodb-memory-server-core` and pinned MongoDB 8.2.6. First use downloads and
  checksum-verifies a binary under ignored `node_modules/.cache/mongodb-binaries`.
  They generate `advanced_darvas_test_<uuid>` databases and never read app `.env`
  or Atlas settings. Disposable process launch allows 60s for Windows startup;
  this is separate from unchanged transaction, parser and individual-test budgets.
  Keep ownership/loopback guards before cleanup; do not replace
  the harness URI with a development/production URI or silently skip security tests.
- Playwright uses `test:auth-server`, a disposable replica set and synthetic account.
  Its helper never loads app `.env` and must not be used for manual development
  sign-in. Compiled-app tests use compiled Express code with HTTP test cookie flags;
  secure production attributes are tested separately. Optional E2E_WEB_PORT and
  E2E_API_PORT keep default 3000/4000; preserve unrelated processes. Local browser
  caches may be selected through PLAYWRIGHT_BROWSERS_PATH without committing paths.
- Authorization fixtures in `apps/api/tests/authorization-fixture.ts` compose test
  routes outside production server composition and builds. The test-only session
  setup issues cookies for isolated synthetic identities, never tokens in JSON.
  Never mount these routes in the real application or use them for manual sign-in.
- Invitation fixtures add synthetic link setup and a fake email sender only in the
  disposable test server. Cookie-context application instances isolate browser
  rate-limit budgets, including SSR cookie forwarding, without changing production
  limits. Keep that dispatcher under `apps/api/tests`, never production composition.
- Production Playwright startup rebuilds the frontend under its selected
  API_INTERNAL_ORIGIN before `next start`. Keep build/start origins identical:
  changing only startup environment does not replace compiled rewrite destinations.
- For UI/proxy/theme changes, run Playwright, review desktop/mobile behavior, and
  check for overflow. Preserve light/dark/system themes and emerald visual tokens.
  Public-page checks include 360/390px mobile, tablet, and 1440px desktop, the static
  preview disclaimer, functional navigation, and absence of runtime data calls.
  Login checks cover inline validation, password visibility, Remember Me, truthful
  submission feedback, and disabled native submission without JavaScript.
- Playwright requires Chromium (`pnpm exec playwright install chromium`) and owns
  ports 3000/4000 during tests. Stop only task-owned development processes; never
  kill an unrelated process just to free a port. Use `E2E_PRODUCTION=1` through the
  shell's environment syntax to test compiled apps after `pnpm build`.
- CI currently runs on pushes to `main` and on pull requests, on Linux and Windows;
  Linux also exercises compiled-app Chromium tests. A direct `dev` push alone does
  not currently trigger this workflow. Do not claim remote CI passed without evidence.
- Report actual checks and failures accurately. Never claim an application is
  running without checking it, and state whether task-owned servers were left running.

## Git workflow and maintaining this guide

- `main` is the stable baseline; development work currently uses `dev`. Inspect the
  active branch rather than switching or discarding changes automatically.
- Commit, push, open a PR, merge, or deploy only when requested or already authorized
  for the current task. An earlier task-specific push is not blanket permission.
- Before committing, review staged paths/diffs. Exclude `.tools`, `node_modules`,
  `.next`, `dist`, test reports, actual environment files, and secrets. Preserve the
  approved specifications exactly unless a specification change is requested.
- Never force-push, rewrite shared history, or modify `main` as a routine shortcut.
- Update this guide with relevant workflow/architecture changes in the same task.
  Remove obsolete instructions as features arrive. Do not turn it into a work log,
  copy transient test counts, or record credentials and machine-specific state.

## Declared sequence advancement (Phase 11D-4C-3 stage 1)

Reuse ADR 0024 and `declaredSequences.advanceSequence`. The owner-private advance-sequence
POST returns 200 with exact original receipt replay. Revalidate applied declared
capital from retained sequence evidence; newer control sequence/pointer values are
not historical financial proof. Current controls require the exact original applied
state or one verified advancement event/receipt. Keep all old reads and receipts usable.
The legacy policy advances sequence 1 to 2 only; the successor extension is defined
below under ADR 0029. Legacy advancement clears currentPositionId, preserves both target
amounts and trigger state, and increments only stock stream/financial/allocation
revisions plus the technical parent mutation fence. Zero-growth applied outcomes qualify.
Require ACTIVE server-approved identity matching the retained fingerprint; unchanged
frozen snapshots are allowed and mismatches require review. No trade/position/outcome
is created. Stage 2 permits separately validated second-sequence purchases; ADR 0028 separately
adds successor capital, and ADR 0029 separately adds advancement to sequence 3.
Storage v7 adds guarded Event/Receipt variants and one unique prior-position advance
index; v6-to-v7 preparation is explicit dry-run/apply only. No automatic DDL, Atlas writes,
pruning, new cash rules, trigger acceptance or strict-reducer evidence bypass.

## Declared successor purchases (Phase 11D-4C stage 2)

Reuse ADR 0025, `declaredSuccessorPurchases.foldSuccessorPurchases` and storage v8.
The separate OPEN-only sequence-2 policy reuses the private exact purchase kernel;
legacy schemas and strict evidence reducers stay unchanged. Keep the canonical
purchase request and return the matched successor 201 DTO variant. New origins are
server-derived from complete predecessor closure/charge/capital and advancement
proof. Require fresh compatible declared units and current ACTIVE approved identity
matching the retained fingerprint. Unknown units and changed identity fail closed.

Historical reads validate immutable predecessor evidence before current controls;
never recurse from predecessor control into a successor and back into that same
predecessor. Validate all bounded execution/audit histories in the owned snapshot.
Original receipts reconstruct the historical event prefix and return the original
response before checking current revisions/reference approvals. Retain UUID/intent
on uncertain outcomes. Admin has no owner bypass; no client origin or role is trusted.

The first new execution is strictly after the prior sale, possibly before bookkeeping
advancement; recording cannot precede advancement. Local position/target counters
start at zero; stock counters continue from advancement. Targets, allocation and
accepted-trigger references do not change on purchases. No cash-solvency assumption,
synthetic verification or fee estimate is introduced. Keep all existing history,
1 MiB purchase admission, charge replay and transaction budgets without pruning.

Only explicit dry-run-first portfolio preparation recognizes the exact v7-to-v8
validator/index upgrade. Ordinary requests never perform DDL. No preparation against
Atlas is authorized. Sequence-2 charge amendments, dedicated accounting/capital application,
sequence-3 financial operations, reconciliation, UI and screening remain deferred.
Advancement itself is separately governed by ADR 0029. All
new records remain USER_DECLARED, UNVERIFIED, UNASSESSED and non-actionable.

## Declared successor full sales (stage 1)

ADR 0026 adds the separate declared-successor-closure-v1 policy, additive sale/read
DTOs and explicit storage v9. Keep the existing POST /api/v1/trades/sells request.
Require the full quantity at/above the exact current rational target, fresh compatible
declared units, current ACTIVE approved identity matching its retained fingerprint,
and six current revision fences. Preserve original time/price text and every receipt.

The common full-sale validator is unconditional; separate legacy and successor
wrappers retain their own schema/policy boundaries. Never weaken strict evidence
reducers or invent target-touch, calendar, corporate-action or broker verification.
Retain USER_DECLARED, UNVERIFIED, UNASSESSED and false actionability/screening flags.

Closed successor proofs validate predecessor financial evidence, advancement,
successor purchases and one closure/sale/audit before current controls. Pass verified
immutable predecessor evidence forward within the same owned snapshot; do not recurse
or cache across requests. Original purchase receipts reconstruct their OPEN prefixes
rather than being rewritten as CLOSED. Preserve all sequence-1 historical reads.

Closure keeps sequence 2/current-position pointer, allocation amounts, target revision
and accepted trigger. Position, stock stream/financial/allocation and parent mutation
advance atomically with SELL/audit/event/receipt. At-closure accounting stays immutable,
capitalApplied false and netGainAvailability NOT_CALCULATED even when every charge
is FINAL. Sequence-2 charge PATCH, dedicated accounting GETs, capital application,
sequence-3 financial operations, reconciliation, UI and production screening remain blocked.
Advancement itself is separately governed by ADR 0029.

Only reviewed dry-run/apply portfolio preparation may upgrade exact v8 validators
and add the successor single-sale constraint. No automatic DDL, Atlas operation,
record rewriting, TTL, pruning, new dependency or budget increase. Preserve 256 buys
plus one sale per position, 1024 amendments/4194304 charge replay code units, existing
purchase/HTTP bounds and transaction budgets. Use disposable loopback fixtures only.

## Sequence-2 charge accounting

ADR 0027 adds `declared-successor-charge-accounting-v1` for closed sequence-2
charges-only amendments and owner-private current/history accounting. Reuse the
separate successor closure validator, exact common kernel and acyclic complete
charge-history proof. Historical validated identity is sufficient for fees; current
reference checks remain required for new executions and capital operations. A fresh
UUID permits reasoned reaffirmation; the same UUID replays its original response.
Any incomplete charge immediately nulls net gain and both fee totals. Preserve
original executions, closure snapshots and receipts; never include predecessor fees
in successor net. Storage v10 is explicit dry-run-first; no startup/HTTP DDL or
implicit Atlas permission. Retain independent 256+1 execution, 1024 amendment and
4194304 serialized-code-unit bounds for both positions, with unchanged transaction
budgets. Successor capital and advancement are separately governed by ADRs 0028-0029;
sequence-3 financial operations and reconciliation execution remain deferred. No verified executions, screening readiness or actionable signals
are granted by these user declarations.

## Sequence-2 capital application

ADR 0028 adds the separate declared-successor-capital-net-third-paise-half-up-v1
policy and explicit dry-run-first storage v11. Reuse the unchanged capital-outcome
POST/GET request, authorization, revisions, UUID/201 replay and exact common arithmetic.
Validate the entire bounded predecessor/outcome/advancement and successor execution/
closure/charge chain in one owned snapshot. Previous target is the verified carried-
forward target, never the initial allocation or a caller amount. Round only the
successor positive net/3 increment once HALF_UP to paise; zero growth still records
one outcome. Retain immutable closure/assessment/receipt evidence and historic target
controls. Applied successor history remains readable; new fee changes need reconciliation
while original fee receipts replay. Current ACTIVE approved identity is required for
new capital commands; unchanged frozen snapshots are usable, mismatches need review.
Capital application keeps sequence 2/current-position pointer and accepted triggers;
ADR 0029 separately governs pointer clearing and advancement to sequence 3. Sequence-3
financial operations, reconciliation execution, UI and production screening remain deferred. No automatic DDL, Atlas operation,
pruning, new dependency, cash-solvency requirement, verified fill or larger budget.
Use disposable synthetic fixtures and run full tests/build/browser checks sequentially.

## Declared successor advancement from sequence 2 to 3

ADR 0029 adds the separate declared-successor-sequence-advancement-v1 policy and
explicit dry-run-first v12 Event/Receipt variants. The existing POST accepts an
additive expectedSequenceNo 2 branch; preserve the literal-1 legacy contracts and
exact original 200/201 receipts. Derive the policy from complete validated server
history and current controls, never client authority. Require applied sequence-2
capital including zero growth, all six revisions, exact accounting revision, current
ACTIVE approved identity, live ownership and no reconciliation. Preserve unchanged
frozen snapshots; changed fingerprints need review.

Clear the pointer, set sequence 3/NEXT_SEQUENCE_AVAILABLE and increment only stock
stream/financial/allocation and parent technical fences. Keep target amounts,
accepted trigger and closed sequence-2 position/target/accounting revisions. Never
create a position/trade/capital outcome, recalculate profit or round again. The
immutable successor proof and live-control checks are separate and acyclic; every
second advancement requires its retained event/receipt/source/outcome proof. Historical
sequence-1/2 reads and original receipts remain usable after clearing the pointer.
No cross-request trust cache, ignored orphan operations or partial-history shortcuts.
Read batches may retain at most four complete immutable predecessor/successor proofs
within the same owner/family and MongoDB session; attach live controls separately.
Eviction requires reconstruction. Never reuse these proofs across requests or writes.

Existing indexes cover the new operation variant. Preparation recognizes exact v11
metadata only through reviewed dry-run/apply tooling, with no record rewriting or
startup/HTTP DDL. Keep both 256+1 execution/1024 fee/4194304 replay bounds and existing
transaction/commit/input limits. No Atlas preparation in automated work. New fee changes
remain frozen after application; original receipts replay. Sequence-3 purchases,
sales/accounting/capital, later advancement, reconciliation execution, UI and production
screening stay unsupported. Use disposable synthetic fixtures and sequential full checks.

## Declared third-sequence purchases

ADR 0030 records the approved literal sequence-3 purchase policy. Purchase posting
and private reads are implemented and have passed the complete synthetic capacity,
Vitest and compiled browser suites on 7 December 2026; see project status for final
verification gates. Real storage preparation still needs separate approval.
It uses declared-third-sequence-purchases-v1 and
explicit dry-run-first private-portfolio-declared-third-sequence-v13 storage. Reuse
the unchanged buys request and exact purchase kernel; retain separate policies and
an additive 201 response. Derive the complete two-predecessor origin server-side in
one owned snapshot. First execution is strictly after the second sale; it may predate
bookkeeping advancement but recording cannot. Require fresh compatible units and
current ACTIVE approved identity matching the retained frozen fingerprint for every
new execution. UNKNOWN units and changed identity fail closed; historical reads and
original receipts preserve their retained evidence.

Only third buys determine its average and exact 6% target. Keep carried targets and
accepted triggers unchanged; retain USER_DECLARED/UNVERIFIED/UNASSESSED and false
screening/actionability. Preserve six revisions, durable UUID replay, ownership even
for Admins, rollback and unknown-commit recovery. Immutable proof reconstruction is
acyclic; live controls/authorization remain separate. Bounded four-entry reuse is
strictly within the same owner/session snapshot, never across requests or writes.

v13 adds OPEN-only third record/receipt variants and a separate partial unique origin
index, with exact v12 recognition through explicit preparation only. No automatic
DDL, record rewrite or Atlas preparation. Retain all three complete histories under
unchanged per-position/input/transaction/commit limits. Capacity failure requires
design review, not pruning, evidence shortcuts or raised budgets. Third sales,
charge changes, dedicated accounting, capital, advancement to 4, reconciliation,
UI and screening remain separately unapproved. Verification results belong in
docs/project_status.md.

Capacity verification must run the complete stateful
`tests/integration/declared-successor-capital-capacity.test.ts` file. Its later
checks depend on earlier explicit transitions; selecting only a third-sequence
case does not construct that history. Retain both original advancement UUIDs,
requests and results, and verify exact replay after the third history reaches
capacity without additional event/receipt/outcome writes. Report synthetic database
startup, planning and native fixture filling separately from each repository call
and the 257th-purchase rejection. Setup totals include setup-contained commands and
must not be added again to their individual timings. Keep all history, input,
transaction, commit, case and hook limits unchanged. A failed setup or filtered
case is not a passing test. Capture the underlying classified exception and timing
when capacity fails; production optimizations require separate review. Milestone
closure requires all requested complete verification gates, not a selected rerun.

## Declared third-sequence closure

ADR 0031 approves declared-third-sequence-closure-v1 and explicit dry-run-first
private-portfolio-declared-third-sequence-closure-v14. Implementation and complete synthetic verification
are locally complete; actual results are recorded in docs/project_status.md.
Real storage activation remains separately approved.
Reuse the unchanged sells request and add only a matched 201/private read variant.
Use the separate third closure wrapper and unchanged exact full-sale validator.
Strict verified-sale reducers retain their independent target-touch evidence gates.

Every new sale requires exact full quantity, at/above the exact current target,
strict execution/recording chronology, fresh declared unit compatibility and ACTIVE
server-approved stock identity matching retained evidence. Keep USER_DECLARED,
UNVERIFIED, UNASSESSED and false screeningReady/actionable. No rounding tolerance,
broker verification, market evidence, fee estimate, cash constraint or stop-loss.

Independently reconstruct OPEN/CLOSED third evidence and all retained predecessors
in one authorized snapshot. CLOSED requires one fully bound sale/event/creation audit/
receipt; OPEN must reject orphan closure evidence. Preserve origin, original purchase
prefix receipt projections and exact older sale/charge/capital/advancement responses.
Attach live closed controls after immutable proof, including predecessor read paths;
do not introduce recursion, partial histories or cross-request caches.

Closure retains target revision, allocation values, sequence 3/current pointer and
accepted trigger. It advances position, stock controls and parent mutation once.
Initial accounting only reports charge-completeness counts with capitalApplied false
and netGainAvailability NOT_CALCULATED, even if every execution charge is FINAL.
Third charge amendments, dedicated net accounting, capital and advancement to 4
remain unsupported. No new accounting route, UI or production screening is enabled.

v14 preserves legacy validators/indexes and adds concrete third closure variants and
a policy-specific unique SELL index; reuse the global single-closure event constraint.
Only exact recognized metadata upgrades through explicit dry-run/apply tooling.
No record rewriting, request/startup DDL or real database preparation in automated work.
Preserve 256+1 per-position executions, both predecessor amendment/replay limits and
all input/transaction/commit/case/hook budgets. Complete capacity verification must
retain 771 executions, two predecessor outcomes, both original advancement receipts,
and exact third purchase/sale receipt replay after closure. Separate setup, operation
and rejection timings; capture a capacity failure and stop for review without raising
limits or pruning history.

## Declared third-sequence charge accounting

Implementation closeout is blocked on capacity verification/design review; see
docs/project_status.md. Do not mark complete, broaden budgets or optimize production
without separate owner review. Real storage activation remains unapproved.

ADR 0032 approves declared-third-sequence-charge-accounting-v1 and explicit dry-run-first
private-portfolio-declared-third-sequence-accounting-v15. Implementation verification
is recorded in project_status.md; real preparation remains separately controlled.
Reuse charges-only PATCH and both current/history accounting GETs, unchanged requests,
same-owner authorization and existing exact net-only replay kernel. Retain literal
third policy/lineage; never relabel a third position as a predecessor.

Use third executions and actual fees only. Any INCOMPLETE charge withdraws both fee
totals, net and classification. All-FINAL revision zero is read-only. Keep original
executions, closure snapshot and responses immutable. Current charge views and versioned
assessments are separate from at-closure accounting. Reasoned reaffirmations consume one
slot under a fresh UUID; original same-intent UUID replay consumes none. Retained fully
validated identity permits historical fees after current identity changes/inactivation;
new executions and supported capital keep their ACTIVE approved-reference checks.

Reconstruct both complete predecessors/advancements and third closure, then all third
charges, audits, receipts and recomputed assessments in one owned snapshot. Separate
historical closure controls from current accounting controls. No recursion, cross-request
trust cache, history truncation or evidence-by-label. OPEN third rejects charge evidence;
third capital/advancement records remain unsupported. Explicit capital sequence guard is
required regardless of complete fees or available net. Third capital, fourth advancement,
reconciliation execution, UI and production screening remain separately unapproved.

v15 adds guarded TradeAudit/Event/Receipt variants and preserves all indexes/legacy
profiles. Only exact recognized v14 metadata may upgrade through explicit dry-run/apply
preparation, never requests/startup/reads. Do not restore incompatible old validators or
rewrite financial evidence. Keep 256+1 executions, 1,024 amendments and 4,194,304 replay
code units independently per position, all transaction/input/case budgets and no pruning.
Complete capacity verification retains 771 executions, 3,072 amendments, two outcomes,
both advancement receipts and original responses. Report setup, operations and rejections
separately. Capture capacity errors/timing and stop for design review without optimization.

## Accounting capacity profiling

The excluded `tests/support/portfolio-capacity-profile.ts` collector is test-only.
`PORTFOLIO_CAPACITY_PROFILE` is read only by test support; it must never become an
application setting or authority switch. Delegate original functions, sessions,
results and errors; preserve all transaction, history, cache and test limits.
Keep bounded timing/cardinality reports in ignored `.tools/`, without raw payloads
or credentials. Client query time is not server execution time; nested inclusive
spans and fixture containers must not be added as independent costs. Disclose
observer overhead and unavailable attribution. Read fixture counts only outside
financial transactions. Capacity failures require capture and the approved stop
gate, never automatic retries. Further profiling runs and production optimizations
need separate owner approval. Profiling success does not close ADR 0032/v15.
