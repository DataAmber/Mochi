# Mochi — Project Plan

> **Plan Version:** 3.0.0  
> **Updated:** 2027-01-02  
> **Baseline:** Contract-driven Personal Work Command Center  
>
> This document records the accepted product direction, scope, domain foundation, roadmap, and delivery principles for Mochi. The revised strategy and planning baseline were explicitly accepted by the user on 2027-01-02. Feature-level behavior, schemas, architecture decisions, and implementation details belong in separate approved Specs and Plans.
>
> **Versioning:** This version tracks this Project Plan and roadmap, not the application release. Version 2.0.0 established a mobile-first, Android-P0 Topic/document-review direction; 3.0.0 replaced that product definition with the Contract-driven Work Command Center. This revision refines the 3.0.0 roadmap in response to PR #27 review; it does not introduce another product-direction major version.

## 1. Product Vision

Mochi is **Your Personal Work Command Center**: the single daily entry point from which a person understands all managed Projects, sees each Work's progress, identifies where human attention is needed, reviews source material, makes decisions, and directs the people or AI Agents responsible for execution.

Mochi is an AI-era, human-in-the-loop work management workspace. It is not another Jira, source-code host, AI coding Agent, or execution environment. Its responsibility is to observe work across projects and tools, understand it through explicit Contracts, Workflows, and Evidence, assess progress, surface decisions and interventions, and prepare clear instructions for the appropriate executor.

The daily loop is:

**Open Mochi → Understand Portfolio → Inspect Project/Work → Review Workflow and Evidence → Comment / Decide → Prepare Action Contract → Handoff → Reassess**

The user should not need to reconstruct project status by visiting multiple tools or maintain duplicate progress fields in Mochi.

The accepted product definition is recorded in [Mochi Product Strategy](superpowers/specs/2027-01-02-mobile-first-multi-platform-product-strategy.md). **GitHub Issues are the single source of truth for the canonical Feature backlog and all Feature-level dependencies and progress.** [Feature Backlog and Delivery Roadmap](FEATURE_BACKLOG.md) is a foundational planning reference containing an initial Epic taxonomy and non-authoritative planning snapshots; it is not the maintained Feature list. Detailed strategic context is in the [Mochi Product Development Plan](superpowers/plans/2027-01-02-mobile-first-platform-transition.md).

## 2. Product Hierarchy and Domain Model

The human-facing management hierarchy and execution model are:

| Concept | Meaning | Responsibility / priority |
|---|---|---|
| Project | A substantial goal or initiative | Human-managed; P0 |
| Work | An independently meaningful outcome within a Project | Human-managed; primary unit of priority, supervision, and acceptance; P0 |
| Workflow Definition | A reusable, immutable, versioned process Contract | Discovered as a candidate or authored directly; human-confirmed before binding; P0 |
| Workflow Run | One Work's execution under an exact Definition version | Preserves execution and assessment history; P0 |
| Workflow Stage / Stage Run | A required outcome/verification boundary and its Run instance | Tracks execution lifecycle separately from assessment outcome; supports dependencies, conditions, parallelism, attempts, and rework; P0 |
| Workflow Discovery / Candidate | An inferred process model derived from existing work artifacts, awaiting human confirmation | Discovery-first default; provenance/confidence retained; P0 |
| AI Executor Task | A concrete execution item created and managed by an Agent/executor | Executor owns the execution hierarchy; Mochi observes and maps it; P0 observation |
| Evidence | Provenance-bearing input tied to a Stage requirement | Supports requirement and Stage assessment; P0 |

The conceptual relationship is:

**Project → Work → Workflow Definition → Workflow Run → Workflow Stage Runs → Stage Evidence**

AI Executor Tasks and source activities are mapped explicitly to Stage Runs. Stage assessments inform Workflow Run and Work assessment; Works inform Project assessment.

Humans own Project/Work management: goals, desired outcomes, priority, scope, constraints, acceptance expectations, and material decisions. The AI Executor owns creation, decomposition, sequencing, maintenance, status, and lifecycle management of all execution-level Tasks it performs. Humans do not manually maintain this execution hierarchy as a normal Mochi responsibility. Mochi observes executor-owned Tasks and maps them to Workflow Stages without silently mutating their records. Any future Task write-back requires an explicit supported integration, permission, and authority model. A Stage may be supported by multiple Tasks; a Task may support multiple Stages only through explicit, traceable mappings. Task completion alone never completes a Stage.

