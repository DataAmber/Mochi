# Mochi — Feature Backlog and Delivery Roadmap

> **Status:** Accepted planning baseline  
> **Date:** 2027-01-02  
> **Product baseline:** [Mochi Product Strategy](superpowers/specs/2027-01-02-mobile-first-multi-platform-product-strategy.md) and [Project Plan](PROJECT_PLAN.md)  
> **Planning source:** [Issue #28](https://github.com/DataAmber/Mochi/issues/28)  
> **Backlog authority:** GitHub Issues are the single source of truth for the Feature backlog and all Feature-level state. The Feature links in this document are a planning-time reference snapshot only.

## 1. Purpose and authority

This document records the foundational planning baseline derived from the accepted Mochi product direction. It provides an initial Epic taxonomy, high-level sequencing rationale, and a dependency-design snapshot for reference. It is **not** the authoritative Feature backlog and must not be maintained as a parallel Feature register.

### Single source of truth

**GitHub Issues are the single source of truth for the Mochi Feature backlog.** The canonical Feature set and each Feature's scope, requirements, dependencies, status, blockers, and progress must be maintained in the relevant GitHub Issues (and their linked authoritative Specs/Plans where appropriate), not duplicated in this document.

The Feature list and dependency register below are a planning-time snapshot that explains the initial decomposition. They are illustrative and non-authoritative: Issues may be added, split, merged, closed, or re-scoped without requiring this document to be updated as a parallel list. Before selecting or starting any Feature, inspect the current Issues and repository state. If this document conflicts with GitHub Issues, **GitHub Issues take precedence**. Update this document only when a foundational planning assumption, Epic taxonomy, or high-level sequencing rationale changes—not to track Feature-level changes or progress.

It does not replace:
- GitHub Issues, which track Feature scope, current state, blockers, and delivery evidence.
- Feature Specs, which define detailed requirements, domain behavior, constraints, and Acceptance Criteria.
- Feature Plans, which define implementation tasks and verification strategy.
- [Project Plan](PROJECT_PLAN.md), which remains the product-level statement of vision, outcomes, principles, and broad phases.

A Feature is not authorized for implementation merely because it appears in this roadmap. Each Feature must follow the repository's SDD lifecycle: inspect current main, create/review its own Spec, obtain approval, write its implementation Plan, then implement and verify on its own branch. See [AGENTS.md](../AGENTS.md), [Feature Lifecycle](engineering/feature-lifecycle.md), and the [Product Development Plan](superpowers/plans/2027-01-02-mobile-first-platform-transition.md).

## 2. Accepted planning decisions

The product baseline and initial source strategy were explicitly accepted by the user on 2027-01-02 and are recorded in the discussion on [planning Issue #28](https://github.com/DataAmber/Mochi/issues/28).

1. **GitHub is the first Source Integration, not the only possible source.**
2. **Initial mapping:** one GitHub repository maps to a Mochi Project; its GitHub Issues map to Works.
3. **Source-neutral core:** Project and Work identity and domain semantics must not depend on GitHub identifiers or any one provider.
4. **Separate source observations:** Issues, Pull Requests, commits, reviews, checks, and GitHub Actions runs/jobs are distinct source records/observations. They must not be collapsed into a single Issue status.
5. **Evidence-based completion:** Issue closure, PR merge, green CI, Task completion, and executor claims are individual facts or claims; none alone proves Work acceptance.
6. **Read-only first:** initial source integrations observe external records. Write-back requires a separately specified authority, permission, and safety contract.
7. **GitHub Projects V2 is optional:** Mochi must not require it to represent Projects and Works.
8. **Future providers:** local filesystem/repositories and other systems are added through adapters after the initial boundary is validated.

## 3. Epic structure

Epics are roadmap groupings, not additional execution state machines. Each Feature remains independently tracked by its GitHub Issue.

| Epic | Outcome | Features |
|---|---|---|
| **E0 — Product Baseline and Planning Governance** | Keep the accepted product direction, public project description, and roadmap consistent. | [#27](https://github.com/DataAmber/Mochi/pull/27) (baseline, merged); [#28](https://github.com/DataAmber/Mochi/issues/28) (decomposition, this document); [#48](https://github.com/DataAmber/Mochi/issues/48) (README alignment) |
| **E1 — Source-Neutral Domain and Adapter Foundation** | Establish canonical Project/Work contracts and a minimal source-observation boundary. | [#29](https://github.com/DataAmber/Mochi/issues/29), [#30](https://github.com/DataAmber/Mochi/issues/30) |
| **E2 — GitHub Project, Work, and Engineering Observations** | Validate the source-neutral model with the first concrete provider and revision-specific engineering activity. | [#31](https://github.com/DataAmber/Mochi/issues/31), [#32](https://github.com/DataAmber/Mochi/issues/32) |
| **E3 — Work-Level Workflow Model and Acquisition** | Define immutable Work-level Workflow Definitions/Runs, both acquisition paths, and validate the model against Mochi's SDLC. | [#33](https://github.com/DataAmber/Mochi/issues/33), [#34](https://github.com/DataAmber/Mochi/issues/34), [#35](https://github.com/DataAmber/Mochi/issues/35), [#36](https://github.com/DataAmber/Mochi/issues/36), [#49](https://github.com/DataAmber/Mochi/issues/49) |
| **E4 — Executor Observation and Stage Evidence** | Observe executor-owned Tasks and preserve revision-aware Evidence for Stage requirements. | [#37](https://github.com/DataAmber/Mochi/issues/37), [#38](https://github.com/DataAmber/Mochi/issues/38) |
| **E5 — Evidence Assessment and Daily Portfolio** | Derive explainable outcomes and present Project/Work progress and human attention. | [#39](https://github.com/DataAmber/Mochi/issues/39), [#40](https://github.com/DataAmber/Mochi/issues/40) |
| **E6 — Review, Handoff, and Supervisory Closure** | Review source artifacts, turn human input into Action Contracts/Handoffs, and close the feedback loop. | [#41](https://github.com/DataAmber/Mochi/issues/41), [#42](https://github.com/DataAmber/Mochi/issues/42), [#43](https://github.com/DataAmber/Mochi/issues/43) |
| **E7 — Additional Source Providers** | Prove the domain and Evidence model is not GitHub-specific by adding a local filesystem/repository adapter. | [#44](https://github.com/DataAmber/Mochi/issues/44) (deferred) |

## 4. Feature dependency register

Dependencies below are derived from the current Feature Issue bodies. A dependency means the upstream Feature must provide the contract or capability needed by the downstream Feature; it does not mean every item in an Epic must be completed before another Epic can begin.

| Issue | Feature | Required dependencies |
|---|---|---|
| [#29](https://github.com/DataAmber/Mochi/issues/29) | Source-neutral Project and Work contracts | Accepted product baseline; existing contracts conventions |
| [#30](https://github.com/DataAmber/Mochi/issues/30) | Source adapter and observation boundary | #29 |
| [#31](https://github.com/DataAmber/Mochi/issues/31) | GitHub Repository/Issue → Project/Work mapping | #29, #30 |
| [#32](https://github.com/DataAmber/Mochi/issues/32) | GitHub PR/Commit/Review/CI evidence observations | #30, #31 |
| [#33](https://github.com/DataAmber/Mochi/issues/33) | Work-level Workflow Definitions and versioning | #29; explicit compatibility/evolution decision for legacy Topic-scoped Workflow contracts |
| [#34](https://github.com/DataAmber/Mochi/issues/34) | Work-level Workflow Runs and Stage Runs | #29, #33 |
| [#35](https://github.com/DataAmber/Mochi/issues/35) | Workflow discovery and human confirmation | #29, #31, #33 |
| [#36](https://github.com/DataAmber/Mochi/issues/36) | Mochi SDLC Reference Workflow | #31, #32, #33, #34 |
| [#37](https://github.com/DataAmber/Mochi/issues/37) | Executor Task observation and Stage mapping | #30, #34, #36 |
| [#38](https://github.com/DataAmber/Mochi/issues/38) | Stage Evidence and revision-aware provenance | #29, #30, #32, #34 |
| [#39](https://github.com/DataAmber/Mochi/issues/39) | Evidence-based assessment and roll-up | #34, #37, #38 |
| [#40](https://github.com/DataAmber/Mochi/issues/40) | Mobile-first Portfolio and Work workspace | #31, #34, #39 |
| [#41](https://github.com/DataAmber/Mochi/issues/41) | Document Review and Comment threads | #29, #38, #40 |
| [#42](https://github.com/DataAmber/Mochi/issues/42) | Action Contracts and copyable Handoffs | #39, #40, #41 |
| [#43](https://github.com/DataAmber/Mochi/issues/43) | Reassessment and supervisory closure | #37, #38, #39, #42 |
| [#44](https://github.com/DataAmber/Mochi/issues/44) | Local filesystem/repository source adapter | #29, #30, #38; validate the adapter boundary with #31/#32 first |
| [#49](https://github.com/DataAmber/Mochi/issues/49) | Direct Workflow authoring and editing | #29, #33, #34 |
| [#48](https://github.com/DataAmber/Mochi/issues/48) | README and public documentation alignment | Accepted product baseline |

### 4.1 Dependency graph

The graph shows required ordering, not a mandatory serial execution schedule. Independent branches may proceed in parallel once their own prerequisites are met.

```mermaid
flowchart TD
  B["Accepted baseline"] --> F29["#29 Project / Work contracts"]
  F29 --> F30["#30 Source adapter boundary"]
  F29 --> F33["#33 Workflow Definitions"]
  F30 --> F31["#31 GitHub Project / Work"]
  F31 --> F32["#32 GitHub engineering observations"]
  F33 --> F34["#34 Workflow Runs / Stage Runs"]
  F29 --> F35["#35 Workflow discovery"]
  F31 --> F35
  F33 --> F35
  F29 --> F49["#49 Workflow authoring"]
  F33 --> F49
  F34 --> F49
  F31 --> F36["#36 Mochi SDLC reference"]
  F32 --> F36
  F33 --> F36
  F34 --> F36
  F36 --> F37["#37 Executor Task observation"]
  F30 --> F37
  F34 --> F37
  F32 --> F38["#38 Stage Evidence"]
  F30 --> F38
  F34 --> F38
  F29 --> F38
  F37 --> F39["#39 Assessment"]
  F38 --> F39
  F34 --> F39
  F39 --> F40["#40 Portfolio / Work UI"]
  F31 --> F40
  F34 --> F40
  F40 --> F41["#41 Review / Comments"]
  F38 --> F41
  F29 --> F41
  F41 --> F42["#42 Action Contracts / Handoffs"]
  F40 --> F42
  F39 --> F42
  F42 --> F43["#43 Reassessment / closure"]
  F37 --> F43
  F38 --> F43
  F39 --> F43
  F29 --> F44["#44 Local source adapter (deferred)"]
  F30 --> F44
  F38 --> F44
  F32 -. validates boundary .-> F44
  F31 -. validates boundary .-> F44
  B --> F48["#48 README alignment"]
```

## 5. Recommended delivery sequence

This is the recommended order for selecting the next Feature, subject to a fresh repository/PR/CI inspection before each Feature starts.

1. **E0 — Close the planning-baseline loop:** this roadmap PR records the accepted baseline and makes the Feature backlog durable; complete [#48](https://github.com/DataAmber/Mochi/issues/48) as a separate concise README update.
2. **E1 — Establish the core contracts:** [#29](https://github.com/DataAmber/Mochi/issues/29) → [#30](https://github.com/DataAmber/Mochi/issues/30).
3. **E2/E3 — Build the two foundation tracks in parallel where possible:** source integration [#30](https://github.com/DataAmber/Mochi/issues/30) → [#31](https://github.com/DataAmber/Mochi/issues/31) → [#32](https://github.com/DataAmber/Mochi/issues/32), alongside Workflow contracts [#33](https://github.com/DataAmber/Mochi/issues/33) → [#34](https://github.com/DataAmber/Mochi/issues/34). Once #31 and #33 are ready, [#35](https://github.com/DataAmber/Mochi/issues/35) can proceed without waiting for #34; after #34, [#49](https://github.com/DataAmber/Mochi/issues/49) can proceed independently. Build [#36](https://github.com/DataAmber/Mochi/issues/36) after #31, #32, #33, and #34 are all available.
5. **E4 — Add observation and Evidence:** [#37](https://github.com/DataAmber/Mochi/issues/37) and [#38](https://github.com/DataAmber/Mochi/issues/38) may proceed in parallel after their respective prerequisites.
6. **E5 — Assess and present:** [#39](https://github.com/DataAmber/Mochi/issues/39) → [#40](https://github.com/DataAmber/Mochi/issues/40).
7. **E6 — Complete the human supervision loop:** [#41](https://github.com/DataAmber/Mochi/issues/41) → [#42](https://github.com/DataAmber/Mochi/issues/42) → [#43](https://github.com/DataAmber/Mochi/issues/43).
8. **E7 — Add local sources only after validation:** defer [#44](https://github.com/DataAmber/Mochi/issues/44) until the GitHub-backed vertical slice demonstrates that the source-neutral adapter and Evidence boundaries work.

### Next Feature recommendation

**Start with [#29 — source-neutral Project and Work contracts](https://github.com/DataAmber/Mochi/issues/29).**

The current repository has no source files in `packages/domain/`, while the existing contracts are Topic/Document/Workflow-oriented and the current Workflow model is Topic-scoped. #29 establishes the canonical Project/Work identity and authority boundary without depending on a provider. #30 explicitly depends on #29, and #31/#32 build the first GitHub adapter on top of that boundary. Implementing the GitHub mapping first would risk making GitHub repository IDs and Issue numbers part of Mochi's core identity. #29 is therefore the smallest foundational Feature that unblocks the source and Workflow tracks without prematurely coupling them.

## 6. Important sequencing and compatibility notes

- **#35 does not depend on #34.** Discovery needs Project/Work contracts, source observations, and the Work-level Definition contract. It does not need instantiated Workflow Runs.
- **#49 does depend on #34.** The current Issue explicitly includes binding and historical use of versioned Definitions across Runs.
- **#36 is not just a Workflow-model task.** It validates the reference process against actual Mochi repository facts, so it requires GitHub Project/Work mapping and engineering activity observations as well as Definition/Run contracts.
- **#37 and #38 are parallel evidence inputs.** Task mapping and source Evidence can be developed independently once their declared prerequisites exist.
- **#39 currently lists #37 as a dependency.** Keep that dependency unless the Feature Spec deliberately narrows assessment to non-Task Evidence and the Issue is updated before implementation.
- **#44 is intentionally deferred.** The existing Mochi Workspace storage is Mochi-owned persistence, not a local Project source adapter; #44 must validate reuse of the same domain model rather than create a second domain.
- **Legacy Topic-scoped Workflow contracts are not Work-level Workflow contracts.** #33 must make an explicit compatibility/evolution decision; no silent reinterpretation or migration is implied by this roadmap.
- **No Feature is Done because its PR merges.** Follow the exact Review, CI, and Acceptance Criteria gates in [Feature Lifecycle](engineering/feature-lifecycle.md).

## 7. Existing work and scope boundaries

The following work is deliberately not duplicated as new Features:

| Existing work | Current treatment |
|---|---|
| PR #27 — product strategy and roadmap refinement | Merged into main; its CI run #53317519962 passed. Its product baseline is now explicitly accepted. |
| [PR #23](https://github.com/DataAmber/Mochi/pull/23) — Workspace-owned Storage | Existing implementation; its Spec remains In Review and its Plan has outstanding acceptance/UAT evidence. Reassess reuse; do not recreate it as a new Feature. |
| [PR #24](https://github.com/DataAmber/Mochi/pull/24) — Persistent Workspace Integration | Existing implementation; its Spec remains In Review and its Plan has outstanding acceptance/UAT evidence. Reassess reuse; do not recreate it as a new Feature. |
| [Issue #25](https://github.com/DataAmber/Mochi/issues/25) / [PR #26](https://github.com/DataAmber/Mochi/pull/26) — Codespaces phone-first launcher | Development-environment improvement, not a Mochi product Feature. Track separately; do not confuse it with mobile product UX. |
| [PR #20](https://github.com/DataAmber/Mochi/pull/20) — append-only event/snapshot persistence | Closed but not merged; inspect current implementation and later merged work before deciding whether any remaining requirement exists. Do not duplicate it as a Feature by assumption. |
| [PR #22](https://github.com/DataAmber/Mochi/pull/22) — Landlock containment investigation | Separate security research; not a product Feature dependency unless a later security decision says otherwise. |

## 8. Deferred and not-yet-decomposed capabilities

The accepted Product Strategy and Project Plan intentionally describe a longer-term product boundary than the current actionable Feature backlog. The following capabilities are **not prerequisites for the first supervision loop** and must not be pulled into the current Features implicitly:

- **Runtime Enforcement and direct Agent runtime integrations:** deferred until a separate security, permission, failure, and bypass model is specified and approved.
- **Automated Agent dispatch/routing and recipient identity resolution:** manual copy/paste Handoff is the initial boundary; routing requires its own user value and authority design.
- **Write-back to GitHub Issues, external Tasks, or other source records:** initial integrations are read-only; any mutation requires an explicit source authority and permission contract.
- **Additional source providers:** [#44](https://github.com/DataAmber/Mochi/issues/44) covers the first local filesystem/repository adapter and is deferred until the GitHub-backed slice validates the shared boundary. Other providers are not yet decomposed.
- **Additional platform targets (including dedicated iOS/iPadOS and Web delivery):** no platform expansion is authorized by this backlog; each requires a separate architecture decision and Feature decomposition after usage validation.
- **Additional artifact formats and integrations:** formats beyond the initial Markdown, JSON, YAML, and source-code reader, and integrations beyond the initial GitHub/local-source path, remain future candidates rather than implicit scope.

These items remain deferred or not yet decomposed, not rejected. Revisit them only through a focused proposal and repository-grounded Feature Issue.

## 8. Priorities and status semantics

- **E0:** planning governance and documentation alignment; not a product runtime capability.
- **P0 (E1–E5):** required to establish and validate the first usable Project/Work supervision loop.
- **P1 (E6):** expands the loop with review, comments, Action Contracts, Handoffs, and supervisory closure.
- **P2 / deferred (E7):** additional providers whose value depends on validating the initial GitHub-backed vertical slice.

Epic labels are a planning taxonomy, not execution state. GitHub Issues remain authoritative for the canonical Feature list and all Feature-level scope, dependencies, status, blockers, and progress. The Feature Lifecycle document governs Spec Status. This document provides only foundational planning context; its Feature list, dependency register, and sequence are reference snapshots, not a second source of truth.

## 9. Planning verification record

- Repository baseline inspected: main commit `65f6a4b091ec900ad52484ec8194a4dbf89a3dfd`, which contains merged PR #27.
- Root `AGENTS.md`, `docs/PROJECT_PLAN.md`, Product Strategy Spec, Product Development Plan, Feature Lifecycle, README, and Feature Issues #29–#44, #48, and #49 were inspected.
- Current domain state confirmed from the planning artifacts: `packages/domain/` has no domain source files; existing Topic Workflow contracts are legacy and require an explicit compatibility decision before Work-level use.
- Dependency relationships were reconciled against the current Feature Issue bodies; the graph above records the resulting sequence.
- This is a documentation/backlog change only. It does not claim that any listed product Feature is implemented or verified.
