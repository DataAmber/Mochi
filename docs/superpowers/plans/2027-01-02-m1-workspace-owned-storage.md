# Workspace-Owned Storage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace Topic-local Mochi metadata and persistence with one Workspace-owned `.mochi` store, preserving Topic identity across supported direct-child renames.

**Architecture:** `@mochi/storage` owns a strict Workspace registry, central Topic/Document/Event/Snapshot records, Workspace-bound filesystem access, reconciliation, and a native filesystem watcher. The registry maps stable Topic ULIDs to direct-child directory names; Topic folders contain only user-owned files. New Workspaces initialize directly into the central layout; legacy Topic-local development data is not imported.

**Tech Stack:** TypeScript strict, Node.js `node:fs/promises` and `node:fs`, Zod 4, Vitest 5, Node crypto, npm workspaces. No new runtime dependencies.

**Spec:** `docs/superpowers/specs/2027-01-02-m1-workspace-owned-storage-design.md`

## Global Constraints

- `<workspace>/.mochi` is the only root for Mochi-managed Workspace data.
- Topic directories are immediate children of the Workspace; nested Topic directories are unsupported.
- Topic IDs remain stable across directory renames; directory names are mutable.
- No Mochi-owned marker or metadata file is written inside a Topic directory.
- Markdown document bodies remain in their existing user-owned files and are never rewritten by Storage.
- All persisted metadata, Events, and Snapshot blobs are stored beneath Workspace `.mochi`.
- Reuse the existing strict version 1 Topic, Document, Event, and Snapshot contracts.
- Add no runtime dependencies; use Node built-ins and existing packages.
- Reject symlinked managed directories/files, malformed records, duplicate identities, and ambiguous recovery.
- Do not silently delete or overwrite active Workspace-managed data. Legacy development-only Topic-local data is not imported or maintained.
- Do not modify `.gitignore`, `.git/info/exclude`, or other Git configuration.
- The configured canonical Workspace root is the ownership boundary. Deliberate external movement of the Workspace-owned `.mochi` directory is outside the threat model; opening it in an unexpected or unsafe location must fail closed.
- Do not use `realpath` followed by an unbound pathname operation as the sole defense against symlink/TOCTOU races. Unsupported platforms fail closed for operations that cannot meet the required guarantees.
- No UI, IPC, CLI, Event replay, reducers, Workflow Runtime, database, or cross-Workspace migration is included.

## Review Focus

- **Filesystem identity unavailable or unstable:** a rename must become an explicit relink requirement, never a guess based on a directory name.
- **Two candidate directories match a missing Topic:** preserve the registration and central data; do not auto-select either candidate.
- **A registered directory is replaced by a symlink or a different inode:** reject it and do not read/write through it.
- **Registry write is interrupted:** readers must see a complete old or new registry, never truncated JSON. In-process registry mutations are serialized; cross-process concurrent writers are outside this increment.
- **A Topic is moved outside the Workspace or into a nested directory:** retain central data and report the Topic unavailable; never recursively discover or delete it.

---

### Task 1: Strict Workspace registry contract

**Files:**
- Create: `packages/contracts/src/workspace.ts`
- Modify: `packages/contracts/src/index.ts`
- Create: `packages/contracts/src/workspace.test.ts`

**Interfaces:**
- Produces `WorkspaceRegistrySchema` and inferred `WorkspaceRegistry` / `WorkspaceTopicRegistration` types.
- Registry v1 shape:
  - `schemaVersion: 1`
  - `topics: WorkspaceTopicRegistration[]`
  - each registration has `topicId: ULID`, `directoryName: string`, and `filesystemIdentity: { dev: string; ino: string } | null`.
- No Workspace ID is introduced in v1; avoid a field that has no required behavior.
- `directoryName` is exactly one non-empty path segment. Reject `.`, `..`, `.mochi`, absolute paths, slash, backslash, NUL, and duplicate names. Registry Topic IDs and directory names must each be unique.

