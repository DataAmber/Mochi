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
- Create `packages/contracts/src/source-reference.ts`
- Create `packages/contracts/src/project.ts`
- Create `packages/contracts/src/work.ts`
- Create `packages/contracts/src/project-work.test.ts`
- Modify `packages/contracts/src/index.ts`

- [ ] Write schema tests first for shared identity, SourceReference, valid Project/Work, strictness, ULIDs, timestamps, duplicate source identity, dependency/self-dependency, owner, authority, and conflict invariants.
- [ ] Commit the test-first change and inspect its GitHub Actions run. Record RED only if the focused test job actually fails for missing implementation.
- [ ] Implement shared SourceRecordIdentitySchema with providerKey, recordKind, externalRecordId, optional canonicalUrl.
- [ ] Implement SourceReferenceSchema as local ULID + shared identity + optional sourceRevision + observedAt.
- [ ] Implement strict Project and Work schemas with cross-field local-reference checks.
- [ ] Export schemas and inferred types.
- [ ] Verify focused contracts tests, typecheck, and full tests.

### Task 2 — Domain normalization and classification

**Files**
- Modify `packages/domain/package.json` and matching workspace entry in `package-lock.json`
- Create `packages/domain/src/normalization.ts`
- Create `packages/domain/src/normalization.test.ts`
- Create `packages/domain/src/index.ts`

- [ ] Write tests first for valid, incomplete, invalid, conflicted, unsupported numeric version, malformed version, stable issues, deterministic ordering, and deep-frozen input immutability.
- [ ] Verify a focused RED Actions run before implementation if Actions provides a non-cancelled run.
- [ ] Add only the one-way `@mochi/contracts` workspace dependency.
- [ ] Implement schema dispatch, stable issue projection, completeness classification, and canonical metadata sorting.
- [ ] Export normalizers and result types.
- [ ] Verify domain tests, typecheck, full tests, and build.

### Task 3 — Fixtures and compatibility

- [ ] Add explicit representative Project and Work fixtures for valid, incomplete, invalid, conflicted, and version-mismatched input.
- [ ] Verify conflict values and source provenance survive normalization unchanged.
- [ ] Verify existing Topic/Document/Event/Snapshot/Workflow tests remain unchanged and passing.
- [ ] Map every Spec acceptance criterion to implementation/tests/CI evidence.
- [ ] Run the complete CI matrix on the final implementation head.

## Delivery and Review

- Update Spec Status to `In Review` after implementation is submitted.
- Open a PR targeting main, link Issue #29, and state scope, shared identity contract for #30, compatibility, and actual verification evidence.
- Fetch and inspect the complete PR diff and changed files; perform a documented self-review because no independent reviewer execution tool is available.
- Fix Critical/Important findings with regression tests; record Minor findings as deferred.
- Mark Spec `Done` only after review, final CI, and all acceptance criteria are verified.
- Do not merge the PR.

## Environment

This session has GitHub branch/commit/PR and Actions inspection, but no local Git/Shell execution workspace. Test-first commits plus non-cancelled CI runs are the available RED/GREEN evidence. If Actions cannot provide a reliable run, report that limitation instead of claiming local execution.
