# M1 — Persistent Workspace Integration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Connect the Electron desktop application to Workspace-owned Storage with one persistently configured active Workspace.

**Architecture:** Electron Main owns a versioned settings file under `app.getPath('userData')`, native directory selection, the active Storage context and watcher, Workspace loading, and validated IPC. Preload exposes only typed Workspace operations. React renders the onboarding, active Workspace overview, and recovery/error states.

**Tech Stack:** Existing TypeScript strict, Electron 45, React 19, Zod 4 through `@mochi/contracts`, `@mochi/storage`, Vitest 5. No new runtime dependencies.

**Spec:** `docs/superpowers/specs/2027-01-02-m1-persistent-workspace-integration-design.md`

## Global constraints

- Exactly one active Workspace.
- A healthy saved Workspace is restored automatically; no picker on ordinary startup.
- Persist only the canonical Workspace path in Electron user data. Workspace data remains in Workspace `.mochi`.
- Main owns all filesystem operations and Storage contexts. Renderer never supplies a path or accesses the filesystem.
- Initialize only a newly selected Workspace whose first load explicitly returns `ERR_WORKSPACE_NOT_INITIALIZED`.
- Never initialize/replace missing or invalid Storage for an already configured Workspace during startup.
- Validate a replacement before changing settings or closing the current active Workspace.
- Preserve the current Workspace and settings when selection, validation, or settings persistence fails.
- Use the existing Storage security model. Unsupported platforms fail closed; no security downgrade.
- No new dependencies, database, generic IPC abstraction, multi-Workspace support, migration, editing, Markdown rendering, or review UI.
- Keep each task small and verify it before moving on.

## Task 1 — Shared Workspace IPC contracts

**Files:**
- Modify: `packages/contracts/src/ipc.ts`
- Modify: `packages/contracts/src/index.ts`
- Create: `packages/contracts/src/workspace-ipc.test.ts`

**Design:**
- Define exact channel constants for `workspace:get-state`, `workspace:select`, and `workspace:state-changed`.
- Define strict schemas for:
  - unconfigured state;
  - ready state containing canonical path, Topics (ID/name/Documents), and unavailable Topics;
  - unavailable/error state with an actionable message and optional stable error code.
- Use discriminated unions and strict objects. Keep Renderer data minimal; do not expose Storage contexts, handles, or internal filesystem objects.
- Infer all exported TypeScript types from the schemas.

- [ ] Write schema tests for valid state variants and reject malformed/extra fields.
- [ ] Run focused tests and confirm the new exports/tests fail before implementation.
- [ ] Implement the schemas and channel constants.
- [ ] Export the contracts.
- [ ] Run focused contract tests and contracts typecheck.

## Task 2 — Main-process persistent Workspace manager

**Files:**
- Create: `apps/desktop/src/main/workspace-manager.ts`
- Create: `apps/desktop/src/main/workspace-manager.test.ts`

**Responsibilities:**
- Read/write `<app.getPath('userData')>/settings.json` with strict version 1 validation.
- Missing settings means unconfigured. Malformed/unreadable settings produce an explicit error state; never overwrite them silently.
- Use a unique temporary file in the same directory, exclusive creation, file sync, close, atomic rename, and directory sync where supported for settings replacement.
- On startup, restore and load the saved Workspace automatically. A missing Workspace or missing `.mochi` is unavailable; do not initialize it.
- For an explicitly selected new directory, attempt `loadWorkspace`; initialize only on `ERR_WORKSPACE_NOT_INITIALIZED`; then load again.
- Open and retain one `WorkspaceStorageContext` and one `WorkspaceWatcher` for the active Workspace.
- On watcher notifications, reload the Workspace and publish fresh state; preserve explicit reconciliation errors.
- On replacement, prepare/validate the new Workspace and settings before swapping the active context. Close the old watcher/context only after the new state is ready.
- Expose methods for startup, current state, explicit selection, and cleanup. Keep Electron dialog/window concerns injectable for tests where practical.

- [ ] Write failing tests for missing settings, valid restore, malformed settings, unavailable saved paths, no auto-initialization on startup, explicit initialization of a new directory, unsupported-platform errors, atomic settings writes, failed replacement preserving the old active Workspace, and cleanup of watcher/context.
- [ ] Run focused tests and confirm expected failures.
- [ ] Implement settings validation and atomic persistence.
- [ ] Implement startup restore and explicit new Workspace initialization.
- [ ] Implement single-active-context replacement and deterministic cleanup.
- [ ] Integrate the existing Workspace watcher and state refresh.
- [ ] Run focused tests and Main TypeScript typecheck.

