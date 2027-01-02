# M1 Feature — Persistent Workspace Integration

**Status:** In Progress

## Intent

Connect the Electron desktop application to the existing Workspace-owned Storage layer. A user configures one active Workspace once; Mochi persists that choice in application user data and automatically reopens it on subsequent launches.

The desktop application must not ask the user to select a directory on every launch. The Workspace remains the owner of Topic, Document, Event, and Snapshot data. Electron application settings store only the selected Workspace path.

## User-visible behavior

### First launch

- When no Workspace has been configured, show a clear onboarding state with a **Choose Workspace** action.
- Open the native directory picker from Electron Main; Renderer must never supply an arbitrary filesystem path.
- A selected directory with an existing valid Workspace-owned `.mochi` store is opened.
- A selected directory with no `.mochi` entry is initialized using `initializeWorkspaceStorage()`, then loaded.
- An existing but malformed, symlinked, or otherwise unsafe `.mochi` entry is rejected. Never replace or reset it automatically.
- Persist the selected canonical Workspace path only after initialization/opening and loading succeed.

### Subsequent launches

- Read the saved path from Electron `app.getPath('userData')`.
- Open and load the configured Workspace automatically. Do not show the directory picker when the saved Workspace is healthy.
- If the configured path or its Storage becomes unavailable, retain the saved path and show an actionable unavailable/error state. Do not silently clear the setting, create a replacement Workspace, or choose another directory.
- Offer **Locate Workspace** so the user can explicitly select the moved Workspace or choose a replacement.

### Changing Workspace

- The user may explicitly choose **Change Workspace** from the desktop UI.
- Validate and load the newly selected Workspace before changing the saved configuration or closing the current active Workspace.
- If validation fails or the picker is cancelled, keep the current Workspace and configuration unchanged.
- Only one Workspace is active at a time.

### Main view

- Show the active Workspace path, available Topics, and each Topic's Documents.
- Show unavailable Topics separately with their recovery status; do not hide them or imply their data was deleted.
- This Feature is a read-only Workspace overview. Topic creation/editing, Markdown rendering, review workflows, and Document content editing are not included.

## Goals

- Persist exactly one active Workspace path in Electron application user data.
- Automatically restore and load the configured Workspace on application startup.
- Provide first-run selection, explicit Workspace replacement, and recovery when the configured path is unavailable.
- Use the existing Workspace Storage APIs and preserve their validation and failure behavior.
- Keep all filesystem access and Storage contexts in Electron Main.
- Expose only narrow, runtime-validated IPC operations through Preload.
- Refresh the Renderer when the active Workspace's Topics or Documents change on disk, using the existing Storage watcher and reconciliation behavior.
- Preserve the existing Electron sandbox, context isolation, CSP, navigation, and window-open protections.

## Non-goals

- Multiple active Workspaces, recent-workspace history, automatic Workspace discovery, or automatic fallback.
- Cloud sync, remote Workspaces, login, credentials, or database persistence.
- Topic creation, deletion, rename UI, Document creation/editing, Markdown rendering, diff, comments, Review Board, or CLI.
- Migration or import of the former Topic-local `.mochi` development layout.
- Cross-platform filesystem-security redesign. Windows and macOS are not release priorities for this Feature; the current Storage layer's explicit Linux-only security support remains authoritative.
- Generic filesystem, shell, or unrestricted IPC APIs exposed to Renderer.

## Approaches considered

### A. Persist one Workspace path in Electron user data — selected

Store a small versioned settings file under `app.getPath('userData')`. Electron Main owns reading/writing this setting, native directory selection, Storage initialization, Workspace loading, and the active Storage context.

Advantages:
- Application preference is separate from user-owned Workspace data.
- A Workspace can be moved and explicitly relocated without copying its contents.
- Startup restoration is deterministic and requires no picker.
- The Renderer receives only validated Workspace state.

Trade-offs:
- If the saved path is unavailable, the user must explicitly locate it or choose a replacement.

### B. Persist configuration inside the Workspace — rejected

This would couple application startup to opening a directory the application does not yet know and would not solve first-run discovery. It also mixes app preferences with Workspace-owned data.

### C. Ask for a Workspace every launch — rejected

This avoids persistent settings but directly conflicts with the requirement to configure a Workspace once and reopen it automatically.

## Data ownership and persistence

- Application setting: `<Electron userData>/settings.json`.
- Version 1 settings shape: `{ "schemaVersion": 1, "workspacePath": "<canonical absolute path>" }`.
- Workspace data remains under `<workspace>/.mochi`; do not copy Topic/Document/Event/Snapshot data into `userData`.
- Settings writes must be atomic: write a unique same-directory temporary file, flush/close it, rename it over the settings file, and clean up only the temporary file created by that operation.
- Malformed settings must not be silently replaced with defaults. Surface an actionable configuration error.
- The stored path is canonicalized before it is committed to settings.
- A settings write failure must not switch the in-memory active Workspace.

