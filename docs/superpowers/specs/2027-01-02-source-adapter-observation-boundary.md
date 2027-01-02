# Source Adapter and Observation Boundary

- Status: In Progress
- Date: 2027-01-02
- Issue: [#30](https://github.com/DataAmber/Mochi/issues/30)
- Parent: [#28](https://github.com/DataAmber/Mochi/issues/28)
- Dependency: [#29 — source-neutral Project and Work contracts](https://github.com/DataAmber/Mochi/issues/29)

## 1. Outcome

Establish a minimal, read-only source integration boundary and prove it with GitHub as the first provider. A provider adapter retrieves source records and changes; the integration boundary preserves provider identity, source revision, retrieval time, provenance, access state, pagination progress, and partial failures without making provider identifiers the identity of Mochi domain entities.

## 2. Goals

- Define provider identity, connection capabilities, read permissions, and source-record references.
- Define a provider-neutral observation envelope with source revision, retrieval timestamp, provenance, and availability/access state.
- Define a minimal adapter contract for record retrieval and incremental change enumeration.
- Make pagination/cursor handling, duplicate delivery, retryability, and partial failures explicit.
- Implement a read-only GitHub adapter for repository, issue, pull request, commit, and check/workflow evidence records.
- Keep provider transport and provider payload normalization outside the core Project/Work domain.
- Keep credentials outside persisted connection metadata; accept an injected request/auth boundary.
- Preserve source-owned records separately from Mochi-owned projections, mappings, confirmations, and assessments.

## 3. Non-goals

- Any source write-back, mutation, comment creation, issue editing, or workflow dispatch.
- A general plugin marketplace or speculative provider framework.
- Credential acquisition, OAuth UI, token storage, or secret management.
- Project/Work identity resolution or field-authority policy owned by Issue #29.
- Workflow, Stage, Task mapping, or assessment semantics.
- A full synchronization scheduler, background job system, or durable cursor store.
- Support for providers other than GitHub.

## 4. Design and boundaries

### 4.1 Package boundary

Add `packages/integrations` as a read-only integration package. It may depend on `@mochi/contracts` for shared primitives where appropriate, but it must not depend on desktop UI, Electron, storage internals, or provider-specific assumptions in `packages/domain`.

The integration package owns:
- provider and connection capability contracts;
- source-record references and observation envelopes;
- adapter request/result/error contracts;
- GitHub REST transport and provider-specific record types;
- deterministic mapping of GitHub API responses into source observations.

The Project/Work domain remains the owner of domain identity, relationships, and business semantics. The shared `SourceRecordIdentity` identifies the provider record; the domain's `SourceReference` is a Mochi-owned link that wraps that identity with its own ID and observation metadata. Integration observations are inputs to domain mapping, not canonical Project/Work objects.

### 4.2 Provider and connection

A provider has a stable provider key (for GitHub, `github`), a display name, and declared read capabilities. Connection metadata identifies the provider and connection, exposes granted/readable capabilities and access state, and contains no secret material. Authentication is injected through a request transport/token callback; tokens must not be logged, serialized into observations, or stored in connection metadata.

### 4.3 Source record reference

A source record identity uses the shared `SourceRecordIdentitySchema` from `@mochi/contracts` (introduced by Issue #29): `providerKey`, `recordKind`, `externalRecordId`, and optional `canonicalUrl`. The integration package must not redefine this shape. It is not a Mochi Project or Work ID. Equality/deduplication uses provider key + record kind + external record ID, never canonical URL or display name.

### 4.4 Observation envelope

Every successful observation records:
- source-record reference;
- provider revision/version when available (for GitHub, use stable API revision identifiers such as commit SHA or resource update/version metadata; do not fabricate one);
- retrieval time in UTC;
- provenance (provider, endpoint/resource, and retrieval context);
- availability/access state;
- provider-normalized payload.

Unavailable, deleted, inaccessible, or malformed source records must be represented explicitly as an observation result/error state; they must not be silently omitted or converted into empty successful records. Missing revision remains unknown. GitHub 404 responses are not sufficient to distinguish deletion from a private/inaccessible resource, so they map to availability `unknown`; explicit 401/403 permission failures map to `inaccessible`.

### 4.5 Adapter and incremental retrieval

The adapter exposes read operations for:
- retrieving one record by source reference;
- listing records by supported record kind;
- enumerating changes after an optional opaque cursor.

List/change results include items, an opaque next cursor when more data exists, and explicit completeness/partial-failure information. Cursors are provider-scoped opaque values; consumers must not inspect or construct them. A cursor advances only when the provider response establishes the next page boundary. Duplicate delivery is allowed and expected; consumers deduplicate using source-record reference and revision, not cursor position alone.

A page may return successful observations and item-level failures together. Any page with item-level failures is incomplete and must not advance its cursor; consumers retry from the same cursor, accepting duplicate delivery. A next cursor is emitted only after the current page has been fully processed. A transport/rate-limit/parse failure likewise never advances the cursor. Transient transport/rate-limit failures are distinguishable from permanent permission/not-found/validation failures. Retry-after metadata is preserved when supplied.

### 4.6 GitHub read-only adapter

The first adapter supports read-only retrieval of:
- repository metadata;
- issues (including pull requests as GitHub's issue/PR resource distinction requires);
- pull request metadata and changed-file/commit references where needed;
- commits;
- check runs / workflow-run verification metadata where available.

The adapter uses GitHub REST API through an injected fetch-compatible transport. It supports pagination and rate-limit responses, sends no mutation requests, and does not assume public repositories. Authentication is optional at the transport boundary; private-resource access requires the host to provide authorized credentials. The adapter does not acquire or persist credentials.

GitHub resource IDs and numbers remain provider-scoped source identifiers. They must never be used as global Mochi Project/Work identity.

### 4.7 Dependency on Issue #29

This Feature may be developed in parallel with #29 only at the integration boundary. The adapter contract must not define Project/Work canonical IDs, Project/Work field schemas, source-of-truth field ownership, or domain conflict resolution. After #29 is available, add the narrow mapping seam needed to consume its accepted contracts. If #29 changes a shared primitive, reconcile at integration time rather than duplicating or shadowing it.

### 4.8 Read-only guarantee

All public adapter operations are reads. No mutation method is exposed. Tests must prove the adapter does not issue non-GET requests. Future write-back requires a separate approved Feature and explicit authority, permission, and failure semantics.

## 5. Acceptance Criteria

- [x] Provider, connection, capability, source-reference, observation, cursor, and adapter result contracts are typed and validated.
- [x] Source references are provider-scoped and do not use GitHub identifiers as Mochi domain identity.
- [x] Observations preserve source revision when available, retrieval time, provenance, and availability/access state.
- [x] Missing revision, unavailable access, not-found/possibly-deleted records, malformed payloads, and partial page failures remain explicit; none are silently converted to successful empty data.
- [x] Pagination and incremental cursor semantics are opaque, deterministic, and tested, including duplicate delivery and failed-page cursor behavior.
- [x] GitHub adapter reads the scoped resource set using injected transport/auth and normalizes results into the observation envelope.
- [x] GitHub primary and secondary rate limiting (403/429), retryability, permission errors, not-found/possibly-deleted records, malformed responses, and pagination are tested.
- [x] Automated tests prove that the adapter issues only GET requests.
- [x] No credential is stored in connection metadata, observations, logs, or fixtures.
- [x] Integration package does not depend on desktop/Electron or storage internals.
- [ ] Mapping to Issue #29 Project/Work contracts is reconciled without duplicating domain identity or authority semantics.
- [ ] Applicable CI, typecheck, tests, independent code review, and acceptance verification are recorded before the Spec is marked Done.

## 6. Open implementation choices

The implementer may choose exact TypeScript names and internal file decomposition, provided the boundaries and observable behavior above remain unchanged. Use existing repository conventions (TypeScript, Zod 4, Vitest 5, npm workspaces) and avoid new runtime dependencies unless repository evidence demonstrates a need.

## 7. Parallel development constraint

Issue #30 is dependent on #29, not a fully independent Feature. Parallel work is intentionally limited to the source-adapter boundary and GitHub provider transport/observation envelope. Any code requiring the final Project/Work contract is deferred until #29's approved contract is available. The integration branch must be reconciled with the latest `main` before PR completion.
