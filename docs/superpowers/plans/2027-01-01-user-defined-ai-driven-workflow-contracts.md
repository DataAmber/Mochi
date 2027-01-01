# User-defined AI-driven Workflow Contracts Implementation Plan

> Execute task-by-task. Keep the change limited to persisted contracts and their tests.

**Goal:** Add strict Workflow Definition, Workflow Run, and Workflow Evaluation contracts to `@mochi/contracts`, and extend the Topic Event union for Workflow execution history.

**Architecture:** Keep the reusable workspace-level Definition separate from Topic-scoped Run and Evaluation records. Reuse existing ULID, UTC timestamp, and Snapshot schemas. Store evaluation history as Event payloads; derive current Step and completion from the latest Evaluation rather than duplicating mutable state.

**Tech Stack:** TypeScript strict, Zod 4, Vitest 5, npm workspaces.

**Spec:** `docs/superpowers/specs/2027-01-01-user-defined-ai-driven-workflow-contracts.md`

## Global constraints

- Add no dependencies.
- Keep persisted objects strict and infer all public types from Zod schemas.
- Do not add a generic workflow engine, branching, loops, parallel execution, AI integration, persistence, replay, UI, or CLI.
- Preserve all existing Event variants.
- Keep evaluation history append-only; do not model evaluation conclusions as irreversible Run fields.

## Review focus

- Empty Step array: reject; a single Step: accept.
- Duplicate Step IDs: reject.
- A non-complete Step followed by another assessment: reject.
- Repeated or cross-Topic document Snapshots: reject.
- Evidence referencing a Snapshot not included in the Evaluation: reject.
- Evidence Document ID differing from the referenced Snapshot: reject.
- Workflow Run and Evaluation must bind to an exact positive Definition version.
- Nested Workflow Event Topic IDs must match the Event envelope.

---

### Task 1: Workflow Definition contract

**Files:**
- Create: `packages/contracts/src/workflow.ts`
- Create: `packages/contracts/src/workflow.test.ts`

**Produces:** `WorkflowDefinitionSchema`, inferred `WorkflowDefinition`, and inferred Step Definition type if useful.

- [x] Write tests for valid one-Step and multi-Step definitions.
- [ ] Write rejection tests for invalid/empty fields, empty Steps, invalid IDs/version, duplicate Step IDs, and unknown fields.
- [ ] Run focused tests and record the expected failure before implementation.
- [ ] Implement the minimal strict schema and public type.

### Task 2: Workflow Run contract

**Files:**
- Create: `packages/contracts/src/workflow-run.ts`
- Create: `packages/contracts/src/workflow-run.test.ts`

**Produces:** `WorkflowRunSchema` and inferred `WorkflowRun`.

- [ ] Test valid Run identity, exact Definition reference, timestamp, and strictness.
- [ ] Reject invalid IDs, unsupported schema version, non-positive Definition version, invalid timestamp, and unknown fields.
- [ ] Implement the minimal schema.

### Task 3: Workflow Evaluation contract

**Files:**
- Create: `packages/contracts/src/workflow-evaluation.ts`
- Create: `packages/contracts/src/workflow-evaluation.test.ts`

**Produces:** `WorkflowEvaluationSchema`, inferred `WorkflowEvaluation`, Step Assessment and Evidence types.

- [ ] Test valid empty initial evaluation and a complete multi-Step evaluation.
- [ ] Test ordered-prefix behavior: completed prefix plus at most one incomplete/blocked assessment.
- [ ] Test unique Step IDs, strict status/rationale fields, Topic ownership of Snapshots, one Snapshot per Document, and evidence-to-Snapshot/Document consistency.
- [ ] Implement the minimal schema with cross-field validation.

### Task 4: Workflow Event variants and public exports

**Files:**
- Modify: `packages/contracts/src/event.ts`
- Modify: `packages/contracts/src/index.ts`
- Modify: `packages/contracts/src/event.test.ts`

- [ ] Add `workflow.started` and `workflow.evaluated` discriminated Event variants.
- [ ] Enforce nested record Topic ID equals Event envelope Topic ID.
- [ ] Test valid variants, mismatched Topic IDs, and strict payload rejection.
- [ ] Export all public Workflow schemas and inferred types.

### Task 5: Verification and acceptance review

- [ ] Run focused Workflow contract tests.
- [ ] Run `npm run typecheck`.
- [ ] Run `npm test`.
- [ ] Run `npm run build`.
- [ ] Review the complete branch diff against every Spec acceptance criterion and non-goal.
- [ ] Record actual CI evidence and limitations.
- [ ] Open a PR targeting `main`; inspect PR diff and CI results.

## Self-review

- Every Spec contract maps to a dedicated task; the Event integration and exports are isolated in Task 4.
- Schema dependencies are acyclic: Workflow Definition is independent; Run is independent; Evaluation depends on Snapshot; Event depends on Run and Evaluation.
- No persistence, state reducer, AI runtime, or UI behavior is included.
- The current Step is derivable: the first unassessed Step, or the single incomplete/blocked Step; all-complete means complete.
- Definition immutability and monotonic version publication are application/storage responsibilities, not schema-only guarantees.


## Verification record

- GitHub Actions PR run: https://github.com/DataAmber/Mochi/actions/runs/53146638814
- Result: `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` all completed successfully.
- Local command execution was unavailable in this session; verification was performed by the repository's GitHub Actions workflow.
- Test files were committed before their corresponding schemas. An assertion-level RED run was not observed, so the RED phase is not claimed as verified.
- Final self-review: all changed files and acceptance criteria were inspected against the Feature Spec. No out-of-scope runtime behavior or dependencies were introduced.
- Independent subagent review was unavailable in this session; this is a documented self-review, not an external approval.
