# Governance Feature — Feature Lifecycle Management

**Status:** In Progress

## Intent

Define one unambiguous lifecycle for every Feature Spec in Mochi and migrate the repository's existing Specs to that lifecycle.

The repository already treats Specs as the authority for feature requirements and uses separate feature branches and pull requests, but it does not define when a Spec's Status must change or what evidence is required for each state. Existing Specs consequently use inconsistent labels such as `Proposed`, `Approved`, and `Implemented — CI verified; PR pending review`; some have no Status field.

This Feature establishes a single lifecycle contract and applies it consistently to all existing Specs in one migration.

## Goals

- Define the canonical Status values and their exact meanings.
- Define permitted state transitions and the events that trigger Status updates.
- Make `Done` mean that review passed, CI is verified, and every Acceptance Criterion is verified; PR merge is not a prerequisite.
- Keep Spec lifecycle Status distinct from GitHub PR state.
- Establish one authoritative lifecycle document and make `AGENTS.md` point to it.
- Audit and normalize every existing Markdown Spec under `docs/superpowers/specs/`, including nested directories.
- Require evidence-based migration; never infer completion from an old label, a merged PR, or a successful repository write alone.

## Non-goals

- No product or application code changes.
- No workflow automation, GitHub Actions changes, bots, scripts, or status synchronization.
- No changes to Feature requirements, design decisions, Acceptance Criteria, or implementation plans except where needed to record migration evidence.
- No requirement that a PR be merged before its Spec can become `Done`.
- No changes to the existing one-Spec-per-feature-branch and sequential-merge policy.

## Approaches

### 1. Put the complete lifecycle in `AGENTS.md`

This keeps the rule in the entry-point document, but makes that file carry detailed process semantics and weakens the repository's existing separation between entry-point guidance and authoritative engineering references.

### 2. Create a dedicated lifecycle standard and reference it from `AGENTS.md` (chosen)

Create `docs/engineering/feature-lifecycle.md` as the single source of truth. Keep only a concise pointer in `AGENTS.md`. This is consistent with the existing testing convention, whose detailed rules live in `docs/engineering/testing.md`.

The migration is part of this same Feature rather than a separate cleanup task: a lifecycle standard should not be considered delivered while the repository's existing Specs still use ambiguous or missing statuses.

## Canonical Status Values

Every Feature Spec must have exactly one canonical Status value:

| Status | Meaning |
|---|---|
| `Draft` | The Spec is being prepared; its requirements/design/Acceptance Criteria are not yet approved. |
| `Approved` | The Spec is approved and ready for implementation; implementation has not started. |
| `In Progress` | Implementation has started and is not yet ready for formal review. |
| `In Review` | Implementation is submitted for review; review, CI verification, and/or Acceptance Criteria verification is still outstanding. |
| `Done` | Review has passed, CI is verified, and every Acceptance Criterion is verified. The PR may still be open and awaiting merge. |
| `Blocked` | Work cannot proceed because of a specific, recorded blocker. Record the blocker and the state to resume when it is resolved. |
| `Superseded` | This Spec has been replaced by a newer or different approved direction. Link the replacing Spec or decision. |

Do not append PR state, CI state, or free-form progress descriptions to the Status value. Those facts belong in GitHub and the Plan's Verification Record.

## State Transitions

- `Draft → Approved`: requirements, design, scope, and Acceptance Criteria are sufficiently defined and approved.
- `Approved → In Progress`: the Feature branch has been created from the latest `main` and implementation has begun.
- `In Progress → In Review`: implementation is ready, the Feature PR is open, and the change is submitted for review and verification.
- `In Review → In Progress`: review, CI, or Acceptance Criteria verification identifies work that must be corrected.
- `In Review → Done`: review passed, CI is verified successfully, and all Acceptance Criteria have evidence of verification.
- `Any active state → Blocked`: a concrete blocker prevents progress; record the blocker and prior state.
- `Blocked → prior active state`: the blocker is resolved and work resumes.
- `Any non-terminal state → Superseded`: a replacement direction is accepted and linked.

`Done` and `Superseded` are terminal for that Spec. A PR merge does not cause a `Done` Spec to change Status.

## Status Update Rules

- Update Status only when a lifecycle transition occurs, not for every Plan task update.
- Keep the Status field to one canonical value.
- Keep task-level progress in the Plan's task checklist.
- Keep actual commands, test outcomes, CI run references, PR links, and unresolved verification notes in the Plan's Verification Record.
- GitHub remains authoritative for PR state, review submissions, commits, and CI runs. The Spec Status is a concise lifecycle summary, not a replacement for those records.
- Never mark a Feature `Done` solely because implementation is present, a PR is merged, CI passed, or a GitHub write succeeded. All three Done gates—review, CI, and Acceptance Criteria—must be verified.

## Existing Spec Migration

At implementation time, enumerate every Markdown file under `docs/superpowers/specs/` recursively. The current `main` inventory contains nine Specs, including two nested under `project-documentation/`; the migration must use the live repository inventory rather than relying only on this baseline count.

For each existing Spec:

1. Read the complete Spec and its linked implementation Plan, if one exists.
2. Identify the corresponding branch, PR, review outcome, CI runs, and relevant verification evidence where applicable.
3. Check every Acceptance Criterion against available evidence.
4. Assign exactly one canonical Status using the definitions above.
5. Add a missing Status field or replace a legacy Status value without changing the Spec's requirements or Acceptance Criteria.
6. If a state cannot be established from evidence, do not guess. Use the most accurate non-Done state and record the missing evidence or blocker in the migration Verification Record.

The migration must include all existing Specs, not only M1 Feature Specs. It includes M0, project-documentation, and any nested Specs present when the migration runs. The new Feature Lifecycle Management Spec must also use the canonical Status and be updated as this Feature progresses.

## Acceptance Criteria

- [ ] `docs/engineering/feature-lifecycle.md` defines all canonical Status values, their meanings, permitted transitions, and update rules.
- [ ] The definition of `Done` explicitly requires passed review, verified CI, and verified Acceptance Criteria, but does not require PR merge.
- [ ] `AGENTS.md` contains a concise reference to the lifecycle standard and does not duplicate its detailed rules.
- [ ] Every Markdown Spec under `docs/superpowers/specs/` has exactly one canonical Status value.
- [ ] Every migrated Status is supported by repository evidence; no Spec is marked `Done` without all required evidence.
- [ ] The migration Verification Record identifies every migrated Spec and records its resulting Status and any evidence gaps.
- [ ] Existing Feature requirements, Acceptance Criteria, and implementation behavior remain unchanged.
- [ ] Documentation links and references are valid, and the repository's required verification checks pass.