- [x] **Step 1: Write failing schema tests** for a valid empty registry, a valid registration, invalid ULIDs, unknown keys, unsupported versions, duplicate Topic IDs, duplicate directory names, path traversal, absolute paths, separators, reserved names, and invalid filesystem identity values.
- [x] **Step 2: Run the focused contract test** with `npx vitest run packages/contracts/src/workspace.test.ts`; confirm the new schema/export is missing or the assertions fail.
- [x] **Step 3: Implement the strict Zod schema** in `workspace.ts`, reusing the existing `UlidSchema` and strict-schema conventions.
- [x] **Step 4: Export the schema and inferred types** from `packages/contracts/src/index.ts`.
- [x] **Step 5: Run focused tests and contracts typecheck**; all valid/invalid cases must pass.
- [x] **Step 6: Commit** as `feat(contracts): add workspace registry schema`.

### Task 2: Workspace storage root, registry I/O, and atomic updates

**Files:**
- Create: `packages/storage/src/workspace-storage.ts`
- Create: `packages/storage/src/workspace-storage.test.ts`
- Create: `packages/storage/src/workspace-registry.ts`
- Create: `packages/storage/src/workspace-registry.test.ts`
- Modify: `packages/storage/src/index.ts`

**Interfaces:**
- `WorkspaceStorageContext` is an opaque validated context containing the canonical Workspace root and validated `.mochi` storage root; internal directory handles remain owned by the Storage layer and are closed deterministically through `context.close()`.
- `openWorkspaceStorage(workspacePath: string): Promise<WorkspaceStorageContext>` validates the Workspace root and its direct-child `.mochi` directory without following symlinks.
- `initializeWorkspaceStorage(workspacePath: string): Promise<WorkspaceStorageContext>` initializes an absent `.mochi` with `workspace.json` and `topics/`; it must fail if an unsafe or conflicting entry already exists.
- `readWorkspaceRegistry(context: WorkspaceStorageContext): Promise<WorkspaceRegistry>`.
- `writeWorkspaceRegistry(context: WorkspaceStorageContext, registry: WorkspaceRegistry): Promise<void>` publishes a complete registry atomically. Registry mutations are serialized within the Storage process; cross-process concurrent mutation is not part of this increment.
- `StorageError` carries a path and stable error code, including `ERR_UNSUPPORTED_PLATFORM` where required.
- Storage root validation must ensure `.mochi` is a real direct child of the configured canonical Workspace. If an initialized root is missing, replaced, symlinked, or outside the Workspace, do not silently initialize another location.

- [x] **Step 1: Write failing tests** for absent initialization, successful initialization, idempotent open, symlinked `.mochi`, regular-file `.mochi`, missing initialized registry, malformed registry JSON, non-regular registry, symlinked registry, unsafe `topics/`, and Workspace path that is not a directory.
- [x] **Step 2: Write failing atomicity tests** proving registry replacement leaves either the complete old JSON or complete new JSON, never a partial file; verify temporary-file cleanup after failures.
- [x] **Step 3: Run focused tests** with `npx vitest run packages/storage/src/workspace-storage.test.ts packages/storage/src/workspace-registry.test.ts`; confirm failures before implementation.
- [x] **Step 4: Implement Workspace root validation and context lifecycle** in `workspace-storage.ts`. Use descriptor/handle-bound operations for managed Storage; keep platform support explicit and fail closed where the guarantees cannot be met.
- [x] **Step 5: Implement strict registry read and atomic replacement** in `workspace-registry.ts`. Use a same-directory temporary file, flush/close it, publish atomically without exposing partial JSON, and clean up only temporary files created by the current operation.
- [x] **Step 6: Run focused tests and Storage typecheck**; verify all handles close on success and failure.
- [x] **Step 7: Commit** as `feat(storage): add workspace-owned registry persistence`.

### Task 3: Central Topic/Document metadata and registry-backed loading

