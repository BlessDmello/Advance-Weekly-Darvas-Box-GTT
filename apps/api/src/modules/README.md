# Application modules

Auth contains hashing, first-Admin bootstrap, login/session/logout services and a
lazy MongoDB runtime. Central middleware validates sessions, active membership and
Admin permissions. Auth's ownership policy supports future owner-constrained queries
and server-loaded resource checks; Admin never bypasses private ownership. Invitations
adds family-scoped issuance/listing, verification, transactional Member acceptance,
revocation and fresh-token resend with synchronous Resend delivery. Password recovery
remains deferred. Owner-private portfolio metadata and initial allocation planning use
the portfolio module (ADR 0018). Financial transaction recording remains deferred.
HTTP requests never provision storage.

Future modules belong here: stocks, imports, screener, signals,
notifications, and reports. Routes call application services; services depend on
repository interfaces and pure strategy-core calculations. Persistence adapters use
the database package. Implement only the separately approved milestone.