**Terminology boundary:** checklist items in the Product Development Plan are Mochi engineering/planning tasks, not AI Executor Task records in a user's Work.

## 3. Core Product Capabilities

### 3.1 Daily Portfolio and Attention Inbox

The home experience is the user's single daily entry point. It provides:
- All managed Projects and their overall progress/health.
- Each Project's Works, Workflow health, important dependencies, and attention items.
- An attention inbox for decisions, reviews, blockers, stale work, missing Evidence, failed verification, and conflicting claims.
- Drill-down from Portfolio to Project, Work, Workflow Run, Stage, Evidence, Task activity, and next human action.
- Clear distinction between Observed facts, Derived assessments, and human-Confirmed decisions.

### 3.2 Contract-Driven Work Understanding

Versioned Project and Work Contracts declare identity, intent, goals, expected outcomes, constraints, deliverables, acceptance expectations, relationships, and source references.

A versioned Workflow Definition is a separate reusable Contract describing how a Work should progress and how its outcomes are assessed. Mochi supports two acquisition paths: it first infers candidate Workflows from existing Contracts, Specs, Plans, Task descriptions, repository artifacts/history, source metadata, and activity; users may also create or edit Definitions directly. Inferred candidates retain source references/revisions, observation times, rationale, confidence, and ambiguity, and require human review/confirmation before becoming authoritative. Missing or conflicting sources remain Unknown/Conflicted. Workflow Categories are advisory, not a closed catalogue. A Work binds only to an exact confirmed Definition ID/version. Published Definition versions are immutable; a new version does not silently alter an existing Run.

The Contract Owner or authoritative source maintains true Project/Work intent and state. Mochi reads, validates, maps, and assesses it. Mochi-owned observations, projections, Comments, Evidence links, and human confirmations remain distinct from authoritative source data.

### 3.3 Workflow Supervision

Mochi should understand the user's existing working method before asking the user to design a Workflow. Discovery-first inference from existing work artifacts is the default path; direct user-defined Workflow authoring and editing is also supported. Inferred candidates are never authoritative until human confirmation and retain provenance, confidence, and source revision context. Categories may guide discovery but cannot restrict custom Workflows.

Each assessed Work uses a confirmed Workflow Definition and corresponding Workflow Run. Definitions describe Stages, required outcomes, required Evidence, acceptance/completion criteria, dependencies, permitted transitions, conditional branches, and rework/retry behavior.

Runs instantiate Stage Runs and preserve attempts, mappings, Evidence, and assessment history. Each Stage Run has two independent state dimensions:

- **Execution lifecycle:** Pending, Ready, In progress, Blocked, Awaiting evidence, or Completed. This describes execution progress; Completed means the attempt ended, not that acceptance passed.
- **Assessment outcome:** Unknown, Not met, Satisfied, Conflicted, or Not applicable. This is derived from requirement assessments and Evidence, independently of execution lifecycle.

For example, In progress + Unknown, Blocked + Not met, and Completed + Not met are all valid combinations. Completed never implies Satisfied; absence of Evidence remains Unknown. These dimensions must remain separate in the domain model, UI, and roll-up rules. Progress is not assumed to be a fixed linear checklist: dependencies, parallel Stages, conditional Stages, and rework paths must be representable.

The first validation instance is Mochi's own Spec-driven Development process. This is a concrete Reference Workflow, not a requirement that every Mochi user adopt SDLC and not a commitment to build a general-purpose automation engine.

### 3.4 AI Task Observation and Evidence-Based Assessment

AI Agents/executors create and manage concrete execution Tasks. Mochi observes Task identity, status, dependencies, activity, actor, and source provenance where available, then maps Tasks to relevant Workflow Stage Runs. Inferred mappings remain explicitly Derived, confidence-bearing, and reviewable.

Evidence is not merely a Work attachment. It is linked to a specific Workflow Stage requirement and retains source identity, exact revision/version, observation time, kind/role, provenance, and related Task/activity. A test result must identify the code revision it tested.

