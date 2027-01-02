# Source-Neutral Project and Work Contracts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add strict, versioned, source-neutral Project and Work contracts plus deterministic domain normalization.

**Architecture:** Keep persisted Zod schemas and inferred types in `@mochi/contracts`; add pure validation/classification/normalization in `@mochi/domain`, which depends one-way on contracts. External records are references, never domain identities. Preserve field-level authority and conflicts explicitly.

**Tech Stack:** TypeScript 5.9, Zod 4, Vitest 5, npm workspaces.

**Spec:** `docs/superpowers/specs/2027-01-02-source-neutral-project-work-contracts.md`

## Global Constraints

- Use strict version-1 Zod contracts; reject unknown keys.
- Use Mochi-owned ULIDs for Project, Work, and SourceReference identities.
- Keep source-system identifiers provider-neutral; do not add GitHub-specific fields or integration.
- Keep existing Topic-scoped Workflow contracts and Event envelopes unchanged.
- Normalization must be deterministic, pure, non-mutating, and lossless for accepted data.
- Missing information is incomplete/unknown, not a fabricated default or validation success.
- Conflicts remain explicit; never silently choose a winner.
- Follow `docs/engineering/testing.md` and the root `AGENTS.md`.

## Review Focus

- Numeric but unsupported schema versions must not be misreported as ordinary malformed records.
- Authority/conflict references must not point to undeclared source records.
- Duplicate source identities, authority paths, dependency tuples, and conflict claim sources must be rejected.
- Normalization must preserve caller input and semantically ordered content.
- Incomplete and conflicted input must retain enough parsed data and missing-field information for callers to make an informed decision.

---

### Task 1: Contract schemas and validation tests

**Files:**
- Create: `packages/contracts/src/project-work.test.ts`
- Create: `packages/contracts/src/project.ts`
- Create: `packages/contracts/src/work.ts`
- Create: `packages/contracts/src/source-reference.ts`
- Modify: `packages/contracts/src/index.ts`

**Interfaces:**
- Produces `ProjectSchema`, `WorkSchema`, `SourceReferenceSchema`, related shared schemas, and inferred exported types.
- Project uses `id`, Work uses `id` and `projectId`; both use shared fields and explicit source metadata arrays.

- [ ] **Step 1: Write schema tests first** in `project-work.test.ts`: valid Project/Work round-trip; reject unsupported schemaVersion, invalid ULIDs, blank names/array entries, malformed timestamps, updatedAt earlier than createdAt, unknown keys, duplicate source identity, duplicate dependency tuple, self-dependency, missing Work projectId, and invalid owner.
- [ ] **Step 2: Add source-reference fixtures** in the test file and assert multiple arbitrary source systems are accepted without provider-specific enums.
- [ ] **Step 3: Test field authority and conflict invariants**: undeclared source reference, duplicate field authority, duplicate conflict path, fewer than two claims, duplicate claim source, and valid conflict values.
- [ ] **Step 4: Run focused RED check**: `npm run test --workspace @mochi/contracts`; expected failure because the new schemas/exports do not exist yet. Record that CI run before implementation.
- [ ] **Step 5: Implement minimal strict shared schemas** in `source-reference.ts`, then Project and Work schemas in focused files. Keep common metadata shared without creating a generic schema framework.
- [ ] **Step 6: Export schemas and inferred types** from contracts `index.ts`.
- [ ] **Step 7: Verify focused contracts tests, typecheck, and full tests** in CI; expected all pass before Task 1 is complete.

### Task 2: Domain normalization and classification

**Files:**
- Modify: `packages/domain/package.json`
- Create: `packages/domain/src/normalization.ts`
- Create: `packages/domain/src/normalization.test.ts`
- Create: `packages/domain/src/index.ts`

**Interfaces:**
- `normalizeProject(input: unknown): ProjectNormalizationResult`
- `normalizeWork(input: unknown): WorkNormalizationResult`
- Result status: `valid | incomplete | conflicted | invalid | unsupported-version`.
- Invalid results expose stable `{ path, message }` issues. Unsupported-version results expose the observed numeric version. Parsed results expose the normalized contract and `missingFields`.

- [ ] **Step 1: Write normalization tests first** for valid, incomplete, invalid, conflicting, unsupported numeric version, and malformed version values; assert exact result shape and classification.
- [ ] **Step 2: Test deterministic ordering** for source references, dependencies, field authorities, conflict entries, and claims while preserving goals/outcomes/scope/constraints/acceptance order.
- [ ] **Step 3: Test immutability** by deep-freezing nested input and asserting it remains unchanged after normalization.
- [ ] **Step 4: Run focused RED check**: `npm test --workspace @mochi/domain`; expected failure because the normalization API does not exist. Record that CI run before implementation.
- [ ] **Step 5: Add the one-way workspace dependency** on `@mochi/contracts` in the domain package.
- [ ] **Step 6: Implement schema dispatch, stable issue projection, completeness classification, and canonical metadata sorting** in `normalization.ts`; do not add defaults or mutate input.
- [ ] **Step 7: Export the normalizers and result types** from `packages/domain/src/index.ts`.
- [ ] **Step 8: Verify domain tests, repository typecheck, full tests, and build** in CI; expected all pass.

### Task 3: Cross-contract fixtures and compatibility verification

**Files:**
- Modify: `packages/contracts/src/project-work.test.ts`
- Modify: `packages/domain/src/normalization.test.ts`
- Modify: `docs/superpowers/specs/2027-01-02-source-neutral-project-work-contracts.md`
- Modify: `docs/superpowers/plans/2027-01-02-source-neutral-project-work-contracts.md`

**Interfaces:**
- Uses the public exports from `@mochi/contracts` and `@mochi/domain`; no private implementation imports.

- [ ] **Step 1: Add explicit representative fixtures** for valid, incomplete, invalid, conflicting, and version-mismatched Project and Work input.
- [ ] **Step 2: Verify conflict values and source provenance survive normalization unchanged.**
- [ ] **Step 3: Verify existing Topic/Document/Event/Snapshot/Workflow tests remain unchanged and passing.**
- [ ] **Step 4: Reconcile every Spec acceptance criterion with its test and CI evidence; update the Verification Record without claiming local command execution.**
- [ ] **Step 5: Run the complete CI matrix on the final implementation head; expected all Linux/macOS/Windows jobs pass.**

## Delivery and Review

- Update the Spec Status to `In Review` after implementation is submitted.
- Open a PR targeting `main`, linking Issue #29 and including scope, verification evidence, compatibility statement, and review focus.
- Re-fetch and inspect the complete PR diff and changed files; perform a separate self-review because no independent reviewer/subagent execution tool is available in this session.
- Fix Critical/Important findings with regression tests; record Minor findings as deferred.
- Mark the Spec `Done` only after review, final CI, and all acceptance criteria are verified. PR merge is not required for Done.
- Do not merge the PR; leave integration to the repository owner.

## Environment Note

The available GitHub integration can create isolated branches, commits, PRs, and inspect Actions results, but this session has no local Git/Shell workspace. TDD RED/GREEN is therefore performed by test-first commits and GitHub Actions runs; if the CI workflow cannot be observed or triggered, report that limitation rather than claiming the test phase was witnessed.
