# Mochi Product Development Plan

> **For agentic workers:** Follow the approved Product Strategy Spec and repository Feature Lifecycle. This is a strategic, multi-Feature plan; do not implement multiple independent Features on one branch. Each Feature must have its own approved Spec, implementation plan, feature branch, tests, review, and verification evidence.

**Status:** Planning baseline approved; implementation phases not started.  
**Date:** 2027-01-02  
**Strategy Spec:** `docs/superpowers/specs/2027-01-02-mobile-first-multi-platform-product-strategy.md`  
**Authoritative roadmap:** `docs/PROJECT_PLAN.md`

## 1. Goal

Establish Mochi as the user's Personal Work Command Center: one daily entry point for understanding multiple Projects and Works, identifying where human attention is needed, reviewing source artifacts, making decisions, and directing AI Agents or other executors through contextual Action Contracts and Handoffs.

The product is Contract-driven and evidence-based. Mochi observes and assesses work; authoritative source owners and executors maintain their source artifacts. Mochi stores its own Review Layer and handoff history without silently becoming a competing source of truth.

## 2. Target Domain Architecture

The conceptual pipeline is:

`Sources → Discovery → Contract Parsing → Unified Domain Model → Evidence Collection → Progress Assessment → State Projection → Human Actions`

The core domain concepts are:

| Concept | Responsibility | Initial priority |
|---|---|---:|
| Project | Portfolio-level goal/initiative, relationships, overall progress | P0 |
| Work | Independently meaningful outcome within a Project; main unit of progress and attention | P0 |
| Task | Execution-level item within a Work; may be imported or referenced, not manually managed comprehensively | P2 |
| Contract | Versioned declaration of intent, expected state, constraints, deliverables, and acceptance | P0 |
| Source / Artifact | External or local source and its documents, files, revisions, and provenance | P0 |
| Evidence | Observed facts and references used to assess a Work | P0 |
| Progress Assessment | Explainable derived view of Project/Work state, confidence, risks, and blockers | P0 |
| Comment Thread | Contextual review, decision, instruction, and replies | P0 |
| Action Contract | Structured actionable request compiled from Comments and context | P1 |
| Handoff | Prepared and tracked transfer of an Action Contract to an intended executor | P1 |
| Review Layer | Mochi-owned comments, anchors, resolution state, and history independent of source writes | P0 |

The model must distinguish authoritative source data from Mochi-owned records. Contract parsing and assessment must preserve source identity, revision, retrieval time, and evidence provenance.

## 3. Architecture Boundaries

- **Source adapters** retrieve data from GitHub, local files, and future systems. They expose provenance, revisions, access limitations, and errors.
- **Discovery and parsing** locate supported artifacts, identify Contracts, validate schema/version, and map external representations into the unified Domain Model.
- **Domain** contains platform- and source-independent semantics for Project, Work, Contract, Comment, Action Contract, Handoff, and deterministic assessment rules.
- **Assessment** derives progress and attention from Contracts plus observed evidence. Derived conclusions remain distinguishable from observed facts and human confirmations.
- **Review Layer** stores comments, replies, anchors, decisions, review status, resolution history, and source revision references. It does not require writes to the original source.
- **Presentation** provides the daily Portfolio, Project/Work drill-down, attention inbox, document reader, review interaction, and handoff preparation.
- **Handoff adapters** initially render copyable instructions. Automated dispatch, recipient identity resolution, and Agent integrations are deferred.
- **Platform adapters** isolate file access, persistence, lifecycle, permissions, and native capabilities. Mobile-quality UX is required; platform/runtime selection must be justified by a separate architecture Feature rather than assumed by this strategic plan.

## 4. Phased Feature Plan and Tasks

### Phase 0 — Product Strategy Baseline

**Outcome:** one approved product definition and a consistent roadmap.

