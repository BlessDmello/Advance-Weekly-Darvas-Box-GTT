# Internal published analysis and readiness

Diagnostics under ADR 0009 remain UNATTESTED, DEFERRED and non-actionable. They do
not adopt the approvals introduced in ADR 0010. `createTrustedReadinessService` is
the separate Phase 9E-3C foundation; see [ADR 0011](../../../../../docs/adr/0011-trusted-readiness-foundation.md).

Compose it with the existing owned connection's governance repository and a trusted
explicit context. Caller input is a stock ID only. Never accept READY, role, asOf,
provider or reference-approval flags from a browser as proof. There is no registered
live completion provider, route, startup execution or enablement setting.

`CompletionAuthorityProvider` is an unimplemented real-provider interface, not a data
fetcher or a VERIFIED flag. A future implementation must independently resolve and
revalidate the entire effective schedule, security CAS applicability, reference
bindings, final EOD artifact, report revision and revocation state. Issuer/version/hash
matching alone is insufficient. Use mocked, clearly synthetic providers in tests.
Do not fetch real NSE data or manufacture a provider from uploaded observations.

Capture publication and governance together through `captureReadiness`. Reuse the
pure prerequisite evaluator and existing exact engines, then perform the bounded
fresh authority/provider/context checks. Never perform writes, DDL, repair or external
effects in assessment transactions. Receipts express one coherent assessment instant;
subsequent consumers must revalidate and must not treat receipts as authorization.

Production output cannot be READY or ELIGIBLE, even with all injected prerequisites
satisfied. The only new READY adapter lives under root tests/support and is excluded
from production exports/builds. Do not import it into application code. Existing
DEFERRED persistence, authentication, ownership, import workflows and UI are unchanged.

Phase 9E-3D end-to-end acceptance is in
`tests/integration/synthetic-screening-acceptance.test.ts`. Its excluded support harness
creates artificial original source CSV, adjustment-methodology and final-EOD artifacts
in an owned temporary archive, hashes the bytes independently and uses the real
artifact verifier with separate synthetic proposer/reviewer identities. Disposable
published generations and calendar references include explicit artificial exceptional
closes; none establish actual NSE facts or adjustment methodology.

The harness calls this production service and revalidates its receipt and current
authority before composing eligibility in test support only. Production still returns
UNAVAILABLE/SCREENING_DISABLED even when synthetic prerequisites pass. Valid negative
DMA/CAR results are distinct from evidence failures. Complete read-only acceptance
must leave every database collection unchanged. Original-byte corruption, publication
or approval races and stale receipts must withhold test eligibility. Keep all harness
imports outside production code, exports and runtime configuration. A coherent receipt
can remain valid at the same instant; it is not a single-use action capability.
