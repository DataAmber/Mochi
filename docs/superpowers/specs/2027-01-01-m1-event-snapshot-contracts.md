# M1 Feature 2 — Event and Snapshot Contracts

**Status:** Implemented — CI verified; PR under review

## Intent

Define the version 1 persisted-data contracts for domain Events and document Snapshots. These contracts extend `@mochi/contracts` so the later domain and storage packages can record domain changes and preserve review baselines without inventing their own formats.

An Event is an append-only domain-change record. A Snapshot is an immutable checkpoint descriptor for the exact Markdown bytes used as a review baseline. Snapshot content remains a separate content-addressed blob; the descriptor does not duplicate Markdown content.

## Approaches

### Event representation

- **Generic envelope with an unrestricted type/payload:** easy to extend, but consumers cannot safely narrow payloads and malformed or misspelled event types can enter persisted data.
- **Versioned discriminated union of known domain events (chosen):** strict payload validation and inferred TypeScript narrowing; adding a new event requires an explicit contract and tests.
- **One schema per event without a shared union:** explicit, but makes the public event contract harder for consumers to validate uniformly.

### Snapshot representation

- **Self-contained JSON snapshot containing Markdown content:** simple to move as one record, but duplicates document content in metadata and does not fit the planned content-addressed blob layout.
- **Versioned descriptor referencing a content-addressed blob (chosen):** metadata stays small; exact Markdown bytes are stored separately under their SHA-256 content hash and can be deduplicated.
- **Hash-only reference:** too little metadata to associate a baseline with a Topic and Document or record when it was captured.

## Goals

- Add strict Zod schemas and inferred TypeScript types for Snapshot and Event records.
- Define a closed version 1 event vocabulary for the current M1 domain:
  - `topic.created`
  - `topic.updated`
  - `document.created`
  - `document.updated`
  - `document.deleted`
  - `review.completed`
- Ensure event payloads are discriminated, strict, and consistent with their envelope's Topic identity.
- Define a versioned Snapshot descriptor that identifies its Topic, Document, creation time, and content hash.
- Export all public schemas and inferred types from `@mochi/contracts`.
- Test valid records, invalid records, cross-record invariants, unknown fields, and unsupported versions.

## Non-goals

- Event generation, IDs or timestamps generation.
- Event persistence, append-only enforcement, replay/reduction, ordering implementation, concurrency control, or conflict resolution.
- Snapshot file creation, reading, retention, garbage collection, or storage.
- Workspace discovery, filesystem path checks, migrations, UI, CLI, comments, or agent/session management.
- Markdown parsing or normalization.

## Contract

### Shared conventions

- Use the existing Zod 4 dependency; add no dependencies.
- Persisted objects are strict. Unknown properties are rejected, not stripped.
- Every persisted record has `schemaVersion: 1`.
- IDs use the existing ULID contract.
- Timestamps use the existing canonical UTC ISO 8601 millisecond-precision contract (`Date.toISOString()` form).
- Schemas validate and never generate, mutate, or repair records.
- TypeScript types are inferred from the schemas; do not maintain parallel interfaces.

### Snapshot

A Snapshot descriptor has exactly these fields:

- `schemaVersion`: literal `1`.
- `id`: ULID identifying this snapshot descriptor.
- `topicId`: ULID of the owning Topic.
- `documentId`: ULID of the Document whose content was captured.
- `contentHash`: lowercase 64-character hexadecimal SHA-256 digest of the exact UTF-8 bytes of the Markdown document at capture time.
- `createdAt`: canonical UTC timestamp.

The Markdown bytes are not embedded in the descriptor. Storage will place the immutable blob at `.mochi/snapshots/<contentHash>`; this Feature defines only the descriptor contract and hash syntax, not filesystem behavior. Hashing is byte-exact: do not normalize line endings, whitespace, or Unicode before computing the digest.

### Event envelope

Every Event has exactly these fields:

- `schemaVersion`: literal `1`.
- `id`: ULID identifying the event.
- `topicId`: ULID of the Topic to which the event belongs.
- `type`: one of the event types below.
- `occurredAt`: canonical UTC timestamp representing when the domain change occurred.
- `payload`: strict type-specific payload.

### Event types and payloads

| Type | Payload |
|---|---|
| `topic.created` | `{ topic: Topic }` |
| `topic.updated` | `{ topic: Topic }` |
| `document.created` | `{ document: Document }` |
| `document.updated` | `{ document: Document }` |
| `document.deleted` | `{ documentId: ULID }` |
| `review.completed` | `{ snapshots: Snapshot[] }` |

Cross-field invariants:

- For `topic.created` and `topic.updated`, `payload.topic.id` must equal the envelope's `topicId`.
- For `document.created` and `document.updated`, `payload.document.topicId` must equal the envelope's `topicId`.
- Every Snapshot in `review.completed` must belong to the envelope's `topicId`.
- A `review.completed` payload cannot contain more than one Snapshot for the same `documentId`.
- An empty snapshots array is valid: completing a review for a Topic with no Documents is representable.
- `document.deleted` identifies the removed Document with `documentId`; the event envelope supplies its Topic.

A Snapshot descriptor is a reference to immutable content, not a domain event. Capturing a baseline is represented by `review.completed`; there is no separate `snapshot.created` event in this version.

### Ordering semantics

- `occurredAt` is the event's domain timestamp; it is not a storage-write timestamp.
- ULID lexical order is not a causal-order guarantee, especially across processes.
- For deterministic ordering when timestamps are equal, consumers may use ascending lexical Event `id` as a tie-breaker.
- This contract does not claim that timestamp-plus-ID ordering reconstructs causality under clock skew or concurrent writers. The storage/domain features must define and enforce their stream-ordering and concurrency rules.

## Compatibility

- Event and Snapshot version 1 are explicit persisted formats.
- Unknown event types and unknown fields are rejected.
- Adding an event type or changing a payload shape requires an explicit contract-versioning decision and tests; consumers must not silently reinterpret unknown records.
- This Feature defines no migration behavior.

## Acceptance criteria

- [x] SnapshotSchema and inferred Snapshot type validate the specified descriptor.
- [x] Snapshot content hashes accept only lowercase 64-character SHA-256 hex strings.
- [x] Snapshot schema rejects invalid versions, IDs, timestamps, and unknown fields.
- [x] EventSchema validates all six version 1 event variants and infers a discriminated Event union.
- [x] Event schema rejects unknown event types, malformed envelopes, invalid payloads, and unknown fields.
- [x] Topic and Document identity cross-field invariants are enforced.
- [x] Review completion rejects cross-Topic snapshots and duplicate Document snapshots, while allowing an empty snapshot list.
- [x] Public schemas and inferred types are exported from `@mochi/contracts`.
- [x] Focused contract tests, repository typecheck, tests, and build pass.
- [x] No event store, snapshot storage, replay, discovery, migration, or UI functionality is introduced.
