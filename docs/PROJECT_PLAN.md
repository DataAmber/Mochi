# Mochi — Project Plan

> **Plan Version:** 3.0.0  
> **Updated:** 2027-01-02  
> **Baseline:** Contract-driven Personal Work Command Center  
>
> This is the authoritative product direction, scope, domain foundation, roadmap, and delivery principles for Mochi. Feature-level behavior, schemas, architecture decisions, and implementation details belong in separate approved Specs and Plans.
>
> **Versioning:** This version tracks this Project Plan and roadmap, not the application release. A major version denotes a material change to product direction or roadmap structure. Version 2.0.0 established a mobile-first, Android-P0 Topic/document-review direction; 3.0.0 replaces that product definition with the Contract-driven Work Command Center described below.

## 1. Product Vision

Mochi is **Your Personal Work Command Center**: the single daily entry point from which a person understands all managed Projects, sees each Work's progress, identifies where human attention is needed, reviews source material, makes decisions, and directs the people or AI agents responsible for execution.

Mochi is an **AI-era, human-in-the-loop work management workspace**. It is not another Jira, source-code host, AI coding agent, or execution environment. Its primary responsibility is to observe work across projects and tools, understand it through explicit Contracts and evidence, assess progress, surface decisions and interventions, and prepare clear instructions for the appropriate executor.

The daily loop is:

**Open Mochi → Understand Portfolio → Inspect Project/Work → Review Evidence → Comment / Decide → Prepare Action Contract → Handoff → Reassess**

The user should not need to reconstruct project status by visiting multiple tools or maintain duplicate progress fields in Mochi. Mochi should reduce context-switching and make human attention more effective.

The approved product definition is recorded in [Mochi Product Strategy](superpowers/specs/2027-01-02-mobile-first-multi-platform-product-strategy.md). The phased delivery tasks are in [Mochi Product Development Plan](superpowers/plans/2027-01-02-mobile-first-platform-transition.md).

## 2. Product Hierarchy and Scope

The primary user-facing hierarchy is:

| Entity | Meaning | Priority |
|---|---|---:|
| Project | A substantial goal or initiative; conceptually similar to a SAFe Epic | P0 |
| Work | An independently meaningful outcome/deliverable within a Project; conceptually similar to a SAFe Feature | P0 |
| Task | An execution-level item within a Work; conceptually similar to a SAFe User Story | P2 |

Project and Work are the primary units of understanding, progress, and human attention. Task-level details may be discovered from source systems or included in a Work Contract, but Mochi must not become a system that requires comprehensive manual task maintenance.

A Project's progress is derived from its Works, goals, importance, dependencies, declared state, and evidence. It must not be a naive average of manually entered percentages.

## 3. Core Product Capabilities

### 3.1 Daily Portfolio and Attention Inbox

The home experience is the user's single daily entry point. It provides:

- All managed Projects and their overall progress/health.
- Each Project's Works, progress, and important dependencies.
- An attention inbox for decisions, reviews, blockers, stale work, missing evidence, and verification.
- Drill-down from Portfolio to Project, Work, documents, discussion, and next action.
- Clear distinction between observed facts, derived assessments, and human-confirmed decisions.

### 3.2 Contract-Driven Work Understanding

A versioned **Contract** declares an entity's identity, intent, expected state, constraints, deliverables, acceptance conditions, relationships, and relevant source references.

Project and Work Contracts are the initial priority. Contracts may be represented in Markdown, JSON, YAML, or other explicitly supported formats. Mochi maps them into a unified Domain Model without forcing every project into one rigid folder structure or requiring duplicate Mochi-only status documents.

The Contract Owner or authoritative source maintains true project state. Mochi reads, validates, interprets, and assesses it. Mochi-owned comments, annotations, review state, and handoff history are separate from authoritative Project/Work state.

### 3.3 Evidence-Based Progress Intelligence

Mochi discovers relevant artifacts and collects evidence from GitHub, local files, repositories, and future sources. It identifies progress, blockers, stale work, missing/inconsistent Specs or Plans, failed/missing verification, review needs, and decisions.

