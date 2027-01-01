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

- [ ] Test safe Topic metadata access and reject missing/invalid Topic metadata, non-directory roots, and symlinked .mochi directories.
- [ ] Test atomic create-only publication: new file succeeds, existing file is not overwritten, and temporary files are removed after normal completion/failure.
- [ ] Run focused tests and observe failures before implementation.
- [ ] Implement the shared helper and path-aware error type.
- [ ] Run focused tests.

### Task 2: Append-only Event persistence

**Files:**
- Create: packages/storage/src/event-store.ts
- Create: packages/storage/src/event-store.test.ts
- Modify: packages/storage/src/index.ts

**Interfaces:**
- Consumes shared helpers from Task 1 and EventSchema, type Event, TopicSchema.
- Produces appendEvent(topicDirectoryPath: string, event: Event): Promise<void> and loadEvents(topicDirectoryPath: string): Promise<Event[]>.

- [ ] Test a valid Event round trip and exact <event-id>.json path.
- [ ] Test runtime schema rejection, Topic ID mismatch, duplicate ID no-overwrite, malformed JSON, invalid Event, filename/ID mismatch, and missing events directory.
- [ ] Test deterministic order by occurredAt then ID.
- [ ] Test symlinked events directory and Event file rejection; test all-or-nothing loading.
- [ ] Test concurrent appends with distinct IDs and duplicate IDs.
- [ ] Run focused tests and observe failures before implementation.
- [ ] Implement append and load operations using atomic create-only publication.
- [ ] Export the public APIs and error type.
- [ ] Run focused tests.

### Task 3: Content-addressed Snapshot storage

**Files:**
- Create: packages/storage/src/snapshot-store.ts
- Create: packages/storage/src/snapshot-store.test.ts
- Modify: packages/storage/src/index.ts

**Interfaces:**
- Consumes shared helpers from Task 1 and Node createHash.
- Produces storeSnapshot(topicDirectoryPath: string, content: string): Promise<string> and readSnapshot(topicDirectoryPath: string, contentHash: string): Promise<Buffer>.

- [ ] Test exact UTF-8 SHA-256 hash and byte-for-byte round trip, including Unicode and line endings.
- [ ] Test identical content idempotency and different-content hash separation.
- [ ] Test invalid hash syntax, missing blob, corrupt blob, non-regular file, and symlink escape rejection.
- [ ] Test concurrent writes of identical content and verify the winning blob.
- [ ] Run focused tests and observe failures before implementation.
- [ ] Implement immutable content-addressed storage and integrity-checked reads.
- [ ] Export the public APIs.
- [ ] Run focused tests.

### Task 4: Full verification and review

**Files:**
- Modify: docs/superpowers/specs/2027-01-01-m1-event-snapshot-persistence.md
- Modify: this plan's Verification Record.

- [ ] Run npm run typecheck.
- [ ] Run npm test.
- [ ] Run npm run build.
- [ ] Review the complete diff against all Spec acceptance criteria, non-goals, and Review Focus.
- [ ] Resolve all Critical and Important review findings with tests.
- [ ] Record CI run, review result, and criterion-level evidence.
- [ ] Update Spec Status to In Review only after implementation is submitted for review.

## Plan self-review

- Spec coverage: Task 1 owns path safety and atomic publication; Task 2 owns Event semantics; Task 3 owns Snapshot content addressing; Task 4 owns full verification and lifecycle evidence.
- Interface consistency: both persistence modules consume the same Task 1 helpers; public signatures match the Spec.
- Review Focus: each listed concurrent, corruption, and symlink scenario has an explicit test in the owning task.
- No task modifies the already completed Event/Snapshot contracts or introduces replay/runtime behavior.

## Verification Record

- Pending implementation.