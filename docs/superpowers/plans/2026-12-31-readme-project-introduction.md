README Project Introduction Implementation Plan

«For agentic workers: REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox ("- [ ]") syntax for tracking.»

Goal: Create a concise, accurate README introducing Mochi to first-time GitHub visitors.

Architecture: Documentation-only change. Update the root README using the approved Mini Spec and the existing Project Plan as the authoritative product source.

Tech Stack: Markdown, GitHub.

Spec: "docs/superpowers/specs/project-documentation/2026-12-31-readme-project-introduction-design.md"

Global Constraints

- Follow root "AGENTS.md".
- "docs/PROJECT_PLAN.md" is the authoritative source for product direction and scope.
- Keep the README concise and newcomer-friendly.
- Do not present planned functionality as implemented.
- Do not duplicate the Project Plan.

Review Focus

- Planned capabilities must not be presented as shipped features.
- Product descriptions must not exceed the approved scope.
- Topic, Document, Comment thread, and Event must match the Project Plan definitions.
- The local-first positioning must be accurate.
- The Project Plan link must resolve to the correct repository file.

---

Task 1: Update the Project README

Files:

- Modify: "README.md"
- Reference: "docs/PROJECT_PLAN.md"
- Reference: "docs/superpowers/specs/project-documentation/2026-12-31-readme-project-introduction-design.md"

Interfaces

- No code interfaces are consumed or produced; this is a documentation-only task.

Requirements:

- [ ] Step 1: Update "README.md" with exactly these four main sections:
  
  - What is Mochi?
  - The Problem
  - Key Concepts
  - Project Status

- [ ] Step 2: Introduce the four core concepts accurately:
  
  - Topic
  - Document
  - Comment thread
  - Event

- [ ] Step 3: Describe Mochi as a local-first Markdown change review workspace. Explain its purpose without introducing unsupported product promises.

- [ ] Step 4: Clearly state that Mochi is in early development. Distinguish product direction from implemented functionality.

- [ ] Step 5: Add a relative link to "docs/PROJECT_PLAN.md" at the end. Do not create a separate Documentation section.

- [ ] Step 6: Review the README against every acceptance criterion in the Mini Spec.

- [ ] Step 7: Verify the changes.

Run:

"git diff --check"

"test -f docs/PROJECT_PLAN.md"

Expected: Both commands exit successfully. Manually inspect the README diff to confirm the four-section structure, accurate terminology, development status, and link.

Note: This is a documentation-only change. No application test suite is required.

- [ ] Step 8: Commit the change.

Suggested commit message:

"docs: introduce Mochi in README"