**Files:**
- Modify: `packages/storage/src/workspace.ts`
- Modify: `packages/storage/src/workspace.test.ts`
- Create: `packages/storage/src/topic-registry.ts`
- Create: `packages/storage/src/topic-registry.test.ts`
- Modify: `packages/storage/src/index.ts`

**Interfaces:**
- `loadWorkspace(workspacePath: string): Promise<Workspace>` loads registered Topics from central metadata and returns both available Topics and explicit `unavailableTopics` entries (`topicId`, `directoryName`, and a reason such as `missing-directory` or `needs-relink`).
- Central paths:
  - `.mochi/topics/<topic-id>/topic.json`
  - `.mochi/topics/<topic-id>/documents/<document-id>.json`
- Topic Markdown file paths remain relative to each registered direct-child Topic directory.
- `WorkspaceDocument` exposes only the validated Document record; it does not expose a pathname as a durable security guarantee.
- `readDocumentContent(context, topicId, documentId): Promise<string>` safely reopens the registered Topic-relative file through its directory handle and reads from the opened file handle.
- `registerTopic(context, topic, directoryName): Promise<void>` validates the Topic record and directory, rejects duplicate IDs/names and symlinks, then atomically adds a registration. It does not create or rewrite Markdown files.
- Unregistered ordinary directories are ignored. Legacy Topic-local directories are ignored and are not inspected, imported, or modified; they do not require or trigger a migration API.
- A registered but missing Topic directory is retained as an explicit unavailable entry in the public Workspace result; it must not be silently deleted from the registry or central storage.

- [x] **Step 1: Rewrite loader tests** for central Topic/Document metadata, registered direct-child directories, ordinary unregistered directories, nested directories, explicit `unavailableTopics` results for missing registrations, duplicate Topic IDs, duplicate directory registrations, malformed Topic/Document records, missing Markdown files, and Topic-relative path containment. A Workspace without a central registry returns `ERR_WORKSPACE_NOT_INITIALIZED`; legacy Topic-local directories are not inspected or imported.
- [x] **Step 2: Run the focused tests** with `npx vitest run packages/storage/src/workspace.test.ts packages/storage/src/topic-registry.test.ts`; confirm the current Topic-local loader fails the new central-layout assertions.
- [x] **Step 3: Implement central Topic metadata access and registration** in `topic-registry.ts`, keyed by stable Topic ULID.
- [x] **Step 4: Refactor `loadWorkspace`** to read the Workspace registry and central Topic/Document records, then validate referenced Markdown files inside each registered direct-child Topic directory.
- [x] **Step 5: Preserve deterministic ordering** by directory name for Topics and relative Document path for Documents; preserve the existing `WorkspaceLoadError` path/cause behavior.
- [x] **Step 6: Validate Document containment through descriptors** by opening every intermediate directory and the final Markdown file relative to the registered Topic directory handle with `O_NOFOLLOW`; verify the final opened object with `fstat` and reject paths outside the Topic.
- [x] **Step 6: Run focused tests and Storage typecheck**; no Topic-local metadata should be required for a successfully loaded central-layout Workspace.
- [x] **Step 7: Commit** as `feat(storage): load topics from workspace registry`.

### Task 4: Rename reconciliation, explicit relinking, and live monitoring

**Files:**
- Create: `packages/storage/src/workspace-reconciliation.ts`
- Create: `packages/storage/src/workspace-reconciliation.test.ts`
- Create: `packages/storage/src/workspace-watcher.ts`
- Create: `packages/storage/src/workspace-watcher.test.ts`
- Modify: `packages/storage/src/index.ts`

