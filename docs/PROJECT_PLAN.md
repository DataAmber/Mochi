# Mochi — Project Plan

> **Plan Version:** 2.0.0  
> **Updated:** 2027-01-02  
> **Baseline:** Mobile-first, multi-platform product direction  
>
> Product plan for Mochi's current phase. This document is the authoritative product direction, scope, platform strategy, architecture boundaries, roadmap, and delivery principles. Feature requirements and implementation details belong in separate Specs.
>
> **Versioning:** This version tracks changes to the Project Plan document and roadmap, not the Mochi application release version. A major version denotes a material change to product direction or roadmap structure.

## 1. Product Vision

Mochi is a **mobile-first, multi-platform, local-first workspace** for human-in-the-loop collaboration, organized around Topics and centered on reviewing document and file changes.

Mochi has two equally important core product pillars:

1. **Topic Management:** Organize independent work Topics and manage their review progress through a centralized review board.
2. **Document and File Change Review:** Help users understand changes, discuss specific content in context, and provide actionable feedback.

Human-in-the-loop collaboration connects these pillars through an iterative review and feedback process in which humans and external tools can participate. People and external tools are equal participants in the same review record; authorship records provenance, not an authentication boundary. Mochi does not manage external agents, CLIs, or their sessions.

Longer-term product direction may also include **user-defined, AI-driven Workflows**: users define reusable processes and ordered Steps, while AI evaluates Topic documents against the user's completion criteria and derives progress. This is a separate capability from the core review workflow.

The product's primary interaction target is a real Android smartphone. Multi-platform support remains a strategic goal, but platform expansion must not compromise phone-first usability or local-first data safety.

## 2. Platform Strategy

The detailed strategic decision is recorded in [Mobile-First, Multi-Platform Product Strategy](superpowers/specs/2027-01-02-mobile-first-multi-platform-product-strategy.md).

The phased transition is tracked in the [Mobile-First Platform Transition Implementation Plan](superpowers/plans/2027-01-02-mobile-first-platform-transition.md).

| Platform | Priority | Role |
|---|---:|---|
| Android smartphone | **P0** | Primary product target. Design, implementation, and acceptance start here. |
| iOS / iPadOS | P2 | Future mobile/tablet target; keep shared boundaries portable without making it an early delivery dependency. |
| Web browser | P2 | Potential delivery target; evaluate its role alongside Android architecture rather than assuming it is the Android solution. |
| Windows desktop | P2 | Retain the existing Electron application; pause new desktop-only product development until the mobile foundation is established. |

### Mobile-first acceptance principles

- Core workflows must be complete and natural on a phone, not merely a desktop UI scaled down.
- Essential interactions must not depend on hover, mouse precision, keyboard shortcuts, or wide-screen layouts.
- Validate on a physical Android device, including touch interaction, viewport and keyboard behavior, file access, app lifecycle, and persistence.
- Mobile-first is not mobile-only. Tablet, desktop, and browser support remain valid future goals.
- Codespaces/noVNC access from a phone is development tooling, not a mobile Mochi product implementation.

## 3. Product Scope

### Core product capabilities

- Topic-based organization and Topic review progress through a centralized review board.
- Document and file change review as the central workflow.
- Markdown rendering and structured Markdown diff.
- Review views: rendered document, changes, and side-by-side comparison.
- Selection-based comments anchored to Markdown source.
- Snapshot-based review baselines by default.
- Optional Git commit as a review baseline when the Workspace is a Git repository.
- A small CLI interface for listing comments and adding replies.
- Copyable handoff context for external tools.

Markdown is the first supported content format. Support for Python, JavaScript, or other text-based formats may be considered later if real usage demonstrates a need.

### Explicitly out of scope unless separately specified

- Agent or session management.
- Automatically launching external CLIs or providing an embedded terminal.
- Login, cloud sync, credential management, or mandatory remote services.
- A general-purpose code editor.
- Code-file diff, Git worktree management, persistent multi-pane review, and MCP integration.
- User-defined AI-driven Workflow authoring and execution in the initial core review workflow.

These exclusions are not necessarily permanent product exclusions; future work requires a separate Spec and roadmap decision.

## 4. Product Principles

- **Mobile-first:** phone usability determines interaction design and the first acceptance bar.
- **Local-first:** project data remains in the user's selected Workspace; no cloud dependency is implied.
- **Git optional:** core review workflows must work in directories that are not Git repositories.
- **Review-centered:** optimize first for understanding changes and discussing them, not for editing documents.
- **Participant-neutral:** a human or an external tool can add a comment or reply; the author is source metadata, not an authentication boundary.
- **Small surface area:** prefer a few clear concepts and mature libraries over framework-heavy infrastructure or custom abstractions.
- **Data safety:** never silently discard malformed or conflicting user data; make failures visible and actionable.
- **Conservative anchoring:** when a comment cannot be mapped confidently after edits, mark it unresolved rather than attaching it to the wrong text.
- **Incremental platform expansion:** establish and validate the Android foundation before investing in platform parity.

