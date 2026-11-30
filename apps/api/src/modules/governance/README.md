# Internal market-data governance foundation

See [ADR 0010](../../../../../docs/adr/0010-market-data-approval-authority.md).
There are no mounted approval/analysis routes or production archive configuration.

Use `createMarketGovernanceRepository` with the existing owned database connection.
Mutation identity is derived from live session records; never forward a body role,
reviewer or arbitrary user ID. `createGovernanceArtifactVerifier` takes an operator-owned
SHA-256-to-original-path mapping, copies it into its closure and independently checks
every preserved artifact through the existing bounded reader. Do not populate this
mapping from browser input. Schema/hash validity is not source authenticity review.
The repository default verifier refuses proposals/approvals.

Prepare storage explicitly through `market-data:prepare`; it remains dry-run by
default and creates no grants. Capability provisioning is an OS/operator operation,
not an Admin self-service API. Keep policy files outside Git and grant exact hashes
only after independent evidence review. Real development operations need separate
authorization; automated tests never load app .env or touch Atlas.

Retain one UUID/payload for uncertain operations, and read durable receipts before
further mutations. An idempotent historical approval receipt does not mean that its
approval remains active. Check a fresh authority receipt and revalidate its fences
at the future assessment boundary. Keep all transaction calls sequential and all
artifact I/O outside retried callbacks. No raw database/driver errors enter HTTP
responses or logs in any future route integration.

This module cannot create READY evidence or change diagnostics, publication flags,
market-data imports, user portfolios, trading or email behavior.
