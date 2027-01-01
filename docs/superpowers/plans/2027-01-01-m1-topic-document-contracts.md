# Topic and Document Contracts Implementation Plan

> **For agentic workers:** Execute this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Add strict, versioned Topic and Document schemas and inferred types to @mochi/contracts.

**Architecture:** Keep Topic and Document schemas separate and share only primitive ULID and UTC timestamp schemas. Export the schemas and inferred types from the existing contracts entry point.

**Tech Stack:** TypeScript strict, Zod 4, Vitest 5, npm workspaces.

**Spec:** docs/superpowers/specs/2027-01-01-m1-topic-document-contracts.md

## Global Constraints

- Use the existing Zod 4 dependency; add no dependencies.
- Keep objects strict and infer TypeScript types from schemas.
- Markdown body content remains solely in the referenced Markdown file.
- Do not implement Event, Snapshot, storage, scanning, migrations, or UI.

## Review Focus

- ULID first character outside 0–7: reject values outside the 128-bit ULID range.
- Non-UTC datetime offsets or malformed timestamps: reject non-canonical persisted timestamps.
- updatedAt before createdAt: reject inconsistent metadata.
- Traversal, absolute, Windows-style, or reserved .mochi paths: reject unsafe lexical references.
- Extra fields or accidental content fields: reject instead of silently accepting duplicated or unknown data.

---

### Task 1: Shared primitives and Topic contract

**Files:**
- Create: packages/contracts/src/primitives.ts
- Create: packages/contracts/src/topic.ts
- Create: packages/contracts/src/topic.test.ts

**Interfaces:**
- Produces UlidSchema and UtcDateTimeSchema.
- Produces TopicSchema and inferred Topic.

- [ ] Write Topic tests for a valid record, invalid version/ULID/name/timestamps, timestamp ordering, and unknown fields.
- [ ] Run npm test --workspace @mochi/contracts and observe the expected missing-module/schema failure.
- [ ] Implement the minimal shared primitives and Topic schema.
- [ ] Run the focused Topic tests and contracts suite; both must pass.

### Task 2: Document contract

**Files:**
- Create: packages/contracts/src/document.ts
- Create: packages/contracts/src/document.test.ts

**Interfaces:**
- Consumes UlidSchema and UtcDateTimeSchema from Task 1.
- Produces DocumentSchema and inferred Document.

- [ ] Write Document tests for a valid metadata record and invalid version, IDs, format, timestamps, path traversal, absolute/backslash paths, reserved metadata path, invalid extension, empty segments, unknown fields, and a content field.
- [ ] Run the focused test and observe failure before implementation.
- [ ] Implement the minimal strict Document schema and lexical path validator.
- [ ] Run focused Document tests and the complete contracts suite; both must pass.

### Task 3: Public exports and full verification

**Files:**
- Modify: packages/contracts/src/index.ts

- [ ] Export TopicSchema, DocumentSchema, and their inferred types.
- [ ] Run npm run typecheck.
- [ ] Run npm test.
- [ ] Run npm run build.
- [ ] Review the final diff against every acceptance criterion and confirm no out-of-scope functionality was added.
- [ ] Open a PR targeting main; inspect its CI runs, review comments, and final diff.