## Task 3 — Typed IPC handlers and Preload API

**Files:**
- Modify: `apps/desktop/src/main/ipc/register-handlers.ts`
- Modify: `apps/desktop/src/main/ipc/register-handlers.test.ts`
- Modify: `apps/desktop/src/preload/index.ts`
- Modify: `apps/desktop/src/preload/index.test.ts`
- Modify: `apps/desktop/src/renderer/src/env.d.ts`

**Public API:**
- `window.mochi.workspace.getState(): Promise<WorkspaceState>`
- `window.mochi.workspace.select(): Promise<WorkspaceState>`
- `window.mochi.workspace.onStateChanged(listener): () => void`

**Rules:**
- `select()` accepts no path or payload; Main opens the native picker.
- `onStateChanged` subscribes only to the exact Workspace state event and returns an unsubscribe callback.
- Validate Main results and pushed events with shared schemas.
- Authorize every handler against the expected BrowserWindow webContents and its main frame.
- Keep the existing ping API unless removal is necessary; do not broaden the bridge.

- [ ] Add failing handler tests for authorization, picker cancellation, state retrieval, selected Workspace result validation, and unauthorized senders/frames.
- [ ] Add failing Preload tests for exact exposed API, exact channel/zero-argument invocation, event payload validation, listener cleanup, and absence of raw IPC.
- [ ] Implement handlers and narrow Preload methods.
- [ ] Extend the Renderer Window declaration from inferred contract types.
- [ ] Run focused tests and desktop typecheck.

## Task 4 — Electron lifecycle integration

**Files:**
- Modify: `apps/desktop/src/main/index.ts`
- Modify: `apps/desktop/src/main/window-security.test.ts`
- Create: `apps/desktop/src/main/workspace-lifecycle.test.ts`

**Rules:**
- Initialize the Workspace manager before creating the BrowserWindow and register the Workspace IPC handlers with the manager.
- Send the current state after Renderer load or serve it through `getState()`; do not depend on a race-prone one-time event.
- Close the watcher and Storage context on application shutdown.
- Preserve existing BrowserWindow security settings, CSP, navigation restrictions, and window-open restrictions.

- [ ] Add failing lifecycle tests for startup restore before Renderer interaction, unconfigured startup, IPC registration, and shutdown cleanup.
- [ ] Implement lifecycle wiring.
- [ ] Run desktop tests, typecheck, and build.

## Task 5 — Minimal Workspace UI

**Files:**
- Modify: `apps/desktop/src/renderer/src/App.tsx`
- Modify: `apps/desktop/src/renderer/src/App.test.tsx` (create if the existing test setup supports React component tests; otherwise add the smallest supported UI test setup without a new runtime dependency).

**UI behavior:**
- Unconfigured: explain that Mochi needs one Workspace and show **Choose Workspace**.
- Ready: show the canonical path, **Change Workspace**, Topic names, and each Topic's Document paths.
- Unavailable Topics: show their directory and recovery reason without hiding their retained data.
- Unavailable/error: show the saved path (when known), actionable error message, and **Locate Workspace**.
- Disable duplicate selection while a selection request is pending and show cancellation/failure without losing current state.
- Keep the UI simple; do not add a component library or unrelated visual system.

- [ ] Add tests for each UI state, selection pending/cancelled, and state updates.
- [ ] Implement the UI using the typed Preload API only.
- [ ] Run desktop tests and Renderer typecheck.

## Task 6 — End-to-end verification and records

**Files:**
- Modify: this Plan's Verification Record.
- Modify: the Spec Status only when the lifecycle transition is justified.

- [ ] Run Linux focused Storage/desktop tests.
- [ ] Run repository typecheck and full test suite.
- [ ] Run desktop production build.
- [ ] Review the complete branch diff against the Spec and Plan; fix all Critical/Important findings.
- [ ] Open a PR against `main`.
- [ ] Verify the required CI run for this exact PR head.
- [ ] Verify every Acceptance Criterion and record evidence.
- [ ] Keep Status `In Review` until independent review, CI, and all acceptance checks pass; only then set `Done`.

## Verification Record

| Check | Evidence | Result |
|---|---|---|
| Focused contracts tests | Pending | Not run |
| Workspace manager tests | Pending | Not run |
| IPC and Preload tests | Pending | Not run |
| Desktop tests | Pending | Not run |
| Storage tests | Pending | Not run |
| Repository typecheck | Pending | Not run |
| Full test suite | Pending | Not run |
| Desktop production build | Pending | Not run |
| Independent code review | Pending | Not run |
| PR CI | Pending | Not run |
| Acceptance Criteria | Pending | Not verified |
