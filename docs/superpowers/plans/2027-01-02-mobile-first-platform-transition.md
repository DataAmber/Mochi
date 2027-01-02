# Mobile-First Platform Transition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transition Mochi from its existing desktop-first implementation sequence to an Android-first, multi-platform product without discarding reusable contracts, data semantics, or the existing Electron application.

**Architecture:** Establish the Android runtime and platform boundaries through a dedicated architecture Feature Spec before selecting or implementing a delivery technology. Preserve platform-independent contracts and domain behavior, isolate filesystem, persistence, lifecycle, and permission handling behind platform adapters, and validate the first product experience on a physical Android smartphone. Each independently shippable phase must have its own Feature Spec and detailed implementation plan.

**Tech Stack:** Existing TypeScript/npm-workspaces baseline; Android runtime and UI technology intentionally undecided until the architecture Feature is approved. Existing Zod contracts, domain package boundary, Linux-only Node.js Storage implementation, Electron application, Vitest, and Playwright are evaluated as documented in the strategy Spec.

**Spec:** `docs/superpowers/specs/2027-01-02-mobile-first-multi-platform-product-strategy.md`

## Global Constraints

- Android smartphone is P0 and the primary product acceptance platform.
- Mochi remains mobile-first and multi-platform, not mobile-only.
- Preserve local-first behavior and user-owned Workspace content.
- Reuse platform-independent contracts and pure domain behavior where valid.
- Treat the current Node.js/Linux handle-bound Storage implementation as Linux-only; do not assume browser or Android portability.
- Do not silently weaken path-containment, persistence, recovery, or data-integrity guarantees.
- Do not select PWA, Capacitor, WebView, React Native, or native Android before the architecture Feature evaluates the actual requirements.
- Retain the Electron desktop implementation; pause new desktop-only product features while allowing necessary maintenance and security fixes.
- Physical Android device validation is required for mobile acceptance.
- Every implementation phase must have its own approved Feature Spec, detailed implementation plan, tests, and verification evidence.
- Do not claim a Feature is Done without the review, CI, and acceptance evidence required by `docs/engineering/feature-lifecycle.md`.

## Review Focus

- **Workspace permission revocation or loss:** the app must surface the loss and provide a safe reauthorization path without silently switching to another directory.
- **Workspace or document moved/deleted externally:** references must become explicitly unavailable/recoverable; do not silently recreate or overwrite content.
- **Interrupted writes, process death, or app suspension:** persisted state must remain recoverable and must not silently lose acknowledged updates.
- **Concurrent access or external modification:** conflicts must be detected or handled according to an explicit platform-specific policy; last-writer-wins must not be assumed.
- **Unsupported platform security primitives:** unsupported guarantees must fail explicitly or use a separately reviewed threat model; no silent fallback to weaker pathname-based behavior.

These cases must be assigned to the Feature Spec and detailed plan that own the relevant platform adapter or persistence behavior.

---

## File and Feature Boundaries

This is a cross-phase transition plan, not a single implementation PR. It defines sequencing and gates. It does not pre-authorize implementation details that depend on the Android architecture decision.

| Area | Responsibility | Planning rule |
|---|---|---|
| `docs/superpowers/specs/2027-01-02-mobile-first-multi-platform-product-strategy.md` | Product/platform strategy | Stable strategic baseline; change only through an explicit replacement or amendment. |
| `docs/PROJECT_PLAN.md` | Authoritative project roadmap | Track current milestone ordering, status, and version. |
| Android architecture Feature Spec (new) | Runtime, platform boundaries, Workspace access, persistence, lifecycle, security | Must be approved before Android implementation technology is selected. |
| Architecture ADR (new, if the decision is architectural and durable) | Record selected approach and rejected alternatives | Must link to evidence and the architecture Feature Spec. |
| Android foundation Feature Spec and implementation plan (new) | App shell, navigation, build/test, device validation | Written only after the architecture decision. |
| Android Workspace/data Feature Spec and implementation plan (new) | SAF/Workspace access, persistence, permissions, recovery | Written against the selected runtime and explicit threat model. |
| Android core workflow Feature Specs and plans (new) | Topic management, Markdown review, comments, review status | Split into independently testable deliverables. |
| Existing `packages/contracts`, `packages/domain`, `packages/storage`, `apps/desktop` | Existing implementation | Inspect and adapt only within the owning Feature scope; no blanket rewrite. |

## Phase 0 — Establish the planning baseline

**Deliverable:** approved product strategy, versioned Project Plan, and this transition plan in the open planning PR.

- [x] Add the Mobile-first, Multi-platform Product Strategy Spec.
- [x] Reorder `docs/PROJECT_PLAN.md` around Android P0.
- [x] Add this transition plan and link it from the Project Plan.
- [x] Record the Project Plan version and update the PR summary.
- [x] Review the complete documentation diff for consistency and scope.
- [x] Keep the PR open for user review; do not merge without explicit user approval.

**Verification:**
- Re-fetch every changed file from the PR branch.
- Confirm links resolve to files present in the branch.
- Confirm the roadmap, strategy Spec, and this plan agree on platform priorities and the next milestone.
- Confirm the PR remains open and unmerged.

## Phase 1 — Android Platform Architecture (P0-A)

**Deliverable:** a separately approved architecture Feature Spec and, where appropriate, an ADR selecting the Android runtime and platform boundaries.

