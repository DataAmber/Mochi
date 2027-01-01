# M1 Feature 3 — Workspace Discovery and Loading

**Status:** Implemented — CI verified; PR pending review

## Intent

Discover Topics and their Documents in a user-selected local Workspace directory and load their persisted metadata through the `@mochi/storage` package.

This is the first M1 feature that reads actual user data. It establishes a deterministic, read-only filesystem boundary for later Event persistence, Snapshot storage, and application workflows.

## Approaches

- **Infer Topic and Document records by scanning Markdown files:** rejected because the existing Topic and Document contracts require stable ULIDs and timestamps that cannot be reliably reconstructed from arbitrary Markdown files. It would also couple metadata identity to content discovery.
- **Workspace-level manifest or database:** rejected for this increment because it introduces a second index/registry that must remain synchronized with Topic directories and is unnecessary for a local-first directory layout.
- **Topic-local metadata under `.mochi` (chosen):** each Topic directory owns its Topic record and Document metadata; Markdown remains ordinary working content. This aligns with the existing Topic-relative Document path contract and the Project Plan's per-Topic `.mochi` storage direction.

## Goals

- Accept an explicit local Workspace directory path.
- Discover Topic directories directly beneath the Workspace.
- Load and validate each Topic record with the existing `TopicSchema`.
- Discover and load Document metadata records with the existing `DocumentSchema`.
- Verify that each Document belongs to its containing Topic and references an existing regular Markdown file inside that Topic.
- Enforce canonical filesystem boundaries using `realpath`, including symlink targets.
- Return deterministic results independent of filesystem enumeration order.
- Fail explicitly on malformed, conflicting, or unsafe Topic data; never return a misleading partial Workspace.
- Keep the storage package independent of Electron and Renderer.

## Non-goals

- Workspace picker UI, Renderer changes, or new IPC methods.
- Reading, parsing, normalizing, or modifying Markdown content.
- Creating Topics or Documents, generating IDs/timestamps, or writing metadata.
- Event persistence/replay, Snapshot blob storage, migrations, or garbage collection.
- Git integration, recursive discovery of nested Topic directories, or database/index creation.
- Watching the filesystem for changes or caching loaded state.

## Persisted directory layout

A Workspace is an existing directory selected explicitly by the caller. It has no required root manifest.

A direct child directory is a Topic candidate when it contains a `.mochi` metadata directory:

```text
<workspace>/
  <topic-directory>/
    <markdown files and subdirectories>/
    .mochi/
      topic.json
      documents/
        <document-id>.json
      events/                 # reserved for a later Feature
      snapshots/              # reserved for a later Feature
```

Rules:

- Only immediate child directories are considered; nested directories are not recursively discovered as Topics.
- Direct child directories without a `.mochi` directory are ordinary Workspace content and are ignored.
- A candidate with a `.mochi` directory must contain a valid `topic.json`; missing or malformed metadata is an error.
- `topic.json` contains exactly one strict version 1 Topic record.
- `.mochi/documents` is optional. When present, each `*.json` file is one strict version 1 Document record. The filename must be exactly `<document.id>.json`.
- Non-JSON files in the documents directory are not Document records and are ignored.
- A Document's `path` is interpreted relative to its Topic directory, using the existing POSIX-style path contract.
- The Document metadata file is not the Markdown content. Markdown bytes remain solely in the referenced Markdown file.
- The `events` and `snapshots` directories are reserved for later storage Features and are not read or modified here.

## Example Workspace

The repository includes a ready-to-load sample Workspace at `demo/workspace/`. It contains multiple Topic directories, versioned Topic and Document metadata, and the Markdown files referenced by those records. The sample is documentation/fixture data and does not change the loader's read-only responsibilities.

## Loading behavior

Expose one asynchronous public operation from `@mochi/storage`:

```ts
loadWorkspace(workspacePath: string): Promise<Workspace>
```

The returned Workspace contains:

- `rootPath`: canonical absolute path of the selected Workspace.
- `topics`: discovered Topics in deterministic directory-name order.

Each loaded Topic contains:

- `directoryPath`: canonical absolute Topic directory path.
- `topic`: validated Topic record.
- `documents`: validated Documents in deterministic relative-path order.

Each loaded Document contains:

- `filePath`: canonical absolute path of the Markdown file.
- `document`: validated Document record.

The loader reads metadata JSON and checks referenced Markdown file existence/type. It does not read Markdown file contents.

## Validation and error behavior

- The selected Workspace must exist and resolve to a directory.
- A Topic candidate must resolve to a directory inside the canonical Workspace root.
- Topic metadata and Document metadata must be regular files contained within the canonical Topic metadata directory; metadata symlinks are rejected.
- JSON parsing and Zod validation failures are reported with the offending path and validation context.
- A Document's `topicId` must equal the containing Topic's `id`.
- Every Document path must resolve to an existing regular file whose canonical target remains inside the Topic directory. A symlink target outside the Topic is rejected.
- Duplicate Topic IDs across candidate directories are rejected.
- Duplicate normalized Document paths and duplicate resolved Markdown targets within one Topic are rejected. Each Document ID is encoded by its unique metadata filename, which must match the validated record ID; mismatches are rejected.
- Missing referenced Markdown files, directories in place of files, and filesystem permission/read errors are reported.
- A candidate Topic with missing `topic.json` is an error, not silently skipped.
- If any candidate Topic or Document is invalid, reject the whole Workspace load; do not return a partial result.
- Symlink entries at the Workspace's immediate-child level are not followed as Topic directories.
- Results are sorted using deterministic lexical ordering, not locale-dependent collation.

Errors must retain the failing path and original cause where available. Do not silently catch filesystem, parse, or validation errors.

## Architecture and dependencies

- Implement filesystem discovery and loading in `@mochi/storage`.
- Reuse `TopicSchema` and `DocumentSchema` from `@mochi/contracts`; do not duplicate validation rules.
- Use Node.js `node:fs/promises` and `node:path`; add no new runtime dependencies.
- Keep `@mochi/storage` free of Electron, React, and Renderer dependencies.
- Do not expose generic filesystem operations to the Renderer.
- This Feature does not yet compose the loader into Electron IPC or add UI. The caller supplies the Workspace path explicitly.

## Acceptance criteria

- [x] A valid Workspace loads Topics and Documents using the existing contracts.
- [x] The checked-in `demo/workspace/` contains representative Topics and is loadable through the public `loadWorkspace()` API.
- [x] An empty Workspace loads successfully with zero Topics.
- [x] Ordinary child directories without `.mochi` metadata are ignored.
- [x] A Topic candidate with missing, malformed, unsupported-version, or extra-field Topic metadata fails explicitly.
- [x] Valid Documents load in deterministic order; malformed metadata and filename/ID mismatches fail explicitly.
- [x] Cross-Topic Document metadata is rejected.
- [x] Missing Markdown files and non-file targets are rejected.
- [x] Absolute, traversal, and symlink-escaped paths cannot read outside the Topic directory.
- [x] Workspace and Topic directory symlink behavior matches this Spec.
- [x] Duplicate Topic IDs and duplicate normalized/resolved Document paths are rejected; Document metadata filenames must match their record IDs.
- [x] Any invalid candidate rejects the whole load rather than returning partial data.
- [x] Filesystem errors retain actionable path context and are not swallowed.
- [x] `@mochi/storage` depends only on Node built-ins and `@mochi/contracts`; no new third-party dependency is added.
- [x] Storage tests, repository typecheck, full tests, and desktop build pass.
- [x] No metadata writes, Markdown content reads, Event/Snapshot persistence, UI, or IPC behavior is introduced.
