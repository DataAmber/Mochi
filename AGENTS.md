# Mochi Development Project

## Repository

https://github.com/DataAmber/Mochi.git

## Project Development Conventions

1. All development work must be based on the actual source code, configuration, and documentation in the GitHub repository.
2. Before starting a development task, read the root-level "AGENTS.md" and follow the project conventions, technical constraints, and development requirements defined there.
3. The project follows Spec-Driven Development (SDD). Specs are the authoritative source for feature requirements, design decisions, and acceptance criteria.
4. Use Superpowers to manage the development workflow. Follow the relevant skills for requirements analysis, design, planning, implementation, testing, and code review.
5. Do not duplicate existing mechanisms, arbitrarily change established architectural decisions, or expand the scope of a task without justification.
6. All implementations must be verified through actual tests or other appropriate validation. Clearly distinguish between implemented, verified, and incomplete work.

## Execution Requirements

- Feature Status definitions and transitions are maintained in [docs/engineering/feature-lifecycle.md](docs/engineering/feature-lifecycle.md). Keep the detailed lifecycle rules there; do not duplicate them in this file.\n- Repository-wide testing conventions and test-runner-specific behavior are maintained in [docs/engineering/testing.md](docs/engineering/testing.md). Keep the detailed rules there; do not duplicate them in this file.

- "AGENTS.md" is the authoritative entry point for project-level development guidelines.
- Specs are the authoritative source for feature-specific requirements and acceptance criteria.
- Superpowers governs the execution of development workflows.
- If repository access or access to relevant documentation is unavailable, explicitly report the limitation. Never assume that files have been read or invent project conventions.

## Core Engineering Principles

### Simplicity First

Choose the simplest solution that correctly satisfies the requirements. Apply this principle to requirements, specifications, architecture, code, documentation, and workflows. Avoid unnecessary features, abstractions, functions, dependencies, complexity, and documentation.

### Incremental Development

- Prefer small, focused, independently verifiable changes. Complete and verify each increment before moving to the next. Avoid implementing future requirements prematurely.

### Knowledge Management

- Establish one authoritative source of truth (SSOT) for every rule, definition, and piece of project knowledge.
- Follow DRY without introducing abstractions merely to remove repetition.
- Document important decisions, constraints, and handoff information in project files rather than conversation or AI memory.

### System Design and Architecture

- Give every module or component clear, focused responsibilities (separation of concerns).
- Minimize unnecessary dependencies between modules (loose coupling).
- Follow established architecture and conventions; introduce a new approach only with good reason.

### Implementation Quality

- Prefer readable, understandable code over clever tricks or unnecessary optimization.
- Never silently swallow errors or permit silent data loss. Handle failures explicitly and preserve data integrity.

## Spec and Branch Lifecycle

- Develop each independent Feature Spec on its own feature branch, created from the latest `main`.
- Keep each feature branch scoped to one independent Spec; do not accumulate unrelated Specs on the same branch.
- After implementation, tests, and code review are complete, proactively open a pull request.
- Merge the completed branch into `main` after pull request review and successful verification.
- Start the next independent Spec only after the previous branch has merged into `main`, and create its branch from the latest `main`.
