# Mochi Product Development Plan

> **For agentic workers:** Follow the accepted Product Strategy Spec and repository Feature Lifecycle. This is a strategic, multi-Feature plan; do not implement multiple independent Features on one branch. Each independently deliverable Feature requires its own approved Spec, implementation Plan, feature branch from latest main, tests, review, and verification evidence.

**Status:** Planning baseline accepted on 2027-01-02; implementation phases not started.  
**Date:** 2027-01-02  
**Strategy Spec:** [Mochi Product Strategy](../specs/2027-01-02-mobile-first-multi-platform-product-strategy.md)  
**Planning references:** [Project Plan](../../PROJECT_PLAN.md) and [Feature Backlog](../../FEATURE_BACKLOG.md). GitHub Issues are the single source of truth for the canonical Feature backlog and Feature-level dependencies/status/progress.

## 1. Goal

## Feature selection authority

This Plan describes the accepted strategic direction and broad implementation phases; it is not the operational Feature queue. When deciding what to implement next, inspect the current GitHub Feature Issues first, then verify their dependencies against the current repository, approved Specs/Plans, commits, open/merged PRs, and CI/acceptance evidence. Use this Plan and `docs/FEATURE_BACKLOG.md` as context for intent and high-level sequencing only. Never infer that a Feature is currently actionable or next merely because it appears here. If planning references and Issues disagree, the current Issues and repository evidence take precedence.

Establish Mochi as the user's Personal Work Command Center: one daily entry point for understanding Projects and Works, supervising each Work through an explicit Workflow, observing AI execution Tasks, assessing Stage-specific Evidence, identifying human attention, reviewing source artifacts, making decisions, and directing executors through contextual Action Contracts and Handoffs.

The product is Contract-driven and evidence-based. Humans own Project/Work outcomes and decisions. AI Agents create and manage concrete execution Tasks. Mochi observes and maps execution to Workflow Stages, assesses outcomes, and supervises the work loop. Initial copy/paste Handoff is contractual supervision, not technical runtime enforcement.

## 2. Target Domain Architecture

The conceptual model is:

**Project → Work → Workflow Definition (versioned) → Workflow Run → Workflow Stage Runs**

Observed Agent Tasks and source activities are explicitly mapped to Stage Runs. Stage-specific Evidence supports requirement assessments. Each Stage Run tracks execution lifecycle separately from its assessment outcome. Stage assessments roll up to Workflow Run, Work, and Project assessments.

| Concept | Responsibility | Initial priority |
|---|---|---:|
| Project | Human-managed goal/initiative and portfolio relationships | P0 |
| Work | Human-managed outcome, priority, constraints, and acceptance expectations | P0 |
| Workflow Definition | Reusable, immutable versioned process Contract | P0 |
| Workflow Run | Work execution instance bound to an exact Definition version | P0 |
| Workflow Stage / Stage Run | Outcome and verification boundary, dependencies, attempts, execution lifecycle, and independent assessment outcome | P0 |
| AI Executor Task | Agent-created execution item observed and mapped by Mochi | P0 observation; not manual task management |
| Evidence | Provenance-bearing input tied to a Stage requirement | P0 |
| Assessment | Explainable requirement, Stage, Run, Work, and Project state | P0 |
| Source / Artifact | Source identity, content/revision, retrieval and provenance | P0 |
| Comment Thread / Review Layer | Human review, decisions, instructions, replies, and anchors | P1 |
| Action Contract / Handoff | Structured human direction and copyable executor instruction | P1 |

**Do not conflate two uses of the word Task:**
- **AI Executor Task** is a runtime work item created and managed by an Agent/executor. Mochi observes it and maps it to one or more Workflow Stage Runs through explicit relationships.
- **Plan task** in this document is a Mochi product-development checklist item. It is not an entity in the user's Work data model and is not an Agent runtime Task.

A Stage may be supported by multiple executor Tasks. A Task may support multiple Stages only when each mapping is explicit and records its role, such as implements, supports, or verifies. Task completion is never sufficient by itself to satisfy a Stage.

## 3. Architecture Boundaries