**Interfaces:**
- `reconcileWorkspace(context: WorkspaceStorageContext): Promise<WorkspaceReconciliationResult>` compares the registry with the current set of immediate child directories.
- `relinkTopicDirectory(context, topicId, directoryName): Promise<void>` is the explicit recovery operation. It verifies the candidate directory and all referenced Documents before atomically updating the registration.
- `watchWorkspace(context, onChange: (result: WorkspaceReconciliationResult) => void): WorkspaceWatcher` watches the Workspace root and invokes reconciliation after coalesced filesystem notifications. `WorkspaceWatcher.close(): void` releases the native watcher.
- Directory identity is persisted as decimal-string `dev`/`ino` values from bigint stats where meaningful. A match also must pass Topic/Document validation. If identity is unavailable or not unique, report manual relinking; never fall back to matching the folder name or Topic display name.
- Watcher events are change signals only. The watcher must re-scan actual direct-child directories, tolerate duplicate/out-of-order notifications, re-arm after watcher errors, and never recurse into nested directories.

- [x] **Step 1: Write failing reconciliation tests** for unchanged directory, one unambiguous rename with stable filesystem identity, rename while the app was closed, missing Topic moved outside Workspace, nested move (unsupported), no identity available, two candidate directories, a candidate with invalid/missing known Documents, symlink candidate, and directory name collision.
- [x] **Step 2: Run the focused reconciliation test** with `npx vitest run packages/storage/src/workspace-reconciliation.test.ts`; confirm failure before implementation.
- [x] **Step 3: Implement reconciliation** so only a unique same-directory identity plus successful Document validation updates `directoryName`; otherwise preserve the old registration and report unavailable/ambiguous state.
- [x] **Step 4: Implement explicit `relinkTopicDirectory`** and test that it refuses an already-registered directory, an unknown Topic ID, a nested path, a symlink, and invalid Documents.
- [x] **Step 5: Write failing watcher tests** for direct-child rename detection, coalesced multiple events, irrelevant ordinary-directory changes, watcher close, and watcher error/re-arm.
- [x] **Step 6: Implement the `fs.watch` adapter**. Debounce/coalesce notifications, call reconciliation against current filesystem state, re-arm on errors, and avoid assuming any particular event name or ordering.
- [x] **Step 7: Run focused tests and Storage typecheck**; watcher tests must use bounded waits and clean up all watchers/temp directories.
- [x] **Step 8: Commit** as `feat(storage): reconcile and watch topic directory renames`.

### Task 5: Workspace-owned Event and Snapshot persistence

**Files:**
- Create: `packages/storage/src/topic-storage.ts`
- Create: `packages/storage/src/topic-storage.test.ts`
- Create: `packages/storage/src/event-store.ts`
- Create: `packages/storage/src/event-store.test.ts`
- Create: `packages/storage/src/snapshot-store.ts`
- Create: `packages/storage/src/snapshot-store.test.ts`
- Modify: `packages/storage/src/index.ts`

**Interfaces:**
- Replace Topic-path-based persistence APIs from PR #20 with:
  - `appendEvent(context: WorkspaceStorageContext, topicId: string, event: Event): Promise<void>`
  - `loadEvents(context: WorkspaceStorageContext, topicId: string): Promise<Event[]>`
  - `storeSnapshot(context: WorkspaceStorageContext, topicId: string, content: string): Promise<string>`
  - `readSnapshot(context: WorkspaceStorageContext, topicId: string, contentHash: string): Promise<Buffer>`
- Events and Snapshot blobs live under `.mochi/topics/<topic-id>/events/` and `.mochi/topics/<topic-id>/snapshots/`.
- Event create-only semantics, deterministic ordering, exact UTF-8 hashing, immutable Snapshot blobs, and hash verification remain as specified by the existing Event/Snapshot contracts and PR #20.
- Every operation validates the Topic ID against the Workspace registry and performs I/O under the validated Workspace storage context, not a Topic directory path.
- Re-evaluate PR #20's handle-bound design and security findings against the Workspace boundary. Do not copy the old Topic-root containment test that accepts a detached storage directory.

