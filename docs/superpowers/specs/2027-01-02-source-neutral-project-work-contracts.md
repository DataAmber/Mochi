# Source-Neutral Project and Work Contracts

- Status: In Progress
- Date: 2027-01-02
- Issue: [#29 — Define source-neutral Project and Work contracts](https://github.com/DataAmber/Mochi/issues/29)
- Product baseline: [Mochi Product Strategy](./2027-01-02-mobile-first-multi-platform-product-strategy.md) (Accepted)
- Context: [Project Plan §2, §3.2, §5–6](../../PROJECT_PLAN.md)

## 1. Intent

Define the canonical, versioned domain representation of Projects and Works without making any external source system—especially GitHub—their identity or semantic authority by default. A Project is a human-managed goal or initiative. A Work is an independently meaningful outcome within one Project and is the primary unit of supervision and acceptance.

The contracts must preserve source identity, field-level authority, and unresolved disagreement so that later adapters can map records without silently overwriting intent or losing uncertainty.

## 2. Goals

- Define strict, versioned Project and Work records with stable Mochi-owned ULID identities.
- Represent Project/Work relationships, human ownership, goals, desired outcomes, scope, constraints, acceptance expectations, dependencies, and timestamps.
- Represent zero or more external source records using provider-neutral identifiers and optional revision/URL metadata.
- Declare which linked source record is authoritative for each canonical field.
- Preserve conflicting field claims with their source references and original values.
- Provide deterministic normalization that does not mutate input, invent missing values, or discard malformed/conflicting information.
- Distinguish valid, incomplete, conflicting, invalid, and unsupported-version input.
- Include representative fixtures for valid, incomplete, invalid, conflicting, and version-mismatched records.
- Keep existing Topic, Document, Event, Snapshot, and Topic-scoped Workflow contracts unchanged.

## 3. Non-Goals

- GitHub API integration, polling, synchronization, or write-back.
- Provider-specific source schemas or GitHub-specific fields/enums.
- Project/Work persistence, storage migrations, event history, or repository discovery.
- Workflow Definitions/Runs/Stages, AI Executor Tasks, Evidence, assessments, Portfolio UI, or generic task tracking.
- Inferring or automatically resolving source authority or conflicting claims.
- Generating Project/Work IDs from external identifiers.

## 4. Approaches Considered

1. **Put schemas and normalization together in `packages/domain`.** This keeps domain logic together, but mixes persisted wire contracts with domain interpretation and diverges from the existing repository convention where strict versioned Zod records live in `packages/contracts`.
2. **Put schemas and normalization together in `packages/contracts`.** This preserves one package boundary but makes a contract package responsible for semantic normalization and completeness classification.
3. **Versioned Zod contracts in `packages/contracts`; pure normalization in `packages/domain` (selected).** This reuses the established contract boundary and gives domain semantics a provider-neutral home. The small dependency from domain to contracts is one-way; contracts never imports domain.

## 5. Contract Model

### 5.1 Identity and versioning

Project and Work records use `schemaVersion: 1` and a Mochi-owned ULID `id`. An external record identifier is never accepted as the domain `id`. Work requires a `projectId` referencing its parent Project. The schemas validate identifier shape and local invariants; they do not claim that referenced entities exist in a repository or database.

Schema objects are strict: unknown properties are rejected. Version 1 is the only supported version in this Feature. A well-formed record declaring another numeric version is reported as unsupported, not silently parsed as version 1.

### 5.2 Shared fields

Project and Work both define:

- `name` (required, non-blank) and optional `description`.
- Optional `owner`: a provider-neutral owner reference with kind (`person`, `team`, or `organization`), non-blank identifier, and optional display name.
- Optional ordered lists: `goals`, `desiredOutcomes`, `constraints`, and `acceptanceExpectations`. Entries must be non-blank. Their order is preserved.
- Optional `scope` with ordered `included` and `excluded` statements.
- `dependencies`: explicit references to a Project or Work plus a relationship (`depends_on`, `blocks`, or `related_to`). Duplicate dependency tuples and self-dependencies are rejected. Existence/cycle detection is deferred until a collection of records is available.
- `sourceReferences`, `fieldAuthorities`, and `fieldConflicts` (required arrays; empty arrays explicitly mean none declared).
- `createdAt` and `updatedAt` as UTC ISO timestamps at millisecond precision, with updatedAt not earlier than createdAt.

Project may declare dependencies on Projects or Works. Work may declare dependencies on Projects or Works, including Works in another Project. The Work-to-Project parent relationship is represented only by `projectId`, avoiding a duplicated list of Work IDs on Project.

### 5.3 Source identity and authority

A `SourceReference` has its own ULID `id`, a non-blank provider-neutral `sourceSystem`, a non-blank `sourceRecordId`, optional `sourceUrl`, optional non-blank `sourceRevision`, and required `observedAt`. The pair (`sourceSystem`, `sourceRecordId`) identifies an external record within this contract. No closed provider enum is used.

A `FieldAuthority` maps a canonical `fieldPath` to one `sourceReferenceId`. Each authority must reference a SourceReference declared on the same Project/Work record, and a field path may have at most one authority declaration. Authority is field-level: different fields may be authoritative in different linked records.

A `FieldConflict` identifies a canonical `fieldPath` and at least two source claims. Each claim retains its `sourceReferenceId` and original JSON-compatible value. Claim source references must exist on the same record and must be distinct within the conflict. Conflicts are preserved even when a field authority has been declared; declaring authority does not erase disagreement. This Feature does not decide which claim wins or rewrite the canonical field value.

Source references are links, not copies of external records. This Feature does not fetch or synchronize their contents.

### 5.4 Completeness and conflict semantics

The persisted schema accepts partial business content so incomplete source material can be represented without fabricating defaults. Structural requirements (schema version, identity, name, Work parent, timestamps, and explicit metadata arrays) remain mandatory.

The normalizer classifies a structurally valid Project as incomplete when it has no non-empty `goals` or no non-empty `desiredOutcomes`. A Work is incomplete when it has no non-empty `desiredOutcomes` or no non-empty `acceptanceExpectations`. These are minimum outcome signals, not a claim that every optional field is required.

Classification precedence is:
1. Numeric schema version other than 1 → `unsupported-version`.
2. Structural/schema validation failure → `invalid`.
3. One or more declared field conflicts → `conflicted`.
4. Missing minimum outcome signals → `incomplete`.
5. Otherwise → `valid`.

For conflicted records, the result still reports missing minimum fields. The normalizer never selects a conflict winner, supplies missing content, or silently drops invalid input.

## 6. Deterministic Normalization

Expose pure `normalizeProject(input: unknown)` and `normalizeWork(input: unknown)` functions from `@mochi/domain`.

- Valid structural input returns a normalized parsed value and its classification.
- Invalid input returns stable validation issue paths/messages; it does not throw or return a partial record.
- Unsupported numeric versions are reported separately before version-1 parsing.
- Normalization does not mutate the caller's object.
- Canonically unordered metadata collections are sorted deterministically: source references by ID; dependencies by target type, target ID, then relationship; field authorities by field path; field conflicts by field path and their claims by source-reference ID.
- User-authored ordered content lists (goals, outcomes, constraints, acceptance expectations, scope statements) retain their input order.
- No defaults, provider-specific assumptions, lossy coercions, or automatic conflict resolution are introduced.

## 7. Compatibility

The existing Topic/Document/Event/Snapshot and Topic-scoped Workflow schemas remain unchanged. Project and Work are new contract types; they do not reinterpret Topic IDs, Topic ownership, WorkflowRun.topicId, or existing Event envelopes. No migration or backfill is required because no Project/Work records are currently persisted.

## 8. Acceptance Criteria

- [ ] Project and Work have strict, version-1 Zod schemas and exported inferred types.
- [ ] Domain IDs are ULIDs independent of all external source IDs.
- [ ] Work-to-Project parent identity and typed dependency relationships are explicit and validated.
- [ ] Owner, goals, desired outcomes, scope, constraints, and acceptance expectations are represented without coupling to a provider.
- [ ] Multiple source records can be linked; each source record has provider-neutral identity and revision/observation metadata.
- [ ] Field authority maps a canonical field to exactly one declared source reference.
- [ ] Conflicting source claims and their values are preserved and validated.
- [ ] Pure normalization is deterministic, non-mutating, and does not invent or discard data.
- [ ] Valid, incomplete, invalid, conflicting, and unsupported-version fixtures are covered by tests.
- [ ] Existing contracts remain compatible and unchanged.
- [ ] Full CI (focused contracts tests, typecheck, full test suite, build on the configured OS matrix) passes.

## 9. Verification Record

- Repository baseline: `main` at `fba0bda3653da86942a17f7a1ff42f375899b71c`.
- Root `AGENTS.md`, Issue #29, accepted Product Strategy, Project Plan, current contracts, package boundaries, testing conventions, and CI workflow inspected.
- Implementation is restricted to this Feature. GitHub API/branch operations are available, but this session has no local Git/Shell execution workspace; TDD RED/GREEN and final verification will therefore be evidenced through GitHub Actions commits/runs. Local command execution is not claimed.
