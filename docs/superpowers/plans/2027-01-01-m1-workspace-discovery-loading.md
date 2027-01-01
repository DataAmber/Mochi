# Workspace Discovery and Loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Add a read-only `loadWorkspace(workspacePath)` API to `@mochi/storage` that discovers and validates Topics and their Markdown Documents.

**Architecture:** Keep filesystem discovery in the Node-only storage package. Reuse `TopicSchema` and `DocumentSchema` from contracts, load metadata from each Topic's `.mochi` directory, and return canonical paths without reading or mutating Markdown content.

**Tech Stack:** TypeScript strict, Node.js `node:fs/promises`, Zod 4 (through `@mochi/contracts`), Vitest 5, npm workspaces.

**Spec:** `docs/superpowers/specs/2027-01-01-m1-workspace-discovery-loading.md`

## Global Constraints

- Workspace root is supplied explicitly by the caller and must resolve to an existing directory.
- Discover only immediate child directories containing `.mochi/topic.json`; do not recursively scan.
- Keep Markdown content solely in the referenced Markdown file; this Feature checks existence/type only.
- Persisted Topic and Document records must pass the existing strict version 1 contracts.
- Enforce canonical path containment and do not follow Workspace-child symlink entries as Topics.
- Fail the entire Workspace load on malformed or unsafe candidate data; never return partial results.
- Add no third-party dependency and no Electron, Renderer, UI, IPC, or write behavior.

## Review Focus

- Missing or malformed `topic.json`: fail with the candidate path rather than silently ignoring a Topic.
- Symlinked metadata directories/files: reject rather than follow metadata outside the Topic boundary.
- Document path traversal or symlink target outside the Topic: reject before returning the Document.
- Duplicate Topic IDs or resolved Document paths: reject to avoid ambiguous identity; require each Document metadata filename to match its record ID.
- Invalid Workspace root or filesystem permission errors: preserve the original cause and actionable path.

---

### Task 1: Storage package entry point and workspace result types

**Files:**
- Modify: `packages/storage/package.json`
- Modify: `packages/storage/tsconfig.json`
- Modify: `package-lock.json`
- Create: `packages/storage/src/index.ts`
- Create: `packages/storage/src/workspace.ts`
- Test: `packages/storage/src/workspace.test.ts`

**Interfaces:**
- Consumes: `TopicSchema`, `DocumentSchema`, inferred `Topic` and `Document` from `@mochi/contracts`.
- Produces:
  - `WorkspaceDocument = { filePath: string; document: Document }`
  - `WorkspaceTopic = { directoryPath: string; topic: Topic; documents: WorkspaceDocument[] }`
  - `Workspace = { rootPath: string; topics: WorkspaceTopic[] }`
  - `WorkspaceLoadError extends Error`, with a readonly `path: string` and preserved `cause`.
  - `loadWorkspace(workspacePath: string): Promise<Workspace>`

- [x] Add package scripts `typecheck: tsc --noEmit` and `test: vitest run`, export the storage entry point, declare the `@mochi/contracts` workspace dependency, and include storage source/tests in its TypeScript project.
- [x] Add the valid fixture helper and tests for an empty Workspace, ordinary non-Topic directories, and a valid Topic with Documents returned in deterministic order.
- [x] Run the focused tests and confirm they fail because the loader is not implemented.
- [x] Implement the minimal exported types, error class, and loader in `workspace.ts`; export the public API from `index.ts`.
- [x] Run the focused tests and verify they pass.

### Task 2: Metadata validation and all-or-nothing discovery

**Files:**
- Modify: `packages/storage/src/workspace.test.ts`
- Modify: `packages/storage/src/workspace.ts`

**Interfaces:**
- Consumes: Task 1's `loadWorkspace`, result types, and `WorkspaceLoadError`.
- Produces: strict loading of Topic and Document metadata according to the Spec.

- [x] Test missing `topic.json`, malformed JSON, invalid Topic/Document contracts, unsupported versions, unknown fields, and Document filename/ID mismatch.
- [x] Test cross-Topic Document IDs, duplicate Topic IDs, duplicate Document paths, and missing Markdown files.
- [x] Test that one invalid Topic rejects the whole Workspace rather than returning valid siblings.
- [x] Implement metadata discovery and validation using the existing Zod schemas; include offending paths and validation context in errors.
- [x] Run the focused tests and verify all metadata/error cases pass.