- [x] **Step 1: Write failing storage safety tests** for unknown Topic ID, malformed Topic ID, symlinked Topic storage directory, symlinked Event/Snapshot file, non-regular entries, path traversal filenames, detached/replaced Workspace storage root, and unsupported platform behavior.
- [x] **Step 2: Write failing Event tests** for valid round-trip, Topic ID mismatch, duplicate Event ID no-overwrite, malformed/invalid records, filename/ID mismatch, deterministic order by `occurredAt` then ID, all-or-nothing load, and concurrent distinct/same-ID appends.
- [x] **Step 3: Write failing Snapshot tests** for exact SHA-256 over UTF-8 bytes, Unicode and line endings, identical-content idempotency, invalid hash syntax, missing/corrupt blobs, symlink rejection, and concurrent identical writes.
- [x] **Step 4: Run focused tests** with `npx vitest run packages/storage/src/topic-storage.test.ts packages/storage/src/event-store.test.ts packages/storage/src/snapshot-store.test.ts`; confirm the new Workspace-context APIs and assertions fail before implementation.
- [x] **Step 5: Implement Workspace-root-bound storage helpers** using retained directory handles and no-follow semantics. Preserve Linux-only support if that is the only platform with verified descriptor-relative guarantees; other platforms must fail closed without a pathname-only fallback.
- [x] **Step 6: Implement Event append/load and Snapshot store/read** under stable Topic-ID directories. Preserve create-only publication and byte-exact integrity checks.
- [x] **Step 7: Export the new API and remove the old `topicDirectoryPath` persistence signatures**; no compatibility wrapper may silently resolve a Topic-local `.mochi`.
- [x] **Step 8: Run focused Storage tests and typecheck**. Include a regression proving that Topic rename or removal does not relocate or break Event/Snapshot data, while replacing/moving the Workspace storage root fails closed.
- [x] **Step 9: Commit** as `feat(storage): persist events and snapshots in workspace storage`.

### Task 6: Fixtures, public documentation, and full verification

**Files:**
- Modify: `demo/workspace/` (Workspace-owned registry and central metadata; keep Markdown files byte-identical)
- Modify: `demo/README.md`
- Modify: `docs/superpowers/specs/2027-01-02-m1-workspace-owned-storage-design.md`
- Modify: `packages/storage/src/workspace.ts` (remove legacy-layout detection)
- Modify: `.github/workflows/ci.yml`
- Modify: this plan's Verification Record

**Interfaces:**
- The checked-in demo Workspace uses the central layout and loads through `loadWorkspace()`.
- New Workspaces are initialized directly through `initializeWorkspaceStorage(workspacePath)`.
- Legacy Topic-local storage is not imported, inspected, or maintained. There is no migration API, journal, recovery path, or migration-specific error.
- Normal Workspace Storage security guarantees remain unchanged.

- [x] **Step 1: Add a fixture integrity test** proving Markdown body files and Topic/Document IDs remain unchanged.
- [x] **Step 2: Convert the demo fixture** to central Workspace storage and document direct initialization; do not mutate Git configuration.
- [x] **Step 3: Run focused package tests**: `npm run test --workspace @mochi/contracts` and `npm run test --workspace @mochi/storage`.
- [x] **Step 4: Run repository verification**: `npm run typecheck`, `npm test`, and `npm run build`.
- [x] **Step 5: Verify supported-platform behavior** with CI on Linux, macOS, and Windows. Run full Storage functional tests only on platforms where secure filesystem primitives are supported; assert explicit fail-closed behavior elsewhere.
- [x] **Step 6: Remove migration-only code and verify legacy data is ignored** without importing or modifying it. Remove the migration CI step and all migration-only tests/fixtures. RED observed on CI run `53274813202` for the updated no-import behavior; GREEN verified in run `53275109280`.
- [x] **Step 7: Review the complete diff** against every design acceptance criterion, this Plan, root `AGENTS.md`, and existing storage security requirements. Confirmed Workspace-owned initialization and normal storage security paths remain intact.
- [x] **Step 8: Record acceptance evidence** and keep the Spec in `In Review` until independent PR review is complete.
- [x] **Step 9: Commit** the final fixture, documentation, and verification record.

