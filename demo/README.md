# Workspace Demo

This directory contains a sample Workspace using Mochi's Workspace-owned storage layout.

The directory at `demo/workspace/` is the Workspace root. Its immediate child directories are Topics. All active Mochi-managed records live centrally under `demo/workspace/.mochi/`; the converted demo Topic directories contain only their Markdown files. A migrated user Workspace may retain old Topic-local `.mochi/` directories as inactive backups.

```text
demo/workspace/
  .mochi/
    workspace.json
    topics/
      <topic-id>/
        topic.json
        documents/
          <document-id>.json
  customer-research/
    interview-guide.md
    research-plan.md
  release-process/
    release-checklist.md
  website-refresh/
    design-decisions.md
    overview.md
```

## Try the example

The checked-in registry uses `filesystemIdentity: null` so the fixture is portable across machines. The first run must explicitly relink the known Topic directories; this records the current filesystem identities without guessing based on folder names.

From the repository root, after installing dependencies:

```ts
import {
  loadWorkspace,
  openWorkspaceStorage,
  relinkTopicDirectory,
} from '@mochi/storage';
import { fileURLToPath } from 'node:url';

const workspacePath = fileURLToPath(
  new URL('./demo/workspace/', import.meta.url),
);

const context = await openWorkspaceStorage(workspacePath);
try {
  await relinkTopicDirectory(
    context,
    '01ARZ3NDEKTSV4RRFFQ69G5FC0',
    'website-refresh',
  );
  await relinkTopicDirectory(
    context,
    '01ARZ3NDEKTSV4RRFFQ69G5FC1',
    'customer-research',
  );
  await relinkTopicDirectory(
    context,
    '01ARZ3NDEKTSV4RRFFQ69G5FC2',
    'release-process',
  );
} finally {
  await context.close();
}

const workspace = await loadWorkspace(workspacePath);

console.log(workspace.topics.map(({ topic, documents }) => ({
  topic: topic.name,
  documents: documents.map(({ document }) => document.path),
})));
```

## Example contents

- **Website refresh** — a topic with an overview and design decisions.
- **Customer research** — a topic with a research plan and interview guide.
- **Release process** — a smaller topic with one checklist document.

Topic and Document IDs are stable across the fixture conversion. The Markdown file blobs remain unchanged in Git and are the source of truth for document content. The fixture integrity test accounts for Git's LF/CRLF checkout conversion on different operating systems.

## Events and Snapshots

Persistence APIs use an open Workspace storage context and a stable Topic ID. They do not accept a Topic directory path:

```ts
import {
  appendEvent,
  loadEvents,
  openWorkspaceStorage,
  readSnapshot,
  storeSnapshot,
} from '@mochi/storage';

const context = await openWorkspaceStorage(workspacePath);
try {
  await appendEvent(context, topicId, event);
  const events = await loadEvents(context, topicId);

  const snapshotHash = await storeSnapshot(context, topicId, markdownContent);
  const snapshotBytes = await readSnapshot(context, topicId, snapshotHash);
} finally {
  await context.close();
}
```

## Migrating an existing Workspace

Migration from the former Topic-local `.mochi/` layout is explicit. `loadWorkspace()` never starts a migration automatically.

```ts
import { migrateWorkspaceStorage } from '@mochi/storage';

const result = await migrateWorkspaceStorage(workspacePath);
console.log(result.status, result.topicCount, result.fileCount);
```

Migration validates the legacy inventory, copies and verifies the managed records, then publishes the Workspace registry as its commit point. It preserves the original Topic-local data in place as inactive backups; it does not delete, move, or rewrite the old files. Users may remove those backups manually after verifying the migrated Workspace. If interrupted, call the migration API again to resume. Conflicting data fails closed and requires explicit resolution.

## Platform support

Secure descriptor-relative storage is currently supported on Linux. macOS and Windows fail closed with `ERR_UNSUPPORTED_PLATFORM`; the implementation does not fall back to weaker pathname-only writes.

## Git behavior

Mochi does not modify Git configuration. If you do not want Workspace-managed state committed with your project, add `.mochi/` to the Workspace's `.gitignore` yourself. The demo keeps the central metadata checked in so it can be used as a reproducible fixture.

This is sample data, not application state. Copy the Workspace directory before adapting it for real work.