- [x] Reconcile the product vision with the user's daily workflow: Portfolio → Project → Work → Review/Decision → Handoff → Reassessment.
- [x] Define Project / Work / Task hierarchy and prioritize Project/Work over detailed Task management.
- [x] Define Contract-first semantics and the source-of-truth boundary.
- [x] Define Observed, Derived, and Confirmed state semantics.
- [x] Define document review, Comment threads/replies, Action Contracts, and Handoffs.
- [x] Define copy/paste as the initial Handoff mechanism; defer automated routing.
- [x] Replace the previous product strategy baseline and update the Project Plan.
- [ ] Review the updated PR diff and approve the planning baseline.

**Verification:** strategy, plan, and Project Plan agree; links resolve; PR remains open and unmerged pending user review.

### Phase 1 — Contract and Unified Domain Model (P0)

**Outcome:** Mochi can represent Projects and Works consistently regardless of source format.

Feature Specs and tasks:

1. **Project and Work Contract**
   - [ ] Inspect existing `packages/contracts`, `packages/domain`, and persisted data before proposing changes.
   - [ ] Define canonical Project and Work identities, relationships, ownership, goals, deliverables, dependencies, and acceptance criteria.
   - [ ] Define required/optional fields, lifecycle vocabulary, schema versioning, compatibility, and migration policy.
   - [ ] Define Markdown, JSON, and YAML representation/mapping examples without requiring a rigid repository layout.
   - [ ] Define validation errors, unknown fields, unsupported versions, and ambiguous identity behavior.
   - [ ] Define traceability from normalized fields to source document, path/anchor, and revision.
   - [ ] Add contract fixtures and validation tests for valid, invalid, incomplete, and version-mismatched inputs.
2. **Unified Domain Model**
   - [ ] Define Project, Work, ContractReference, Source, Artifact, Evidence, and Assessment domain types.
   - [ ] Define boundaries between authoritative source fields and Mochi-owned annotations.
   - [ ] Define relationship and identity resolution across multiple sources.
   - [ ] Define conflict behavior when two sources declare inconsistent values.
   - [ ] Verify deterministic parsing/mapping with unit tests.

**Gate:** approved schemas and domain rules cover Project and Work without requiring full Task management. No dashboard percentage logic is implemented before the assessment semantics are specified.

### Phase 2 — Source Discovery and Evidence Collection (P0)

**Outcome:** Mochi can find and read the artifacts needed to understand current Project/Work state.

- [ ] Inspect current repository/source access capabilities and existing GitHub integration before designing new adapters.
- [ ] Define a minimal Source Adapter contract for discovery, read, revision identity, timestamps, access errors, and refresh.
- [ ] Define initial supported source types and the minimum evidence required for Project/Work assessment.
- [ ] Implement artifact discovery for configured sources without mirroring every repository file or historical event.
- [ ] Identify and parse Contract candidates; report duplicate, missing, ambiguous, malformed, and unsupported Contracts.
- [ ] Collect relevant Specs, Plans, verification records, PR/commit/CI references, and linked artifacts as evidence.
- [ ] Define incremental refresh, stale-data detection, retry, and partial-source failure behavior.
- [ ] Test unavailable sources, revoked permissions, deleted/moved files, stale revisions, malformed content, and conflicting evidence.

**Gate:** source observations are traceable and failures are visible; source retrieval is not mistaken for verified Project progress.

### Phase 3 — Progress Assessment and Attention Intelligence (P0)

**Outcome:** Mochi can explain the state of Projects and Works and identify where human attention is required.

- [ ] Define Work lifecycle and assessment dimensions (progress, health, blockers, freshness, review/decision needs) based on Contracts and evidence.
- [ ] Define the distinction between declared status, observed evidence, derived assessment, and human confirmation.
- [ ] Define assessment rules, weighting/aggregation constraints, confidence, freshness, and uncertainty.
- [ ] Define Project roll-up from Works, including importance, dependencies, and incomplete evidence; prohibit naive percentage averaging.
- [ ] Define evidence thresholds for blocked, stale, awaiting verification, awaiting review, decision required, and apparently complete.
- [ ] Define explainability: every derived state links to its evidence and rule/version.
- [ ] Implement deterministic assessment in the domain layer.
- [ ] Add fixtures for contradictory, incomplete, stale, and positive evidence.
- [ ] Verify that PR merge alone cannot mark a Work complete.
- [ ] Define user confirmation and correction behavior without rewriting authoritative source Contracts.