State semantics:

- **Observed:** directly read from a source, such as a file revision, declared Contract field, PR state, or CI result.
- **Derived:** inferred by applying explicit rules to Contracts and observed evidence.
- **Confirmed:** explicitly confirmed by a human with provenance and time.

Assessments must be explainable and traceable to sources, revisions, observation times, and rule versions. Uncertainty and conflicting/stale evidence must remain visible. A merged PR alone never proves that a Work is complete.

### 3.4 Document and Artifact Review

Mochi provides a consistent in-app reader and Review Layer for source artifacts. Initial text-oriented formats are Markdown, JSON, YAML, and source code; other formats may be added when justified by usage.

The Review Layer is independent of the source and can contain Comment threads, replies, annotations, decisions, review status, resolution history, anchors, source identity, and revision identity. Initial review should not require write access to the original source.

Anchors are format-aware: Markdown text/heading context, JSON Pointer, YAML path, and source-code path/context/revision. Line numbers alone are insufficient. When content changes, ambiguous anchors require human reconfirmation; they must never silently move to unrelated content.

### 3.5 Comment → Action Contract → Handoff

Comments are contextual work inputs, not merely annotations. They can express:

- **Review:** identify a problem, inconsistency, or missing evidence.
- **Decision:** record a human choice or resolution.
- **Instruction:** state what an executor should do next.

Comments support replies and continued discussion. A Comment or group of Comments can be compiled into an **Action Contract** containing the intended outcome, Work context, source references/revisions, constraints, expected output, and acceptance criteria. Original Comments and history remain intact. Not every Comment becomes a Task.

A **Handoff** packages the Action Contract and sufficient context for a human or Agent. The initial workflow generates a complete instruction for one-tap copy/paste into ChatGPT, Codex, Claude Code, another Agent, or a human channel. Automated recipient identity resolution, routing, dispatch, and Agent integrations are later capabilities.

Copying an instruction does not prove delivery, acknowledgement, execution, or completion. Handoff states must reflect actual evidence.

### 3.6 Reassessment and Closure

After an executor updates source artifacts or Contracts, Mochi observes new revisions, refreshes evidence, reassesses the Work, and surfaces remaining review or decision needs. Executor-reported completion must remain distinct from evidence-backed completion and human-confirmed resolution.

## 4. Product Principles

1. **One daily entry point:** Portfolio, Work progress, and human attention are available in Mochi.
2. **Contract-first:** understand work through versioned Contracts and evidence, not duplicate manual status entry.
3. **Read before manage:** source artifacts are authoritative; Mochi's Review Layer is separate.
4. **Explainable state:** derived assessments are traceable and uncertainty-aware.
5. **Human-in-the-loop:** humans make material decisions, review outcomes, and authorize consequential handoffs.
6. **Low-friction interaction:** contextual Comments can become actionable instructions without re-entering known context.
7. **Source-agnostic domain:** GitHub and any one file layout do not define the core model.
8. **Incremental integration:** copy/paste Handoff is enough initially; automated routing is not a prerequisite.
9. **No duplicate task bureaucracy:** Project and Work are primary.
10. **Data safety:** malformed, stale, inaccessible, or conflicting information is surfaced, never silently discarded or guessed.
11. **Mobile-quality experience:** core daily workflows must be effective on a phone. Specific platform/runtime priorities are determined by separate architecture and delivery Specs, not assumed by the product strategy.
12. **Small, verifiable Features:** each independent capability has its own Spec, Plan, acceptance criteria, and verification evidence.

## 5. Domain and Architecture Direction

The conceptual data pipeline is:

**Sources → Document Discovery → Contract Parsing → Unified Domain Model → Evidence Collection → Progress Assessment → State Projection → Human Actions**

Core domain concepts:

- Project and Work Contracts.
- Task references where useful, without requiring comprehensive task management.
- Sources and Artifacts with revision/provenance.
- Evidence and explainable Progress Assessments.
- Mochi-owned Review Layer: Comment threads, replies, anchors, decisions, and resolution history.
- Action Contracts and Handoffs.

