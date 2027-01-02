# Source-Neutral Project and Work Contracts — Implementation Plan

> REQUIRED WORKFLOW: follow Superpowers test-driven development, execute the tasks in order, and verify each increment before continuing.

**Goal:** Add strict, versioned Project and Work contracts, a shared provider-neutral Source Record Identity, and deterministic domain normalization.

**Architecture:** `@mochi/contracts` owns the shared Source Record Identity and persisted Project/Work Zod contracts. `@mochi/domain` depends one-way on Contracts for pure normalization. Issue #30 Integrations also consumes the shared identity from Contracts; it owns adapters and observation behavior. Domain never depends on Integrations.

**Stack:** TypeScript 5.9, Zod 4, Vitest 5, npm workspaces.

## Global constraints

- Strict version-1 schemas; reject unknown keys.
- Project, Work, and local SourceReference IDs are Mochi-owned ULIDs.
- Shared external identity is providerKey + recordKind + externalRecordId; canonicalUrl is optional metadata, not identity.
- Domain SourceReference wraps the shared identity with local ULID, optional revision, and observedAt.
- Do not add provider-specific adapter behavior, connection state, credentials, observation envelopes, or cursors to Domain.
- Keep existing Topic-scoped Workflow contracts and Event envelopes unchanged.
- Normalization is pure, deterministic, non-mutating, and never fabricates or drops accepted information.
- Conflicts remain explicit; never silently select a winner.

## Review focus

- Unsupported numeric versions are not reported as ordinary malformed records.
- Duplicate shared identities, local reference IDs, authority paths, conflict paths, dependency tuples, and claim source IDs are rejected.
- Authority/conflict source IDs must refer to declared SourceReferences.
- URL does not affect source identity equality.
- Ordered business content is preserved while unordered metadata is canonically sorted.
- Domain has no dependency on Integrations.

---

### Task 1 — Contract schemas and validation tests

**Files**
- Create `packages/contracts/src/source-record-identity.ts`
- Create `packages/contracts/src/project-work-common.ts`
- Create `packages/contracts/src/source-reference.ts`
- Create `packages/contracts/src/project.ts`
- Create `packages/contracts/src/work.ts`
- Create `packages/contracts/src/project-work.test.ts`
- Modify `packages/contracts/src/index.ts`

- [x] Write schema tests first for shared identity, SourceReference, valid Project/Work, strictness, ULIDs, timestamps, duplicate source identity, dependency/self-dependency, owner, authority, and conflict invariants.
- [x] Commit tests before implementation and verify the RED run: Actions run `53335571407` on test-first commit `01b7d3f43b0431123cfb2bc3648c426630f9c71f` failed 36 new contract tests because the schemas/exports were absent; 140 existing tests passed.
- [x] Implement shared SourceRecordIdentitySchema with providerKey, recordKind, externalRecordId, and optional canonical HTTP(S) canonicalUrl.
- [x] Implement SourceReferenceSchema as local ULID + shared identity + optional sourceRevision + observedAt.
- [x] Implement strict Project and Work schemas with shared cross-field local-reference and dependency checks.
- [x] Export schemas and inferred types, including Dependency, FieldAuthority, FieldConflict, and FieldConflictClaim.
- [x] Verify focused contracts tests, typecheck, and full tests.

### Task 2 — Domain normalization and classification

**Files**
- Modify `packages/domain/package.json`, `packages/domain/tsconfig.json`, and matching workspace entry in `package-lock.json`
- Create `packages/domain/src/normalization.ts`
- Create `packages/domain/src/normalization.test.ts`
- Create `packages/domain/src/index.ts`

- [x] Write tests first for valid, incomplete, invalid, conflicted, unsupported numeric version, malformed version, stable issues, deterministic ordering, and deep-frozen input immutability.
- [x] Commit tests before implementation. No separate domain-only RED Actions run was observed before the implementation commit; final domain GREEN is verified in the final CI matrix.
- [x] Add the one-way `@mochi/contracts` workspace dependency and the public package entry point/exports.
- [x] Implement schema dispatch, stable issue projection, completeness classification, and canonical metadata sorting.
- [x] Export normalizers and result types.
- [x] Verify domain tests, typecheck, full tests, and build.

### Task 3 — Fixtures and compatibility

- [x] Add explicit representative Project and Work fixtures for valid, incomplete, invalid, conflicted, and version-mismatched input.
- [x] Verify conflict values and source provenance survive normalization unchanged.
- [x] Verify existing Topic/Document/Event/Snapshot/Workflow tests remain unchanged and passing.
- [x] Map every Spec acceptance criterion to implementation/tests/CI evidence.
- [x] Run the complete CI matrix on the final implementation head.

## Delivery and Review

- [x] Update Spec Status to `Done` after implementation, review, and final CI.
- [x] Open PR #52 targeting main, link Issue #29, and state scope, shared identity contract for #30, compatibility, and actual verification evidence.
- [x] Fetch and inspect the complete PR diff and changed files; perform a documented self-review because no independent reviewer execution tool is available.
- [x] Fix Critical/Important findings with regression tests; no remaining findings; record the Issue #30 identity reconciliation as a follow-up owned by #30.
- Mark Spec `Done` only after review, final CI, and all acceptance criteria are verified. Completed: final CI passed on all three OS targets; documented self-review submitted as PR review #6591541009.
- Do not merge the PR.

## Environment

This session had GitHub branch/commit/PR and Actions inspection, but no local Git/Shell execution workspace. Contract tests had a verified RED run (36 failures caused by absent schemas/exports) before implementation. Domain tests were committed before implementation, but no separate domain-only RED Actions run was observed. Final verification is based on the PR Actions matrix, not local command execution.
