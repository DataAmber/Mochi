# Event Persistence and Snapshot Storage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (- [ ]) syntax for tracking.

**Goal:** Implement safe, append-only Topic Event persistence and immutable content-addressed Markdown Snapshot storage in @mochi/storage.

**Architecture:** Keep Event and Snapshot storage in focused modules. Share Topic-root and metadata-directory validation plus atomic create-only file publication. Validate persisted Events against the existing contracts and derive deterministic order at read time.

**Tech Stack:** TypeScript strict, Node.js node:fs/promises, node:crypto, Zod 4, Vitest 5, npm workspaces.

**Spec:** docs/superpowers/specs/2027-01-01-m1-event-snapshot-persistence.md

## Global Constraints

- Add no runtime dependencies; use Node built-ins and existing @mochi/contracts.
- Persist Events as .mochi/events/<event-id>.json and Snapshot bytes as .mochi/snapshots/<sha256>.
- Reuse EventSchema and TopicSchema; do not change contract schemas.
- Do not overwrite Event or Snapshot destinations.
- Hash exact UTF-8 bytes without normalization.
- Reject symlinked metadata/storage directories and files; preserve canonical Topic containment.
- Do not add replay, UI, IPC, CLI, or Workflow Runtime behavior.

## Review Focus

- Concurrent Event appends using distinct IDs must both persist without lost updates.
- Concurrent appends using the same ID must produce one winner and one explicit conflict, never overwrite.
- Concurrent Snapshot writes of identical bytes must converge to one verified immutable blob.
- A pre-existing Snapshot path containing incorrect bytes must be reported as corruption and left untouched.
- A symlink inserted at a storage directory or file path must not be followed outside the Topic root.

---

### Task 1: Shared Topic storage safety and atomic publication

**Files:**
- Create: packages/storage/src/topic-storage.ts
- Create: packages/storage/src/topic-storage.test.ts

**Interfaces:**
- Produces internal helpers for canonical Topic root validation, safe .mochi/child directory access, path-aware StorageError, and atomic create-only byte publication.
- Atomic publication writes a unique same-directory temporary file, syncs and closes it, then uses a same-filesystem create-only primitive (hard link) to publish without replacement. Existing destination is surfaced to the caller; temporary files are removed in a finally path.

- [x] Test safe Topic metadata access and reject missing/invalid Topic metadata, non-directory roots, and symlinked .mochi directories.
- [x] Test atomic create-only publication: new file succeeds, existing file is not overwritten, and temporary files are removed after normal completion/failure.
- [x] Tests were committed before implementation. The pre-implementation CI run failed typecheck because the helper module was not yet present; an assertion-level RED run was not captured.
- [x] Implement the shared helper and path-aware error type.
- [x] Run focused tests (GitHub Actions).

### Task 2: Append-only Event persistence

**Files:**
- Create: packages/storage/src/event-store.ts
- Create: packages/storage/src/event-store.test.ts
- Modify: packages/storage/src/index.ts

**Interfaces:**
- Consumes shared helpers from Task 1 and EventSchema, type Event, TopicSchema.
- Produces appendEvent(topicDirectoryPath: string, event: Event): Promise<void> and loadEvents(topicDirectoryPath: string): Promise<Event[]>.

- [x] Test a valid Event round trip and exact <event-id>.json path.
- [x] Test runtime schema rejection, Topic ID mismatch, duplicate ID no-overwrite, malformed JSON, invalid Event, filename/ID mismatch, and missing events directory.
- [x] Test deterministic order by occurredAt then ID.
- [x] Test symlinked events directory and Event file rejection; test all-or-nothing loading.
- [x] Test concurrent appends with distinct IDs and duplicate IDs.
- [x] Tests were committed before implementation; intermediate CI runs were cancelled by newer commits, so an assertion-level RED run was not captured.
- [x] Implement append and load operations using atomic create-only publication.
- [x] Export the public APIs and error type.
- [x] Run focused tests (GitHub Actions).

### Task 3: Content-addressed Snapshot storage

**Files:**
- Create: packages/storage/src/snapshot-store.ts
- Create: packages/storage/src/snapshot-store.test.ts
- Modify: packages/storage/src/index.ts

