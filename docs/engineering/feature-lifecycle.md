# Feature Lifecycle

This document is the single source of truth for Feature Spec Status values, transitions, and update rules.

## Status values

Every Feature Spec must contain exactly one Status value from this list.

| Status | Meaning |
|---|---|
| `Draft` | Requirements, design, scope, or Acceptance Criteria are still being prepared and have not been approved. |
| `Approved` | The Spec is approved and ready for implementation; implementation has not started. |
| `In Progress` | Implementation has started and is not yet submitted for formal review. |
| `In Review` | Implementation has been submitted for review, but one or more completion gates remain outstanding: review, CI verification, or Acceptance Criteria verification. The PR may be open or already merged; GitHub PR state is tracked separately. |
| `Done` | Review has passed, CI is verified successfully, and every Acceptance Criterion is verified. PR merge is not required. |
| `Blocked` | Work cannot proceed because of a specific blocker. The blocker and the prior active Status must be recorded. |
| `Superseded` | An explicitly accepted replacement Spec or decision has made this Spec obsolete. Link the replacement. |

Use the exact values above. Do not append PR, CI, or progress descriptions to Status.

## Transitions

- `Draft → Approved`: requirements, design, scope, and Acceptance Criteria are sufficiently defined and approved.
- `Approved → In Progress`: the Feature branch has been created from the latest `main` and implementation has begun.
- `In Progress → In Review`: implementation is ready and submitted for review/verification.
- `In Review → In Progress`: review, CI, or Acceptance Criteria verification finds a change that must be implemented.
- `In Review → Done`: all three Done gates below have passed.
- `Any active Status → Blocked`: a concrete blocker prevents progress; record the blocker and the Status to resume.
- `Blocked → recorded prior Status`: the blocker is resolved and work resumes.
- `Any non-terminal Status → Superseded`: a replacement direction is explicitly accepted and linked.

`Done` and `Superseded` are terminal for that Spec. A new requirement or changed direction requires a new or replacement Spec rather than silently reopening a completed one.

## Done gates

A Spec may be marked `Done` only when all of the following are true:

1. **Review passed:** the implementation has been reviewed against the Spec, Plan, project conventions, and scope. No unresolved Critical or Important findings remain. Record whether the review was independent or a documented self-review.
2. **CI verified:** the applicable required CI workflow completed successfully for the implementation being delivered. Record the workflow run. A successful repository write, merge, or unrelated later run is not by itself proof.
3. **Acceptance Criteria verified:** every Acceptance Criterion has been checked against implementation and evidence. Record the verification in the Plan. Criteria that are not applicable must be explicitly justified rather than silently skipped.

PR merge is not a Done gate. A Feature can be `Done` while its PR is still open and awaiting merge.

## Update rules

- Update Status only when a lifecycle transition occurs, not for every Plan task.
- Keep task-level progress in the Plan's task checklist.
- Keep commands, test outcomes, CI run references, PR links, review outcomes, and unresolved verification notes in the Plan's Verification Record.
- GitHub is authoritative for PR state, review submissions, commits, and CI runs. Spec Status is a concise Feature lifecycle summary, not a replacement for those records.
- Never infer `Done` from implementation presence, a merged PR, a green CI run alone, or a successful GitHub write.
- If evidence is insufficient, use the most accurate non-Done Status. Do not invent missing review, CI, runtime, or acceptance evidence.
- `Blocked` requires a concrete impediment to proceeding, not merely an incomplete checklist or missing historical evidence.