## Architecture

- `@mochi/storage` remains Electron-independent and is the only layer that performs Workspace filesystem validation and persistence.
- Electron Main owns the active `WorkspaceStorageContext`, the `WorkspaceWatcher`, the selected path, and application settings.
- Electron Main uses `loadWorkspace()` to produce the read-only Workspace view and `watchWorkspace()` to reconcile direct-child directory changes. After watcher reconciliation, Main reloads the Workspace and sends a validated state update to the Renderer.
- Native directory selection uses Electron's `dialog.showOpenDialog` with `openDirectory` and `createDirectory`.
- Preload exposes specific operations only: retrieve current state, open the native Workspace picker, and subscribe/unsubscribe to Workspace state updates. No path argument, generic IPC, Node API, or filesystem API is exposed.
- Main validates IPC sender and main frame using the same authorization standard as the existing `app:ping` handler.
- IPC request/result/event schemas and channel constants live in `@mochi/contracts`; do not duplicate channel names or result validation in Main, Preload, or Renderer.
- Renderer uses the existing React application and typed Window declaration. It renders unconfigured, ready, unavailable, and error states.

## Lifecycle and failure rules

1. On app readiness, read and validate settings.
2. If no setting exists, publish the unconfigured state.
3. If a setting exists, open/load it without prompting. Do not initialize a missing `.mochi` for a previously configured Workspace; report it unavailable instead.
4. Keep the validated Storage context open while the Workspace is active, and close its watcher/context when replacing it or quitting.
5. For a newly selected directory, first attempt to load it. Only the explicit `ERR_WORKSPACE_NOT_INITIALIZED` result permits initialization. All other errors fail closed.
6. After initialization, open/load again and start the watcher. Save settings only after successful validation and before publishing the new active Workspace.
7. For replacement, prepare the new context and Workspace before stopping the old watcher/context. If settings persistence fails, close the prepared context and retain the old active Workspace.
8. A watcher reconciliation error is surfaced to the Renderer without clearing the selected Workspace path or deleting data.
9. On unsupported platforms, preserve the Storage layer's `ERR_UNSUPPORTED_PLATFORM` error and show an explicit unsupported-platform state. Do not use weaker filesystem checks as a fallback.

## Security and reliability

- Renderer never receives arbitrary filesystem access or supplies a path to Main.
- Main validates every IPC event's sender and senderFrame against the expected BrowserWindow and its main frame.
- Validate every IPC state/result/event with shared Zod schemas.
- Do not expose `ipcRenderer`, generic channel invocation, `fs`, `path`, shell execution, or unrestricted capabilities.
- Do not follow symlinks or bypass Storage's Linux descriptor-relative filesystem protections.
- Do not overwrite an existing `.mochi` directory during Workspace initialization.
- Do not clear or overwrite the old settings when a new Workspace selection fails.
- Preserve existing BrowserWindow security settings and CSP.

## Acceptance criteria

- [ ] First launch with no settings shows the Workspace onboarding state and does not prompt automatically.
- [ ] Selecting an empty directory initializes Workspace storage and persists its canonical path only after successful initialization and load.
- [ ] Selecting a valid existing Workspace opens it without modifying Topic or Document content.
- [ ] Selecting a directory with an existing invalid/unsafe `.mochi` entry fails without replacing it or changing the current setting.
- [ ] A healthy saved Workspace is automatically restored on subsequent launches without opening a picker.
- [ ] A saved path that is missing or whose Workspace storage is unavailable is shown as unavailable; the setting is retained and no new Workspace is silently initialized.
- [ ] The user can explicitly locate or replace the Workspace through the native picker.
- [ ] A failed or cancelled replacement leaves the current active Workspace and saved path unchanged.
- [ ] Only one Workspace context and watcher are active at a time; replaced contexts/watchers are closed.
- [ ] The Renderer displays the Workspace path, available Topics, Documents, and unavailable Topics.
- [ ] Filesystem changes reconciled by the Storage watcher refresh the Renderer state.
- [ ] IPC channels, payloads, results, and pushed state updates are validated using shared contracts.
- [ ] Main rejects unexpected IPC senders and non-main-frame calls.
- [ ] Renderer receives no generic filesystem, Node.js, shell, or raw IPC capability.
- [ ] Existing Electron sandbox, context isolation, CSP, navigation, and window-open protections remain intact.
- [ ] Linux focused tests, desktop tests, repository typecheck, full test suite, and desktop build pass.
- [ ] Unsupported Windows/macOS Storage behavior is reported explicitly and never falls back to weaker path checks.
- [ ] No migration, multiple active Workspaces, Topic editing, Markdown rendering, or review workflow is introduced.
