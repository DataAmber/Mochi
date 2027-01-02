# Mochi Product Strategy — Personal Work Command Center

- Status: Approved
- Date: 2027-01-02
- Scope: Product direction, domain concepts, core workflows, product boundaries, and roadmap foundation. Detailed feature behavior and implementation belong in separate Feature Specs.

## 1. Product Vision

Mochi is **Your Personal Work Command Center**: the single daily entry point from which a person understands the state of all managed projects, decides where human attention is needed, reviews source material, and directs the people or AI agents responsible for execution.

Mochi is an **AI-era, human-in-the-loop work management workspace**. It is not another task tracker, source-code host, AI coding agent, or execution environment. Its primary responsibility is to observe work across projects and tools, understand it through explicit Contracts and evidence, identify decisions and interventions needed from a human, and prepare clear instructions for the appropriate executor.

The intended daily experience is:

1. Open Mochi and see all managed Projects, their overall progress, and the Works within them.
2. Identify blocked, stale, completed-but-unreviewed, or decision-required Works.
3. Open a Work and inspect its Specs, Plans, source files, implementation evidence, and discussions.
4. Add a Comment, reply, make a decision, or express an instruction in the context of the relevant document or Work.
5. Turn that interaction into an Action Contract and prepare a contextual Handoff for an intended recipient.
6. Initially copy the prepared instruction and paste it into the target Agent or communication channel. Automated routing can follow later.
7. Reassess the Work from updated Contracts and evidence after execution.

Mochi should reduce the number of tools a person must visit and the amount of context they must reconstruct. It should not create a second manual progress-reporting system.

## 2. Product Model and Work Hierarchy

The primary user-facing hierarchy is:

- **Project** — a substantial goal or initiative, conceptually similar to a SAFe Epic.
- **Work** — an independently meaningful outcome or deliverable within a Project, conceptually similar to a SAFe Feature.
- **Task** — an execution-level item within a Work, conceptually similar to a SAFe User Story. Task management is secondary; Mochi should not require users to maintain every implementation task manually.

The initial product should concentrate on Project and Work. Task detail may be discovered from source systems or included in a Work Contract, but a full task-management system is not a first-order requirement.

A Project's progress is derived from its Works, their goals, dependencies, importance, status, and supporting evidence. It must not be calculated as a naive average of manually entered percentages. Progress assessments must expose their method, confidence, evidence, and uncertainty.

## 3. Contract-Driven Product Foundation

A **Contract** is the authoritative, versioned declaration of an entity's meaning, intent, expected state, constraints, deliverables, and acceptance conditions. Contracts may be expressed through Markdown, JSON, YAML, or other explicitly supported formats and discovered from different data sources.

The Contract is the semantic foundation that allows Mochi to understand projects without requiring every user to adopt one rigid folder structure or duplicate their project state into a Mochi-only document.

### 3.1 Contract responsibilities

Project and Work Contracts are the initial priority. They should describe, as applicable:

- Stable identity and entity type.
- Name, purpose, scope, owner, and relationships.
- Goals, expected outcomes, deliverables, and acceptance criteria.
- Current declared status and relevant lifecycle semantics.
- Dependencies, blockers, risks, and important decisions.
- Links to Specs, Plans, source documents, code, PRs, verification records, and other evidence.
- Contract schema/version and source identity.

Task Contracts are optional and lower priority. A Contract parser maps supported external representations into a unified internal Domain Model. It must validate required fields and version compatibility, report malformed or ambiguous data, and preserve traceability to the original source.

Mochi should allow document bodies and repository structures to remain user-owned and reasonably flexible. It should define a clear Contract interface and mapping rules rather than force all content into a single rigid document template.

### 3.2 Source of truth and authority

The Contract Owner or responsible source system maintains authoritative project state. Mochi reads and interprets that state; it does not silently become a competing authority.

Mochi may store its own review metadata, comments, annotations, handoff records, and user decisions. These are Mochi-owned collaboration records and must be distinguishable from authoritative Project/Work state.

### 3.3 Evidence and state semantics

Mochi must distinguish:

- **Observed** — directly read from a source, such as a file revision, PR state, CI result, or declared Contract field.
- **Derived** — inferred by applying explicit rules to Contracts and observed evidence, such as a progress assessment or suspected blocker.
- **Confirmed** — explicitly confirmed by a human with identity/provenance and time.

A derived conclusion must never be presented as an observed fact. State assessments should retain source references, revision/version identity, observation time, derivation rule/version, confidence, and relevant evidence. When evidence conflicts or is stale, show uncertainty instead of silently choosing a value.

## 4. Core Product Capabilities

### 4.1 Daily Portfolio and Work Overview

The home experience is the user's single daily entry point. It should provide:

- A portfolio of managed Projects and their overall progress.
- Each Project's active Works and their progress/status.
- A prioritized attention inbox for decisions, reviews, blockers, stale work, and verification.
- Clear distinction between observed facts, derived assessments, and human-confirmed decisions.
- Drill-down from Portfolio to Project, Work, evidence, and the required human action.

The interface should optimize for fast daily understanding and intervention, not for manually editing many task fields.

### 4.2 Progress Intelligence

Mochi discovers relevant information from configured sources, parses Contracts, builds a unified Domain Model, and assesses Project/Work progress.

The assessment should identify, where evidence permits:

- Work that is progressing, blocked, stale, or awaiting review.
- Missing or inconsistent Specs, Plans, Contracts, and acceptance criteria.
- Verification that has not run, failed, or lacks evidence.
- PRs or artifacts awaiting human review.
- Decisions that require the user's judgment.
- Work that appears complete but has not been confirmed.

Progress must be explainable and traceable. A merged PR alone does not prove that a Work is complete.

### 4.3 Document and Artifact Review

Mochi should open and review source material from different systems within one consistent workspace. Initial text-oriented formats include Markdown, JSON, YAML, and source code. Additional formats such as PDF may be considered later based on actual demand.

Review is read-first. Mochi should not require write access to the original source. It may keep an independent Review Layer containing:

- Comment threads and replies.
- Annotations and review status.
- Decisions and instruction intent.
- Resolution history.
- Source identity and revision identity.
- Stable anchors and re-anchoring status.

Anchoring must be format-aware:
- Markdown: heading/paragraph context, selected quote, prefix/suffix, offsets, and content fingerprints.
- JSON: JSON Pointer.
- YAML: a stable path representation with ambiguity handling.
- Source code: repository-relative path, symbol/context where available, line range, selected text, diff hunk, and revision identity.

Line numbers alone are not stable anchors. When content changes, Mochi should attempt conservative re-anchoring. If the match is ambiguous or cannot be trusted, mark the comment as requiring confirmation; never silently move it to unrelated content.

### 4.4 Comment, Discussion, and Action Contract

A Comment is more than free-form feedback. In context, it can express a review finding, a decision, or an instruction that should lead to work.

Comment threads support replies and continued discussion by humans or external executors. Each comment retains its author/provenance, timestamp, target context, and source revision where applicable.

Mochi should support at least these intents:

- **Review** — identify a problem, inconsistency, missing evidence, or requested change.
- **Decision** — record a human choice or resolution.
- **Instruction** — state what an executor should do next.

A Comment can be promoted or compiled into an **Action Contract**. The Action Contract structures the intended outcome, relevant context, constraints, source references, requested work, and acceptance/verification expectations. It should avoid forcing users to re-enter information already available from the Project, Work, document, or thread.

A Comment is not automatically a Task. One or more Comments may contribute to an Action Contract; an Action Contract may be revised, discussed, or split when necessary. The original Comments and their history remain intact.

### 4.5 Handoff and Agent Direction

A **Handoff** packages an Action Contract and the minimum sufficient context for a recipient or executor. It may include:

- Target Project and Work.
- Action Contract and relevant Comment thread.
- Source document links, anchors, and revision identifiers.
- Related Contract, Spec, Plan, and evidence.
- Constraints, expected output, and acceptance criteria.
- Recipient/executor intent and handoff history.

**Initial delivery:** Mochi generates a complete, copyable instruction. The user manually pastes it into ChatGPT, Codex, Claude Code, another Agent, or a human communication channel. Recipient selection may initially be a lightweight label or manual field; automated identity resolution, routing, dispatch, and Agent integrations are later capabilities.

Mochi must distinguish generated, copied, manually reported as sent, acknowledged, in-progress, returned-for-review, and resolved states where those states are supported by evidence. Copying text does not prove that a recipient received or accepted it. Do not claim delivery or execution without confirmation/evidence.

### 4.6 Reassessment and Feedback Loop

After an executor updates source artifacts or Contracts, Mochi observes the new revisions and evidence, reassesses the Work, and surfaces results for human review. Human confirmation and review outcomes feed Mochi-owned collaboration state without silently overwriting authoritative source data.

The core loop is:

**Observe → Understand → Assess → Identify Attention → Human Review / Decision → Action Contract → Handoff → Reassess**

## 5. Data Sources and Synchronization

GitHub is an important source, not the product's center or exclusive data store. Other sources may include local files, repositories, documents, and future work systems.

Mochi should discover and collect only the information needed for current Project/Work understanding. It does not need to mirror every repository file or retain every historical event from every source.

The conceptual pipeline is:

**Sources → Document Discovery → Contract Parsing → Unified Domain Model → Evidence Collection → Progress Assessment → State Projection → Human Actions**

Source adapters should preserve source identity, revision/version, retrieval time, and permissions/errors. Periodic refresh and on-demand refresh may both be useful. The initial cadence and sync architecture are implementation decisions for later Specs.

## 6. Domain Boundaries and Responsibility

| Actor / component | Responsibility |
|---|---|
| Contract Owner / authoritative source | Maintains the true Project/Work intent, declared state, and authoritative artifacts. |
| Mochi | Discovers, reads, parses, validates, assesses, presents, reviews, and prepares actionable handoffs. |
| Human Reviewer / user | Prioritizes attention, reviews evidence, adds comments, makes decisions, confirms outcomes, and authorizes handoffs. |
| AI Agent / executor | Performs most implementation or operational work and updates the authoritative artifacts it owns. |
| Source adapter | Retrieves source data and exposes provenance, revision, errors, and access constraints. |

Mochi is the observation, understanding, assessment, review, and direction layer—not the primary execution agent and not a second manual Jira.

## 7. Product Principles and Constraints

1. **One daily entry point:** Portfolio, Work progress, and human attention must be accessible from Mochi.
2. **Contract-first:** understand work through versioned Contracts and evidence, not manually maintained duplicate status fields.
3. **Read before manage:** default to reading source artifacts and maintaining an independent Review Layer.
4. **Explainable state:** every meaningful assessment must be traceable to evidence and must expose uncertainty.
5. **Human-in-the-loop:** humans make material decisions and authorize consequential handoffs.
6. **Low-friction interaction:** a contextual Comment should be reusable as an Action Contract without re-entering its context.
7. **Source-agnostic domain:** GitHub and any single file layout must not define the core domain model.
8. **Incremental integrations:** copy/paste handoff is sufficient initially; automated routing is not a prerequisite.
9. **No duplicate task bureaucracy:** Project and Work are primary; do not require comprehensive manual Task maintenance.
10. **Data safety:** malformed, stale, inaccessible, or conflicting information must be visible, not silently discarded or guessed.
11. **Mobile-quality experience:** the daily overview and review/handoff workflows must be effective on a phone. Specific platform/runtime priority remains a separate architecture and delivery decision grounded in repository constraints and validated usage.
12. **Simple, verifiable increments:** each independently deliverable capability receives its own Feature Spec, plan, acceptance criteria, and verification record.

## 8. Non-Goals

Mochi is not intended to:

- Replace GitHub, source control, CI systems, document stores, or execution Agents.
- Become a Jira clone that requires manual creation and maintenance of every task and status.
- Execute all implementation work itself.
- Require write access to every source system.
- Automatically route or launch Agents in the initial release.
- Mirror every file or historical event from connected sources.
- Force all projects into one rigid folder structure or a single authoring format.
- Claim completion from a single proxy signal such as PR merge.
- Select a specific mobile framework, sync backend, or Agent integration before the relevant architecture/Feature Specs.

## 9. Initial Acceptance Criteria for This Strategy

- [x] Mochi is defined as the user's single daily work entry point and Personal Work Command Center.
- [x] Project / Work / Task hierarchy and the Project/Work-first scope are defined.
- [x] Contracts are established as the semantic source for understanding Projects and Works.
- [x] Observed, Derived, and Confirmed state semantics are distinguished.
- [x] Source-agnostic discovery, parsing, evidence, assessment, and projection responsibilities are defined.
- [x] Document review, anchored Comment threads, replies, and independent Review Layer are defined.
- [x] Comment intent and its relationship to Action Contracts are defined.
- [x] Handoff is defined with copy/paste as the initial delivery mechanism and automated routing deferred.
- [x] Human, Mochi, Contract Owner, and Agent responsibilities are explicit.
- [x] Mobile-quality UX is required without prematurely fixing the platform/runtime architecture.
- [x] The Project Plan and roadmap are updated to align with this strategy.
- [ ] Detailed Project/Work Contract schemas and validation rules are approved in dedicated Feature Specs.
- [ ] Progress assessment rules and confidence/evidence model are specified and verified.
- [ ] Document review and anchoring behavior is implemented and verified.
- [ ] Action Contract and copyable Handoff are implemented and verified.

## 10. Relationship to the Roadmap

The authoritative milestone order, current status, and delivery sequencing are maintained in `docs/PROJECT_PLAN.md`. The detailed product discovery and implementation task breakdown is maintained in the linked Product Development Plan.

This strategy replaces the previous Topic-centric, Android-P0 product assumption. Existing implementation and completed work remain repository history and may be reused when the new Feature Specs validate their fit. No existing code or completed milestone is implicitly deleted or declared obsolete by this strategy alone.