- **Contract and Workflow definitions:** versioned Project/Work intent and reusable Workflow process requirements; immutable published versions.
- **Workflow execution model:** Work-bound Runs and Stage Run instances, dependency/branch/rework relationships, and historical attempts. The first increment models the SDLC reference case; it is not a general-purpose automation engine.
- **Task observation and mapping:** source adapters ingest executor Task/activity metadata and associate it with Stage Runs. Inferred mappings are Derived, confidence-bearing, and reviewable.
- **Evidence:** evidence records identify the exact Work/Run/Stage/requirement, source and revision, observation time, kind/role, provenance, and related Task/activity. A test result must identify the code revision it tested.
- **Assessment:** deterministic, explainable requirement and Stage assessments distinguish Unknown, Not met, Satisfied, Conflicted, and Not applicable. Unknown is not Failed. Stage execution lifecycle is a separate dimension; Completed does not imply Satisfied.
- **Source adapters:** retrieve Contracts, Workflow Definitions, Tasks, activities, artifacts, revisions, and verification records while exposing errors and access constraints.
- **Review Layer:** stores Comments, replies, anchors, decisions, review status, and resolution history independently of source writes.
- **Presentation:** Portfolio, Work/Workflow drill-down, attention inbox, artifact reader, review interaction, and Handoff preparation.
- **Handoff:** initially renders copyable instructions. It defines a Contractual/Supervisory Boundary only; Runtime Enforcement requires a supported Agent integration and separate security design.
- **Platform adapters:** isolate persistence, permissions, file access, and native capabilities. Mobile-quality UX is required; platform/runtime selection remains a separate architecture decision.

## 4. Phased Feature Plan and Tasks

### Phase 0 — Product Strategy Baseline

**Outcome:** one coherent accepted product definition and a consistent roadmap. Implementation remains gated by dedicated Feature Specs, Plans, and verification.

- [x] Define Mochi as the Personal Work Command Center and establish Project/Work as the human management surface.
- [x] Define Workflow Definition, Workflow Run, and Workflow Stage as first-class Work-level concepts.
- [x] Define human ownership of Project/Work outcomes and Agent ownership of concrete execution Tasks.
- [x] Define Stage-mapped Evidence and the Unknown / Not met / Satisfied / Conflicted / Not applicable semantics.
- [x] Separate Stage execution lifecycle from assessment outcome; explicitly prohibit treating Completed as Satisfied.
- [x] Distinguish contractual supervision from Agent runtime enforcement.
- [x] Select Mochi's own Spec-driven Development as the first Reference Workflow.
- [x] Review the updated Strategy Spec, this Plan, Project Plan, and PR diff; explicitly accept the planning baseline (user confirmation recorded 2027-01-02).

**Verification:** the three planning artifacts agree; links resolve; PR #27 merged into main and main CI run #53317519962 passed. Documentation changes do not claim application capability.

### Phase 1 — Work, Workflow, and Domain Foundation (P0)

**Outcome:** Mochi can represent a human-owned Work, its selected versioned Workflow, and a Run without confusing definitions and execution records.

Feature Specs and plan tasks:

1. **Project and Work Contracts**
   - [ ] Inspect existing Topic/Document contracts, persistence, fixtures, and current Project/Work sources before defining canonical identities and mappings.
   - [ ] Define Project/Work identity, ownership, goals, expected outcomes, acceptance expectations, dependencies, and source authority.
   - [ ] Define schema versioning, required/optional fields, compatibility, migration, malformed/ambiguous input, and traceability rules.
   - [ ] Define Markdown/JSON/YAML representations and mapping examples without requiring a rigid repository layout.
   - [ ] Add valid, incomplete, invalid, conflicting, and version-mismatch fixtures with deterministic validation tests.