## 5. Core Concepts and Review Model

The initial domain consists of:

- **Topic:** a unit of work and review progress.
- **Document:** content belonging to a Topic; Markdown is the first supported format.
- **Comment thread:** an anchored comment and its replies.
- **Event:** an append-only record describing a domain change.
- **Snapshot:** a checkpoint of document content used as a review baseline; storage/review infrastructure rather than an additional user-facing domain concept.

Review rules:

- For non-Git Workspaces, the default baseline is the snapshot captured when the user marks a review as complete. The next review compares current content with that snapshot.
- In Git Workspaces, users may optionally choose a commit as the baseline.
- Markdown diff aligns structural blocks such as paragraphs and code blocks, then shows word-level changes within changed blocks.
- Review modes are rendered document, changes-only, and side-by-side.
- Comments anchor to Markdown source positions and retain quote plus surrounding context (prefix/suffix).
- Comments on deleted or no-longer-identifiable text remain in discussion history and are marked unresolved. Ambiguous matches must not be silently auto-attached.

Avoid adding fields such as assignee, priority, or due date until actual workflows require them.

## 6. Architecture Direction

### 6.1 Target boundaries

The target architecture separates shared product behavior from platform integration:

- **contracts:** versioned Zod schemas and persisted data contracts.
- **domain:** pure business rules, review behavior, and state derivation.
- **platform adapters:** Workspace access, filesystem/document access, persistence primitives, permissions, lifecycle integration, and native capabilities.
- **platform applications:** platform-appropriate UI and runtime integration (Android first; existing Electron desktop retained).

Shared contracts and domain behavior should be reused where semantics are genuinely platform-independent. UI and platform integration do not need to be identical across platforms. Do not introduce abstractions without a concrete requirement.

Use npm workspaces; a heavyweight monorepo orchestrator is not required without demonstrated need.

### 6.2 Android runtime and storage architecture — open decision

No delivery technology has been selected. A separate architecture/design Spec must compare viable options, which may include a responsive web/PWA approach, Capacitor or another native shell, a fully native Android app, or other justified approaches.

These are distinct runtime choices, not synonyms. The decision must be based on actual requirements, including:

- Android Workspace selection and Storage Access Framework (SAF) access where applicable.
- Persistent URI grants, permission revocation, moved/deleted files, and reauthorization.
- Safe document reads/writes, metadata storage, atomicity, concurrency, crash recovery, and corruption reporting.
- Android lifecycle behavior across background, suspension, process death, and resume.
- Physical-device development, testing, and user acceptance.
- A credible path to future iOS/iPadOS, Web, and Windows support.

### 6.3 Existing Storage security constraint

The current `@mochi/storage` implementation is not a portable mobile/browser storage layer. The Workspace-owned Storage design relies on Node.js filesystem APIs and Linux-specific handle-bound operations, including `O_DIRECTORY`, `O_NOFOLLOW`, and `/proc/self/fd`. Its resolved implementation support is Linux-only and fails closed on macOS and Windows.

Do not assume it can run inside Android WebView, browser JavaScript, iOS, or a native mobile sandbox. Do not silently replace handle-bound guarantees with weaker pathname checks. The mobile architecture Spec must define the platform-specific threat model and explicitly document any guarantees that cannot be preserved.

### 6.4 Existing technology baseline

The current repository uses TypeScript strict mode, npm workspaces, Electron/electron-vite, React/Vite, Tailwind CSS/shadcn/ui, Zod, ULID, remark/rehype, jsdiff, Vitest, and Playwright. These are the current implementation baseline, not a mandate that every dependency or runtime must be carried into Android.

Markdown rendering must remain sanitized; Markdown and comments are untrusted input. Keep commodity diff algorithms in mature libraries and Mochi-specific structural alignment/anchoring in Mochi-owned logic.

## 7. Existing Work: Reuse and Disposition