### Review remediation: Storage-owned Markdown reads

- [x] Remove the validated pathname from the public WorkspaceDocument shape; Workspace loading returns Document metadata only.
- [x] Add readDocumentContent(context, topicId, documentId) so Storage safely reopens the registered Topic-relative file and reads through the opened file handle.
- [x] Add a regression that replaces a Markdown path with an outside symlink after loadWorkspace() and verifies the Storage read rejects it.
- [x] Run focused Storage tests, typecheck, full tests, and build; CI run `53278543846` passed on Ubuntu 24.04, macOS, and Windows.

## Plan self-review

- **Spec coverage:** Tasks 1–2 cover the strict registry, Workspace storage root, atomic updates, and symlink rejection. Task 3 covers central Topic/Document metadata, direct-child discovery, and registry-backed loading. Task 4 covers live rename monitoring, startup reconciliation, manual relinking, nested-move rejection, and unavailable Topics. Task 5 covers central Event/Snapshot persistence, stable Topic-ID addressing, and Workspace containment. Task 6 covers the demo, direct initialization, no-legacy-migration scope, Git non-interference, cross-platform verification, and criterion-level evidence.
- **Interface consistency:** Tasks 3–6 all consume `WorkspaceStorageContext` from Task 2. Event/Snapshot APIs consistently take that context and stable Topic ID. Rename/relink operations update only registry directory names; central storage paths remain keyed by Topic ID.
- **Review Focus coverage:** inode identity loss/ambiguity is tested in Task 4; symlink and root replacement in Tasks 2, 3, and 5; registry atomicity/concurrent replacement in Task 2; out-of-Workspace and nested moves in Task 4.
- **TDD:** Every implementation task begins with failing tests and a focused command. Full verification is reserved for the final task.
- **Scope:** No UI, IPC, CLI, database, new runtime dependency, or automatic Git configuration change is included.

## Verification Record

- **PR review remediation — P2 unbound Document pathname:** Removed `filePath` from `WorkspaceDocument`; added `readDocumentContent(context, topicId, documentId)`, which resolves the registered Topic, opens the Document through the validated Topic directory handle, reads from the opened file handle, and closes it immediately. Added a regression proving normal reads succeed and replacing the Markdown path with an outside symlink after `loadWorkspace()` causes the Storage read to reject. GREEN: CI run `53278543846` passed focused Storage tests, typecheck, full tests, and desktop build on Ubuntu 24.04, macOS, and Windows. The API does not retain handles or require caller-managed file-handle lifetimes.