Requirement assessment distinguishes:
- **Unknown:** evidence is absent, inaccessible, stale, or insufficient; this is not failure.
- **Not met:** valid evidence demonstrates the requirement is unsatisfied or required verification explicitly failed.
- **Satisfied:** evidence meets the criterion under its acceptance rule.
- **Conflicted:** relevant evidence disagrees or cannot be reconciled.
- **Not applicable:** an explicit condition or authorized decision excludes the requirement.

An Agent completion statement is a claim, Task completion is an execution observation, and PR merge is an integration observation. None independently proves that a Stage or Work is complete. Assessments are explainable and traceable to evidence, source revisions, observation times, Workflow/rule versions, and uncertainty.

### 3.5 Document Review and Comment Threads

Mochi provides a consistent in-app reader and Review Layer for source artifacts. Initial text-oriented formats are Markdown, JSON, YAML, and source code; other formats may be added when justified by usage.

The Review Layer is independent of the source and can contain Comment threads, replies, annotations, decisions, review status, resolution history, anchors, source identity, and revision identity. Initial review should not require write access to the original source.

Anchors are format-aware. Ambiguous re-anchoring requires human reconfirmation; comments must never silently move to unrelated content.

### 3.6 Comment → Action Contract → Handoff

Comments can express Review findings, Decisions, or Instructions. A Comment or group of Comments can be compiled into an Action Contract containing the intended outcome, Work and Workflow/Stage context, source references/revisions, constraints, expected output, and acceptance criteria. Original Comments and history remain intact.

A Handoff packages the Action Contract and sufficient context for a human or Agent. Initially Mochi generates a complete instruction for manual copy/paste into ChatGPT, Codex, Claude Code, another Agent, or a human channel. Copying does not prove delivery, acknowledgement, execution, or completion.

### 3.7 Reassessment and Closure

After an executor updates Tasks or source artifacts, Mochi observes new revisions, refreshes Evidence, updates Task-to-Stage mappings, reassesses affected Stages and Workflow Runs, then reassesses Work and Project state. Human review and confirmation remain explicit.

## 4. Product Principles

1. **One daily entry point:** Portfolio, Work progress, and human attention are available in Mochi.
2. **Project/Work-first:** humans manage outcomes and decisions, not every implementation Task.
3. **Workflow is first-class:** assessed Works use explicit, versioned Definitions and Runs.
4. **Agent-owned execution detail:** Agents create/manage Tasks; Mochi observes and maps them to Stages.
5. **Evidence before conclusions:** each Stage assessment is tied to specific requirements and traceable Evidence.
6. **Unknown is not Failed:** absence or insufficiency of Evidence must not be interpreted as failure.
7. **Explainable state:** Observed, Derived, and Confirmed remain distinct.
8. **Human-in-the-loop:** humans make material decisions, review outcomes, and authorize consequential Handoffs.
9. **Supervision before enforcement:** copy/paste Handoff provides contractual supervision, not technical runtime enforcement.
10. **Source-agnostic domain:** GitHub and any one file layout, Agent, or Task tracker do not define the core model.
11. **Incremental integration:** copy/paste Handoff is enough initially; automated routing is not a prerequisite.
12. **Mobile-quality experience:** core daily workflows must be effective on a phone. Specific platform/runtime priorities are determined by separate architecture and delivery Specs, not assumed by this product strategy.
13. **Small, verifiable Features:** each independent capability has its own Spec, Plan, acceptance criteria, and verification evidence.
14. **Data safety:** malformed, stale, inaccessible, or conflicting information is surfaced, never silently discarded or guessed.

## 5. Domain and Architecture Direction

The conceptual data pipeline is:

**Sources → Discovery → Contract / Workflow Parsing → Unified Domain Model → Task Observation and Mapping → Stage Evidence → Workflow Assessment → Work / Project Assessment → Human Actions**

Core domain concepts:
- Project and Work Contracts.
- Reusable versioned Workflow Definitions.
- Work-bound Workflow Runs and Stage Run instances.
- Observed AI Executor Tasks and explicit Task-to-Stage mappings.
- Source/Artifact revisions and Stage requirement Evidence.
- Requirement, Stage, Run, Work, and Project Assessments.
- Mochi-owned Review Layer: Comment threads, replies, anchors, decisions, and resolution history.
- Action Contracts and Handoffs.