2. **Workflow discovery, inference, and user-defined authoring**
   - [ ] Define discovery inputs across Project/Work Contracts, Specs, Plans, execution Task descriptions, repository artifacts/history, source metadata, and activity.
   - [ ] Define candidate Workflow/Stage/requirement inference and artifact-to-stage mapping with source references, exact revisions where available, observation time, rationale, confidence, and ambiguity.
   - [ ] Define Unknown and Conflicted outcomes for missing, inaccessible, stale, or contradictory discovery inputs; do not silently infer authoritative facts.
   - [ ] Define human review/confirmation as a gate before a discovered candidate becomes an authoritative Work-bound Definition.
   - [ ] Define direct user authoring/editing as a first-class alternative, with the same validation, confirmation, immutable-version, and historical-Run rules.
   - [ ] Define Workflow Categories as optional discovery/classification aids, never a closed set of allowed Workflow types.
   - [ ] Add fixtures/tests for high- and low-confidence candidates, conflicting sources, missing revisions, custom user-authored Workflows, rejected candidates, and confirmation/version transitions.

3. **Work-level Workflow Definition and Run**
   - [ ] Inspect the existing Topic-scoped Workflow Definition, Run, Evaluation contracts, Event variants, tests, and their current linear ordered-prefix semantics.
   - [ ] Record a compatibility/evolution decision: reuse suitable versioning, ULID, timestamp, strict-schema, and immutable-history patterns; do not silently reinterpret Topic-scoped records as Work-scoped records.
   - [ ] Define reusable immutable Workflow Definition versions and Work binding to an exact Definition ID/version.
   - [ ] Define Work-scoped Workflow Runs and Stage Run identity, attempts, lifecycle, and historical retention.
   - [ ] Define Stage requirements, required outcomes/Evidence, acceptance criteria, dependencies, permitted transitions, conditional branches, parallel readiness, and rework behavior.
   - [ ] Define explicit migration/compatibility treatment for existing Topic Workflow records and the prior ordered-Step model.
   - [ ] Test Definition immutability/version binding, missing references, duplicate identities, invalid transitions, and preserved historical Runs.

4. **Unified Domain Model**
   - [ ] Define source-independent Project, Work, Workflow Definition, Workflow Run, Stage Run, ContractReference, Source, Artifact, Evidence, and Assessment types.
   - [ ] Define authoritative source fields versus Mochi-owned observations, projections, and human confirmations.
   - [ ] Define Work-to-Workflow binding and identity resolution across sources.
   - [ ] Verify deterministic normalization and conflict behavior with unit tests.

**Gate:** approved Work/Workflow contracts and domain rules represent the same Work under a human-confirmed, versioned Workflow; both discovery and user-authoring paths are represented; provenance and uncertainty are preserved; executor Task ownership is unambiguous; historical Run semantics are preserved; and no general workflow engine or Agent runtime is claimed.

### Phase 2 — Mochi SDLC Reference Workflow (P0)

**Outcome:** validate the smallest useful Workflow model against Mochi's real Spec-driven Development process before generalizing.

- [ ] Model the stages: Specification, Plan, AI Task Decomposition, Implementation, Testing, Verification against Acceptance Criteria, Code Review, Integration/Merge, and conditional Release/Deployment Validation.
- [ ] Define stage outcomes, required evidence, acceptance criteria, and source-of-truth references using actual Mochi repository artifacts and lifecycle conventions.
- [ ] Define dependencies and permitted parallelism; independent implementation tasks may proceed in parallel only after their prerequisite specification/plan boundaries are satisfied.
- [ ] Define conditional stages such as release validation and explicit rework paths from failed verification or rejected review to the relevant earlier Stage.
- [ ] Define how the reference Workflow binds to a Mochi Work and how a new Definition version affects new versus existing Runs.
- [ ] Create representative fixtures for a normal path, parallel implementation, conditional release, failed test/rework, rejected review/rework, and incomplete evidence.
- [ ] Validate that the reference model can describe an actual Mochi Feature lifecycle without assuming every stage is strictly linear.

**Gate:** the reference Workflow can represent the full lifecycle, its branches, rework, and evidence requirements. This validates domain fit; it does not prove a runtime engine executes or enforces the process.

### Phase 3 — AI Task Observation and Stage Evidence (P0)

**Outcome:** Mochi can observe executor activity and determine which Stage requirements have supporting Evidence.

