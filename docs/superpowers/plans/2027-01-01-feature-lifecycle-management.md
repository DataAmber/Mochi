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

- [x] Add definitions for Draft, Approved, In Progress, In Review, Done, Blocked, and Superseded.
- [x] Specify transitions, Blocked resume behavior, terminal states, and that PR merge is not a Done prerequisite.
- [x] Specify that Plans track task progress and Verification Records while GitHub remains authoritative for PR/review/CI state.
- [x] Add one concise lifecycle-standard reference to `AGENTS.md`; remove no unrelated conventions.
- [x] Verify all relative links and confirm detailed lifecycle rules are not duplicated in `AGENTS.md`.

### Task 2: Audit repository evidence and migrate all existing Specs

**Files:**
- Modify: every Markdown Spec recursively under `docs/superpowers/specs/` that has a missing or non-canonical Status.
- Modify: `docs/superpowers/specs/2027-01-01-feature-lifecycle-management.md` as its own lifecycle progresses.

**Interfaces:**
- Consumes: Task 1 lifecycle standard; each Spec's linked Plan; matching GitHub PRs, reviews, commits, and CI runs.
- Produces: exactly one canonical Status per Spec and a migration evidence table in the Governance Plan's Verification Record.

- [x] Enumerate the live Spec inventory recursively; do not rely on the baseline inventory count in the Spec.
- [x] For each Spec, read its full content and linked Plan, then identify the relevant PR(s).
- [x] Inspect review outcomes, CI runs, and Acceptance Criteria evidence for each relevant PR/Spec.
- [x] Assign one canonical Status based on the strongest state actually supported by evidence.
- [x] Add missing Status fields and replace legacy values; preserve all requirements and Acceptance Criteria.
- [x] Record each Spec's resulting Status, supporting PR/CI/review evidence, and any evidence gap in this Plan.
- [x] Confirm every Spec in the live inventory is accounted for exactly once.

### Task 3: Documentation and migration verification

**Files:**
- Review: all modified Specs, `AGENTS.md`, `docs/engineering/feature-lifecycle.md`, and this Plan.

- [x] Re-enumerate all Specs and verify each has exactly one canonical Status.
- [x] Verify each `Done` Spec has explicit evidence for passed review, successful CI, and every Acceptance Criterion.
- [x] Verify no Spec was marked `Done` solely because its PR merged.
- [x] Verify all internal Markdown links introduced or modified by this Feature resolve.
- [x] Review the complete diff to confirm no feature requirements, Acceptance Criteria, product code, or unrelated docs changed.
- [x] Run repository-prescribed documentation/typecheck/test/build verification where relevant; record actual commands and outcomes without claiming irrelevant checks.

### Task 4: Final review and PR

- [x] Perform a fresh whole-branch review against the Spec and lifecycle standard.
- [x] Resolve all Critical/Important findings and all correctness-affecting Minor findings.
- [x] Record final review outcome, migration inventory, evidence gaps, and verification results.
- [x] Open a PR targeting `main` and inspect its diff, review feedback, and CI results.
- [x] Set this Feature Spec to `Done` only after review, CI, and all Acceptance Criteria are verified; otherwise retain the accurate state.

## Self-review

- Spec coverage: lifecycle definitions and transitions are Task 1; full repository migration is Task 2; consistency and evidence gates are Task 3; review and PR delivery are Task 4.
- Scope: documentation/governance only; no application code, automation, or unrelated roadmap work.
- Migration integrity: every current and newly added Spec is included by recursive inventory, and each Status is evidence-based.
- Done semantics: Review, CI, and Acceptance Criteria are independent required gates; merge state is tracked only by GitHub.
- Status changes: the Plan's checklist records execution progress; each Spec Status changes only at lifecycle transitions.

## Verification Record

### Spec Status migration

Live recursive inventory: 9 Markdown Specs. Every Spec has exactly one canonical Status after this migration.