- **Execution branch:** `feat/m1-workspace-owned-storage`, created from `main` at `91dfdd4ff658ef548bfc5df8d8494b21015dfd8d`.
- **Execution method:** GitHub branch commits with GitHub Actions CI as the executable test environment. The current assistant container has no repository checkout and cannot resolve GitHub over its network; this limitation is recorded rather than claiming local test execution.
- **Task 1 — complete:** RED observed on CI run `53262461271` (3 expected valid-record failures against the deliberately incomplete `z.never()` baseline; typecheck passed; 132 unrelated tests passed). GREEN verified on CI run `53262571092`: `npm run typecheck`, `npm test` (contracts: 9 files / 135 tests passed; Storage: 1 file / 21 tests passed; desktop: 3 files / 14 tests passed), and `npm run build` all passed. Run: https://github.com/DataAmber/Mochi/actions/runs/53262571092.
- **Task 1 implementation:** added strict Workspace registry v1 schema, registration and inferred types, exported public contracts. Directory names are checked as single segments; filesystem identity components are canonical non-negative decimal strings; duplicate directory names are rejected case-insensitively to avoid collisions on case-insensitive filesystems.
- **Task 2 — complete:** RED observed on CI run `53262796522` (10 expected failures across the Workspace root and Registry persistence tests; typecheck passed). GREEN verified on CI run `53262974039`: `npm run typecheck`, `npm test` (contracts: 9 files / 135 tests passed; Storage: 3 files / 37 tests passed; desktop: 3 files / 14 tests passed), and `npm run build` all passed. Run: https://github.com/DataAmber/Mochi/actions/runs/53262974039.
- **Task 2 implementation:** added Linux descriptor-relative Workspace root validation, symlink/type checks, an opaque handle-owning context with explicit `close()`, strict Registry reads, atomic Registry replacement, temporary-file cleanup, and in-process serialized writes. Unsupported platforms fail closed.
- **Rulings:** Task 1 — directory-name uniqueness is case-insensitive to prevent registry collisions when a Workspace is opened on a case-insensitive filesystem; cost if wrong: distinct case-only names are rejected on case-sensitive filesystems. Task 2 — expose deterministic handle release as `context.close()` rather than a separate close function; cost if wrong: callers that fail to close the context can retain file descriptors.
- **Task 3 — complete:** RED observed on CI run `53263351672` (new central-layout and registration assertions failed against the Topic-local loader and registration stub). GREEN verified on CI run `53264187261`: `npm run typecheck`, `npm test` (contracts: 9 files / 135 tests passed; Storage: 4 files / 36 tests passed; desktop: 3 files / 14 tests passed), and `npm run build` all passed. Run: https://github.com/DataAmber/Mochi/actions/runs/53264187261.
- **Task 3 implementation:** `registerTopic` validates a direct-child Topic directory, records bigint `dev`/`ino` identity, writes Topic metadata under `.mochi/topics/<topic-id>/`, and atomically registers it. `loadWorkspace` reads central Topic/Document metadata, validates Markdown references within the registered directory, sorts deterministically, and reports missing or identity-mismatched directories as unavailable. Document validation opens each intermediate directory and final Markdown file relative to the registered Topic directory handle with `O_NOFOLLOW`, verifies the opened regular file with `fstat`, and checks the opened object's canonical path remains within the Topic. Historical behavior (superseded by Task 6): an earlier implementation returned `ERR_MIGRATION_REQUIRED` for a Workspace without a central registry. Current behavior returns `ERR_WORKSPACE_NOT_INITIALIZED`; legacy Topic-local directories are not inspected or imported.
- **Additional concurrency check:** added concurrent registration coverage and introduced a serialized read-modify-write operation so two concurrent registrations cannot overwrite one another's registry entries.
- **Task 4 — complete:** RED observed on CI run `53264614273` (16 expected failures against reconciliation/watcher stubs). GREEN verified on CI run `53265210589`: `npm run typecheck`, `npm test` (contracts: 9 files / 135 tests passed; Storage: 7 files / 55 tests passed; desktop: 3 files / 14 tests passed), and `npm run build` all passed. Run: https://github.com/DataAmber/Mochi/actions/runs/53265210589.
- **Task 4 implementation:** added direct-child identity scanning, unique inode-based rename reconciliation, explicit relinking with Topic/Document validation, and startup reconciliation in `loadWorkspace`. Ambiguous, unavailable-identity, invalid-candidate, and collision cases preserve the existing registration and central data. Added non-recursive `fs.watch` monitoring with 50 ms debounce/coalescing and 100 ms re-arm retry after watcher errors; notifications trigger a fresh reconciliation scan. Watcher callback errors are surfaced in the result rather than treated as filesystem events.
- **Rulings:** use Node's built-in non-recursive `fs.watch`; 50 ms debounce and 100 ms re-arm retry; no dependency added. Cost if wrong: slow event bursts may cause extra reconciliations, and a 100 ms retry delays recovery after a watcher error. Startup reconciliation remains authoritative.
- **Task 5 — complete:** RED observed on CI run `53265661081` (the new Topic/Event/Snapshot tests failed against the unimplemented Workspace-context APIs). GREEN verified on CI run `53266274001`: `npm run typecheck`, `npm test` (contracts: 9 files / 135 tests passed; Storage: 10 files / 83 tests passed; desktop: 3 files / 14 tests passed), and `npm run build` all passed. Run: https://github.com/DataAmber/Mochi/actions/runs/53266274001. The focused Topic/Event/Snapshot test files ran within the full Storage test suite; a separate focused-only command was not run.
- **Task 5 implementation:** Event and Snapshot APIs now take `WorkspaceStorageContext + topicId`; data is stored centrally under `.mochi/topics/<topic-id>/events|snapshots`. Create-only Event publication, deterministic ordering, exact UTF-8 SHA-256, immutable Snapshot blobs, and hash verification are retained. All public operations validate Topic registration and central Topic metadata. Descriptor-relative operations verify the Workspace `.mochi` root, Topic storage directory, and child storage directory; symlinks, non-regular entries, detached directories, and replaced Workspace roots fail closed. Topic-folder removal does not break Event/Snapshot access.
- **Platform ruling:** secure descriptor-relative storage is enabled only on Linux when both `O_DIRECTORY` and `O_NOFOLLOW` are available. Pure guard tests explicitly cover Linux, macOS (`darwin`), Windows (`win32`), and missing flags; non-Linux platforms have no pathname-only fallback.
- **PR review remediation — P2 Document containment:** Added two deterministic regressions that resolve a Topic-relative path, then replace the file or an intermediate directory with a symlink to an outside target before validation. RED: CI run `53276321332` showed both new tests fail because the descriptor-bound opener was not yet implemented. GREEN: CI run `53276792770` passed the full matrix. Linux: contracts 135 passed; Storage 12 files / 88 passed / 1 skipped; desktop 14 passed; typecheck and build passed. macOS and Windows typecheck, full tests, and build passed; platform-specific Storage suite remains Linux-only by design. Implementation now opens all path components relative to the pinned Topic directory descriptor, uses `O_NOFOLLOW`, verifies the final object with `fstat`, and rejects paths whose opened object resolves outside the Topic. P3 Plan inconsistency was corrected in the same review pass: Task 3 now documents the current `ERR_WORKSPACE_NOT_INITIALIZED` behavior, with the old migration error explicitly labelled historical.
- **Task 6 — complete:** Reviewer scope decision [#8303105233](https://github.com/DataAmber/Mochi/pull/23#issuecomment-8303105233) removed legacy migration from this feature. Deleted `workspace-migration.ts` and its test suite; removed migration exports, legacy inventory and journal detection from `loadWorkspace`, migration-specific CI, and migration documentation. New Workspaces use `initializeWorkspaceStorage` directly. A regression test proves a Topic-local `.mochi` is not imported and no Workspace `.mochi` is created by `loadWorkspace`. RED: CI run `53274813202` (the expected `ERR_MIGRATION_REQUIRED` vs `ERR_WORKSPACE_NOT_INITIALIZED` mismatch). GREEN: CI run `53275109280`; focused contracts 9 files / 135 tests, focused Storage 11 files / 86 passed / 1 skipped, full contracts 135, Storage 86 / 1 skipped, desktop 14; typecheck and build passed. Ubuntu, macOS, and Windows all passed. Run: https://github.com/DataAmber/Mochi/actions/runs/53275109280.
- **Task 6 ruling:** no legacy migration or compatibility layer is maintained because the project has no external users or production data. New Workspaces are initialized directly through `initializeWorkspaceStorage`; existing Topic-local `.mochi` directories are ignored and not modified. Cost if wrong: any future requirement to preserve such development data would need a separately designed import tool.
- **Task 6 fixture/documentation verification:** The demo fixture remains Workspace-owned; tests verify all five Markdown Git blob hashes (allowing Git's LF/CRLF checkout conversion), all three Topic IDs, and all five Document IDs. The relinking test uses a temporary copy and does not mutate the checked-in fixture. README documents Workspace-context Event/Snapshot APIs, direct Workspace initialization, first-run relinking, Linux-only secure persistence, and manual Git ignore behavior. The final diff contains no Git ignore/attributes/configuration changes. Independent PR review remains pending.