Responsibility boundaries:

| Actor / component | Responsibility |
|---|---|
| Contract Owner / authoritative source | Maintains true Project/Work intent, declared state, and authoritative artifacts |
| Source adapter | Retrieves data and exposes provenance, revision, errors, and access constraints |
| Mochi | Discovers, parses, validates, assesses, presents, reviews, and prepares handoffs |
| Human Reviewer | Prioritizes attention, comments, decides, confirms, and authorizes |
| AI Agent / executor | Performs most implementation/operational work and updates artifacts it owns |

Keep source adapters, domain semantics, assessment, Review Layer, presentation, and Handoff responsibilities separate. Do not select a mobile runtime, sync backend, or Agent integration without the relevant Feature Spec and repository evidence.

## 6. Existing Repository and Reuse Direction

Existing implementation is a source of reusable code and historical evidence, not a mandate to preserve the former product model unchanged.

| Existing area | Direction |
|---|---|
| `packages/contracts` — Topic, Document, Event, Snapshot, Workspace schemas | Inspect and reuse valid versioning/validation patterns; evolve through focused Contract Specs toward Project/Work semantics |
| `packages/domain` | Grow as the platform/source-independent home for Project/Work, assessment, review, and handoff rules |
| `packages/storage` | Preserve data-safety requirements; inspect actual guarantees before adapting to any runtime |
| `apps/desktop` Electron Main / Preload / IPC | Retain existing application and security boundaries; do not assume it is the final product UI or delete it as part of this strategy change |
| React Renderer and UI components | Reuse selectively after checking phone-quality interaction, accessibility, and coupling |
| Markdown rendering/diff/anchor code | Reuse only after validating behavior against the expanded review requirements and supported formats |
| Existing M0/M1 work and completed Specs | Preserve history and evidence; reassess each capability for fit rather than rewriting completed history |
| CLI / External Handoff work | Reassess against the new Action Contract/Handoff model; copy/paste is the initial user workflow |
| PR #26 / Issue #25 Codespaces/noVNC work | Development-environment tooling, not the Mochi product's mobile experience |
| PR #22 Landlock investigation | Separate security research; not automatically a prerequisite for the product architecture |

The current Storage implementation uses Node.js filesystem APIs and Linux-specific handle-bound operations, including `O_DIRECTORY`, `O_NOFOLLOW`, and `/proc/self/fd`; its resolved support is Linux-only and fails closed on macOS and Windows. Do not assume portability to browser/mobile runtimes or weaken its security guarantees without an explicit threat-model decision.

## 7. Roadmap and Delivery Sequence

The roadmap below is a dependency sequence, not authorization to implement all phases together. Each independently deliverable capability requires its own approved Feature Spec and detailed Plan.

### Historical foundation

- **M0 — Project Foundation:** npm workspaces, desktop skeleton, TypeScript, contracts/domain/storage boundaries, CI, baseline tests, and Electron security defaults.
- **M1 — Local Data Foundation:** versioned Topic/Document/Event/Snapshot contracts, Workspace discovery and storage, registry, snapshots/events, and Linux-specific persistence/security behavior.

M0/M1 remain historical implementation. Their existence does not imply the new Project/Work Contract, assessment, or Handoff capabilities are complete.

### P0 — Contract and Domain Foundation

- Define versioned Project and Work Contracts in Markdown/JSON/YAML representations.
- Define unified Project/Work Domain Model and source-of-truth boundaries.
- Define evidence provenance and Observed/Derived/Confirmed semantics.
- Reuse and evolve existing contracts only where actual repository inspection supports it.

**Exit criteria:** approved Contract schemas and deterministic mapping rules with validation tests and traceability.

### P0 — Source Discovery and Evidence

- Define source adapter contracts and artifact discovery.
- Read Contracts, Specs, Plans, verification evidence, and relevant source metadata.
- Preserve revisions, timestamps, access errors, and stale/conflicting evidence.
- Avoid mirroring every file or historical event.