**Interfaces:**
- Consumes shared helpers from Task 1 and Node createHash.
- Produces storeSnapshot(topicDirectoryPath: string, content: string): Promise<string> and readSnapshot(topicDirectoryPath: string, contentHash: string): Promise<Buffer>.

- [x] Test exact UTF-8 SHA-256 hash and byte-for-byte round trip, including Unicode and line endings.
- [x] Test identical content idempotency and different-content hash separation.
- [x] Test invalid hash syntax, missing blob, corrupt blob, and symlinked file/directory rejection.
- [x] Test concurrent writes of identical content and verify the winning blob.
- [x] Tests were committed before implementation; intermediate CI runs were cancelled by newer commits, so an assertion-level RED run was not captured.
- [x] Implement immutable content-addressed storage and integrity-checked reads.
- [x] Export the public APIs.
- [x] Run focused tests (GitHub Actions).

### Task 4: Full verification and review

**Files:**
- Modify: docs/superpowers/specs/2027-01-01-m1-event-snapshot-persistence.md
- Modify: this plan's Verification Record.

- [x] Run npm run typecheck.
- [x] Run npm test.
- [x] Run npm run build.
- [x] Review the complete diff against all Spec acceptance criteria, non-goals, and Review Focus.
- [x] Resolve all Critical and Important review findings with tests; self-review found and fixed temporary-file cleanup ownership handling.
- [x] Record CI run, review result, and criterion-level evidence.
- [x] Update Spec Status after PR submission.

## Plan self-review

- Spec coverage: Task 1 owns path safety and atomic publication; Task 2 owns Event semantics; Task 3 owns Snapshot content addressing; Task 4 owns full verification and lifecycle evidence.
- Interface consistency: both persistence modules consume the same Task 1 helpers; public signatures match the Spec.
- Review Focus: each listed concurrent, corruption, and symlink scenario has an explicit test in the owning task.
- No task modifies the already completed Event/Snapshot contracts or introduces replay/runtime behavior.

### Post-review finding: storage read TOCTOU

- [x] Open the parent storage directory and retain its handle during the read.
- [x] Open the child file with no-follow semantics where supported; compare the opened handle's device/inode and file type against the inspected entry.
- [x] Read from the opened file handle, not by resolving the pathname a second time.
- [x] Revalidate the parent directory identity and canonical path around the child open; verify the canonical file path resolves to the same device/inode as the opened handle.
- [x] Add a concurrent replacement/symlink regression test.
- [x] Run focused storage tests, repository typecheck, full tests, and desktop build on the updated PR head via GitHub Actions.
- [x] Review the revised diff against the P2 finding; the read now uses a no-follow file handle and reads from that handle, with parent directory descriptor anchoring on Linux/macOS and parent identity plus canonical file identity revalidation on other platforms.
- [x] Record updated-head CI run 53196346398: dependency installation, typecheck, tests, and desktop build all passed.

## Post-review verification record

- Updated implementation PR head: `c58da58d97efe24bb73506f3e58ecbe016d57637`.
- GitHub Actions: https://github.com/DataAmber/Mochi/actions/runs/53196612188 — all four verification stages passed.
- The first hardening run failed typecheck because the existing metadata `readFile` import was inadvertently removed; it was restored before the successful run.
- Local command execution remains unavailable; verification is based on GitHub Actions.

## Final review

- Review type: documented self-review; no subagent dispatch capability was available.
- Strengths: strict reuse of existing contracts, create-only atomic publication, byte-exact SHA-256 storage, deterministic Event ordering, and all-or-nothing validation.
- Review finding fixed: cleanup previously attempted to unlink a temporary path even if exclusive creation had failed; cleanup now occurs only for a temporary file created by this invocation.
- No unresolved Critical or Important findings. No Minor findings were deferred.
- TDD limitation: test files were committed before their implementation files, but assertion-level RED runs were not observed for every task because intermediate GitHub Actions runs were cancelled by newer commits. This is not claimed as fully verified.

## Verification Record

