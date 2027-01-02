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

- [x] Write schema tests for valid state variants and reject malformed/extra fields.
- [x] Run the focused contract tests on GitHub Actions; the initial implementation test run passed after the contract was added.
- [x] Implement the schemas and channel constants.
- [x] Export the contracts.
- [x] Run focused contract tests and contracts typecheck.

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

- [x] Write tests for missing settings, valid restore, malformed settings, missing/unavailable saved paths, picker cancellation, no auto-initialization on startup, explicit initialization of a new directory, failed validation/persistence preserving the active Workspace, and manager shutdown.
- [x] Confirm the missing manager implementation caused the expected TypeScript failure in the Linux CI run before implementation.
- [x] Implement strict settings validation and atomic temporary-file replacement; directory-sync failures after a successful atomic rename are logged as durability warnings rather than leaving persisted settings and in-memory state inconsistent.
- [x] Implement startup restore and explicit new Workspace initialization.
- [x] Implement single-active-context replacement and deterministic cleanup.
- [x] Integrate the existing Workspace watcher and state refresh. Unsupported-platform failure is covered by the existing Storage platform test and the Renderer error-state test.
- [x] Run manager tests and Main TypeScript typecheck through GitHub Actions.
- [x] Serialize the complete selection transaction in WorkspaceManager and add a deterministic overlapping-request regression test; CI verification for this review fix is pending.

## Task 3 — Typed IPC handlers and Preload API

**Files:**
- Create: `apps/desktop/src/main/ipc/workspace-handlers.ts`
- Create: `apps/desktop/src/main/ipc/workspace-handlers.test.ts`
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

- [x] Add handler tests for authorization, state retrieval, selected Workspace result validation, and unauthorized senders/frames.
- [x] Add Preload tests for exact exposed API, exact channel/zero-argument invocation, invoke-result/event payload validation, listener cleanup, and absence of raw IPC.
- [x] Implement handlers and narrow Preload methods.
- [x] Extend the Renderer Window declaration from inferred contract types.
- [x] Run focused tests and desktop typecheck through GitHub Actions.

## Task 4 — Electron lifecycle integration

**Files:**
- Modify: `apps/desktop/src/main/index.ts`
- Create: `apps/desktop/src/main/workspace-lifecycle.test.ts`

**Rules:**
- Initialize the Workspace manager before creating the BrowserWindow and register the Workspace IPC handlers with the manager.
- Send the current state after Renderer load or serve it through `getState()`; do not depend on a race-prone one-time event.
- Close the watcher and Storage context on application shutdown.
- Preserve existing BrowserWindow security settings, CSP, navigation restrictions, and window-open restrictions.

- [x] Add lifecycle tests for initialization ordering, IPC registration, and shutdown cleanup.
- [x] Implement lifecycle wiring: initialize the manager before BrowserWindow creation, register typed IPC handlers, and close the manager before application quit.
- [x] Run desktop tests, typecheck, and build through GitHub Actions.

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

- [x] Add server-rendered UI tests for unconfigured, ready, unavailable, and unsupported-platform states; state-event validation and listener cleanup are covered by Preload tests.
- [x] Implement the UI using the typed Preload API only.
- [x] Run desktop tests and Renderer typecheck through GitHub Actions.

## Task 6 — End-to-end verification and records

**Files:**
- Modify: this Plan's Verification Record.
- Modify: the Spec Status only when the lifecycle transition is justified.

- [x] Run Linux focused Storage/desktop tests.
- [x] Run repository typecheck and full test suite on Linux, Windows, and macOS.
- [x] Run desktop production build on Linux, Windows, and macOS.
- [x] Review the complete branch diff against the Spec and Plan; no Critical or Important findings remain.
- [x] Open PR #24 against `main`: https://github.com/DataAmber/Mochi/pull/24
- [x] Verify the required CI run for PR head `87b806da54faf43f4369df62a0ff9bd441ec2612`: CI completed successfully.
- [ ] Verify every Acceptance Criterion and record evidence, including manual desktop launch/interaction. Manual GUI evidence now confirms Electron launch, native directory selection of the existing Demo Workspace, and automatic restoration of the same canonical path after restarting the app. Replacement cancellation, invalid/unsafe selection, and unavailable saved-path recovery remain to be manually confirmed.
- [ ] Keep Status `In Review` until PR review, CI, and all acceptance checks pass; only then set `Done`.

## Manual Verification Record

