# Mochi Product Direction & Project Introduction — Design Spec

**Status:** In Review

## 1. Intent

Establish a consistent product definition for Mochi and introduce the project to developers and potential contributors through its GitHub README.

This specification covers two related documentation deliverables:

1. Update "docs/PROJECT_PLAN.md" to reflect the approved product direction.
2. Update "README.md" to introduce Mochi based on that product direction.

"docs/PROJECT_PLAN.md" remains the authoritative source for product direction, scope, roadmap, and engineering principles. The README provides a concise introduction and must not become a second product plan.

## 2. Product Direction

Mochi is:

A local-first workspace for human-in-the-loop collaboration, organized around Topics and centered on reviewing document and file changes.

Mochi addresses the growing gap between content generation and content review.

AI makes it increasingly easy to generate documents, code, and other content. However, generated content still requires human review, contextual feedback, and iterative improvement.

Mochi provides an organized workspace for reviewing changes, exchanging feedback, and managing review activities across multiple Topics.

### Core Product Pillars

#### Topic Management

Organize independent work Topics and manage their review progress through a centralized review board.

#### Document and File Change Review

Help users understand changes, discuss specific content in context, and provide actionable feedback.

#### Human-in-the-loop Collaboration

Support an iterative collaboration model in which humans and external tools can participate in the review and feedback process.

## 3. Project Plan Update

Update "docs/PROJECT_PLAN.md" to make it consistent with the approved product direction.

### 3.1 Product Vision

- Replace the Markdown-only product definition with the approved Mochi product positioning.
- Explain the relationship between Topic Management and Document and File Change Review.
- Describe Human-in-the-loop collaboration as the central working philosophy.
- Preserve the local-first and participant-neutral principles.

### 3.2 Product Scope

- Keep Topic-based organization and the review board as a core product capability.
- Keep document and file change review as the central workflow.
- Clarify that Markdown is the first supported content format, not the permanent product boundary.
- Keep the initial implementation focused on Markdown.
- Treat support for Python, JavaScript, and other text-based formats as possible future extensions, without committing to delivery dates or scope.

### 3.3 Out of Scope

- Remove wording that implies code-file review is permanently outside Mochi's product direction.
- Clarify that code-file review is outside the initial release scope.
- Preserve existing exclusions for agent/session management, automatic external CLI launching, embedded terminals, cloud services, general-purpose code editing, and other unrelated capabilities.

### 3.4 Core Concepts

Retain the four existing concepts:

- Topic
- Document
- Comment thread
- Event

Ensure their descriptions remain consistent with the broader product positioning. Do not introduce additional domain concepts in this documentation change.

### 3.5 Review Model

- Keep Markdown as the first supported format.
- Preserve the existing Markdown rendering, diff, review modes, and comment anchoring direction.
- Avoid introducing language-specific implementation requirements for future formats.

### 3.6 Roadmap

- Preserve the existing milestone structure unless a wording change is required for consistency.
- Keep the Markdown Review milestone as the first implementation of the broader review workflow.
- Keep Topic Management and the review board visible as a core product capability.
- Do not promise delivery dates or additional file formats.

### 3.7 First Usable Release

Preserve the existing first usable release criteria.

The initial release must remain focused on a working Markdown review workflow and Topic-based review management.

## 4. README Update

Create a concise README for developers and potential contributors discovering Mochi on GitHub.

The README must contain four sections:

1. What is Mochi? — Introduce Mochi using the approved product positioning.
2. The Problem — Explain the gap between content generation and the need for review, feedback, and iteration.
3. Key Concepts — Briefly introduce Topic, Document, Comment thread, and Event.
4. Project Status — Clearly communicate that Mochi is in its early development stage.

Include a simple link to "docs/PROJECT_PLAN.md" at the end. Do not create a separate Documentation section.

## 5. Non-goals

- No installation or setup instructions.
- No contribution guide.
- No screenshots or product demonstrations.
- No API documentation.
- No detailed architecture or technology stack in the README.
- No duplication of the project roadmap.
- No implementation or code changes.

## 6. Anti-goals

- Do not describe Mochi as a Markdown-only review tool.
- Do not present future file-format support as already implemented.
- Do not imply that Mochi manages AI agents, sessions, or external CLIs.
- Do not turn the README into a comprehensive product specification.
- Do not introduce product promises beyond the approved product direction.
- Do not unnecessarily rewrite unrelated sections of "docs/PROJECT_PLAN.md".

## 7. Constraints

- Root-level "AGENTS.md" defines the project's engineering principles and documentation workflow.
- "docs/PROJECT_PLAN.md" is the authoritative source for product direction and scope.
- The approved product direction in this specification governs the documentation changes.
- Preserve existing valid architectural decisions, engineering constraints, and security principles.
- Keep the README concise and newcomer-friendly.
- Maintain a single source of truth for product definitions.

## 8. Approaches

### Selected: One integrated documentation specification

Update the existing README Mini Spec to cover both the Project Plan revision and README introduction.

This approach keeps related documentation work under one approved design and avoids maintaining separate specifications for changes that share the same product definition.

The Project Plan remains authoritative; the README communicates its key ideas to external readers.

## 9. Acceptance Criteria

### Project Plan

- Mochi is no longer defined as a Markdown-only review workspace.
- Topic Management and Document and File Change Review are both clearly identified as core product pillars.
- Human-in-the-loop collaboration is clearly expressed.
- Markdown is identified as the first supported format.
- Future file-format support is not presented as an initial-release commitment.
- Existing valid engineering principles and technical constraints remain intact.
- No unrelated product scope or architecture changes are introduced.

### README

- A first-time visitor can understand Mochi's purpose and target problem.
- The relationship between Topic Management and Change Review is clear.
- The four core concepts are explained briefly and accurately.
- The development status is not misleading.
- The Project Plan is easy to find.
- No unsupported product commitments are introduced.

## 10. Builder Decisions

The implementation may determine exact wording, Markdown formatting, and the minimal necessary edits to existing Project Plan sections.

The implementation must preserve the approved product direction, existing valid project constraints, and the acceptance criteria above.

The two deliverables must be consistent with each other.

No implementation work may begin until this specification is approved.
