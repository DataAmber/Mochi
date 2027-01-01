# Feature Lifecycle Management Implementation Plan

> **For agentic workers:** Execute this plan task-by-task in the current session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Establish one authoritative Feature Spec lifecycle standard and migrate every existing Spec to evidence-backed canonical Status values.

**Architecture:** Keep detailed lifecycle semantics in `docs/engineering/feature-lifecycle.md` and add only a concise reference in `AGENTS.md`. Update every Markdown Spec recursively under `docs/superpowers/specs/` using repository evidence from linked Plans, GitHub PR reviews, CI runs, and Acceptance Criteria.

**Tech Stack:** Markdown documentation, GitHub repository contents and Pull Request/Actions metadata. No runtime dependencies or application code.

**Spec:** `docs/superpowers/specs/2027-01-01-feature-lifecycle-management.md`

## Global Constraints

- GitHub repository state is the source of truth; inspect current `main`, Specs, Plans, PRs, reviews, commits, and CI evidence.
- Every independent Feature Spec uses its own feature branch from latest `main`.
- `Done` requires passed review, verified CI, and every Acceptance Criterion verified; PR merge is not required.
- Do not change feature requirements, design decisions, Acceptance Criteria, or product code.
- Do not mark a Spec `Done` based only on implementation, PR merge, CI success, or a successful GitHub write.
- Keep lifecycle rules in one authoritative document; do not duplicate detailed rules in `AGENTS.md`.

## Review Focus

- Legacy or missing Status: normalize to exactly one canonical value without inferring completion from the old label.
- Merged PR without recorded review: distinguish merged integration state from evidence that the Review gate passed.
- CI green but Acceptance Criteria not all evidenced: do not mark `Done`.
- Specs with multiple related PRs or documentation-only PRs: map only the PRs that actually implement or approve that Spec.
- Superseded or future-direction Specs: preserve their intent and use `Superseded` only when a replacement decision is explicit.

---

### Task 1: Publish the lifecycle standard and repository entry-point reference

**Files:**
- Create: `docs/engineering/feature-lifecycle.md`
- Modify: `AGENTS.md`

**Interfaces:**
- Produces: canonical Status vocabulary, transition rules, update triggers, and Done evidence requirements.
- `AGENTS.md` points contributors to the lifecycle standard alongside testing conventions.

- [ ] Add definitions for Draft, Approved, In Progress, In Review, Done, Blocked, and Superseded.
- [ ] Specify transitions, Blocked resume behavior, terminal states, and that PR merge is not a Done prerequisite.
- [ ] Specify that Plans track task progress and Verification Records while GitHub remains authoritative for PR/review/CI state.
- [ ] Add one concise lifecycle-standard reference to `AGENTS.md`; remove no unrelated conventions.
- [ ] Verify all relative links and confirm detailed lifecycle rules are not duplicated in `AGENTS.md`.

### Task 2: Audit repository evidence and migrate all existing Specs

**Files:**
- Modify: every Markdown Spec recursively under `docs/superpowers/specs/` that has a missing or non-canonical Status.
- Modify: `docs/superpowers/specs/2027-01-01-feature-lifecycle-management.md` as its own lifecycle progresses.

**Interfaces:**
- Consumes: Task 1 lifecycle standard; each Spec's linked Plan; matching GitHub PRs, reviews, commits, and CI runs.
- Produces: exactly one canonical Status per Spec and a migration evidence table in the Governance Plan's Verification Record.

- [ ] Enumerate the live Spec inventory recursively; do not rely on the baseline inventory count in the Spec.
- [ ] For each Spec, read its full content and linked Plan, then identify the relevant PR(s).
- [ ] Inspect review outcomes, CI runs, and Acceptance Criteria evidence for each relevant PR/Spec.
- [ ] Assign one canonical Status based on the strongest state actually supported by evidence.
- [ ] Add missing Status fields and replace legacy values; preserve all requirements and Acceptance Criteria.
- [ ] Record each Spec's resulting Status, supporting PR/CI/review evidence, and any evidence gap in this Plan.
- [ ] Confirm every Spec in the live inventory is accounted for exactly once.

### Task 3: Documentation and migration verification

**Files:**
- Review: all modified Specs, `AGENTS.md`, `docs/engineering/feature-lifecycle.md`, and this Plan.

- [ ] Re-enumerate all Specs and verify each has exactly one canonical Status.
- [ ] Verify each `Done` Spec has explicit evidence for passed review, successful CI, and every Acceptance Criterion.
- [ ] Verify no Spec was marked `Done` solely because its PR merged.
- [ ] Verify all internal Markdown links introduced or modified by this Feature resolve.
- [ ] Review the complete diff to confirm no feature requirements, Acceptance Criteria, product code, or unrelated docs changed.
- [ ] Run repository-prescribed documentation/typecheck/test/build verification where relevant; record actual commands and outcomes without claiming irrelevant checks.

### Task 4: Final review and PR

- [ ] Perform a fresh whole-branch review against the Spec and lifecycle standard.
- [ ] Resolve all Critical/Important findings and all correctness-affecting Minor findings.
- [ ] Record final review outcome, migration inventory, evidence gaps, and verification results.
- [ ] Open a PR targeting `main` and inspect its diff, review feedback, and CI results.
- [ ] Set this Feature Spec to `Done` only after review, CI, and all Acceptance Criteria are verified; otherwise retain the accurate state.

## Self-review

- Spec coverage: lifecycle definitions and transitions are Task 1; full repository migration is Task 2; consistency and evidence gates are Task 3; review and PR delivery are Task 4.
- Scope: documentation/governance only; no application code, automation, or unrelated roadmap work.
- Migration integrity: every current and newly added Spec is included by recursive inventory, and each Status is evidence-based.
- Done semantics: Review, CI, and Acceptance Criteria are independent required gates; merge state is tracked only by GitHub.
- Status changes: the Plan's checklist records execution progress; each Spec Status changes only at lifecycle transitions.

## Verification Record

(To be completed with actual migration inventory, evidence, commands, results, review outcome, PR, and any unresolved gaps.)