- [ ] Inspect the actual current contracts, domain, storage, Electron, and Markdown implementation before proposing reuse.
- [ ] Define representative user workflows and acceptance scenarios for a phone-first local Workspace.
- [ ] Compare viable Android delivery approaches against Workspace access, SAF behavior, persistent permissions, storage guarantees, lifecycle, testing, and future platform portability.
- [ ] Define the shared contracts/domain boundary and the platform adapter interfaces required by the selected approach.
- [ ] Define metadata persistence location and the relationship between app-managed metadata and user-owned Workspace documents.
- [ ] Define the platform-specific threat model, containment guarantees, atomicity/concurrency behavior, crash recovery, and failure reporting.
- [ ] Define the physical-device build, installation, diagnostic, and UAT workflow.
- [ ] Record rejected alternatives, trade-offs, assumptions, and unresolved risks.
- [ ] Review and approve the architecture Feature Spec before implementation begins.

**Gate:** no Android application framework, native shell, or storage implementation is selected in code before this phase is approved.

**Verification:**
- Architecture review confirms every strategy constraint is addressed.
- A traceability matrix maps each requirement to a design decision and planned verification.
- Unsupported security guarantees and platform limitations are explicit.
- User approves the architecture direction.

## Phase 2 — Android Application Foundation (P0-B)

**Deliverable:** a minimal Mochi application running on a physical Android smartphone using the selected architecture.

- [ ] Create a dedicated Feature Spec and detailed implementation plan from the approved architecture.
- [ ] Establish the application shell and reproducible development/build workflow.
- [ ] Implement phone-first navigation, viewport behavior, touch targets, accessibility foundations, and keyboard handling.
- [ ] Add physical-device installation and smoke-test coverage.
- [ ] Validate background/resume and process recreation behavior required by the selected runtime.
- [ ] Add diagnostics sufficient to investigate device-specific failures.

**Gate:** the foundation is accepted on a physical Android device; desktop or emulator-only success is insufficient.

## Phase 3 — Android Workspace and Data Foundation (P0-C)

**Deliverable:** reliable Workspace selection, access, metadata persistence, and recovery on Android.

- [ ] Create a dedicated Feature Spec and detailed implementation plan.
- [ ] Implement Workspace selection and persistent access according to the approved platform model.
- [ ] Implement the selected platform's app-managed metadata persistence adapter.
- [ ] Reuse existing contracts where their semantics remain valid; add migrations only through explicit versioned contracts.
- [ ] Implement safe document reads/writes within the platform's actual capabilities.
- [ ] Handle revoked permissions, moved/deleted files, interrupted writes, conflicts, and corruption explicitly.
- [ ] Add tests for the five Review Focus cases and the approved threat model.
- [ ] Verify reopening and recovery on a physical Android device.

**Gate:** Workspace data survives normal relaunch and defined failure scenarios without silent data loss; security claims match demonstrated platform guarantees.

## Phase 4 — Android Core Product Workflow (P0-D)

**Deliverable:** the core Topic and Markdown review experience usable on a phone.

Create separate Feature Specs and implementation plans for independently reviewable increments:

1. [ ] Topic listing, navigation, and review-state presentation.
2. [ ] Safe Markdown document access and rendering.
3. [ ] Snapshot-based baseline and structured Markdown diff.
4. [ ] Anchored comments, replies, and conservative anchor reconciliation.
5. [ ] Topic review board and navigation to pending changes.

For every increment:

- [ ] Define phone-specific interaction and acceptance scenarios.
- [ ] Reuse shared domain behavior where appropriate; keep platform integration behind adapters.
- [ ] Test empty, large, malformed, unavailable, and externally modified inputs as applicable.
- [ ] Verify on a physical Android device.
- [ ] Update the Project Plan's milestone status only when lifecycle evidence supports the transition.

**Gate:** a user can complete the first usable review workflow on a physical Android smartphone, including safe recovery from defined failures.

## Phase 5 — Platform Expansion (P2)

**Deliverable:** evidence-based platform decisions and separately scoped implementation Features.

- [ ] Reassess iOS/iPadOS against the shared architecture and actual user needs.
- [ ] Reassess Web browser delivery separately from installable PWA/native-shell assumptions.
- [ ] Resume Windows desktop product expansion when justified and when it does not undermine the mobile-first roadmap.
- [ ] Define platform-specific acceptance criteria and adapter implementations for each selected target.
- [ ] Do not promise simultaneous feature parity without a funded and verified plan.

## Deferred Capabilities

The following remain outside the critical path until the Android core workflow is established or a separately justified dependency changes the order:

- CLI and External Handoff.
- User-defined AI-driven Workflows.
- Code-file diff, Git worktree integration, persistent multi-pane comparison, MCP and other external-tool integrations.

Each requires its own Spec, priority decision, and implementation plan.

## Verification and Progress Record

This document is a roadmap-level implementation plan. It does not claim that Phases 1–5 have been implemented.

| Phase | Current state | Evidence required to advance |
|---|---|---|
| Phase 0 — Planning baseline | Complete (documentation and PR prepared; awaiting user review) | Spec, versioned Project Plan, this plan, consistent PR diff, open/unmerged PR |
| Phase 1 — Android architecture | Not started | Approved architecture Spec and decision record |
| Phase 2 — Android foundation | Not started | Physical-device build and acceptance evidence |
| Phase 3 — Workspace/data | Not started | Persistence, permission, recovery, and security verification |
| Phase 4 — Core workflow | Not started | Feature-level CI, review, and physical-device acceptance |
| Phase 5 — Platform expansion | Deferred | Separate platform decisions and verified implementation |

For every future Feature, record test commands, CI workflow runs, review outcomes, acceptance evidence, PR links, and unresolved risks in that Feature's plan/verification record. Keep GitHub as the source of truth for branch, commit, PR, and CI state.
