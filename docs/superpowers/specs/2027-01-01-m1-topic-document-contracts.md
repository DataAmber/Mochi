# M1 Feature 1 — Topic and Document Contracts

**Status:** Implemented — PR pending review

## Intent

Define the first versioned persisted-data contracts for Topics and Documents. These contracts are the shared runtime and TypeScript boundary for later domain and storage work.

The Markdown file on disk is the sole source of truth for document body content. A Document record stores metadata and a relative file reference only; it never stores or duplicates Markdown content.

## Approaches

- **One combined schema:** simplest initially, but couples two independently evolving record types.
- **Separate schemas with shared primitives (chosen):** keeps Topic and Document contracts focused while sharing ULID and timestamp rules.
- **Generic schema framework:** rejected as unnecessary abstraction for two record types.

## Scope

### In scope

- Zod schemas and inferred TypeScript types for Topic and Document.
- Per-record schemaVersion: 1.
- Strict object validation; unknown properties are rejected.
- Stable ULID identifiers.
- UTC ISO 8601 timestamps at millisecond precision (the Date.toISOString() form), with updatedAt not earlier than createdAt.
- Document path validation as a relative POSIX-style Markdown path within its Topic directory.
- Public exports from @mochi/contracts.
- Focused Vitest coverage for valid and invalid records.

### Out of scope

- Event and Snapshot contracts.
- Markdown body parsing, reading, writing, or storage.
- Topic discovery, workspace scanning, persistence, migrations, or path realpath/symlink security.
- ID or timestamp generation.
- Domain behavior or UI changes.

## Contract

### Topic

Required fields:

- schemaVersion: literal 1.
- id: ULID string (26 Crockford Base32 characters; first character 0–7).
- name: non-empty string containing at least one non-whitespace character.
- createdAt, updatedAt: UTC ISO 8601 datetime strings at millisecond precision; updatedAt >= createdAt.

### Document

Required fields:

- schemaVersion: literal 1.
- id: ULID.
- topicId: ULID referencing its owning Topic.
- path: non-empty relative path from the Topic directory, using forward slashes and ending in .md or .markdown (case-insensitive).
- format: literal markdown.
- createdAt, updatedAt: same timestamp rules as Topic.

Document path validation rejects absolute paths, backslashes, empty path segments, . and .. segments, and a root .mochi segment reserved for Mochi metadata. It is lexical validation only; storage must still enforce canonical realpath boundaries and symlink safety.

No body/content field is defined. The Markdown file referenced by path remains the only source of truth for body content.

## Compatibility and validation

- Version 1 is explicit and must be checked by consumers before interpreting persisted records.
- Objects are strict: unknown fields fail validation rather than being silently accepted or discarded.
- Schemas validate data; they do not generate IDs, timestamps, paths, or mutate records.
- TypeScript types are inferred from the Zod schemas; do not maintain parallel interfaces.

## Acceptance criteria

- [x] Topic and Document schemas validate the specified valid records.
- [x] Invalid versions, IDs, names, timestamps, paths, formats, and extra fields are rejected.
- [x] Updated timestamps cannot precede creation timestamps.
- [x] Document content is not represented in the contract.
- [x] Public schemas and inferred types are exported from the contracts package.
- [x] Focused tests and all repository CI checks pass.
- [x] No Event, Snapshot, storage, scanning, or UI functionality is introduced.