1. **AI Task Observation and Mapping**
   - [ ] Encode the Spec's ownership rule: the AI Executor creates, decomposes, sequences, maintains, and manages the lifecycle/status of its execution Tasks; humans own Work goals, scope, constraints, acceptance, and decisions, not the execution Task hierarchy.
   - [ ] Define a source-neutral observed Task contract: source identity, Task identity, title/description, status, dependencies, actor/executor, timestamps, activity, and revision/provenance where available.
   - [ ] Define read/observe-only behavior for Mochi by default; any future Task write-back requires an explicit integration, permission, and authority contract.
   - [ ] Define explicit Task-to-Stage mapping roles: implements, supports, and verifies; permit multiple Tasks per Stage.
   - [ ] Permit one Task to support multiple Stages only through separately justified mappings.
   - [ ] Define declared versus inferred mappings; inferred mappings retain confidence, rationale, and reviewability.
   - [ ] Test unknown/unmapped Tasks, duplicate source identities, conflicting Task status, deleted Tasks, and incomplete metadata.
   - [ ] Verify that Task completion does not automatically satisfy a Stage.

2. **Stage Evidence Contract**
   - [ ] Define Evidence identity and links to Work, Workflow Run, Stage Run, requirement ID, source, exact revision, observed time, kind/role, provenance, and related Task/activity.
   - [ ] Distinguish executor completion claims from independently observed artifacts, test results, review outcomes, approvals, and operational observations.
   - [ ] Define revision compatibility rules, including a test report's relationship to the exact code revision tested.
   - [ ] Test missing, inaccessible, stale, contradictory, wrong-revision, duplicate, and unverifiable Evidence.
   - [ ] Preserve Evidence history when a Stage is reworked or reevaluated.

**Gate:** each Evidence item is traceable to a Stage requirement and source revision; claims are not treated as verification; absence remains Unknown.

### Phase 4 — Evidence-based Assessment and Attention (P0)

**Outcome:** Mochi explains Stage, Workflow Run, Work, and Project state from explicit requirements and Evidence.

- [ ] Define requirement assessment states: Unknown, Not met, Satisfied, Conflicted, and Not applicable, including allowed transitions and evidence thresholds.
- [ ] Define rules for inaccessible/stale Evidence and explicit failed verification without converting absence into failure.
- [ ] Define Stage execution lifecycle states (Pending, Ready, In progress, Blocked, Awaiting evidence, Completed), their permitted transitions, and how dependency/condition/rework rules affect them.
- [ ] Define Stage assessment outcomes (Unknown, Not met, Satisfied, Conflicted, Not applicable) independently from execution lifecycle; derive them from requirement assessments and Evidence.
- [ ] Define Stage assessment aggregation from its required outcomes and Evidence; preserve the explanation and requirement-level references.
- [ ] Test independent combinations, including In progress + Unknown, Blocked + Not met, and Completed + Not met/Unknown/Conflicted; prove that Completed never implies Satisfied.
- [ ] Define Workflow Run assessment from Stage dependencies, conditions, rework attempts, and permitted transitions.
- [ ] Define Work assessment from its active Run, acceptance expectations, human confirmations, and unresolved conflicts.
- [ ] Define Project roll-up from Works, importance, dependencies, and Evidence; prohibit naive percentage averaging.
- [ ] Keep Observed, Derived, and Confirmed values separate and version assessment rules.
- [ ] Add deterministic fixtures for positive, negative, missing, stale, conflicting, wrong-revision, rework, and not-applicable cases.
- [ ] Verify that PR merge, Task completion, and Agent claims cannot independently mark a Work complete.

**Gate:** assessments are reproducible, explainable, revision-aware, and uncertainty-preserving at requirement, Stage, Run, Work, and Project levels; execution lifecycle remains independent of assessment outcome.

### Phase 5 — Daily Portfolio and Work Workspace (P0)

**Outcome:** a user can supervise all Projects/Works and identify the next human intervention.

