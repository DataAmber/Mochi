# Mobile-First, Multi-Platform Product Strategy

- Status: Approved
- Date: 2027-01-02
- Scope: Product direction and roadmap baseline; platform implementation details remain subject to separate Feature Specs.

## 1. Purpose

This Spec replaces the desktop-first product assumption in the current Project Plan with an explicitly mobile-first, multi-platform direction. It establishes platform priorities, product experience principles, architectural constraints, reuse guidance, and roadmap sequencing.

It does not select or implement a specific Android delivery technology. Those decisions require a separate architecture/design Feature Spec informed by the existing local-first Workspace and Storage constraints.

## 2. Strategic Decision

Mochi is a **mobile-first, multi-platform local-first workspace** for human-in-the-loop collaboration, organized around Topics and document/file change review.

Mobile-first means that the primary workflows must be designed, implemented, and validated for a real smartphone experience first. It does not mean mobile-only: the product should retain a viable path to tablet, desktop, and browser access without compromising the mobile experience.

### 2.1 Platform priorities

| Platform | Priority | Product role |
|---|---:|---|
| Android smartphone | P0 | Primary target and first-class product experience. Initial implementation and acceptance must use a real Android phone. |
| iOS / iPadOS | P2 | Future mobile/tablet target. Architecture should avoid unnecessary Android-only coupling, but implementation is not on the critical path before Android is usable. |
| Web browser | P2 | Potential delivery target and/or shared application surface. Feasibility and relationship to the Android delivery model must be evaluated rather than assumed. |
| Windows desktop | P2 | Retain the existing Electron application and shared capabilities; resume product expansion after the mobile foundation is established. |

Priority indicates sequencing, not a promise that every platform ships in the same release. Android smartphone usability is the first acceptance bar. Tablet layouts and other platforms must not dictate or degrade the phone-first interaction model.

## 3. Product Experience Principles

1. **Phone-first workflows:** Core tasks must be complete, understandable, and comfortable on a smartphone. A desktop layout merely scaled down is not acceptable.
2. **Real-device acceptance:** Android functionality must be exercised on a physical Android device, including navigation, touch interaction, viewport/keyboard behavior, file access, lifecycle transitions, and persistence.
3. **Responsive, not desktop-dependent:** Essential actions must not require hover, a mouse, a keyboard, wide screens, or desktop-only affordances.
4. **Preserve product purpose:** Topic management and document/file change review remain the core product pillars. Mobile-first changes delivery and interaction priorities, not the product's fundamental domain.
5. **Local-first remains fundamental:** User-owned Workspace content and Mochi-managed state remain local-first. No cloud account, remote sync, or mandatory service is implied by this strategy.
6. **Data safety over convenience:** Platform adaptation must not weaken integrity, recovery, path containment, or error visibility.
7. **Progressive platform expansion:** Build and validate Android first; expand to other platforms when shared architecture and demonstrated user needs justify it.

## 4. Architecture Principles

### 4.1 Shared core, explicit platform adapters

The target architecture should separate platform-independent capabilities from platform-specific integration:

- **Shared contracts:** Versioned persisted data contracts and validation semantics should remain platform-independent wherever possible.
- **Shared domain:** Pure business rules, state derivation, review logic, and other deterministic application behavior should be reusable across platforms.
- **Platform adapters:** UI/runtime integration, file and directory access, persistence primitives, lifecycle handling, permissions, and native capabilities must be implemented behind explicit platform boundaries.
- **Platform UI:** Each platform may use appropriate interaction patterns. Shared domain logic does not require identical UI or a single UI implementation.

Do not create abstractions without a concrete cross-platform requirement. Keep the simplest architecture that supports the next validated platform.

### 4.2 Workspace and Storage constraints

The current Storage implementation is not a portable mobile/browser storage layer.

The Workspace-owned Storage design relies on Node.js filesystem APIs and Linux-specific handle-bound operations, including `O_DIRECTORY`, `O_NOFOLLOW`, and `/proc/self/fd`. Its resolved implementation support is Linux-only and fails closed on macOS and Windows. It must not be assumed to run in Android WebView, browser JavaScript, iOS, or a native mobile sandbox.

A mobile architecture Feature Spec must explicitly address:

- Workspace selection and access on Android, including Android Storage Access Framework (SAF) semantics where applicable.
- Persistent access grants, permission revocation, moved/deleted files, and reauthorization.
- Safe reads and writes under the capabilities actually provided by the target platform.
- Atomicity, concurrency, crash recovery, and data-corruption reporting.
- Whether user documents remain in their selected Workspace, and how app-managed metadata is stored and backed up.
- The security guarantees that can and cannot be maintained on each platform.
- Lifecycle behavior when the app is backgrounded, suspended, killed, or resumed.

Do not silently replace handle-bound guarantees with weaker pathname checks. If an equivalent guarantee is unavailable, document the changed threat model and obtain an explicit design decision before implementation.

### 4.3 Android delivery technology is intentionally open

No decision is made here between a responsive web application/PWA, Capacitor or another native shell, a fully native Android application, or another approach.

A dedicated architecture/design Spec must compare viable approaches against the actual requirements: local-first Workspace access, SAF integration, reliable persistence, Android lifecycle, touch-first UX, testing/UAT from a physical phone, and a credible path to the other target platforms.

PWA, responsive web, WebView, and native application are distinct delivery/runtime choices; do not treat them as interchangeable terms.

## 5. Existing Implementation Reuse Assessment

This is a strategic assessment of current repository boundaries, not a guarantee that every implementation is portable. Each item must be revalidated when the relevant platform Feature Spec is written.

