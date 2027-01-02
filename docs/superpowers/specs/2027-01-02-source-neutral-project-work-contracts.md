# Source-Neutral Project and Work Contracts

- Status: Done
- Date: 2027-01-02
- Issue: [#29](https://github.com/DataAmber/Mochi/issues/29)
- Related Feature: [#30 — Source Adapter and Observation Boundary](https://github.com/DataAmber/Mochi/issues/30)
- Product baseline: Accepted Mochi Product Strategy
- Context: `docs/PROJECT_PLAN.md`

## 1. Intent

Define canonical, versioned Project and Work domain records. A Project is a human-managed goal or initiative. A Work is an independently meaningful outcome within one Project and the primary unit of supervision and acceptance. External systems provide evidence and observations; they do not own Mochi domain identity or automatically determine domain truth.

## 2. Goals

- Define strict version-1 Project and Work contracts with Mochi-owned ULID identities.
- Represent ownership, goals, desired outcomes, scope, constraints, acceptance expectations, dependencies, and timestamps.
- Reuse one provider-neutral Source Record Identity contract across Domain and Integrations.
- Preserve linked-source revision and observation metadata, field-level authority, and unresolved conflicting claims.
- Provide deterministic, pure normalization and explicit validity/completeness/conflict classification.
- Keep existing Topic, Document, Event, Snapshot, and Topic-scoped Workflow contracts unchanged.

## 3. Non-Goals

- GitHub API integration, polling, synchronization, or write-back.
- Provider adapters, connection metadata, credentials, observation envelopes, cursors, or transport semantics (Issue #30 owns these).
- Project/Work persistence, storage migrations, event history, or repository discovery.
- Workflow Definitions/Runs/Stages, AI Executor Tasks, Evidence assessment, Portfolio UI, or generic task tracking.
- Inferring or automatically resolving source authority or conflicting claims.

## 4. Architecture Decision

Versioned Zod contracts live in `@mochi/contracts`; pure domain normalization lives in `@mochi/domain`, with a one-way dependency from Domain to Contracts. Contracts never imports Domain or Integrations.

### 4.1 Shared Source Record Identity (accepted decision A)

The shared contract is `SourceRecordIdentitySchema` in `@mochi/contracts`:

- `providerKey`: non-blank provider namespace key (for example `github`).
- `recordKind`: non-blank kind within that provider (for example `issue`, `pull_request`, or `repository`).
- `externalRecordId`: non-blank provider-scoped record identifier.
- `canonicalUrl`: optional validated HTTP(S) URL when supplied by the provider.

The identity tuple is `providerKey + recordKind + externalRecordId`. URL is descriptive/navigation metadata and is never part of identity or equality. No provider enum is imposed. This is the single identity contract that Issue #30's source-reference and adapter contracts must reuse; Integrations owns provider behavior and observation envelopes, not a second identity definition. The in-progress #30 branch still contains its initial adapter-local reference shape; that shape is transitional and must be replaced with this shared schema before #30 is completed.

A Project/Work `SourceReference` wraps this shared identity with a Mochi-owned ULID `id`, optional non-blank `sourceRevision`, and required UTC `observedAt`. The ULID identifies the local link/claim target; it is not the external record ID. Field authorities and conflict claims reference this local SourceReference ID.

This preserves the package boundary: Domain can use Contracts; Integrations can use Contracts; Domain does not depend on Integrations. Issue #30 remains responsible for provider connection, access/capabilities, retrieval provenance, availability, pagination, and adapter behavior.

## 5. Contract Model

Project and Work records use `schemaVersion: 1` and Mochi-owned ULID `id`. Work requires a `projectId` referencing its parent Project. Existence and graph-level cycle detection are deferred to a repository/collection-aware layer.

Both records define:
- required non-blank `name`, optional `description`;
- optional provider-neutral `owner` (`person`, `team`, or `organization`, identifier, optional display name);
- optional ordered `goals`, `desiredOutcomes`, `constraints`, and `acceptanceExpectations`;
- optional `scope` with ordered `included` and `excluded` statements;
- required `dependencies`, `sourceReferences`, `fieldAuthorities`, and `fieldConflicts` arrays;
- `createdAt` and `updatedAt` in UTC ISO format at millisecond precision, with updatedAt not earlier than createdAt.

A dependency references a Project or Work ULID and a relationship (`depends_on`, `blocks`, `related_to`). Duplicate tuples and direct self-dependencies are rejected. Work parentage is represented only by `projectId`.

A FieldAuthority maps one canonical `fieldPath` to exactly one local SourceReference ID. It must reference a declared source reference; duplicate paths are rejected.

A FieldConflict identifies a field path and at least two claims. Each claim retains a declared SourceReference ID and its original JSON-compatible value; claim source IDs must be distinct. Conflict paths are unique. A conflict remains explicit even when an authority exists; authority does not erase disagreement or mutate canonical values.

## 6. Completeness and Classification

Persisted schemas allow partial business content so unknown information is not fabricated. Structural identity, name, Work parent, timestamps, and metadata arrays remain required.

- Project is incomplete if it lacks non-empty `goals` or `desiredOutcomes`.
- Work is incomplete if it lacks non-empty `desiredOutcomes` or `acceptanceExpectations`.

Classification precedence:
1. Numeric schema version other than 1: `unsupported-version`.
2. Structural/schema failure: `invalid`.
3. One or more field conflicts: `conflicted`.
4. Missing minimum outcome signals: `incomplete`.
5. Otherwise: `valid`.

Conflicted records still report missing minimum fields. Normalization never chooses a conflict winner, supplies missing content, or silently drops invalid input.

## 7. Deterministic Normalization

Expose pure `normalizeProject(input: unknown)` and `normalizeWork(input: unknown)` from `@mochi/domain`.

- Invalid input returns stable issue paths/messages, not a throw or partial record.
- Unsupported numeric versions are reported before version-1 parsing.
- Normalization does not mutate input.
- Sort unordered metadata deterministically: source references by local ID; dependencies by target type, target ID, relationship; authorities by field path; conflicts by field path and claims by source-reference ID.
- Preserve user-authored order in goals, outcomes, constraints, acceptance expectations, and scope statements.
- Do not add defaults, lossy coercions, provider assumptions, or conflict resolution.

## 8. Compatibility and Acceptance Criteria

Existing Topic/Document/Event/Snapshot and Topic-scoped Workflow contracts remain unchanged. No migration is required because Project/Work records are not persisted yet.

- [x] Strict version-1 Project and Work schemas and inferred types are exported.
- [x] Project/Work identity is Mochi-owned ULID, independent of external IDs.
- [x] Work parent and typed dependencies are explicit and validated.
- [x] Provider-neutral owner, goals, outcomes, scope, constraints, and acceptance expectations are represented.
- [x] Domain source references reuse the shared Source Record Identity contract and add local reference identity, revision, and observation time.
- [x] Issue #30 can reuse the same Source Record Identity without Domain depending on Integrations or duplicating identity semantics.
- [x] Field authority and conflicts preserve provenance and validate local references.
- [x] Normalization is deterministic, pure, non-mutating, and non-lossy for accepted input.
- [x] Valid, incomplete, invalid, conflicted, and unsupported-version cases are tested.
- [x] Existing contracts remain compatible and unchanged.
- [x] Required CI matrix, review, and all acceptance checks pass.

## 9. Verification Record

- Baseline inspected: `main` at `fba0bda3653da86942a17f7a1ff42f375899b71c`.
- Root AGENTS.md, Issue #29, Issue #30 and its Approved Spec, Project Strategy, Project Plan, current contracts, package conventions, testing guidance, and CI workflow inspected.
- PR: [#52](https://github.com/DataAmber/Mochi/pull/52), head implementation commit `3654485d71f17a469fde4a52b55aed964d4de16b`.
- Final CI: [Run 53337779565](https://github.com/DataAmber/Mochi/actions/runs/53337779565) completed successfully on Ubuntu 24.04, macOS, and Windows. Ubuntu: contracts 181 passed; storage 89 passed / 1 skipped; domain 14 passed; desktop 42 passed; typecheck, full workspace tests, and desktop build passed.
- Review: documented read-only self-review submitted to PR #52 as review `6591541009`; no Critical, Important, or outstanding Minor findings. The PR was not merged.
- TDD evidence: contract tests were committed first; [Actions run 53335571407](https://github.com/DataAmber/Mochi/actions/runs/53335571407) on test-first commit `01b7d3f43b0431123cfb2bc3648c426630f9c71f` produced the expected RED: 36 new tests failed because schemas/exports were absent while 140 existing tests passed. Domain tests were also committed before implementation, but no separate domain-only RED Actions run was observed.
- No local Git/Shell execution or local test result is claimed.
- The current Issue #30 branch still contains its initial adapter-local identity shape. It must consume this exported `SourceRecordIdentitySchema` before #30 is considered complete.