Responsibility boundaries:

| Actor / component | Responsibility |
|---|---|
| Project / Work Owner (human) | Creates and prioritizes Projects/Works; defines goals, constraints, acceptance expectations; makes decisions and confirms outcomes |
| Workflow Definition Owner | Defines and versions reusable process, Stage requirements, dependencies, transitions, and completion rules |
| AI Agent / executor | Owns creation, decomposition, sequencing, maintenance, status, and lifecycle of its execution Tasks; performs work; updates owned artifacts; reports claims and results |
| Source adapter | Retrieves Contracts, Workflow Definitions, Tasks, activities, artifacts, revisions, Evidence, errors, and access constraints |
| Mochi | Observes/maps execution, validates Contracts, records Runs, links Stage Evidence, assesses progress, presents attention, supports Review, and prepares Handoffs |
| Human Reviewer | Reviews Evidence and assessments, resolves conflicts, makes decisions, and confirms acceptance |

Keep source adapters, domain semantics, Workflow model, Task observation, Evidence, assessment, Review Layer, presentation, and Handoff responsibilities separate. The initial copy/paste workflow is a **Contractual / Supervisory Boundary**: Mochi declares requirements, supervises execution, and checks results. It is not **Runtime Enforcement** and cannot technically prevent an external Agent from deviating. Runtime Enforcement requires a supported Agent integration and a separate security/permission/bypass design.

## 6. Existing Repository and Reuse Direction

Existing implementation is a source of reusable code and historical evidence, not a mandate to preserve the former product model unchanged.

| Existing area | Direction |
|---|---|
| packages/contracts — Topic, Document, Event, Snapshot, Workspace schemas | Inspect and reuse valid versioning/validation patterns; evolve through focused Project/Work Contract Specs |
| packages/contracts — Workflow Definition, Workflow Run, Workflow Evaluation and Event variants | Existing implementation is Topic-scoped and assumes ordered Steps/prefix evaluation. Reuse suitable strict-schema, identity, versioning, timestamp, Snapshot, and append-only history patterns; explicitly design Work-level graph/Stage evolution and compatibility. Do not silently reinterpret old Topic records as Work Runs. |
| packages/domain | Current package has no domain source files; establish source-independent Project/Work/Workflow/Task/Evidence/Assessment semantics through focused Specs |
| packages/storage | Preserve data-safety requirements; inspect actual guarantees before adapting to any runtime |
| apps/desktop Electron Main / Preload / IPC | Retain existing application and security boundaries; do not assume it is the final product UI or delete it as part of this strategy refinement |
| React Renderer and UI components | Reuse selectively after checking phone-quality interaction, accessibility, and coupling |
| Markdown rendering/diff/anchor code | Reuse only after validating behavior against expanded review requirements and supported formats |
| Existing M0/M1 work and completed Specs | Preserve history and evidence; reassess each capability for fit rather than rewriting completed history |
| CLI / External Handoff work | Reassess against the Action Contract/Handoff model; copy/paste is the initial user workflow |
| PR #26 / Issue #25 Codespaces/noVNC work | Development-environment tooling, not the Mochi product's mobile experience |
| PR #22 Landlock investigation | Separate security research; not automatically a prerequisite for product architecture |

The current Storage implementation uses Node.js filesystem APIs and Linux-specific handle-bound operations, including O_DIRECTORY, O_NOFOLLOW, and /proc/self/fd; its resolved support is Linux-only and fails closed on macOS and Windows. Do not assume portability to browser/mobile runtimes or weaken security guarantees without an explicit threat-model decision.

## 7. Roadmap and Delivery Sequence

The roadmap below is a dependency sequence, not authorization to implement all phases together. Each independently deliverable capability requires its own approved Feature Spec and detailed Plan.

### Historical foundation

- **M0 — Project Foundation:** npm workspaces, desktop skeleton, TypeScript, contracts/domain/storage boundaries, CI, baseline tests, and Electron security defaults.
- **M1 — Local Data Foundation:** versioned Topic/Document/Event/Snapshot contracts, Workspace discovery and storage, registry, snapshots/events, and Linux-specific persistence/security behavior.

M0/M1 remain historical implementation. Their existence does not imply the new Project/Work Contracts, Work-level Workflow model, Task observation, Stage Evidence, or assessment capabilities are complete.

