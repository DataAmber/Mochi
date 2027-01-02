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

- **GitHub Issues are the single source of truth for the canonical Feature backlog and Feature-level scope, dependencies, status, blockers, and progress.** When identifying or selecting the next Feature, inspect the current GitHub Issues directly, including their dependencies and acceptance context, and reconcile them with the actual repository state, Specs, Plans, commits, PRs, and CI/verification results. Do not select work from the Project Plan or `docs/FEATURE_BACKLOG.md` alone.
- **A GitHub Issue is a mandatory entry gate for all development work: no Issue, no development.** Before implementation or other Feature-level engineering work begins, identify the corresponding open Issue and ensure it accurately captures the intended scope, requirements, dependencies, and acceptance criteria. Start development from that Issue—not from a chat request, discussion, Project Plan entry, Spec, or ad hoc task description alone.
- When a user raises a problem, requirement, or idea that may require development, first search the existing Issues. If a suitable Issue already exists, update it to capture the clarified or changed scope and acceptance criteria. If a related Issue exists but does not adequately cover the work, determine whether it should be extended or whether a separate Issue is warranted; avoid duplicate Issues. If no suitable Issue exists, create a new Issue with clear scope and acceptance criteria before starting development.
- Until the relevant Issue has been created or updated and is sufficiently clear, limit work to discussion, investigation, and requirements clarification. Do not begin implementation or make product-code changes. Creating or refining the Issue is the required next step, not a reason to silently proceed without one.
- `docs/PROJECT_PLAN.md` defines accepted product direction and broad phases. `docs/FEATURE_BACKLOG.md` is foundational planning context only: its Epic taxonomy, Feature links, and dependency/sequence examples are reference snapshots, not an authoritative or maintained Feature list. If either document conflicts with current GitHub Issues, Issues take precedence.
- Do not create or maintain a parallel Feature backlog in planning documents. Update those documents only when foundational product direction, planning assumptions, or Epic-level rationale changes—not to mirror routine Feature changes or progress.

- Feature Status definitions and transitions are maintained in [docs/engineering/feature-lifecycle.md](docs/engineering/feature-lifecycle.md). Keep the detailed lifecycle rules there; do not duplicate them in this file.
- Repository-wide testing conventions and test-runner-specific behavior are maintained in [docs/engineering/testing.md](docs/engineering/testing.md). Keep the detailed rules there; do not duplicate them in this file.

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
- After the PR is opened and reviewed, perform User Acceptance Testing (UAT) when it is applicable or useful for the Feature. UAT is optional; it does not replace automated tests, required CI checks, or code review. Record relevant UAT results and acceptance in the Issue or PR.
- Merge the completed branch into `main` only after PR review and all required verification checks pass, and after any planned UAT has been completed and accepted. If UAT is not applicable, proceed without it.
- Start the next independent Spec only after the previous branch has merged into `main`, and create its branch from the latest `main`.
