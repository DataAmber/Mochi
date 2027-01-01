# M1 Feature — Event Persistence and Snapshot Storage

**Status:** In Review

## Intent

Persist Topic-scoped domain Events as append-only records and preserve exact Markdown review baselines as content-addressed Snapshot blobs. This completes the M1 storage capability built on the already completed Event and Snapshot contracts and Workspace loader.

## Approaches

### Event persistence

- **One JSON file per Event (chosen):** matches the project data layout, permits create-only writes without rewriting a shared log, and isolates concurrent appends.
- **Single JSONL stream:** fewer files, but concurrent appends, torn final lines, and recovery require additional coordination.
- **Embedded event array in Topic metadata:** rejected because every append rewrites shared mutable state and risks lost updates.

### Snapshot storage

- **Content-addressed immutable blobs (chosen):** matches the existing .mochi/snapshots/<content-hash> layout, deduplicates identical Markdown bytes, and keeps content separate from metadata.
- **Versioned copies per review:** simpler history browsing but duplicates identical content and conflicts with the established content-addressed direction.
- **Store content inside Snapshot JSON:** rejected because Snapshot is already defined as a descriptor and content belongs in a separate blob.

## Goals

- Append one validated Event as .mochi/events/<event-id>.json, without overwriting an existing Event.
- Load all Events for one Topic, validate every persisted record, and return a deterministic order.
- Store exact UTF-8 Markdown content at .mochi/snapshots/<sha256>.
- Return the lowercase SHA-256 digest when storing content.
- Read a Snapshot blob only after validating its requested hash and verifying the bytes match that hash.
- Make writes atomic and create-only; concurrent writes of different Event IDs must not overwrite one another.
- Reject corrupt, malformed, conflicting, symlinked, or out-of-bound storage entries with actionable path context.
- Reuse the completed Event, Snapshot, and Topic contracts; add no dependencies.

## Non-goals

- Event replay, reducers, current-state derivation, or domain command handling.
- Snapshot descriptor creation or review.completed event generation.
- Markdown parsing, normalization, newline conversion, or text editing.
- Cross-process transactions spanning multiple Events and Snapshots.
- Garbage collection, retention, migrations, UI, IPC, CLI, or Workflow Runtime.
- Generic filesystem APIs exposed to the Renderer.

## Storage layout

    <topic>/.mochi/topic.json
    <topic>/.mochi/events/<event-ulid>.json
    <topic>/.mochi/snapshots/<lowercase-sha256>

The Topic metadata directory and its storage subdirectories must be real directories, not symbolic links. Storage paths must remain inside the canonical Topic directory. Existing .mochi/topic.json is the authoritative Topic identity.

## Public API

Expose the following operations from @mochi/storage:

    appendEvent(topicDirectoryPath: string, event: Event): Promise<void>
    loadEvents(topicDirectoryPath: string): Promise<Event[]>
    storeSnapshot(topicDirectoryPath: string, content: string): Promise<string>
    readSnapshot(topicDirectoryPath: string, contentHash: string): Promise<Buffer>

- appendEvent validates runtime input with EventSchema, verifies event.topicId matches .mochi/topic.json, and creates exactly one event file.
- loadEvents returns [] when the events directory does not yet exist. It reads only .json entries, but every such entry must be a regular non-symlink file containing a valid Event. The filename stem must equal event.id; Event.topicId must match Topic metadata. Any invalid record rejects the whole load. Non-JSON entries, including abandoned temporary files, are ignored.
- Event order is occurredAt ascending, then id ascending lexically. This is deterministic ordering, not a causal-order guarantee.
- storeSnapshot encodes the supplied string as UTF-8 without normalization, computes SHA-256 over those exact bytes, and returns the lowercase 64-character hash.
- If a Snapshot blob already exists, storeSnapshot verifies it is a regular file and byte-identical; identical content is idempotent, while a mismatch is a corruption error. It never replaces existing content.
- readSnapshot accepts only lowercase 64-character hexadecimal hashes, reads the corresponding regular non-symlink file, recomputes SHA-256, and rejects content whose digest differs from the requested hash.

## Atomicity and concurrency

- Create parent storage directories only after validating the Topic root and existing .mochi directory. Do not follow symbolic links.
- Write to a uniquely named temporary file in the same target directory, flush and close it, then publish it with an atomic create-only filesystem operation that fails if the destination already exists. Remove the temporary file in a finally path.
- Never use an overwrite-capable rename for an Event or Snapshot destination.
- A duplicate Event ID is a conflict and must fail; it must not replace the first record, even if payloads happen to match.
- Concurrent writes with distinct Event IDs are independent. Identical Snapshot content converges on one immutable blob; a competing writer verifies the winner's bytes.
- A process crash may leave an unreferenced temporary file. Readers ignore non-.json Event temp files. Automatic temp cleanup is out of scope.
- Atomic publication is guaranteed on the same filesystem. This Feature does not claim multi-file transactions or causal ordering across processes.

## Error behavior and security

- Introduce a storage-specific error carrying the affected path and original cause where available.
- Missing .mochi/events means an empty Event stream; missing .mochi/snapshots/<hash> is a read error.
- Missing or invalid .mochi/topic.json, mismatched Topic identity, malformed JSON, invalid Event data, filename/ID mismatch, symlinked storage directories/files, non-regular files, permission failures, and hash mismatches are explicit errors.
- Reject a symlink at .mochi, events, or snapshots; reject any canonical path outside the Topic root.
- Do not silently skip malformed .json Event records or return a partial Event stream.
- Do not read, normalize, or rewrite the Topic's Markdown source file as part of this API.