**Gate:** Project/Work assessments are explainable, reproducible, and uncertainty-aware. No inferred state is presented as an observed fact.

### Phase 4 — Daily Portfolio and Work Workspace (P0)

**Outcome:** Mochi becomes a useful single daily entry point.

- [ ] Define the daily Portfolio information hierarchy and attention prioritization.
- [ ] Define Project overview: goal, overall assessment, Work list, dependencies, risks, and attention items.
- [ ] Define Work detail: Contract, progress explanation, evidence, linked artifacts, review state, and next required human action.
- [ ] Design phone-quality navigation and responsive interaction for the Portfolio → Project → Work flow.
- [ ] Implement Portfolio and Project/Work views using the assessment model.
- [ ] Make evidence freshness, confidence, and observed/derived/confirmed distinctions visible.
- [ ] Add empty, loading, partial-source, stale, and error states.
- [ ] Validate daily workflows on the selected target platform and real user device(s).

**Gate:** a user can quickly understand all managed Projects, each Work's progress, and what needs attention without manually maintaining duplicate progress fields.

### Phase 5 — Document Review and Comment Threads (P0)

**Outcome:** a user can inspect source artifacts and discuss them in Mochi without requiring source-system write access.

- [ ] Define the document reader boundary and supported initial formats: Markdown, JSON, YAML, and source code.
- [ ] Define safe rendering and treatment of untrusted content.
- [ ] Define format-aware anchors: Markdown text/heading context, JSON Pointer, YAML path, and source-code path/context/revision.
- [ ] Define document-level and anchored Comment types, replies, authorship/provenance, timestamps, and thread states.
- [ ] Define independent Review Layer persistence and source identity/revision linkage.
- [ ] Define conservative re-anchoring after source changes and the needs-reconfirmation state.
- [ ] Implement document reading and navigation from a Work's artifacts.
- [ ] Implement Comment creation, replies, resolution, and history.
- [ ] Test changed/deleted/duplicated text, reordered JSON/YAML structures, code changes, ambiguous anchors, and unavailable sources.
- [ ] Verify comments never silently attach to unrelated content.

**Gate:** review history remains reliable across source revisions, and Mochi can provide useful review without writing to the original source.

### Phase 6 — Action Contracts and Copyable Handoffs (P1)

**Outcome:** contextual human input becomes a complete instruction that can be transferred to an executor with minimal friction.

- [ ] Define Comment intents: Review, Decision, and Instruction.
- [ ] Define Action Contract fields: desired outcome, context, target Work, source anchors/revisions, constraints, expected output, and acceptance criteria.
- [ ] Define how one or more Comments and replies can contribute to an Action Contract without losing their original history.
- [ ] Define when Action Contract generation is explicit versus suggested; avoid turning every Comment into a Task.
- [ ] Define Handoff content assembly and context minimization.
- [ ] Define initial recipient representation as a manual label or free-form destination; do not build identity resolution or automated routing yet.
- [ ] Define Handoff lifecycle and provenance, distinguishing prepared, copied, manually reported sent, acknowledged, in progress, returned for review, and resolved.
- [ ] Implement instruction preview and one-tap copy.
- [ ] Ensure generated instructions include enough context to be actionable outside Mochi.
- [ ] Verify copying does not imply delivery, acknowledgement, execution, or completion.

**Gate:** a user can review a Work, add a contextual Comment, prepare a complete Action Contract, and copy a Handoff for a selected human or Agent.

### Phase 7 — Replies, Reassessment, and Work Closure (P1)

**Outcome:** the handoff loop closes through returned work, discussion, evidence, and human confirmation.