**Exit criteria:** relevant source facts are retrievable and traceable; failures are visible.

### P0 — Progress Assessment and Attention

- Define explainable Work assessment rules and confidence/freshness semantics.
- Roll up Project progress from Works, importance, dependencies, and evidence.
- Identify blockers, stale work, missing/failed verification, review needs, and decisions.
- Keep observed, derived, and confirmed states distinct.

**Exit criteria:** deterministic, evidence-backed assessments; no naive percentage averaging or completion inference from PR merge alone.

### P0 — Daily Portfolio and Work Workspace

- Build the single daily Portfolio and attention inbox.
- Provide Project and Work drill-down with Contract, progress explanation, evidence, and next action.
- Validate phone-quality daily workflows; keep platform/runtime selection in its own architecture decision.

**Exit criteria:** a user can understand all managed Projects/Works and identify the next human intervention from Mochi.

### P0 — Document Review and Comment Threads

- Read Markdown, JSON, YAML, and source code.
- Provide format-aware anchors and a Mochi-owned Review Layer.
- Support Comment threads, replies, decisions, resolution history, and conservative re-anchoring.

**Exit criteria:** users can review source artifacts and discuss them in Mochi without requiring source write access or losing reliable comment context.

### P1 — Action Contracts and Copyable Handoffs

- Compile one or more contextual Comments into an Action Contract.
- Generate complete, copyable instructions with relevant source context and acceptance criteria.
- Track Handoff state without claiming delivery from copy action alone.

**Exit criteria:** a user can direct a human or Agent through copy/paste without reconstructing project context.

### P1 — Reassessment and Work Closure

- Associate returned replies and updated artifacts with the original Handoff.
- Refresh evidence and reassess Work.
- Distinguish executor-reported, evidence-backed, and human-confirmed completion.

**Exit criteria:** the work loop closes with traceable evidence and human confirmation where required.

### P2 — Advanced Routing, Integrations, and Platform Expansion

- Evaluate recipient identity, automated routing, direct Agent integrations, and source write-back only after manual Handoff usage is validated.
- Evaluate iOS/iPadOS, Web, and desktop delivery against real usage and shared domain boundaries.
- Add more document formats and source integrations based on demonstrated need.

**Exit criteria:** each target has a clear user benefit, security/ownership model, independent Spec, and verifiable acceptance criteria.

## 8. Delivery and Engineering Workflow

- Root `AGENTS.md` is the authoritative entry point for repository development conventions.
- Specs are authoritative for Feature requirements, design decisions, and acceptance criteria.
- Use Superpowers and the applicable workflow skills for discovery, design, planning, implementation, review, and verification.
- Every independent Feature has its own Spec and Plan and is developed on a branch created from the latest `main`.
- Keep changes incremental and independently reviewable.
- Follow `docs/engineering/feature-lifecycle.md` for exact Feature Status values and transitions.
- Follow `docs/engineering/testing.md` for repository-wide testing conventions.
- Record actual commands, test outcomes, CI runs, review outcomes, acceptance evidence, PR links, and unresolved risks.
- Do not claim Done from a successful GitHub write, merge, CI run alone, or an unverified assumption.
- GitHub is the source of truth for branches, commits, PRs, CI, and review state.

## 9. Current Baseline (2027-01-02)

- Previous Project Plan **2.0.0** established an Android-P0, mobile-first Topic/document-review direction.
- This **3.0.0** update replaces that product definition with the Contract-driven Personal Work Command Center.
- Existing M0/M1 work remains in repository history and must be inspected for reuse; no completed work is deleted or reclassified as new-product completion.
- PR #27 carries the strategy, development plan, and Project Plan changes. It remains open and unmerged pending user review.
- No new application implementation, Agent integration, Project/Work assessment engine, or mobile runtime is claimed by this documentation update.
- The next development Feature must be selected only after inspecting current repository code, Contracts, Specs, Plans, open PRs, commits, and verification evidence. The first likely dependency is the Project/Work Contract and Domain Model, but its exact scope must be established from that inspection.