| Existing area | Assessment | Direction |
|---|---|---|
| `packages/contracts` — Topic, Document, Event, Snapshot, Workspace and related Zod contracts | Reuse candidate | Preserve versioned data semantics and validation wherever platform-independent. Add or change contracts only through focused Specs. |
| `packages/domain` | Reuse as architectural boundary; currently limited implementation | Grow as pure, platform-independent business logic when real behavior is extracted. Do not assume a complete domain layer already exists. |
| `packages/storage` | Do not directly port current implementation | Retain its data semantics and safety requirements as reference. Design platform-specific storage adapters and explicitly re-establish security/integrity guarantees. |
| `apps/desktop` Electron Main / Preload / IPC | Retain; desktop-specific | Freeze new desktop-only product features. Keep maintenance and necessary security/correctness fixes in scope. Reuse concepts/contracts, not Electron runtime assumptions. |
| React Renderer and UI components | Selective reuse only | Inspect each component for responsive behavior, accessibility, touch targets, viewport/keyboard behavior, and desktop coupling before reuse. No assumption of automatic mobile readiness. |
| Markdown parsing/rendering and diff dependencies | Reuse candidates | Validate browser/runtime compatibility and security configuration; keep review semantics in shared logic where practical. |
| Existing M0/M1 work and completed Specs | Preserve as historical baseline | Do not rewrite completed history. Reassess remaining capabilities against the new platform sequence and create focused replacement/additional Specs where required. |
| CLI / External Handoff roadmap | Reassess later | Do not continue merely because it was in the former desktop-first sequence. Prioritize after the Android core workflow unless a concrete dependency justifies earlier work. |
| Codespaces/noVNC mobile usability work (PR #26 / Issue #25) | Development-environment tooling only | It may improve phone-based development/UAT access to a remote desktop, but it is not Mochi's mobile product UI and does not satisfy Android acceptance. |
| Landlock investigation (PR #22) | Separate security research | Evaluate on its own merits; do not treat it as the mobile storage architecture or a prerequisite without evidence. |

### 5.1 Reuse rules

- Reuse stable data contracts before duplicating platform-specific data models.
- Keep business rules out of Electron Main, Android-specific UI, and browser-only components where they can be expressed as pure domain behavior.
- Treat platform filesystem access as an adapter boundary, not a portable implementation.
- Do not weaken existing security guarantees merely to achieve superficial cross-platform compatibility.
- Do not delete the Electron application or completed work as part of this strategic transition.

## 6. Desktop Development Policy

Effective from adoption of this Spec:

- Pause new desktop-only product features and desktop-first roadmap execution.
- Retain the existing Electron application, contracts, tests, and completed implementation.
- Allow maintenance work required for security, data integrity, regressions, build health, and keeping existing functionality usable.
- Avoid desktop-only refactors or enhancements unless they directly support shared architecture or are required to prevent material regressions.
- Do not interpret Codespaces/noVNC remote desktop access from a phone as delivery of a mobile Mochi application.

This is a prioritization freeze, not abandonment or deletion of the desktop target.

## 7. Roadmap Direction

The detailed milestones and current progress are maintained in `docs/PROJECT_PLAN.md`. The intended sequence is:

1. **Platform architecture decision:** specify and compare Android delivery/runtime options, shared-core boundaries, Workspace access, storage, lifecycle, and security guarantees.
2. **Android foundation:** establish the chosen application shell, build/test pipeline, navigation and responsive interaction foundations, and real-device validation.
3. **Android Workspace foundation:** implement Workspace selection/access, app-managed persistence, permission/recovery behavior, and data-safety guarantees.
4. **Android core product workflow:** deliver Topic management and the document review capabilities in an incremental, phone-first sequence.
5. **Platform expansion:** evaluate iOS/iPadOS, browser, and Windows desktop based on the validated shared architecture and actual product needs.
6. **Later capabilities:** revisit CLI, external handoff, AI-driven Workflows, and other extensions against observed usage and the updated roadmap.

Existing M0/M1 work remains part of project history and may provide reusable contracts or domain semantics. Its completion does not mean Android foundations or mobile acceptance criteria are satisfied.

## 8. Non-Goals

This strategy does not:

- Select PWA, Capacitor, React Native, native Android, or any other delivery technology.
- Require an immediate rewrite of the application or deletion of Electron.
- Promise simultaneous feature parity across Android, iOS, Web, and Windows.
- Define cloud sync, accounts, remote collaboration services, or server-side persistence.
- Weaken or silently reinterpret current Storage security guarantees.
- Start implementation of a specific product feature.
- Make Codespaces/noVNC a substitute for a real Android application.

## 9. Acceptance Criteria

- [x] Product direction is explicitly mobile-first and multi-platform, not desktop-first or mobile-only.
- [x] Android smartphone is identified as the P0 primary platform.
- [x] iOS/iPadOS, Web, and Windows are retained as future platform targets with explicit sequencing.
- [x] Phone-first UX and real-device Android acceptance are explicit product requirements.
- [x] Shared contracts/domain and platform-specific adapters are established as architecture principles.
- [x] Existing Linux-only Storage guarantees and their incompatibility with browser/mobile runtimes are explicitly documented.
- [x] Existing implementation areas are classified for reuse, adaptation, retention, or deferral.
- [x] Desktop-only feature development is paused without deleting the existing desktop implementation.
- [x] The Project Plan is updated to reflect this strategy and the next architecture-design step.
- [ ] Android delivery/runtime and storage architecture are selected in a separate Feature Spec.
- [ ] Android application and core workflows are implemented and verified on a physical device.

The final two criteria are intentionally future work; this strategic Spec does not claim that a mobile implementation exists.
