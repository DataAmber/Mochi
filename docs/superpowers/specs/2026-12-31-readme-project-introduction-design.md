# README Project Introduction — Mini Spec

## 1. Intent

Create a concise README for developers and potential contributors discovering Mochi on GitHub for the first time.

Its purpose is to explain what Mochi is, what problem it addresses, its core concepts, and its current development status.

## 2. Goals

The README must contain four sections:

1. What is Mochi? — Introduce Mochi as a local-first Markdown change review workspace.
2. The Problem — Explain the need to understand document changes, discuss them in context, and track review progress across topics.
3. Key Concepts — Briefly introduce Topic, Document, Comment thread, and Event.
4. Project Status — Clearly communicate that Mochi is in its early development stage.

Include a simple link to "docs/PROJECT_PLAN.md" at the end. Do not create a separate Documentation section.

## 3. Non-goals

- No installation or setup instructions.
- No contribution guide.
- No detailed architecture or technology stack.
- No duplication of the project roadmap.

## 4. Anti-goals

- Do not present planned functionality as implemented.
- Do not turn README into a second Project Plan.
- Do not introduce product promises beyond the existing project plan.

## 5. Constraints

- "AGENTS.md" defines engineering principles.
- "docs/PROJECT_PLAN.md" is the authoritative source for product direction and scope.
- Keep the README concise and newcomer-friendly.
- Use only confirmed project information.

## 6. Approaches

- Approach A — Concise project introduction (selected): Four sections, with a documentation link at the end. Clear and easy to maintain.
- Approach B — Developer guide: Adds setup and contribution instructions. Not suitable because the application foundation is not yet established.
- Approach C — Comprehensive project documentation: Repeats architecture and roadmap information already maintained in "PROJECT_PLAN.md".

Approach A was selected to preserve a clear single source of truth.

## 7. Acceptance Criteria

- A first-time visitor can understand Mochi's purpose and target problem.
- The four core concepts are explained briefly and accurately.
- The development status is not misleading.
- The Project Plan is easy to find.
- No duplicated or unsupported product commitments are introduced.

## 8. Builder Decisions

The implementation may determine exact wording and concise Markdown formatting, but must preserve the approved four-section structure and all constraints above.