- [ ] Define Portfolio information hierarchy and attention prioritization from assessment outputs.
- [ ] Define Project overview: goal, overall assessment, Works, dependencies, risks, and attention items.
- [ ] Define Work detail: Contract, selected Workflow Definition/version, current Run, Stage graph, each Stage Run's execution lifecycle and independent assessment outcome, mapped Tasks, Evidence, assessment explanation, and next human action.
- [ ] Design phone-quality navigation for Portfolio → Project → Work → Workflow Stage.
- [ ] Implement Portfolio and Work views using verified domain/assessment contracts.
- [ ] Make Evidence freshness, source revision, confidence, and Observed/Derived/Confirmed distinctions visible.
- [ ] Add empty, loading, partial-source, stale, unknown, conflicted, and error states.
- [ ] Validate daily supervision on the selected target platform and real user device(s).

**Gate:** the user can understand Project/Work progress, inspect why a Stage is or is not satisfied, and identify where human attention is needed without manually maintaining Agent Tasks.

### Phase 6 — Document Review and Comment Threads (P1)

**Outcome:** users can inspect source artifacts and discuss them in Mochi without requiring source-system write access.

- [ ] Define the reader boundary and supported initial formats: Markdown, JSON, YAML, and source code.
- [ ] Define safe rendering and treatment of untrusted content.
- [ ] Define format-aware anchors and source revision linkage.
- [ ] Define document-level and anchored Comments, replies, authorship/provenance, timestamps, decisions, and thread states.
- [ ] Define independent Review Layer persistence.
- [ ] Define conservative re-anchoring after source changes.
- [ ] Implement reading and navigation from a Work's Workflow/Evidence context.
- [ ] Implement Comment creation, replies, resolution, and history.
- [ ] Test changed/deleted/duplicated content, reordered JSON/YAML, code revisions, ambiguous anchors, and unavailable sources.

**Gate:** review history remains reliable across revisions and Comments can reference the relevant Work, Stage, requirement, and Evidence.

### Phase 7 — Action Contracts and Copyable Handoffs (P1)

**Outcome:** contextual human input becomes a complete instruction that can be transferred to an executor.

- [ ] Define Review, Decision, and Instruction Comment intents.
- [ ] Define Action Contract fields: desired outcome, target Work, Workflow/Stage/requirement context, source anchors/revisions, constraints, expected output, and acceptance criteria.
- [ ] Define how Comments/replies contribute without losing original history.
- [ ] Define explicit versus suggested Action Contract creation; do not turn every Comment into a Task.
- [ ] Define context assembly and minimization for a Handoff.
- [ ] Define a manual recipient label/free-form destination; defer identity resolution and routing.
- [ ] Define Handoff lifecycle and provenance; copying is not delivery or acknowledgement.
- [ ] Implement instruction preview and one-tap copy.
- [ ] Verify the generated instruction contains enough context for an external Agent to follow the contractual Workflow and report results.

**Gate:** a user can prepare a contextual Action Contract and copy a Handoff that states Workflow expectations and acceptance evidence without implying runtime enforcement.

### Phase 8 — Reassessment, Closure, and Advanced Integrations (P1/P2)

- [ ] Associate returned replies, Task updates, and artifact revisions with the originating Handoff and Workflow Run.
- [ ] Refresh Evidence and Task-to-Stage mappings after execution.
- [ ] Reassess affected Stage Runs, Workflow Run, Work, and Project.
- [ ] Define human review/confirmation for resolving conflicts and closing Work.
- [ ] Preserve Comment, Handoff, Task, Evidence, rework, and resolution history.
- [ ] Test duplicate/out-of-order responses, partial completion, reopened work, changed source revisions, and conflicting claims.
- [ ] Only after the supervisory loop is validated, evaluate direct Agent integrations and Runtime Enforcement as separate Features with explicit security/permission/bypass behavior.
- [ ] Evaluate recipient directory, automated routing, source write-back, and platform expansion as separate Features with validated business cases.

**Gate:** Mochi closes the loop with revision-aware Evidence and human confirmation. Any runtime integration has its own approved security and enforcement contract.

## 5. Cross-Cutting Constraints