| Existing area | Assessment | Current direction |
|---|---|---|
| `packages/contracts` — Topic, Document, Event, Snapshot, Workspace and related schemas | Reuse candidate | Preserve versioned data semantics and validation wherever platform-independent. |
| `packages/domain` | Architectural boundary; currently limited implementation | Grow as pure shared business logic when actual behavior is extracted. |
| `packages/storage` | Not directly portable | Retain data semantics and security requirements as reference; design platform-specific adapters and re-establish guarantees. |
| `apps/desktop` Electron Main / Preload / IPC | Desktop-specific | Retain existing implementation; pause new desktop-only product features. Allow maintenance/security/correctness fixes. |
| React Renderer and UI components | Selective reuse | Assess responsive layout, accessibility, touch targets, viewport/keyboard behavior, and desktop coupling individually. |
| Markdown parsing/rendering and diff dependencies | Reuse candidates | Validate browser/runtime compatibility and security configuration before adoption on another platform. |
| Completed M0/M1 work and historical Specs | Preserve | Do not rewrite completed history. Reassess remaining capabilities against the new platform sequence. |
| CLI / External Handoff roadmap | Deferred pending reassessment | Do not continue only because it appeared in the former desktop-first sequence. |
| Codespaces/noVNC phone usability (PR #26 / Issue #25) | Development tooling | May improve phone-based development/UAT access to remote desktop, but does not deliver mobile Mochi UI. |
| Landlock investigation (PR #22) | Separate security research | Evaluate independently; it is not the mobile storage architecture or a prerequisite without evidence. |

Reuse is not assumed solely because code exists. Each platform Feature Spec must inspect the relevant implementation and test its portability. Do not delete the Electron application or weaken existing security guarantees as part of this transition.

## 8. Persistence and Data Direction

The current Workspace-owned data model stores Mochi-managed records centrally under the selected Workspace:

```text
<workspace>/
  .mochi/
    workspace.json
    topics/
      <topic-id>/
        topic.json
        documents/
        events/
        snapshots/
  <topic-directory-A>/
    <user documents and content>
```

- The Workspace registry maps stable Topic IDs to direct-child Topic directory names.
- Topic metadata, Document metadata, Events, and Snapshots are stored under Workspace `.mochi`.
- Markdown content remains in user-owned files; metadata refers to those files.
- Events are append-only; snapshots are immutable/content-addressed where practical.
- Persisted formats are versioned and documented.
- Corrupt or invalid records must be reported; they must not be silently skipped in a way that changes apparent state.
- Writes must protect against partial writes and conflicting updates.
- ULID ordering is not a guarantee of causal ordering across processes; timestamps and tie-breaking/conflict behavior must be explicit.

This is the current data model, not a claim that the current Linux-only Storage implementation is suitable for Android. Platform-specific persistence and file-access semantics must be specified separately.

## 9. External Tool Interface

The planned initial external interface remains intentionally small:

```sh
mochi comments list <topic> --json
mochi reply <comment-id> --author codex --body-file reply.md
```

The UI may provide a "Copy handoff" action that generates context; it does not launch or manage an external tool. The CLI must reuse the same contracts and domain rules as the application. Its working directory must be explicit or predictably configurable.

The `author` field records provenance, not authentication. Any process with write access to the data can potentially claim any author.

CLI and handoff sequencing will be reassessed after the Android core workflow is established.

## 10. Security and Reliability Baseline

- Treat all user documents and comments as untrusted input; sanitize rendered Markdown and apply restrictive content policies.
- Validate all application boundaries and expose only narrow, typed operations.
- Enforce Workspace containment and reject unsafe symlink/path substitutions according to each platform's actual capabilities.
- Use safe persistence patterns and explicit concurrency control.
- Report malformed records, failed writes, permission loss, and conflicts clearly.
- Do not silently fall back to weaker security behavior on unsupported platforms.
- Pin and audit dependencies; check licenses and security advisories.
- Specify threat models and security tests alongside features that introduce each boundary.

Electron-specific protections remain required for the retained desktop app: sandboxed Renderer, context isolation, no direct Node access, narrow typed IPC, sender/origin validation, blocked unexpected navigation, and no generic filesystem or shell execution surface.

## 11. Roadmap

The former desktop-first M0–M5 roadmap is retained as historical context, but it no longer determines the next implementation priority. Completed work remains completed; future milestones are reordered around Android.

### Historical foundation — M0 and M1

**M0 — Project Foundation (completed baseline)**

- Established npm workspaces and the desktop application skeleton.
- Configured Electron, React, Vite, and TypeScript strict mode.
- Established contracts, domain, and storage package boundaries.
- Set up CI and baseline tests.
- Established Electron security defaults and typed IPC conventions.

**M1 — Local Data Foundation (substantial implementation merged; platform limitation remains)**

- Versioned contracts for Topics, Documents, Events, and Snapshots.
- Workspace discovery/loading and persistent Workspace integration.
- Workspace-owned storage layout, registry, Events, and Snapshots.
- Linux handle-bound path containment and persistence guarantees.
- Corruption and persistence error handling.

The merged M1 work is a valuable data-model and implementation baseline. It does not establish mobile/browser storage support. The current Storage implementation's supported platform is Linux only.

### New priority sequence

**P0-A — Android Platform Architecture**

- Compare Android delivery/runtime options against product and repository constraints.
- Define shared-core boundaries and platform adapter responsibilities.
- Specify Workspace selection and SAF access behavior.
- Define app-managed metadata persistence, document access, permission lifecycle, crash recovery, and security guarantees.
- Define physical Android device development, test, and UAT strategy.
- Record unresolved trade-offs and explicit platform support.

**Exit criteria:** a reviewed and approved architecture Spec makes the Android runtime and storage approach implementable without relying on unsupported assumptions or weakening data-safety guarantees.

**P0-B — Android Application Foundation**

- Establish the chosen Android application/runtime foundation and build pipeline.
- Implement phone-first navigation, responsive layout foundations, and accessible touch interactions.
- Add physical-device installation, smoke testing, and diagnostics.
- Validate lifecycle and permission handling foundations.

**Exit criteria:** the application runs on a physical Android phone and passes foundation-level interaction, lifecycle, and permission tests.

**P0-C — Android Workspace and Data Foundation**

- Implement Workspace selection and persistent access.
- Implement platform-appropriate metadata persistence and safe document access.
- Handle revoked permissions, unavailable/moved files, interrupted writes, and recovery explicitly.
- Reuse existing contracts where valid and shared domain logic as it is established.
- Verify data integrity and security guarantees on Android.

**Exit criteria:** a user can reopen a Workspace on a physical Android device, access registered Topics and documents, and recover from defined failure conditions without silent data loss.

**P0-D — Android Core Review Workflow**

Deliver the core product incrementally on phone:

1. Topic listing and navigation.
2. Markdown document access and safe rendering.
3. Snapshot-based review and Markdown diff.
4. Anchored comments and discussion.
5. Topic review status / review board.

The exact feature breakdown and dependencies must be defined in separate Specs after P0-A resolves the platform architecture.

**Exit criteria:** a user can complete the core Topic and Markdown review workflow comfortably on an Android phone, with real-device acceptance evidence.

**P2 — Platform Expansion**

- Evaluate iOS/iPadOS and Web using the validated shared-core and adapter boundaries.
- Resume Windows desktop product expansion when justified by product needs and the shared architecture.
- Define platform-specific acceptance criteria; do not assume feature parity or a shared UI implementation.

**Deferred capabilities — sequencing TBD**

- CLI and External Handoff.
- User-defined AI-driven Workflows.
- Code-file diff, Git worktree integration, persistent multi-pane comparison, MCP or other external-tool integrations.

These capabilities require separate Specs and explicit roadmap prioritization. They must not silently displace the Android foundation and core workflow.

## 12. Delivery and Engineering Workflow

- Every independent Feature has its own Spec with scope, behavior, edge cases, and acceptance criteria.
- Develop each Spec on a separate feature branch created from the latest `main`.
- Follow the repository's Feature Lifecycle and Superpowers workflow.
- Build in small increments that can be reviewed completely.
- Use tests for expected behavior, failure paths, and security boundaries.
- Record significant architectural decisions in short ADRs or the relevant architecture Spec.
- AI may implement changes, but each change must remain small enough to inspect and verify.
- Base completion claims on actual review, CI, and acceptance evidence. A successful repository write or PR creation is not proof of build/runtime correctness.
- GitHub is the source of truth for progress, commits, PRs, and CI evidence.

## 13. First Usable Mobile Release

The first usable release under this strategy is Android-first. A user must be able to:

1. Install and open Mochi on a physical Android smartphone.
2. Select a Workspace and reliably regain access to it on subsequent launches, subject to the platform's permission model.
3. See Topics and their review state.
4. Open and safely render a Markdown document.
5. Understand changes against its previous review snapshot.
6. Add comments to selected text and discuss them through replies.
7. Revisit comments after document edits without incorrect automatic re-anchoring.
8. Mark a review complete and establish the next snapshot baseline.
9. Recover from defined permission, file-access, and persistence failures without silent data loss.

The first usable mobile release does not require simultaneous iOS, Web, or Windows feature parity. Desktop remains a supported future target, not the current development priority.

## 14. Current Repository Baseline (2027-01-02)

- Project Plan Version 2.0.0 introduces the mobile-first, multi-platform product direction and replaces the previous desktop-first roadmap ordering.
- The [Mobile-First Platform Transition Implementation Plan](superpowers/plans/2027-01-02-mobile-first-platform-transition.md) defines phase gates from architecture decision through Android delivery and later platform expansion.

- Main baseline reviewed: `2a7c7d02e07c2239c87b0260c6fdacdb4b87bde2` — merged Workspace integration (PR #24).
- M0 foundation and multiple M1 contracts/discovery/storage capabilities are already merged.
- PR #26 / Issue #25 concern Codespaces noVNC phone usability, not mobile Mochi product functionality.
- PR #22 is a separate Landlock security investigation.
- This Plan update does not claim that Android application code, mobile storage, or mobile runtime verification exists.
- Next product-development Session should start from P0-A: the Android platform architecture Feature Spec. Do not select an implementation Feature from the old desktop-first M2–M5 sequence before that architecture decision.