### P0 — Work, Workflow, and Domain Foundation

- Define versioned Project and Work Contracts and source-of-truth boundaries.
- Define discovery-first Workflow inference from existing Contracts, Specs, Plans, Task descriptions, repository artifacts/history, source metadata, and activity.
- Preserve provenance, source revisions, observation times, rationale, confidence, and ambiguity for candidate Workflow/Stage/requirement mappings; surface missing/conflicting inputs as Unknown/Conflicted.
- Provide direct user-defined Workflow authoring/editing and require human confirmation before any candidate becomes an authoritative Work-bound Definition.
- Treat Workflow Categories as optional discovery aids, never as a closed catalogue.
- Define reusable immutable Workflow Definitions and Work binding to exact confirmed versions.
- Define Work-scoped Workflow Runs and Stage Run identity, attempts, dependencies, transitions, conditions, and rework.
- Inspect and explicitly evolve/bridge existing Topic-scoped linear Workflow contracts without silently changing their meaning.
- Define source-independent Project/Work/Workflow/Task/Evidence/Assessment domain types.
- Define the ownership contract: humans own Project/Work intent and decisions; AI Executors own the complete execution-level Task lifecycle; Mochi observes/maps by default and does not silently mutate executor records.

**Exit criteria:** approved Contracts and deterministic mapping rules represent a Work under a human-confirmed, versioned Workflow; both discovery and user-authoring paths are represented; provenance and uncertainty are preserved; executor Task ownership is unambiguous; historical Run semantics and existing data compatibility are preserved.

### P0 — Mochi SDLC Reference Workflow

- Model Specification → Plan → AI Task Decomposition → Implementation → Testing → Verification against Acceptance Criteria → Code Review → Integration/Merge → conditional Release/Deployment Validation.
- Define outcomes, required Evidence, dependencies, parallel paths, conditional Stages, and rework loops from actual Mochi engineering conventions.
- Validate representative normal, parallel, conditional, failed-verification, rejected-review, and incomplete-evidence cases.

**Exit criteria:** Mochi's own SDD process can be represented end-to-end by the smallest useful Workflow model. This is validation of domain fit, not a general-purpose execution engine.

### P0 — AI Task Observation and Stage Evidence

- Observe AI Executor-owned execution Tasks and source activities; the Agent owns Task creation/decomposition/maintenance/status/lifecycle, while Mochi observes and maps without default write-back.
- Map Tasks explicitly to Stage Runs with declared/inferred provenance and confidence.
- Define Stage requirement Evidence with source, exact revision, observation time, kind/role, provenance, and Task/activity linkage.
- Distinguish executor claims from independently observed artifacts, test results, reviews, approvals, and operational observations.

**Exit criteria:** Task mappings and Evidence are traceable and reviewable; Task completion or Agent claims do not satisfy verification requirements by themselves.

### P0 — Evidence-based Assessment and Attention

- Define Unknown, Not met, Satisfied, Conflicted, and Not applicable requirement/Stage assessment outcomes.
- Define the independent Stage execution lifecycle (Pending, Ready, In progress, Blocked, Awaiting evidence, Completed) and permitted transitions.
- Assess Stage outcomes from requirements/Evidence independently of execution lifecycle; assess Workflow Runs from Stage dependencies, conditions, and rework.
- Verify valid cross-dimension combinations, including In progress + Unknown, Blocked + Not met, and Completed + Not met/Unknown/Conflicted; Completed must never imply Satisfied.
- Derive Work and Project assessments with explicit rules, freshness, confidence, and uncertainty.
- Surface blockers, stale work, missing/failed verification, review needs, and decisions.

**Exit criteria:** deterministic, evidence-backed assessments; missing Evidence remains Unknown; Stage lifecycle and assessment outcomes remain independent; PR merge or Stage execution completion alone cannot mark a Work complete.

### P0 — Daily Portfolio and Work Workspace

- Build the single daily Portfolio and attention inbox.
- Provide Project/Work drill-down into selected Workflow Definition/version, current Run, Stage graph, mapped Tasks, Evidence, assessment explanation, and next human action.
- Validate phone-quality daily workflows; keep platform/runtime selection in its own architecture decision.