- [ ] Define how external replies or updated artifacts are associated with the originating Handoff and Action Contract.
- [ ] Define how an executor can respond using source updates, a reply, or a returned evidence reference.
- [ ] Re-read changed artifacts and refresh relevant evidence after a Handoff.
- [ ] Reassess the Work and identify remaining acceptance criteria, review findings, or decisions.
- [ ] Define resolution rules and human confirmation for closing an Action Contract and/or Work.
- [ ] Preserve the full Comment, Handoff, response, and resolution history.
- [ ] Test duplicate responses, out-of-order updates, partial completion, reopened work, and conflicting claims.

**Gate:** Mochi can distinguish executor-reported completion from evidence-backed completion and human-confirmed resolution.

### Phase 8 — Advanced Routing and Platform Expansion (P2; separately prioritized)

- [ ] Evaluate recipient directory and Agent identity models only after manual Handoff usage is validated.
- [ ] Evaluate direct Agent integrations and delivery acknowledgements as separate Features.
- [ ] Evaluate source write-back only where a clear user-authorized use case exists.
- [ ] Reassess iOS/iPadOS, Web, and desktop delivery based on validated usage and shared domain boundaries.
- [ ] Define platform-specific architecture and acceptance Specs before implementation.
- [ ] Add additional document formats only when supported by demonstrated user needs.

**Gate:** each integration/platform target has a clear user benefit, security model, ownership model, and independent Feature Spec.

## 5. Cross-Cutting Constraints

- Never treat a derived assessment as an observed fact.
- Never infer completion from a single proxy signal such as PR merge.
- Never silently drop malformed, inaccessible, stale, or conflicting source data.
- Never silently re-anchor a Comment to unrelated content.
- Never claim a Handoff was delivered because text was copied.
- Never require a duplicate manual status update when the authoritative source already contains the information.
- Keep source adapters, domain semantics, assessment, Review Layer, presentation, and Handoff responsibilities separate.
- Keep user content and Comments untrusted; apply safe parsing/rendering and input validation.
- Do not require source write permissions for the initial review and Handoff workflows.
- Do not implement automated Agent routing before manual copy/paste Handoff is useful and validated.
- Mobile-quality UX is required, but no specific runtime/framework is selected by this plan.

## 6. Feature Delivery Rules

- Each independently deliverable capability in Phases 1–8 must have its own Feature Spec and detailed implementation plan.
- Each Feature branch starts from the latest `main` and contains one independent Spec.
- Follow `AGENTS.md`, `docs/engineering/feature-lifecycle.md`, and `docs/engineering/testing.md`.
- Use the repository's Superpowers workflow for discovery, design, planning, implementation, review, and verification.
- Update a Feature Spec Status only on lifecycle transitions. Track task progress in its plan.
- Do not mark a Feature Done without review, applicable CI verification, and verified Acceptance Criteria.
- Keep completed historical work and its evidence; reassess reuse rather than rewriting history.
- GitHub remains the source of truth for branches, commits, PRs, CI, and review state.

## 7. Current Planning Status and Verification Record

| Phase | Status | Evidence / next gate |
|---|---|---|
| 0 — Product strategy baseline | Planning artifacts updated; awaiting PR review | Updated strategy Spec, this plan, Project Plan, and PR diff |
| 1 — Contract/domain model | Not started | Approved Project/Work Contract and Domain Feature Specs |
| 2 — Source discovery/evidence | Not started | Approved source adapter and discovery Feature Specs |
| 3 — Progress assessment | Not started | Approved assessment semantics and deterministic verification |
| 4 — Daily Portfolio | Not started | Approved Portfolio UX and assessment integration |
| 5 — Document Review | Not started | Approved format/anchor/review Feature Specs |
| 6 — Action Contract/Handoff | Not started | Approved Action Contract and copyable Handoff Feature Spec |
| 7 — Reassessment/closure | Not started | Evidence-backed lifecycle and resolution verification |
| 8 — Advanced routing/platform expansion | Deferred | Separate validated business case and Feature Specs |

This plan is a product-level sequence, not authorization to implement all phases together. The next development Feature should be selected only after inspecting the current repository, existing contracts, code, Specs, plans, open PRs, commits, and verification evidence. Prefer the smallest independently useful Feature that satisfies the next unmet dependency.