- Final implementation CI: https://github.com/DataAmber/Mochi/actions/runs/53194483956
- Final PR-head CI: https://github.com/DataAmber/Mochi/actions/runs/53194613141 (success on c4ef2b1100f04769bf0d09ce75636ac260d15655)
- Commit: 9a375b16a0fc124a37b86a57ae61c5ee936c403e
- Result: `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` all completed successfully.
- Local command execution was unavailable because this environment could not resolve github.com; verification was performed by the repository's GitHub Actions workflow.
- Tests use real temporary filesystem directories; no filesystem behavior is mocked.
- Final diff was reviewed against the Feature Spec, Plan, and existing Storage conventions.

## Additional post-review security findings

- [x] Bind `.mochi/topic.json` validation and reading to the same opened metadata-directory/file handles; use no-follow open and compare file type/device/inode before reading.
- [x] Open the Events/Snapshots directories relative to the validated metadata-directory handle and retain both handles for the full operation.
- [x] Bind temporary-file creation, hard-link publication, and cleanup to the retained storage-directory descriptor. Preserve create-only publication.
- [x] Add a metadata replacement/symlink regression test.
- [x] Add a storage-directory rename/replacement regression test proving writes remain attached to the validated directory object.
- [x] Fail closed with `ERR_UNSUPPORTED_PLATFORM` when descriptor-relative filesystem access is unavailable (Windows included); no pathname-only fallback.
- [x] Verify typecheck, focused storage tests, full tests, and desktop build on the final updated PR head.
- [x] Perform an author self-review of the final diff; fresh reviewer re-review remains requested.

## Security remediation verification record

- Implementation commits are on PR #20 branch `feat/m1-event-snapshot-persistence`.
- Earlier CI run 53198435876 failed typecheck because the then-current test file still called the updated handle-based helper API with string paths. The test file was subsequently rewritten to use the retained directory handle.
- Final PR-head CI run 53199989381 passed all three platform jobs on commit `0a321a3d47682f1b40a142c95f2a971467e5d497`. Ubuntu passed the full test suite; macOS and Windows passed focused fail-closed Storage and desktop security tests. All three passed typecheck and desktop build.


### Cross-platform verification adjustment

- Added CI runners for Ubuntu 24.04, macOS 15, and Windows Server 2022.
- Linux executes the full test suite, including descriptor-relative Storage race tests.
- macOS and Windows execute focused fail-closed Storage tests plus the desktop window-security tests. Storage's functional suites are skipped on these platforms because Storage intentionally returns `ERR_UNSUPPORTED_PLATFORM`.
- Typecheck and desktop build run on all three platforms.
- The Windows matrix attempt exposed existing workspace-test path canonicalization assumptions unrelated to this Feature. The desktop window-security tests also had POSIX-only path expectations; those were corrected to derive the expected URL and path with `pathToFileURL()` and `join()`.
- macOS verification showed that `/dev/fd/<fd>/<child>` fails with `ENOENT`; the implementation therefore no longer advertises macOS support and fails closed there, matching the security-first policy.
- Final matrix PR run: https://github.com/DataAmber/Mochi/actions/runs/53199989381 — Ubuntu 24.04, macOS 15, and Windows Server 2022 all passed.
- TDD deviation: remediation production changes were made before regression tests were executed. The regression tests are present and have been run in CI, but a deliberate RED run against the vulnerable implementation was not captured. Do not claim full TDD compliance for this remediation.


### Final platform decision

- [x] Linux is the only platform enabled for descriptor-relative Storage operations.
- [x] macOS and Windows fail closed with `ERR_UNSUPPORTED_PLATFORM`; no pathname fallback is used.
- [x] CI covers Linux full-suite verification and macOS/Windows fail-closed plus desktop security checks, with typecheck and build on all platforms.
- [x] Final three-platform CI run passes on the latest PR head.


### Final review record

- Author self-review completed against the Spec, Plan, changed files, and CI evidence. No additional Critical or Important issue was identified in the final pass.
- A fresh external reviewer re-review has been requested on PR #20; approval is still pending.
- No local execution was available. All verification claims above refer to the final PR-head GitHub Actions run.