### Task 3: Canonical path and symlink security

**Files:**
- Modify: `packages/storage/src/workspace.test.ts`
- Modify: `packages/storage/src/workspace.ts`

**Interfaces:**
- Consumes: Task 1's path/result types and Task 2's metadata loader.
- Produces: canonical, contained absolute paths for Workspace, Topic, metadata, and Markdown files.

- [x] Test non-directory Workspace roots, Topic symlink entries, symlinked `.mochi` and metadata files, and a symlinked Document target escaping the Topic.
- [x] Test that a Document resolving to a directory is rejected and an in-Topic symlink target is handled according to the Spec.
- [x] Implement canonical `realpath` containment checks, reject metadata symlinks, and preserve filesystem causes in `WorkspaceLoadError`.
- [x] Run focused tests and verify all path-boundary cases pass.

### Task 4: Repository verification and final review

**Files:**
- Modify: `docs/superpowers/specs/2027-01-01-m1-workspace-discovery-loading.md` (acceptance status only, if needed)
- Modify: `docs/superpowers/plans/2027-01-01-m1-workspace-discovery-loading.md` (verification record)

- [x] Run `npm ci`.
- [x] Run `npm run typecheck`.
- [x] Run `npm test`.
- [x] Run `npm run build`.
- [x] Review the complete branch diff against every Spec acceptance criterion and confirm no out-of-scope behavior or dependency was added.
- [x] Record exact CI/local verification evidence and any limitations.
- [x] Open a pull request targeting `main`.

### Task 5: Add a representative, loadable Workspace demo

**Files:**
- Create: `demo/README.md`
- Create: `demo/workspace/` with multiple Topic directories, Topic metadata, Document metadata, and Markdown content
- Modify: `packages/storage/src/workspace.test.ts`
- Modify: the Feature Spec to document the example

- [x] Add realistic sample Topics covering both single-document and multi-document Topics.
- [x] Add matching versioned metadata for every Topic and Markdown Document.
- [x] Document how to load the sample Workspace through the public storage API.
- [x] Add a test that loads the checked-in demo Workspace and asserts its Topics and Document counts.
- [x] Run repository typecheck, tests, and build; record the final CI result.

## Execution rulings

- Duplicate Document IDs are not independently constructible in the chosen one-file-per-ID layout: the metadata filename must equal the record ID, and a directory cannot contain two entries with the same filename. Keep the filename/ID validation as the enforceable identity invariant; duplicate-path and duplicate-resolved-target checks cover the remaining ambiguity.

## Verification record

- Initial implementation GitHub Actions verification: [run 53177825204](https://github.com/DataAmber/Mochi/actions/runs/53177825204). `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` all passed (143 tests).
- Demo-enhanced branch GitHub Actions verification: [run 53182022468](https://github.com/DataAmber/Mochi/actions/runs/53182022468), on commit `ad97d4c45d061d551b3afdb0b0abaf4d79e8a62c`. `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` all passed (144 tests: 14 desktop, 109 contracts, 21 storage).
- The complete test suite includes 14 desktop tests, 109 contract tests, and 20 storage tests (143 total).
- CI reported zero npm audit vulnerabilities.
- Local execution was unavailable in this session; verification was performed on GitHub Actions.
- The initial loader tests were observed failing before implementation. Additional symlink/file-type edge cases added during final coverage review were verified green; those supplementary tests are not claimed as separate RED cycles.

## Final review

- Final review: self-review (no subagent tool is available in this session).
- Reviewed the full implementation against the Spec, plan, storage package boundary, and path-security requirements.
- No Critical or Important findings remain. The implementation is read-only and does not add IPC, UI, Event persistence, or Snapshot persistence.

## Self-review

- Spec coverage: discovery layout and candidate semantics are covered by Task 1; metadata validity, identity invariants, and all-or-nothing failure by Task 2; canonical path containment and symlink behavior by Task 3; repository-wide verification and scope review by Task 4.
- Interface consistency: Task 1 defines the result types and public loader API; later tasks extend its validation behavior without changing the public shape.
- TDD: each implementation task starts with focused failing tests.
- Review Focus cases are assigned to the task that owns the corresponding filesystem behavior.
- Scope remains one independently useful storage capability; Event/Snapshot persistence and desktop integration remain deferred.
