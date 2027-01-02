# Mochi Product Strategy — Personal Work Command Center

- Status: Accepted (explicit user acceptance recorded 2027-01-02; PR #27 merged)
- Date: 2027-01-02
- Scope: Product direction, domain concepts, core workflows, product boundaries, and roadmap foundation. Detailed feature behavior, schemas, and implementation belong in separate Feature Specs.

## 1. Product Vision

Mochi is **Your Personal Work Command Center**: the single daily entry point from which a person understands all managed Projects, sees each Work's progress, identifies where human attention is needed, reviews source material, makes decisions, and directs the people or AI Agents responsible for execution.

Mochi is an AI-era, human-in-the-loop work management workspace. It is not another task tracker, source-code host, AI coding Agent, or execution environment. Its responsibility is to observe work across projects and tools, understand it through explicit Contracts, Workflows, and evidence, assess progress, surface decisions and interventions, and prepare clear instructions for the appropriate executor.

The intended daily experience is:

1. Open Mochi and see all managed Projects, their overall progress, and their Works.
2. Identify blocked, stale, unverified, review-required, or decision-required Works.
3. Open a Work and inspect its Workflow, Specs, Plans, source files, implementation Tasks, Evidence, and discussions.
4. Add a Comment, reply, make a decision, or express an instruction in context.
5. Turn that interaction into an Action Contract and prepare a contextual Handoff.
6. Initially copy the instruction and paste it into the target Agent or communication channel.
7. Reassess the Work from updated Tasks, artifacts, and Evidence after execution.

Mochi should reduce context reconstruction and avoid creating a second manual progress-reporting system.

## 2. Product Model and Work Hierarchy

The human-facing management hierarchy is:

- **Project** — a substantial goal or initiative.
- **Work** — an independently meaningful outcome or deliverable within a Project. Work is the primary unit of human prioritization, supervision, acceptance, and progress assessment.
- **Workflow** — the versioned process definition that describes how a Work is expected to progress and how its outcomes are assessed.
- **Workflow Run** — one execution instance of a specific Workflow Definition version for a Work.
- **Workflow Stage** — a defined outcome/verification boundary within a Workflow, instantiated within a Workflow Run.
- **Task** — an execution-level work item whose creation, decomposition, sequencing, maintenance, and lifecycle management are owned by the AI Agent/executor performing the Work. Mochi observes these Tasks and maps them to the Work's Workflow Stages; humans do not manually create or maintain the execution Task hierarchy as a normal Mochi responsibility.

The conceptual relationship is:

**Project → Work → Workflow Definition → Workflow Run → Workflow Stage Runs**

A Work references a specific immutable Workflow Definition version. Its Workflow Runs preserve execution history. A Run instantiates the Definition's Stages and their dependencies. Evidence and observed Agent Tasks inform Stage assessments; Stage assessments inform Work assessment; Works inform Project assessment.

Humans own Project and Work management: they create and prioritize Projects/Works, set goals and desired outcomes, adjust scope and constraints, define acceptance expectations, and make material decisions. Humans do not own the normal creation, decomposition, sequencing, maintenance, or status/lifecycle management of execution-level Tasks, and Mochi must not require them to maintain that Task hierarchy manually.

The AI Executor performing a Work owns the execution-level Task hierarchy end to end: it creates Tasks, decomposes and sequences them, maintains dependencies and status, and updates the implementation artifacts it owns. Mochi observes Tasks and execution activity, preserves provenance, and maps them to Workflow Stages; it must not silently mutate Agent-owned Tasks. Any future write-back requires an explicit supported integration, permission, and authority model. Human-authored items already present in an external source may be observed as source records, but do not change Mochi's default ownership contract or create a requirement for humans to maintain the execution hierarchy.

A Workflow Definition may be reused by many Works. A Work may select a specialized version when needed, but must not require a separate human-authored Workflow for every Task. A Stage may be supported by multiple Tasks. A Task may support multiple Stages only through explicit, traceable mappings that explain its role; Task completion alone never completes a Stage.

## 3. Contract-Driven Product Foundation

A **Contract** is a versioned declaration of an entity's identity, intent, expected outcomes, constraints, deliverables, relationships, and acceptance conditions. Contracts may be represented in Markdown, JSON, YAML, or other explicitly supported formats and discovered from different sources.

Project and Work Contracts establish the goals and acceptance expectations. A **Workflow Definition** is a distinct, reusable, versioned Contract that defines the process and assessment requirements used by a Work. A Work's binding to a Workflow Definition records the exact Definition identity and version. Definition revisions are immutable; a new revision does not silently alter an existing Run.

### 3.1 Contract responsibilities

Project and Work Contracts should describe, as applicable:

- Stable identity and entity type.
- Name, purpose, scope, owner, and relationships.
- Goals, expected outcomes, deliverables, and acceptance criteria.
- Declared status, dependencies, blockers, risks, and important decisions.
- Links to Workflow Definitions, Specs, Plans, source documents, code, PRs, verification records, and other relevant artifacts.
- Contract schema/version and source identity.

Workflow Definitions describe the process by which a Work's outcomes are reached and verified. They define Stages, required outcomes, required Evidence, acceptance/completion criteria, dependencies, permitted transitions, conditional branches, and rework/retry behavior.

Task records may be discovered from Agent outputs, source systems, or execution integrations. Mochi does not require humans to author a complete Task breakdown or Task Contract.

A Contract parser maps supported external representations into a unified Domain Model. It validates required fields and version compatibility, reports malformed or ambiguous data, and preserves traceability to the original source. Document bodies and repository structures remain user-owned and reasonably flexible.

### 3.2 Source of truth and authority

The Contract Owner or responsible source system maintains authoritative Project/Work intent and source artifacts. An executor maintains the Tasks and implementation artifacts it owns. Mochi reads, observes, validates, maps, and assesses these records; it does not silently become a competing authority.

Mochi may store its own Workflow Run projections, Evidence links, assessments, comments, annotations, handoff records, and human decisions. These records must remain distinguishable from authoritative source data and from executor claims.

### 3.3 Evidence and state semantics

Mochi distinguishes:

- **Observed** — directly read from a source, including its identity, revision/version, retrieval/observation time, and access/provenance metadata.
- **Derived** — inferred by applying explicit, versioned rules to Contracts, Workflow requirements, observed Tasks, and Evidence.
- **Confirmed** — explicitly confirmed by a human with identity/provenance and time.

Evidence is a structured input to a particular Workflow Stage requirement, not merely a file attached to a Work. Evidence records should retain, where applicable:

- The Work, Workflow Run, Stage Run, and requirement it supports.
- Source identity and exact source revision/version (for example, the code commit tested by a test report).
- Observation time and retrieval provenance.
- Evidence kind/role, such as source artifact, test result, review result, approval, operational observation, or executor completion claim.
- Related Task/activity and the specific outcome or criterion it addresses.
- Whether the item is an independently observed artifact/result or an executor's unverified statement.
- Confidence and derivation details when a conclusion is inferred rather than directly observed.

Evidence requirement assessment uses explicit states:

- **Unknown** — evidence is absent, inaccessible, stale beyond the applicable rule, or insufficient to decide. Unknown is not failure.
- **Not met** — available valid evidence demonstrates that the requirement is not satisfied, or a required verification has explicitly failed.
- **Satisfied** — the required evidence supports the criterion under its defined acceptance rule.
- **Conflicted** — relevant evidence disagrees or cannot be reconciled.
- **Not applicable** — the requirement is explicitly excluded by a documented condition or authorized decision.

A missing test report is Unknown, not Failed. A failed test report for the exact revision under evaluation is Not met. A test report for a different code revision cannot silently prove the current revision. An Agent's statement that it finished is an execution claim, not verification evidence. A merged PR is an integration observation, not proof that acceptance criteria passed.

Derived conclusions must never be presented as observed facts. Assessments retain evidence references, source revisions, observation times, rule/Workflow versions, and uncertainty. Human confirmation is a separate signal, not a way to rewrite the underlying observations.

### 3.4 Workflow Definition, Run, and Stage model

A Workflow Definition is a reusable, versioned process contract. At minimum, it defines:

- Stable Workflow identity and immutable positive version.
- Stage identities and intended outcomes.
- Required Evidence and requirement identifiers for each Stage.
- Acceptance/completion criteria and the rules used to assess them.
- Stage dependencies and permitted transitions.
- Conditional branches and the conditions that select them.
- Rework/retry behavior and the relationship between a returned Stage and its prior attempt.

A Workflow Run binds one Work to one exact Workflow Definition version and records the lifecycle of that execution. A Run contains Stage Run instances, their dependencies, attempts, mapped Tasks, Evidence, and assessment history. Historical Runs remain inspectable when a Work is restarted or its Workflow binding changes.

Each Stage Run carries two independent state dimensions. They must be stored, derived, displayed, and evaluated separately; neither dimension may be inferred solely from the other.

**Stage execution lifecycle** describes where the Stage's work is in its execution process:
- **Pending** — prerequisites or branch conditions are not yet satisfied, so execution is not ready to begin.
- **Ready** — prerequisites are satisfied and the Stage may begin.
- **In progress** — execution work is underway.
- **Blocked** — execution cannot currently proceed because of an identified blocker.
- **Awaiting evidence** — execution work is reported as finished or paused pending required evidence collection/availability.
- **Completed** — the current execution attempt has ended. This says nothing by itself about whether acceptance requirements passed.

**Stage assessment outcome** describes what the available Evidence establishes about the Stage's required outcomes:
- **Unknown** — Evidence is absent, inaccessible, stale, or insufficient to decide.
- **Not met** — valid Evidence demonstrates that one or more required outcomes are unsatisfied or required verification failed.
- **Satisfied** — all applicable required outcomes meet their defined acceptance rules.
- **Conflicted** — relevant Evidence disagrees or cannot be reconciled.
- **Not applicable** — an explicit Workflow condition or authorized decision excludes the Stage's requirements from this Run.

The assessment outcome is derived from requirement-level assessments and their Evidence; it is not an execution lifecycle status. These dimensions can coexist independently: a Stage may be In progress with an Unknown assessment, Blocked with a Not met assessment, or Completed with a Not met/Unknown/Conflicted assessment. In particular, Completed never means Satisfied, and missing Evidence remains Unknown rather than failure.

Workflow progression is not assumed to be a fixed linear checklist. Definitions must be able to describe dependencies, parallel Stages, conditional Stages, and rework paths. Each Stage Run records both its execution lifecycle and its assessment outcome for the exact attempt and Workflow Definition version.

A Workflow Definition is not itself an execution engine. The initial product needs enough domain semantics to represent and supervise the reference Workflow, not a general-purpose automation runtime.

### 3.5 Workflow discovery, inference, and authoring

Mochi supports two complementary paths for obtaining a Workflow Definition:

1. **Discovery-first inference:** Mochi examines the user's existing work artifacts and context—including Project/Work Contracts, Specs, Plans, execution Task descriptions, repository structure and history, source metadata, and relevant activity—to infer a candidate Workflow and map discovered artifacts to candidate Stages and requirements. This is the default low-friction path: Mochi should first understand how the user already works rather than require the user to design a process before receiving value.
2. **User-defined authoring:** a human may create a Workflow Definition directly or edit a discovered candidate, including its Stages, requirements, dependencies, conditions, and acceptance rules. This path remains available even when discovery is incomplete or unsuitable.

Discovery produces a **Candidate Workflow**, not an authoritative or active Definition. Each inferred Stage, requirement, and artifact mapping retains provenance to its source references and exact revisions where available, observation time, inference/mapping rationale, confidence, and unresolved ambiguity. Missing, inaccessible, stale, or contradictory source material must be surfaced as Unknown or Conflicted rather than filled in as fact. Workflow Categories may help classify, search, suggest, or template common patterns, but must never restrict users to a fixed catalogue or prevent custom Workflows.

A human reviews and confirms a candidate before it becomes the authoritative Workflow Definition bound to a Work. Confirmation publishes an immutable Definition version. Subsequent edits create a new candidate/revision and require confirmation before they affect new or existing Work bindings; they never rewrite historical Definitions or Runs. The Work's active binding always identifies the exact confirmed Definition version. A human-authored Definition follows the same versioning and confirmation rules.

Discovery and mapping confidence are decision-support signals, not substitutes for confirmation. The UI must distinguish discovered facts, inferred candidates, user-authored content, and human-confirmed Definition versions.

### 3.6 AI Tasks and responsibility boundaries

Project and Work are the human management surface. Humans own goals, desired outcomes, priority, scope, constraints, acceptance requirements, and material decisions.

The AI Executor owns creation, decomposition, sequencing, dependency management, maintenance, status, and lifecycle of all execution-level Tasks it performs for the Work. Humans are not expected to create or maintain this Task hierarchy. Mochi observes Task identity, status, dependencies, activity, provenance, and source revisions where available. It maps Tasks to Workflow Stage Runs through explicit relationships (for example, implements, supports, or verifies). A Stage may have several Tasks; a Task may support multiple Stages only when each mapping is explicit and justified. Mochi is observational by default and must not silently alter executor-owned Task records; any future mutation requires an explicit integration and permission contract.

Mochi may derive Task-to-Stage mappings from evidence or executor metadata, but inferred mappings must be marked Derived with confidence and must remain reviewable. Mochi must not silently treat an unmapped Task as irrelevant or a completed Task as proof that a Stage is satisfied.

### 3.7 Contractual supervision versus runtime enforcement

The initial copy/paste Handoff creates a **Contractual / Supervisory Boundary**: Mochi declares the expected Workflow, required outcomes, constraints, Evidence, and acceptance rules; packages them into instructions; observes returned activity and artifacts; and assesses conformance.

It does **not** create **Runtime Enforcement**. Without a supported Agent integration, Mochi cannot technically prevent an external Agent from skipping a Stage, changing its own plan, or ignoring a constraint. The product must not claim to enforce behavior it can only request and supervise.

Runtime Enforcement may be considered later through explicit Agent integrations that can apply controls during execution. Such integrations require separate security, permission, failure, and bypass semantics and are not part of the initial Workflow foundation.

## 4. Core Product Capabilities

### 4.1 Daily Portfolio and Work Overview

The home experience is the user's single daily entry point. It provides:

- A portfolio of managed Projects and their overall progress.
- Each Project's Works, Workflow health, important dependencies, and attention items.
- A prioritized attention inbox for decisions, reviews, blockers, stale work, missing Evidence, failed verification, and conflicting claims.
- Drill-down from Portfolio to Project, Work, Workflow Run, Stage, Evidence, Task activity, and the required human action.
- Clear distinction between Observed facts, Derived assessments, and Confirmed decisions.

The interface optimizes for fast daily understanding and intervention, not manual Task maintenance.

### 4.2 Progress Intelligence

Mochi discovers relevant information from configured sources, parses Contracts and Workflow Definitions, observes executor Tasks and activities, collects Stage-mapped Evidence, and assesses Workflow Runs, Works, and Projects.

Assessment identifies, where evidence permits:

- Stage execution lifecycle, including pending, ready, in progress, blocked, awaiting evidence, and completed.
- Stage assessment outcomes, including satisfied, not met, unknown, conflicted, and not applicable. These are independent dimensions and must not be combined into one Stage status.
- Work that is progressing, blocked, stale, awaiting verification, awaiting review, or decision-required.
- Missing or inconsistent Specs, Plans, Tasks, artifacts, and acceptance criteria.
- Verification that has not run, failed, or tested a different source revision.
- PRs or artifacts awaiting human review.
- Work that appears complete but has not been confirmed.

Progress must be explainable and traceable. PR merge, Task completion, or an Agent's completion statement alone never proves that a Stage or Work is complete.

### 4.3 Document and Artifact Review

Mochi should open and review source material from different systems within one consistent workspace. Initial text-oriented formats include Markdown, JSON, YAML, and source code. Additional formats may be considered later based on actual demand.

Review is read-first. Mochi should not require write access to the original source. Its independent Review Layer may contain Comment threads, replies, annotations, decisions, review status, resolution history, anchors, source identity, and revision identity.

Anchoring must be format-aware:
- Markdown: heading/paragraph context, selected quote, prefix/suffix, offsets, and content fingerprints.
- JSON: JSON Pointer.
- YAML: a stable path representation with ambiguity handling.
- Source code: repository-relative path, symbol/context where available, line range, selected text, diff hunk, and revision identity.

Line numbers alone are not stable anchors. Ambiguous re-anchoring requires human confirmation; comments must never silently move to unrelated content.

### 4.4 Comment, Discussion, and Action Contract

A Comment can express:
- **Review** — identify a problem, inconsistency, missing Evidence, or requested change.
- **Decision** — record a human choice or resolution.
- **Instruction** — state what an executor should do next.

Comments support replies and continued discussion. One or more Comments may be compiled into an **Action Contract** containing the intended outcome, Work and Workflow context, relevant Stage/requirement, source references/revisions, constraints, expected output, and acceptance criteria. Original Comments and history remain intact. A Comment is not automatically a Task.

### 4.5 Handoff and Agent Direction

A **Handoff** packages an Action Contract and sufficient context for a human or Agent, including the target Work, Workflow/Stage requirements, related Comments, source revisions, Evidence, constraints, expected output, and acceptance criteria.

Initially Mochi generates a complete, copyable instruction for manual paste into ChatGPT, Codex, Claude Code, another Agent, or a human channel. Automated identity resolution, routing, dispatch, and Agent integrations are later capabilities.

Copying text does not prove delivery, acknowledgement, execution, or completion. Handoff states must reflect actual evidence.

### 4.6 Reassessment and Feedback Loop

After an executor updates Tasks or source artifacts, Mochi observes new revisions, refreshes Evidence, updates Task-to-Stage mappings, reassesses affected Stages and the Workflow Run, then reassesses the Work and Project. Human review and confirmation remain explicit.

The core loop is:

**Observe → Understand → Map Execution → Assess Stages → Identify Attention → Human Decision → Action Contract → Handoff → Reassess**

## 5. Data Sources and Synchronization

GitHub is an important source, not the product's center or exclusive data store. Other sources may include local files, repositories, documents, Agent task/activity records, and future work systems.

Mochi discovers and collects only information needed for current Project/Work understanding. Source adapters preserve source identity, revision/version, retrieval time, provenance, permissions, and errors.

The conceptual pipeline is:

**Sources → Discovery → Contract / Workflow Parsing → Unified Domain Model → Task Observation and Mapping → Stage Evidence → Workflow Assessment → Work / Project Assessment → Human Actions**

Retrieval is not verification. Partial source failure, stale data, and unavailable evidence remain visible.

## 6. Domain Boundaries and Responsibility

| Actor / component | Responsibility |
|---|---|
| Project / Work Owner (human) | Creates and prioritizes Projects/Works; defines goals, constraints, acceptance expectations; makes decisions and confirms outcomes |
| Workflow Definition Owner | Defines and versions the reusable process, Stage requirements, dependencies, transitions, and completion rules; may be the Work owner or a delegated maintainer |
| AI Agent / executor | Owns creation, decomposition, sequencing, dependency management, maintenance, status, and lifecycle of execution Tasks; performs work; updates artifacts it owns; reports claims and results |
| Source adapter | Retrieves Contracts, Workflow Definitions, Tasks, activities, artifacts, revisions, Evidence, errors, and access constraints |
| Mochi | Observes and maps execution, validates Contracts, records Workflow Runs, links Stage Evidence, assesses progress, presents attention, supports Review, and prepares Handoffs |
| Human Reviewer | Reviews Evidence and assessments, resolves conflicts, makes material decisions, and confirms acceptance |

Mochi is the observation, understanding, assessment, review, and direction layer—not the primary execution Agent, a second manual Task tracker, or an Agent runtime.

## 7. Product Principles and Constraints

1. **One daily entry point:** Portfolio, Work progress, and human attention are accessible from Mochi.
2. **Project/Work-first:** humans manage outcomes and decisions, not every implementation Task.
3. **Workflow is first-class:** every assessed Work uses an explicit, versioned Workflow Definition and a corresponding Run.
4. **Agent-owned execution detail:** Agents create/manage Tasks; Mochi observes and maps them to Workflow Stages.
5. **Evidence before conclusions:** each Stage assessment is tied to specific requirements and traceable Evidence.
6. **Unknown is not Failed:** absence or insufficiency of Evidence must not be interpreted as failure.
7. **Explainable state:** Observed, Derived, and Confirmed remain distinct, with source revisions and rule versions.
8. **Human-in-the-loop:** humans make material decisions and authorize consequential Handoffs.
9. **Supervision before enforcement:** copy/paste Handoff provides contractual supervision, not technical runtime enforcement.
10. **Source-agnostic domain:** no single source, Agent, Task tracker, or folder layout defines the core model.
11. **Incremental integration:** manual Handoff is sufficient initially; automated routing is not a prerequisite.
12. **Mobile-quality experience:** core daily workflows must be effective on a phone; runtime/platform priority remains a separate architecture decision.
13. **Simple, verifiable increments:** each independently deliverable capability receives its own Feature Spec, Plan, acceptance criteria, and verification record.

## 8. Non-Goals

Mochi is not intended to:
- Replace GitHub, source control, CI systems, document stores, or execution Agents.
- Become a Jira clone that requires manual creation and maintenance of every Task and status.
- Execute all implementation work itself.
- Technically enforce arbitrary external Agent behavior without an integration capable of doing so.
- Build a general-purpose workflow automation/orchestration engine as the first Workflow increment.
- Require write access to every source system.
- Automatically route or launch Agents in the initial release.
- Mirror every file or historical event from connected sources.
- Force all projects into one rigid folder structure or authoring format.
- Claim completion from a proxy signal such as PR merge, Task completion, or executor statement.
- Select a specific mobile framework, sync backend, or Agent integration before the relevant architecture/Feature Specs.

## 9. Initial Acceptance Criteria for This Strategy

- [x] Mochi is defined as the user's single daily work entry point and Personal Work Command Center.
- [x] Project and Work are the primary human management levels.
- [x] Workflow Definition, Workflow Run, and Workflow Stage are first-class Work-level concepts with distinct responsibilities.
- [x] Workflow Definitions are reusable and versioned; Runs bind to an exact immutable Definition version.
- [x] Workflow acquisition supports discovery-first inference and direct user-defined authoring/editing.
- [x] Discovered Workflows remain candidates until human review/confirmation; provenance, source revisions, observation times, rationale, confidence, and ambiguity are retained.
- [x] Workflow Categories are advisory only and do not constrain custom Workflow definitions.
- [x] Workflow Stages support dependencies, conditional/parallel progression, permitted transitions, and rework without assuming a fixed linear checklist.
- [x] Each Stage Run separates execution lifecycle (Pending, Ready, In progress, Blocked, Awaiting evidence, Completed) from assessment outcome (Unknown, Not met, Satisfied, Conflicted, Not applicable); completion does not imply satisfaction.
- [x] Humans own Project/Work goals, scope, constraints, acceptance expectations, and decisions; AI Executors own creation, decomposition, sequencing, maintenance, and lifecycle of execution Tasks.
- [x] Mochi observes AI Tasks and maps them explicitly to Workflow Stages without requiring comprehensive manual Task maintenance.
- [x] Evidence is mapped to Stage requirements and retains source, revision, observation time, role/kind, and provenance.
- [x] Evidence assessment distinguishes Unknown, Not met, Satisfied, Conflicted, and Not applicable.
- [x] Agent completion claims, Task completion, PR merge, and verification results have distinct evidentiary meanings.
- [x] Observed, Derived, and Confirmed state semantics are explicit.
- [x] Contractual/Supervisory Boundary is distinguished from Runtime Enforcement.
- [x] Mochi's own Spec-driven Development process is the first Reference Workflow, not a universal requirement for all users.
- [x] The strategy explicitly avoids building a general-purpose workflow engine before validating the reference use case.
- [x] Document review, Comments, Action Contracts, and copy/paste Handoffs remain part of the product loop.
- [x] Mobile-quality UX is required without prematurely fixing platform/runtime architecture.
- [ ] Detailed Project/Work/Workflow Contract schemas and validation rules are approved in dedicated Feature Specs.
- [ ] The Mochi SDLC Reference Workflow is modeled and validated end-to-end.
- [ ] Stage execution lifecycle and independent assessment outcomes, plus Stage-mapped Evidence and Unknown/Not met/Satisfied/Conflicted/Not applicable behavior, are implemented and verified.
- [ ] Task observation and Task-to-Stage mapping are implemented and verified.
- [ ] Portfolio, Review, Action Contract, and Handoff capabilities are implemented and verified.

## 10. Reference Workflow and Relationship to the Roadmap

Mochi's own Spec-driven Development is the first concrete Reference Workflow used to validate the domain model end-to-end:

**Specification → Plan → AI Task Decomposition → Implementation → Testing → Verification against Acceptance Criteria → Code Review → Integration / Merge → Release / Deployment Validation (when applicable)**

This reference process is not required of every Mochi user. It must support parallel work where dependencies allow, conditional stages such as release validation, and rework paths that return work to an earlier stage. A review rejection or failed acceptance check creates explicit rework; it does not erase prior evidence or history.

The Reference Workflow is a validation fixture for the smallest useful Workflow capability, not a commitment to build a general-purpose workflow engine. The product-level outcomes and principles live in [the Project Plan](../../PROJECT_PLAN.md). GitHub Issues are the single source of truth for the canonical Feature backlog and Feature-level dependencies/progress. The [Feature Backlog](../../FEATURE_BACKLOG.md) is only a foundational planning reference with an initial Epic grouping and non-authoritative dependency snapshot; detailed strategic phase context lives in the [Product Development Plan](../plans/2027-01-02-mobile-first-platform-transition.md).

This strategy refines the prior Topic-centric, Android-P0 product assumption. Existing implementation and completed work remain repository history and may be reused only after the new Feature Specs validate their fit. No existing code or milestone is implicitly deleted or declared obsolete by this strategy alone.
