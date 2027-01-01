# Event and Snapshot Contracts Implementation Plan

> **For agentic workers:** Execute this plan task-by-task in the current session. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add strict, versioned Event and Snapshot contracts to `@mochi/contracts`.

**Architecture:** Define Snapshot as a versioned descriptor for an immutable, SHA-256-addressed Markdown blob. Define Event as a strict discriminated union with a shared versioned envelope and known payload schemas; reuse existing Topic, Document, ULID, and timestamp schemas.

**Tech Stack:** TypeScript strict, Zod 4, Vitest 5, npm workspaces.

**Spec:** `docs/superpowers/specs/2027-01-01-m1-event-snapshot-contracts.md`

## Global Constraints

- Use the existing Zod 4 dependency; add no dependencies.
- Keep persisted objects strict and infer TypeScript types from Zod schemas.
- Reuse the existing ULID, UTC timestamp, Topic, and Document schemas.
- Snapshot descriptors reference exact Markdown bytes by SHA-256; they do not contain Markdown content.
- Do not implement storage, event replay, discovery, migrations, or UI.

## Review Focus

- Unknown event discriminator: reject rather than accept an opaque event.
- Event payload Topic mismatch: reject a record that could mutate another Topic's state.
- Review completion with cross-Topic or duplicate-Document snapshots: reject inconsistent baselines.
- Uppercase, short, long, or non-hex content hash: reject non-canonical content-address keys.
- Empty review snapshot list: accept so a Topic with no Documents can complete a review.

---

### Task 1: Snapshot descriptor contract

**Files:**
- Create: `packages/contracts/src/snapshot.ts`
- Create: `packages/contracts/src/snapshot.test.ts`

**Interfaces:**
- Consumes: `UlidSchema`, `UtcDateTimeSchema` from `./primitives.js`.
- Produces: `SnapshotSchema`, inferred `Snapshot`.

- [x] Write tests for a valid descriptor, SHA-256 hash format, invalid version/IDs/timestamp, and unknown fields.
- [ ] Run the focused test and confirm it fails because `snapshot.ts` does not yet exist.
- [x] Implement the minimal strict Snapshot schema with fields `schemaVersion`, `id`, `topicId`, `documentId`, `contentHash`, and `createdAt`.
- [x] Full Vitest suite passed in GitHub Actions (focused local execution unavailable).

### Task 2: Event discriminated union

**Files:**
- Create: `packages/contracts/src/event.ts`
- Create: `packages/contracts/src/event.test.ts`

**Interfaces:**
- Consumes: `TopicSchema`, `DocumentSchema`, `UlidSchema`, `UtcDateTimeSchema`, and `SnapshotSchema`.
- Produces: `EventSchema`, inferred discriminated union `Event`.

- [x] Write tests for valid `topic.created`, `topic.updated`, `document.created`, `document.updated`, `document.deleted`, and `review.completed` events.
- [x] Write rejection tests for invalid envelope fields, unknown event type, unknown envelope/payload fields, invalid nested records, mismatched Topic IDs, cross-Topic snapshots, and duplicate snapshots for one Document.
- [x] Write an acceptance test for `review.completed` with an empty snapshots array.
- [ ] Run the focused test and confirm it fails because `event.ts` does not yet exist.
- [x] Implement strict payload schemas and `z.discriminatedUnion('type', ...)`; enforce the cross-field invariants from the Spec.
- [x] Full Vitest suite passed in GitHub Actions (focused local execution unavailable).

### Task 3: Public exports and full verification

**Files:**
- Modify: `packages/contracts/src/index.ts`

- [x] Export `SnapshotSchema`, `Snapshot`, `EventSchema`, and `Event`.
- [x] Run `npm run typecheck` (GitHub Actions).
- [x] Run `npm test` (GitHub Actions).
- [x] Run `npm run build` (GitHub Actions).
- [x] Review the final diff against every acceptance criterion and confirm no out-of-scope functionality was added.

## Plan self-review

- Spec coverage: Snapshot shape and hash validation are Task 1; event vocabulary, strict payloads, and all cross-record invariants are Task 2; exports and repository verification are Task 3.
- Interface consistency: Task 1 exports `SnapshotSchema` and `Snapshot`; Task 2 imports the schema and infers Event; Task 3 exports both public contracts.
- TDD: each new schema has a focused test file created before its implementation.
- No task introduces storage behavior or other future M1 features.

## Final review

- Final review: self-review (no subagent tool is available in this session).
- Reviewed all seven changed files against the Feature Spec, plan, existing contracts, and repository conventions.
- Findings: no Critical, Important, or Minor issues identified; no behaviors were set aside as out of scope beyond the Spec's explicit non-goals.


## Verification record

- GitHub Actions CI run: https://github.com/DataAmber/Mochi/actions/runs/53139231155
- Result: `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` all completed successfully.
- Local execution was unavailable because this environment could not resolve `github.com`; the full verification therefore ran on GitHub Actions.
- Tests were committed before their corresponding implementation files. The intermediate push runs were cancelled by the workflow's `cancel-in-progress` concurrency policy before a complete assertion-level RED run could be observed. The final full test suite is green; the RED phase is not claimed as verified.