## Compatibility

- Reuse EventSchema, SnapshotSchema, and TopicSchema from @mochi/contracts.
- Persist Event JSON using the existing version 1 contract; do not alter contract schemas or file formats.
- Snapshot blobs are raw UTF-8 bytes, not JSON.
- Add no runtime dependencies; use Node.js filesystem and node:crypto.

## Acceptance criteria

- [x] Public Event and Snapshot storage APIs are exported from @mochi/storage with the exact signatures above.
- [x] A valid Event is persisted as one JSON file under the correct Topic and can be loaded again.
- [x] Invalid Events and Events belonging to another Topic are rejected before publication.
- [x] Duplicate Event IDs never overwrite an existing Event.
- [x] Event loading is deterministic by occurredAt, then Event ID.
- [x] A missing Event directory returns an empty list; malformed, invalid, mismatched, or symlinked JSON records reject the entire load.
- [x] Snapshot storage hashes exact UTF-8 bytes and returns a lowercase SHA-256 hash.
- [x] Identical Snapshot content is idempotent; existing different/corrupt content is never overwritten.
- [x] Snapshot reads validate hash syntax and verify content integrity.
- [x] Writes use same-directory temporary files and atomic create-only publication; temp files are cleaned on normal completion/failure.
- [x] Topic metadata and storage paths are checked for symlinks and canonical containment.
- [x] Metadata reads and storage operations are bound to validated directory/file handles on supported platforms.
- [x] Unsupported platforms fail closed rather than use pathname-only fallback.
- [x] Tests cover successful round trips, ordering, corruption, conflicts, path escapes, and concurrent create attempts.
- [x] Focused storage tests, repository typecheck, full tests, and desktop build pass.
- [x] No Event replay, Markdown transformation, garbage collection, IPC, UI, CLI, or Workflow Runtime is introduced.

## Post-Review Security Hardening

- Storage reads open and retain the parent directory handle, open the child with `O_NOFOLLOW`, compare device/inode identity, and read from that same file handle.
- Topic metadata is now read through an opened `.mochi` directory handle and a no-follow `topic.json` file handle. Validation and content reading therefore apply to the same filesystem object.
- Event/Snapshot storage directories are opened relative to the validated metadata-directory handle. Their handles remain open for enumeration, reads, temporary-file creation, hard-link publication, and temporary-file cleanup.
- Atomic publication uses descriptor-anchored temporary and destination paths on the same directory object. The destination remains create-only; no overwrite-capable rename is used.
- A regression test replaces the storage directory pathname with a symlink after the directory handle is acquired and verifies publication remains in the originally validated directory, not the symlink target.
- A concurrent metadata replacement/symlink test verifies that the external Topic metadata target is never accepted.
- **Platform policy:** secure Storage operations are currently supported only on Linux, where this implementation uses `/proc/self/fd` descriptor paths together with `O_DIRECTORY` and `O_NOFOLLOW`. Node's `/dev/fd` path on macOS cannot be traversed as a directory for child operations, and Node does not expose a safe descriptor-relative child API on Windows. macOS, Windows, and any platform lacking the required Linux primitives fail closed with `ERR_UNSUPPORTED_PLATFORM`; there is no pathname-only fallback. This is an intentional security-over-availability decision.
- Final updated-head verification passed: GitHub Actions PR run 53199989381 on commit `0a321a3d47682f1b40a142c95f2a971467e5d497`. Ubuntu 24.04 passed `npm ci`, typecheck, the full test suite, and desktop build. macOS 15 and Windows Server 2022 passed typecheck, the focused fail-closed Storage and desktop window-security tests, and desktop build.

## Post-Review Verification

- Updated implementation PR head: `c58da58d97efe24bb73506f3e58ecbe016d57637`.
- GitHub Actions: https://github.com/DataAmber/Mochi/actions/runs/53196612188 — `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` all passed.

## Verification Record

- Pull request: https://github.com/DataAmber/Mochi/pull/20
- GitHub Actions verification: https://github.com/DataAmber/Mochi/actions/runs/53194613141 (PR workflow passed on final reviewed head c4ef2b1100f04769bf0d09ce75636ac260d15655; typecheck, tests, and desktop build all succeeded).
- A documented self-review was completed; no unresolved Critical or Important findings remain.
- Assertion-level TDD RED runs were not observed for every task because intermediate Actions runs were cancelled by newer commits. This limitation is recorded in the Implementation Plan and PR.


## Latest Security Remediation Verification

- Final PR head: `0a321a3d47682f1b40a142c95f2a971467e5d497`.
- PR workflow: https://github.com/DataAmber/Mochi/actions/runs/53199989381 — all three platform jobs passed.
- Ubuntu 24.04: dependency installation, typecheck, full test suite (including Storage regression tests), and desktop build passed.
- macOS 15 and Windows Server 2022: dependency installation, typecheck, fail-closed Storage test, desktop window-security test, and desktop build passed. Full repository tests are not run on these platforms; Storage functional tests are intentionally skipped because Storage is unsupported there.
- No local test command was run; verification evidence is from GitHub Actions.
