# Database package

This package owns explicit Mongoose lifecycle, identity/market/private models and
audited repositories. Applications reuse their existing connection owner; registration
and ordinary reads never prepare storage. See the root guide and operator runbooks
for market preparation, reference governance and approval boundaries.

## Private portfolio foundation

[ADR 0017](../../docs/adr/0017-private-portfolio-storage-foundation.md) defines the
Phase 11B scope. `createPortfolioModels` registers ten named collections without
automatic DDL. Ordinary document/query/bulk writes are blocked, including new saves.
Only the reviewed repository adapter writes supported metadata/control state.

`createPortfolioRepository(connection)` accepts the existing owned connection.
Callers supply the server-side session-token hash; the repository derives owner/family
from a live active Session/User/Family in each transaction. Both roles remain private
owners. Existing-resource queries, audit reads and recovery are parent scoped.
Do not accept identity/verification flags from HTTP clients or expose the generic
internal record DTOs directly through future routes.

Supported methods are create/rename portfolio, create an empty stock stream and
advance its technical fence, plus bounded owner-private reads. Empty streams have
null allocation targets and UNKNOWN trigger history. There are no financial posting,
accepted-trigger, charge, capital-outcome or reconciliation execution methods.

Retain one UUID and exact parsed intent for each logical command. Exact retries
return the original committed outcome before stale-revision checks; changing payload
with the same key conflicts. Unknown commit outcomes require the same key/intent
and durable receipt recovery, never a new key or inferred success. CREATE uses a
server-derived owner/family/key parent ID so recovery never needs an unscoped receipt
lookup. Receipts/events are retained without TTL. Keep all transaction operations
sequential and free of external I/O.

## Explicit storage lifecycle

The following commands are operator procedures, not application/test startup steps:

```powershell
pnpm portfolio:prepare
pnpm portfolio:prepare --apply
```

The first is dry-run. The second mutates collection/index metadata only after explicit
operator review. Both use `apps/api/.env` through the established loader and are
development-only. Do not invoke them against Atlas during automated work; approval
for implementation is not approval to prepare a real database. No financial data
or reference records are seeded. The CLI closes its owned connection.

`inspectPortfolioStorage`/`verifyPortfolioStorage` inspect metadata only, not other
owners' records. Missing storage returns unavailable; verification does not repair.
Conflicting validators, key order, unique/partial indexes and unexpected TTL constraints
require separate migration review. Explicit preparation refuses drift and never drops
indexes or replaces validators. Authentication and health do not depend on private
storage readiness.

Financial values reuse exact contracts: quantities/paise as integer strings, execution
price as Decimal128 with original text, and calculated values as reduced rational
pairs. Technical revision counters remain bounded numbers. Evidence labels/hashes
are representations, not independent execution verification. The Phase 11D
user-declared recording policy and production backup/retention controls remain pending.

## Tests

Contract/model tests and `tests/integration/portfolio-*.test.ts` use artificial values
and owned disposable loopback replica sets. Raw financial record insertion is confined
to these isolated schema/index fixtures; it is not an application posting adapter.
Tests never load the backend environment or access Atlas. Root TypeScript, Vitest,
lint, production build and compiled Playwright checks retain all existing security
and strategy coverage. Current exact results live in the project status record.