**Exit criteria:** a user can understand all managed Projects/Works and identify the next human intervention from Mochi.

### P1 — Document Review and Comment Threads

- Read Markdown, JSON, YAML, and source code.
- Provide format-aware anchors and a Mochi-owned Review Layer.
- Support Comment threads, replies, decisions, resolution history, and conservative re-anchoring.
- Link review context to Work, Workflow Stage, requirement, and Evidence where applicable.

**Exit criteria:** users can review source artifacts and discuss them in Mochi without requiring source write access or losing reliable context.

### P1 — Action Contracts and Copyable Handoffs

- Compile contextual Comments into Action Contracts with Work/Workflow/Stage context.
- Generate complete, copyable instructions with relevant source context, constraints, and acceptance criteria.
- Track Handoff state without claiming delivery from copy action alone.
- State clearly that the initial mechanism supervises contractual requirements but does not enforce external Agent runtime behavior.

**Exit criteria:** a user can direct a human or Agent through copy/paste without reconstructing project context or overstating enforcement.

### P1 — Reassessment and Work Closure

- Associate returned replies, Task updates, and artifact revisions with the originating Handoff and Workflow Run.
- Refresh Evidence and mappings; reassess Stage, Run, Work, and Project.
- Distinguish executor-reported, evidence-backed, and human-confirmed completion.

**Exit criteria:** the work loop closes with traceable Evidence and human confirmation where required.

### P2 — Runtime Enforcement, Routing, Integrations, and Platform Expansion

- Evaluate direct Agent integrations and Runtime Enforcement only as separate Features with explicit security, permission, failure, and bypass semantics.
- Evaluate recipient identity, automated routing, source write-back, iOS/iPadOS, Web, and desktop delivery against validated usage and shared domain boundaries.
- Add more formats and source integrations based on demonstrated need.

**Exit criteria:** each target has a clear user benefit, security/ownership model, independent Spec, and verifiable acceptance criteria.

## 8. Delivery and Engineering Workflow

- Root AGENTS.md is the authoritative entry point for repository development conventions.
- Specs are authoritative for Feature requirements, design decisions, and acceptance criteria.
- Use Superpowers and applicable workflow skills for discovery, design, planning, implementation, review, and verification.
- Every independent Feature has its own Spec and Plan and is developed on a branch created from the latest main.
- Keep changes incremental and independently reviewable.
- Follow docs/engineering/feature-lifecycle.md for exact Feature Status values and transitions.
- Follow docs/engineering/testing.md for repository-wide testing conventions.
- Record actual commands, test outcomes, CI runs, review outcomes, acceptance evidence, PR links, and unresolved risks.
- Do not claim Done from a successful GitHub write, merge, CI run alone, or an unverified assumption.
- GitHub is the source of truth for branches, commits, PRs, CI, and review state.

## 9. Current Baseline (2027-01-02)

- Project Plan 2.0.0 established an Android-P0, mobile-first Topic/document-review direction.
- Project Plan 3.0.0 replaced that product definition with the Contract-driven Personal Work Command Center.
- This PR review refinement keeps version **3.0.0** and makes dual-path Workflow discovery/authoring with human confirmation, explicit AI Executor Task ownership, separate Stage execution lifecycle and assessment outcomes, Stage Evidence, and the Mochi SDLC Reference Workflow explicit in the P0 dependency sequence. The Strategy Spec and Product Development Plan baseline were explicitly accepted by the user on 2027-01-02; implementation of the roadmap Features remains subject to their own approved Specs and Plans.
- Existing M0/M1 work and Topic-scoped Workflow contracts remain historical implementation and potential reuse; they do not prove the new Work-level model is implemented.
- PR #27 carries the strategy, development plan, and Project Plan refinements. It was merged into main on 2027-01-02; main CI run #53317519962 passed.
- No new application implementation, Work-level Workflow runtime, Agent integration, Stage Evidence assessment engine, or Runtime Enforcement is claimed by this documentation update.
- The next development Feature must be selected only after inspecting current repository code, Contracts, Specs, Plans, open PRs, commits, and verification evidence. The first dependency is the Work-level Contract/Workflow Domain Foundation, including an explicit compatibility decision for the existing Topic-scoped Workflow implementation.