- Never treat a Derived assessment as an Observed fact.
- Never treat missing Evidence as Failed; use Unknown when the requirement cannot be decided.
- Never infer Stage/Work completion from PR merge, Task completion, or an Agent statement alone.
- Never accept test Evidence without identifying the revision tested.
- Never silently drop malformed, inaccessible, stale, or conflicting source data.
- Never silently infer or alter a Task-to-Stage mapping without preserving its rationale and provenance.
- Never let a new Workflow Definition version silently mutate an existing Run.
- Preserve Evidence and assessment history across rework.
- Do not require comprehensive manual Task maintenance.
- Do not imply external Agent runtime enforcement when only copy/paste supervision exists.
- Do not build a general-purpose Workflow engine before validating the Mochi SDLC Reference Workflow.
- Keep source adapters, domain semantics, Workflow model, Task observation, Evidence, assessment, Review Layer, presentation, and Handoff responsibilities separate.
- Keep user content and Comments untrusted; apply safe parsing/rendering and input validation.
- Mobile-quality UX is required, but no specific runtime/framework is selected by this plan.

## 6. Feature Delivery Rules

- Each independently deliverable capability in Phases 1–8 requires its own Feature Spec and detailed implementation Plan.
- Each Feature branch starts from the latest main and contains one independent Spec.
- Follow AGENTS.md, docs/engineering/feature-lifecycle.md, and docs/engineering/testing.md.
- Use the repository's Superpowers workflow for requirements analysis, planning, implementation, review, and verification.
- Plan checklist items here are Mochi engineering/product-development tasks, not AI Executor Task records; the product's execution Task hierarchy is owned and maintained by the AI Executor.
- Update a Feature Spec Status only on lifecycle transitions; track task progress in its Plan.
- Do not mark a Feature Done without review, applicable CI verification, and verified Acceptance Criteria.
- Preserve completed historical work and its evidence; reassess reuse rather than rewriting history.
- GitHub remains the source of truth for branches, commits, PRs, CI, and review state.

## 7. Current Planning Status and Verification Record

| Phase | Status | Evidence / next gate |
|---|---|---|
| 0 — Product strategy baseline | Updated; awaiting PR review | Strategy Spec, this Plan, Project Plan, and PR diff |
| 1 — Work/Workflow/domain foundation | Not started | Dedicated Project/Work and Work-level Workflow Feature Specs; compatibility decision for existing Topic Workflow contracts |
| 2 — Mochi SDLC Reference Workflow | Not started | Reference Workflow definition and representative path/rework fixtures |
| 3 — AI Task observation and Stage Evidence | Not started | Task observation/mapping and Stage Evidence Feature Specs with revision-aware provenance |
| 4 — Assessment and attention | Not started | Requirement/Stage/Run/Work/Project assessment rules and deterministic verification |
| 5 — Daily Portfolio | Not started | Approved phone-quality Portfolio/Work UX and assessment integration |
| 6 — Document Review | Not started | Approved format/anchor/review Feature Specs |
| 7 — Action Contract/Handoff | Not started | Approved Action Contract and supervisory Handoff Feature Spec |
| 8 — Reassessment/integrations | Deferred until earlier loop validated | Evidence-backed closure; separate Agent runtime, routing, and platform Features |

This is a product-level dependency sequence, not authorization to implement all phases together or an operational Feature queue. Select the next Feature from the current GitHub Issues: inspect their current scope, dependencies, and acceptance context, then reconcile them with actual repository code, existing Specs/Plans, open PRs, commits, and verification evidence. Use this Plan and the Feature Backlog document only as planning context. Prefer the smallest independently useful vertical slice that satisfies the next unmet dependency.

## 8. Verification Record for This Planning Revision

- Review input: PR #27 review submitted 2027-01-02, requesting Work-level Workflow, Agent-owned Tasks, Stage-mapped Evidence, Mochi SDLC as Reference Workflow, and precise runtime-enforcement boundaries.
- Repository inspection: existing Topic-scoped linear Workflow Definition/Run/Evaluation contracts and Event variants exist under packages/contracts; the earlier Workflow Feature Spec remains marked In Review. The current packages/domain package has no domain source files. This plan therefore requires an explicit compatibility/evolution decision and does not claim the new Work-level model is implemented.
- Planning-only change: no application code, Agent integration, Workflow execution engine, or Runtime Enforcement is introduced by this revision.
- Final documentation verification is recorded in the PR description after re-fetching all three updated artifacts and checking their cross-document consistency.
