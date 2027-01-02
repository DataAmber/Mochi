# Workspace Demo

This directory contains a sample Workspace using Mochi's Workspace-owned storage layout.

The directory at `demo/workspace/` is the Workspace root. Its immediate child directories are Topics. All active Mochi-managed records live centrally under `demo/workspace/.mochi/`; the converted demo Topic directories contain only their Markdown files.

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

## Storage initialization

Create a new Workspace by calling `initializeWorkspaceStorage(workspacePath)`. This creates the central `.mochi/` directory, its Topic storage directory, and an empty Workspace registry. It refuses to replace an existing `.mochi/` directory.

Mochi does not import or maintain compatibility with the former Topic-local `.mochi/` layout. Existing Topic-local metadata is ignored; initialize a new Workspace-owned storage root and register Topics explicitly. Development data in the old layout is not migrated.

## Platform support

Secure descriptor-relative storage is currently supported on Linux. macOS and Windows fail closed with `ERR_UNSUPPORTED_PLATFORM`; the implementation does not fall back to weaker pathname-only writes.

## Git behavior

Mochi does not modify Git configuration. If you do not want Workspace-managed state committed with your project, add `.mochi/` to the Workspace's `.gitignore` yourself. The demo keeps the central metadata checked in so it can be used as a reproducible fixture.

This is sample data, not application state. Copy the Workspace directory before adapting it for real work.
