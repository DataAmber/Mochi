# M1 Architecture — Workspace-Owned Storage

**Status:** In Review

**Implementation PR:** [#23](https://github.com/DataAmber/Mochi/pull/23)

## Intent

Move Mochi-managed Topic metadata, Document metadata, Events, and Snapshots from each Topic directory into one Workspace-owned `.mochi` directory.

A Workspace is the explicit filesystem boundary selected by the user. Topic directories remain ordinary user-content directories directly beneath that Workspace. Mochi-managed state is centralized so Topic folders do not need application-owned identity/metadata files and can be renamed without moving their persisted history.

The design also resolves the mismatch between the current Topic-local Storage layout and the required Workspace ownership model before Event/Snapshot persistence is accepted.

## Goals

- Make `<workspace>/.mochi` the sole root for all Mochi-managed persisted data belonging to that Workspace.
- Keep Topic directories as direct children of the Workspace; do not require a `.mochi` marker or other Mochi-owned file inside a Topic directory.
- Preserve stable Topic IDs when a Topic directory is renamed.
- Detect renames while Mochi is running and reconcile changes made while Mochi is closed.
- Keep all Topic metadata, Document metadata, Events, and Snapshot blobs under the Workspace-owned storage root.
- Reject unsafe paths, symlink substitutions, malformed records, duplicate identities, and ambiguous recovery; never silently lose or overwrite data.
- Keep Markdown content in its existing user-owned files. Storage metadata may refer to those files but must not copy, rewrite, normalize, or move their contents.
- Reuse the existing strict version 1 Topic, Document, Event, and Snapshot contracts wherever their semantics remain valid.
- Initialize the Workspace-owned storage layout directly for new Workspaces; do not migrate or maintain compatibility with the development-only Topic-local layout.

## Non-goals

- Supporting Topic directories nested below the Workspace root.
- Migrating or maintaining backward compatibility with the former development-only Topic-local `.mochi` layout; old development data may be discarded.
- Supporting moving a Topic into another directory within the Workspace.
- Automatically moving a Topic or its persisted data to another Workspace.
- Treating arbitrary directory names as Topic identity.
- Recursive Topic discovery.
- Synchronizing Workspace storage across machines or Git clones as a built-in feature.
- Event replay, reducers, Workflow Runtime, UI redesign, CLI, or generic filesystem APIs exposed to the Renderer.
- Defending against a user or external process deliberately moving the Workspace-owned `.mochi` directory out of the configured Workspace. The configured Workspace is the management boundary. Mochi must still validate the storage location when opening it and fail closed if it is missing, replaced, symlinked, or resolves outside that Workspace.

## Approaches considered

### A. Workspace-owned central storage and registry — selected

Store all Mochi-managed records beneath `<workspace>/.mochi`. A Workspace registry maps stable Topic IDs to direct-child relative directory names. Topic folders contain only user content.

Advantages:
- No application-owned marker is added to Topic folders or accidentally committed alongside Topic documents.
- One predictable location contains all Mochi-managed data.
- A single Workspace-level registry is the authority for Topic-to-directory association.
- Topic rename changes one registry entry; Events and Snapshots remain at stable ID-based paths.

Trade-offs:
- The registry must be reconciled with filesystem changes.
- A missing or ambiguous Topic directory requires explicit recovery rather than guessing.
- A central registry is an index and must be updated atomically with any related metadata transition.

### B. Topic-local `.mochi` directories — existing design, rejected for this architecture

Each Topic owns its metadata, Events, and Snapshots.

Advantages:
- Topic identity and metadata travel with the Topic directory.
- No Workspace registry is needed.

Trade-offs:
- Every Topic contains Mochi-owned files that may be included in Git with ordinary project content.
- Mochi-managed data is scattered across Topic directories.
- This does not meet the selected Workspace-owned storage requirement.

### C. Workspace database — rejected for this increment

Store all state in a database under the Workspace.

Advantages:
- Transactions and indexing can be handled by a database.
- A single file contains all application state.

Trade-offs:
- Adds a database dependency and operational complexity.
- Is unnecessary for the existing JSON-record and immutable-blob contracts.
- Makes inspection, recovery, and incremental migration more complex.

## Persisted layout

The proposed layout is:

```text
<workspace>/
  .mochi/
    workspace.json
    topics/
      <topic-id>/
        topic.json
        documents/
          <document-id>.json
        events/
          <event-id>.json
        snapshots/
          <lowercase-sha256>
  <topic-directory-A>/
    <Markdown files and user content>
  <topic-directory-B>/
    <Markdown files and user content>
```

Rules:

- `.mochi` is a direct child of the configured canonical Workspace root.
- `.mochi` and every managed descendant must be real directories/files, not symbolic links.
- `topics/<topic-id>` is keyed by the stable Topic ULID. It is not keyed by the mutable directory name.
- `topic.json` remains the authoritative versioned Topic record and is validated with `TopicSchema`.
- Document metadata remains one strict JSON record per Document ID under `documents/`; each Document's Markdown path remains relative to its associated Topic directory.
- Events remain append-only JSON records under `events/`.
- Snapshot blobs remain immutable, content-addressed UTF-8 bytes under `snapshots/`.
- The new implementation never writes a Mochi metadata directory or identity marker into a Topic directory.
- Legacy Topic-local `.mochi` directories are not inspected, imported, or modified. They are outside the active Workspace-owned storage model.
- A Workspace may contain ordinary direct-child directories that are not Topics. The registry, not directory scanning alone, defines which direct-child directories are Topics.

## Workspace registry

`workspace.json` is the authoritative association between Topic identity and its current direct-child directory.

The exact serialized schema is to be defined in implementation using a strict versioned contract. At minimum, it contains:

- `schemaVersion`.
- A stable Workspace identifier, if needed to distinguish a copied Workspace from the original.
- A collection of Topic registrations, each containing:
  - stable `topicId`;
  - `directoryName`, a single direct-child directory name (never an absolute or multi-segment path);
  - last-known filesystem identity information when the platform provides a meaningful value, to support rename recovery without a marker file.

The registry must reject duplicate Topic IDs, duplicate directory names, path separators, dot segments, absolute paths, and unknown fields. All paths are resolved relative to the canonical Workspace root and verified to remain direct children.

Topic metadata is stored once at `.mochi/topics/<topic-id>/topic.json`. The registry does not duplicate the Topic record's mutable fields such as name or timestamps.

A registry update must use atomic, create-safe/replacement-safe persistence appropriate for mutable registry state. It must not expose a partially written JSON document after a crash. Event and Snapshot create-only semantics remain unchanged.

## Topic discovery and association

- Only immediate child directories of the Workspace can be Topics.
- A registered Topic is available only when its registered directory exists as a real directory directly beneath the Workspace and its referenced Documents validate against files contained in that directory.
- Unregistered ordinary directories are ignored by Topic loading. They are not automatically adopted as Topics.
- A registry entry whose directory is missing is not deleted. Its Topic data remains in central storage and the Topic is reported unavailable pending reconciliation or user action.
- A directory that is already registered to another Topic cannot be silently claimed.
- Topic ID remains stable across a directory rename. Directory name is mutable.

## Rename monitoring

While a Workspace is open, Mochi watches the Workspace root for direct-child directory changes.

- Use filesystem notifications only as change signals; do not assume one event corresponds to one complete rename operation.
- Debounce/coalesce notifications and reconcile the current direct-child directory set against the registry.
- Rebuild or re-arm the watcher when the Workspace root watch becomes invalid or reports an error.
- When a registered directory disappears and a new direct-child directory appears, identify the candidate using stable filesystem identity captured for the registered directory where the platform supports it, together with validation of the Topic's known Document paths.
- If exactly one candidate can be proven to be the same directory, update only the registry directory name; retain the Topic ID and central Topic data.
- If identity cannot be established uniquely, keep the old registration unavailable and surface an explicit relink/recovery requirement. Do not infer identity from the folder name alone, and do not create a new Topic automatically.
- A rename must not rewrite Topic metadata, Document IDs, Event IDs, Snapshot hashes, or Markdown content.

Filesystem watcher behavior differs by operating system. The implementation must not depend on a particular event name or ordering. Startup reconciliation is the correctness mechanism; live watching is a latency optimization.

## Startup reconciliation

On every Workspace open:

1. Canonicalize and validate the configured Workspace root.
2. Validate that `.mochi` exists in the expected location if the Workspace has already been initialized; reject symlinks and any path resolving outside the Workspace.
3. Read and strictly validate `workspace.json`.
4. Enumerate immediate child directories without following symlink entries.
5. Validate every registered Topic directory and its Documents.
6. Reconcile missing registrations against direct-child directory changes using stored filesystem identity and known Document paths.
7. Apply a registry path update only for a unique, validated match.
8. Preserve unavailable and ambiguous registrations and report actionable recovery information.

The loader must not create replacement Topic identities or delete central data merely because a registered directory is absent.

## Supported directory operations

- Renaming a Topic directory while Mochi is running: supported; watcher triggers reconciliation.
- Renaming a Topic directory while Mochi is closed: supported; startup reconciliation attempts recovery.
- Moving a Topic into a nested directory under the Workspace: unsupported; nested directories are not Topics.
- Moving a Topic outside the Workspace: unsupported; the Topic becomes unavailable and its central data is retained.
- Moving a Topic into another Workspace: unsupported as an automatic operation. No automatic cross-Workspace migration or duplicate identity resolution is performed.
- Renaming or moving ordinary non-Topic directories: ignored.

## Filesystem boundaries and security

- The configured canonical Workspace root is the ownership boundary for all Mochi Storage operations.
- Every managed path is derived from the validated Workspace root and constrained beneath its `.mochi` directory.
- The storage root is validated at Workspace open and before operations that reacquire it. If it is absent, symlinked, replaced, or resolves outside the Workspace, Storage operations fail closed; Mochi must not silently create a replacement elsewhere.
- Topic directory paths must be single direct-child names from the validated registry. Symlinked Topic entries are rejected.
- Document paths continue to use the existing Topic-relative path contract. Validate them by opening each intermediate directory and the final regular file relative to the already validated Topic directory handle, with `O_NOFOLLOW` on every component; verify the final opened object with `fstat`. Do not use a `realpath`-then-pathname-`stat` sequence as the containment guarantee.
- Storage files and directories reject symlinks and non-regular entries.
- Event and Snapshot reads/writes must remain under Workspace `.mochi`, regardless of Topic directory rename or removal.
- The previous requirement that Event/Snapshot storage remain physically inside the Topic directory is superseded by this design. The new containment requirement is Workspace-owned storage containment.
- Do not use `realpath`-then-pathname-write as the sole defense against symlink/TOCTOU races. Use the strongest supported handle-bound operations already established by Storage, and fail closed where the platform cannot provide the required guarantee.
- This design intentionally does not claim protection against deliberate movement of the Workspace-owned `.mochi` directory outside the configured Workspace by the user or another process. That scenario is outside the agreed threat model.

## Git behavior

- Mochi does not automatically rewrite an existing `.gitignore`, create a Git exclude rule, or alter Git configuration.
- The central `.mochi/` directory is one predictable path that users can exclude from version control if they want Workspace-local state to remain local.
- The application may explain this choice and show the suggested ignore entry `.mochi/`; it must not apply it without an explicit user action.
- Whether Workspace metadata should be committed and shared across clones is not a built-in synchronization guarantee. A clone without its own initialized `.mochi` is a separate Workspace until explicitly initialized or migrated.
- This avoids silently modifying user repository policy. A later Git integration feature may add an explicit, opt-in setup flow.

## Legacy storage compatibility

This project is still in development and has no external users or production data to preserve. Backward compatibility with the former Topic-local `.mochi` layout is explicitly out of scope.

- Do not inventory, read, import, copy, move, preserve, or clean up legacy Topic-local metadata, Events, or Snapshots.
- Do not expose a migration API, migration journal, migration recovery flow, or migration-specific error state.
- Initialize new Workspaces directly with `initializeWorkspaceStorage(workspacePath)`, which creates the Workspace-owned `.mochi` root, `topics/` directory, and empty registry.
- Initialization must continue to refuse replacing an existing Workspace `.mochi` directory. Existing data must not be overwritten as a side effect of initialization.
- Existing Topic-local `.mochi` directories are ignored by Workspace loading and are not imported or modified. Development data in that layout may be discarded by the developer.

## Public API and architecture impact

- Replace APIs that accept only `topicDirectoryPath` for persisted Topic/Event/Snapshot operations with a validated Workspace storage context plus stable Topic ID (or an equivalent opaque validated Topic reference).
- Workspace loading returns Topic directory paths from the registry and validated Topic/Document records from central metadata; Document entries expose metadata only, never a pathname presented as a durable validation guarantee.
- Markdown content is read through `readDocumentContent(context, topicId, documentId)`. Storage reopens the Topic-relative file through the registered Topic directory handle and reads from that opened file handle; callers never reopen a returned pathname.
- Keep filesystem discovery, registry handling, watching, reconciliation, and persistence inside `@mochi/storage`.
- Keep `@mochi/storage` independent of Electron and Renderer.
- Reuse existing contracts; add only the new strict Workspace registry contract.
- Do not add a database or third-party filesystem watcher dependency without a separate justification. Prefer Node built-ins and existing project conventions.
- Platform support and handle-bound security guarantees must be explicit. Unsupported platforms fail closed rather than silently falling back to weaker pathname operations.

## Compatibility and supersession

This design replaces the Topic-local persistence layout assumption in the completed historical Workspace Discovery Spec:

- `docs/superpowers/specs/2027-01-01-m1-workspace-discovery-loading.md`

That Spec remains a historical `Done` record under the Feature Lifecycle rules; it is not reopened or rewritten. Its discovery and validation behavior remains relevant, while its former Topic-local storage layout is superseded by this design.

The Event and Snapshot record contracts remain defined by `docs/superpowers/specs/2027-01-01-m1-event-snapshot-contracts.md`; those schemas and semantics are reused, not superseded. PR #20 contains the separate Topic-local persistence implementation and API design. It must not be merged as-is because its Topic-path API and Topic-directory containment boundary conflict with this Workspace-owned architecture. Re-evaluate its implementation and security findings against the new Workspace boundary before acceptance.

## Acceptance criteria

- [x] A Workspace has exactly one Mochi-managed storage root at `<workspace>/.mochi`; legacy Topic-local storage is not imported or maintained.
- [x] New Topic operations never write Mochi-owned metadata directories or identity markers into Topic folders.
- [x] Workspace registry strictly maps stable Topic IDs to direct-child directory names.
- [x] Workspace loading discovers only registered direct-child Topic directories.
- [x] Ordinary unregistered directories and nested directories are not discovered as Topics.
- [x] Topic directory rename while the app is running preserves Topic identity and central data when a unique identity match is available.
- [x] Topic directory rename while the app is closed is reconciled on next open when a unique identity match is available.
- [x] Ambiguous or unprovable rename recovery leaves data untouched and requires explicit user action.
- [x] Moving a Topic outside the Workspace marks it unavailable without deleting central data.
- [x] Nested Topic moves are unsupported and are not recursively discovered.
- [x] All Topic metadata, Document metadata, Events, and Snapshots remain beneath Workspace `.mochi`.
- [x] Document Markdown paths remain relative to and contained within the associated Topic directory.
- [x] Workspace loading does not expose a validated Markdown pathname; Markdown content is read through Storage using a safely reopened file handle, with a regression proving a post-load symlink substitution cannot read outside content.
- [x] Workspace storage root, registry, managed directories, and files reject unsafe symlinks and malformed entries.
- [x] Event/Snapshot APIs use Workspace storage context and stable Topic ID rather than deriving persistence paths from Topic directory paths.
- [x] Registry updates are atomic and do not silently overwrite conflicting data.
- [x] New Workspace initialization creates the central storage layout directly and refuses to replace an existing `.mochi` directory; legacy Topic-local data is not imported.
- [x] Git configuration is never modified without explicit user action.
- [x] Storage tests, typecheck, full test suite, desktop build, and supported-platform security tests pass before implementation is considered complete.

## Resolved implementation decisions

- Workspace Registry v1 uses `schemaVersion: 1` and a `topics` array. Each registration contains a stable Topic ULID, one direct-child `directoryName`, and `filesystemIdentity: { dev, ino } | null`. A separate Workspace ID is not required.
- Device and inode values are stored as canonical decimal strings from bigint filesystem stats. They are identity hints that must be revalidated; a missing or ambiguous identity requires explicit relinking and is never inferred from a directory name.
- The watcher uses Node's non-recursive `fs.watch`, coalesces notifications with a 50 ms debounce, and retries watcher re-arming after 100 ms. Notifications trigger a fresh direct-child scan; startup reconciliation remains authoritative.
- `initializeWorkspaceStorage(workspacePath)` directly creates `.mochi/`, `.mochi/topics/`, and an empty version-1 Workspace registry. It refuses to initialize when `.mochi/` already exists; callers must explicitly open existing storage instead.
- Workspace loading returns available Topics plus explicit `unavailableTopics`; missing or ambiguous registrations are retained and require user action.
- Secure descriptor-relative persistence is currently supported only on Linux where `O_DIRECTORY`, `O_NOFOLLOW`, and `/proc/self/fd` are available. macOS and Windows fail closed rather than use pathname-only fallback.
- Registry replacement is atomic and serialized within one process. Cross-process concurrent registry mutation is not claimed as supported.
- Mochi does not modify `.gitignore` or other Git configuration. Users may add `.mochi/` to their ignore rules manually.