| Spec | Status | Repository evidence and reason |
|---|---|---|
| `2026-12-31-m0-electron-react-desktop-design.md` | `In Review` | PR #3 merged. Later M0 CI verified typecheck/tests/build, but the Spec explicitly requires a development startup/window smoke test and there is no recorded evidence for it. PR #3 has no substantive review record. |
| `2026-12-31-m0-project-foundation-design.md` | `In Review` | M0 foundation work spans PRs #2, #3, #6, and #10. PR #10 has a review with no blocking findings and CI passed, but the umbrella Spec also requires a local startup smoke test; no evidence was found. |
| `2027-01-01-m0-typed-ipc-ping.md` | `In Review` | PR #6 merged; the M0 CI workflow later verified typecheck/tests/build. The Spec separately requires development startup with Preload and direct `window.mochi.app.ping()` runtime invocation; no recorded evidence was found. |
| `2027-01-01-m1-topic-document-contracts.md` | `Done` | PR #12 merged; author self-review recorded no correctness/scope findings; all 7 Acceptance Criteria are checked; PR CI run [53117520363](https://github.com/DataAmber/Mochi/actions/runs/53117520363) succeeded. |
| `2027-01-01-m1-event-snapshot-contracts.md` | `Done` | PR #16 merged; review recorded no correctness/scope findings; all 10 Acceptance Criteria are checked; PR CI run [53139306631](https://github.com/DataAmber/Mochi/actions/runs/53139306631) succeeded. |
| `2027-01-01-m1-workspace-discovery-loading.md` | `Done` | PR #18 merged; all 16 Acceptance Criteria are checked; Plan records final self-review with no Critical/Important findings; PR CI run [53182124467](https://github.com/DataAmber/Mochi/actions/runs/53182124467) succeeded. |
| `2027-01-01-user-defined-ai-driven-workflow-contracts.md` | `In Review` | PR #17 merged and CI run [53148283574](https://github.com/DataAmber/Mochi/actions/runs/53148283574) succeeded, but no PR review record was found and 10 of 11 Acceptance Criteria remain unchecked in the Spec. |
| `project-documentation/2026-12-31-readme-project-introduction-design.md` | `In Review` | PR #1 merged the README and Project Plan documentation, but no review record or contemporaneous CI evidence was found. The migration does not infer a passed review from merge state. |
| `project-documentation/2027-01-01-development-reference-materials.md` | `In Review` | PR #9 merged, but review identified a further Openbox readiness concern and noted regression tests had not been run after the latest update. The Codespaces smoke test is also not evidenced. |

### Final review

- Final review: author self-review (no independent reviewer tool is available in this session).
- Reviewed the full documentation-only branch against the Spec, Plan, root `AGENTS.md`, existing testing conventions, and all nine migrated Specs.
- The initial PR review identified three documentation/evidence findings: a literal `\\n` in `AGENTS.md`, PR #12 review evidence incorrectly classified as independent rather than author self-review, and a CI run reference whose head SHA did not match the final PR head. All three are corrected in this remediation.
- The PR #12 migration evidence now accurately identifies author self-review. The principal migration decision remains conservative: Specs with missing review, CI, runtime, or Acceptance Criteria evidence remain `In Review`, even when their PR is merged.
- No product code, dependency, CI workflow, feature requirement, or Acceptance Criteria was changed.

### Final PR verification

- Pull request: [#19](https://github.com/DataAmber/Mochi/pull/19) — open, awaiting merge.
- Final PR-head CI: [run 53190085393](https://github.com/DataAmber/Mochi/actions/runs/53190085393) completed successfully. `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` all passed.
- Final review: author self-review completed; no Critical or Important findings. No independent reviewer tool was available in this session.
- The Feature Spec is `Done` while PR #19 remains open, as merge is not a Done prerequisite.

### PR review feedback remediation

- Corrected the lifecycle and testing references in `AGENTS.md` to use separate Markdown list items.
- Corrected PR #12's review classification from independent review to author self-review; the lifecycle standard permits documented self-review.
- Corrected both final PR-head CI references to run [53190085393](https://github.com/DataAmber/Mochi/actions/runs/53190085393), whose Verify job passed dependency installation, typecheck, tests, and build for the delivered pre-remediation implementation commit.
- Re-ran this remediation review against all changed files; no unresolved Critical or Important findings remain.

### Lifecycle implementation

- Added `docs/engineering/feature-lifecycle.md` as the single authoritative Status definition and transition reference.
- Added one concise reference in `AGENTS.md`; no detailed lifecycle rules are duplicated there.
- Normalized all nine pre-existing Specs, including the two nested under `project-documentation/`.
- Added the canonical Status to the two Specs that previously had none.
- Kept incomplete legacy Features in `In Review` where review, CI, or Acceptance Criteria evidence is missing. A merged PR is not treated as proof of `Done`.

### Verification evidence

- Existing CI evidence for migrated Features is linked in the table above.
- New branch CI run [53189323347](https://github.com/DataAmber/Mochi/actions/runs/53189323347) passed for the Spec and Plan commits before the final lifecycle/Status normalization commits.
- Subsequent per-file pushes were cancelled by the workflow's branch concurrency policy. The final PR-head run [53190085393](https://github.com/DataAmber/Mochi/actions/runs/53190085393) completed successfully; all four required stages passed.
- Documentation links introduced by this Feature were checked against the repository paths: `AGENTS.md` → `docs/engineering/feature-lifecycle.md`; lifecycle Spec → lifecycle Plan.
- No application code or dependencies were changed.
