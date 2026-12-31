Product Direction and README Update Implementation Plan

«For agentic workers: REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.»

Goal: Align the authoritative Project Plan and public README with the approved Mochi product direction.

Architecture: Documentation-only change. Update "docs/PROJECT_PLAN.md" first as the single source of truth, then update "README.md" to communicate the same direction concisely. No application code or architecture changes.

Tech Stack: Markdown; Git for version control. No new dependencies or tooling.

Spec: "docs/superpowers/specs/project-documentation/2026-12-31-readme-project-introduction-design.md"

Global Constraints

- "docs/PROJECT_PLAN.md" remains authoritative for product direction and scope.
- Mochi is a local-first workspace for human-in-the-loop collaboration, organized around Topics and centered on reviewing document and file changes.
- Topic Management and Document and File Change Review are the two core product pillars.
- Markdown is the first supported format; future formats are possibilities, not commitments.
- Preserve existing valid architectural decisions, engineering constraints, and security principles.
- Keep the README concise and newcomer-friendly.
- Do not introduce unsupported product promises or unrelated scope changes.

Review Focus

1. Markdown-only positioning: Neither document may imply Markdown is the permanent product boundary.
2. Future format commitments: Python, JavaScript, and other formats must not be presented as committed or already implemented.
3. Product pillar balance: Topic Management and Change Review must both remain clearly visible; the board must not be reduced to a secondary feature.
4. External tool boundaries: Do not imply Mochi manages agents, sessions, CLIs, or embedded terminals.
5. Existing constraints and status: Preserve valid engineering/security constraints and accurately describe the project as early-stage.

---

Task 1: Update the Project Plan

Files:

- Modify: "docs/PROJECT_PLAN.md"

Interfaces:

- Consumes: Approved product direction and acceptance criteria from the Spec.

- Produces: The authoritative product definition used by the README update.

- [ ] Step 1: Update Product Vision
  
  Replace the Markdown-only definition with the approved Mochi positioning. Explain the two core product pillars and describe Human-in-the-loop as the collaboration model. Preserve local-first and participant-neutral principles.

- [ ] Step 2: Update Product Scope and Out of Scope
  
  Keep Topic-based organization and the review board as core capabilities. Clarify that document/file change review is central, Markdown is the first supported format, and the initial implementation focuses on Markdown. Clarify that code-file review is outside the initial release, not permanently outside the product direction.

- [ ] Step 3: Review Core Concepts and Review Model
  
  Retain Topic, Document, Comment thread, and Event. Preserve existing Markdown rendering, diff, review modes, and comment anchoring direction. Do not introduce language-specific implementation requirements.

- [ ] Step 4: Review Roadmap and First Usable Release
  
  Preserve the existing milestone structure and first usable release criteria. Keep Topic Management and the review board visible as core capabilities. Do not promise future file formats or delivery dates.

- [ ] Step 5: Review unrelated sections
  
  Confirm architecture, technology direction, data persistence, external tool boundaries, security, and engineering workflow remain unchanged unless a minimal wording adjustment is necessary for consistency.

- [ ] Step 6: Validate and commit
  
  Run "git diff --check".
  
  Manually verify the Project Plan against the five Review Focus items and the Project Plan acceptance criteria in the Spec.
  
  Commit only "docs/PROJECT_PLAN.md".

Task 2: Update the README

Files:

- Modify: "README.md"

Interfaces:

- Consumes: The updated product definition in "docs/PROJECT_PLAN.md".

- Produces: A concise public introduction consistent with the Project Plan.

- [ ] Step 1: Update What is Mochi?
  
  Introduce Mochi as a local-first workspace for human-in-the-loop collaboration, organized around Topics and centered on reviewing document and file changes.

- [ ] Step 2: Update The Problem
  
  Explain the gap between increasingly easy content generation and the continuing need for human review, contextual feedback, and iteration.

- [ ] Step 3: Update Key Concepts
  
  Briefly and accurately explain Topic, Document, Comment thread, and Event. Keep the existing four-concept structure.

- [ ] Step 4: Update Project Status
  
  State that Mochi is in early development. Do not imply planned capabilities are already implemented.

- [ ] Step 5: Preserve the Project Plan link
  
  Keep a simple link to "docs/PROJECT_PLAN.md" at the end. Do not add a separate Documentation section.

- [ ] Step 6: Validate and commit
  
  Run "git diff --check".
  
  Confirm the README has the four required sections, remains concise, and satisfies the README acceptance criteria in the Spec.
  
  Commit only "README.md".

Task 3: Cross-document Acceptance Review

Files:

- Review: "docs/PROJECT_PLAN.md"

- Review: "README.md"

- Reference: Approved Spec

- [ ] Step 1: Verify product consistency
  
  Confirm both documents communicate the same product positioning and the relationship between Topic Management and Change Review.

- [ ] Step 2: Verify scope boundaries
  
  Confirm Markdown-first positioning, no future-format commitments, and no implication of agent/session management.

- [ ] Step 3: Verify change scope
  
  Review the final diff and confirm no unrelated files or architectural decisions were changed.

- [ ] Step 4: Final validation
  
  Run "git diff --check" and inspect the final changes.
  
  Report each acceptance criterion as passed, incomplete, or failed. Do not claim verification without actual results.

---

Expected Deliverables:

- Updated "docs/PROJECT_PLAN.md"
- Updated "README.md"
- Verified consistency against the approved Spec