- **Environment:** Codespaces GUI, Electron launched with `DISPLAY=:1 npm run dev --workspace @mochi/desktop`.
- **Launch:** Mochi Electron window rendered successfully.
- **Selection:** User used the in-app Workspace selection action and selected the existing Demo Workspace at `/workspaces/Mochi/demo/workspace`; the ready view displayed that path.
- **Restart restoration:** User quit and relaunched the application; the same Workspace path remained active without requiring another selection.
- **Not yet manually verified:** Cancelled/failed Workspace replacement, invalid/unsafe `.mochi` selection, and unavailable configured Workspace recovery.

## Independent Review Record

- **Follow-up review finding:** The initial review identified an Important race: overlapping `selectWorkspace()` calls could interleave validation, settings persistence, and activation. WorkspaceManager now rejects a second in-flight selection before opening another picker, with a `finally`-protected guard covering the complete transaction. A deterministic manager test verifies the second request is rejected and the persisted path matches the active state.
- **Follow-up verification:** CI run [53298200787](https://github.com/DataAmber/Mochi/actions/runs/53298200787) passed on Linux, Windows, and macOS for head `e8a1dca839d8816d53a4d190b55f49a2ef4b4086`. Linux manager tests passed (13 tests), full tests, typecheck, and desktop build passed. The follow-up fix has been self-reviewed; formal PR review is now requested. Manual GUI scenarios remain outstanding and are explicitly not claimed as verified.
- **Base:** `b6632f34964d7b91da972043180e30823b0b62d3` (`main` at feature start)
- **Head:** `ad5b3bee71c7f685f19daf318f34037108cd5ad6`
- **Review:** Read-only review of all changed implementation, tests, contracts, and documentation against this Spec and Plan.
- **Strengths:** Workspace data remains Workspace-owned; application settings store only the canonical path; Main owns filesystem and Storage access; IPC is narrow and runtime-validated; failed replacement preserves the active Workspace; shutdown closes the active watcher/context; Storage watcher refresh is integration-tested.
- **Critical findings:** None.
- **Important findings:** None.
- **Minor observation:** Sender/main-frame authorization is repeated in the ping and Workspace handlers. The duplication is small and each handler remains explicit; no generic IPC router was introduced.
- **Deferred / outside scope:** Multi-instance coordination, multiple Workspaces, Workspace editing, Markdown rendering/review, migration of the former Topic-local layout, and secure Windows/macOS Storage support.
- **Assessment:** Implementation is ready for PR review. Manual desktop launch and native directory-picker interaction have not been performed in this environment.

## Verification Record

| Check | Evidence | Result |
|---|---|---|
| Focused contracts tests | [GitHub Actions run 53288967217](https://github.com/DataAmber/Mochi/actions/runs/53288967217), commit `ad5b3bee` | Passed on Linux; 140 tests |
| Workspace manager tests | Same run, `apps/desktop/src/main/workspace-manager.test.ts` | Passed on Linux; 12 tests including watcher refresh |
| IPC, Preload, and lifecycle tests | Same run | Passed on Linux; 12 tests across handlers, Preload, and lifecycle |
| Renderer tests | Same run, `apps/desktop/src/renderer/src/App.test.tsx` | Passed on Linux; 5 tests |
| Storage tests | Same run | Passed on Linux; 89 passed, 1 skipped |
| Repository typecheck | Same run | Passed on Linux, Windows, and macOS |
| Full test suite | Same run | Passed on Linux, Windows, and macOS |
| Desktop production build | Same run | Passed on Linux, Windows, and macOS |
| Independent code review | Review record above, base `b6632f3` to head `ad5b3bee` | No Critical/Important findings |
| PR CI (follow-up fix) | [GitHub Actions run 53298200787](https://github.com/DataAmber/Mochi/actions/runs/53298200787), head `e8a1dca839d8816d53a4d190b55f49a2ef4b4086` | Passed on Linux, Windows, and macOS: typecheck, full tests, desktop build |
| Manual desktop launch / picker flow | User launched Electron through Codespaces GUI, selected existing `/workspaces/Mochi/demo/workspace`, quit and relaunched; same Workspace path was restored | Passed for launch, native picker selection, and startup restoration; replacement cancellation/recovery paths pending |
| Acceptance Criteria | Automated evidence plus user-confirmed GUI launch, existing Workspace selection, and restart restoration | Partial: remaining replacement and unavailable-path recovery scenarios pending |
