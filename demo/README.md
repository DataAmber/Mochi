# Workspace Demo

This directory contains a real example Workspace for Mochi's Topic-based storage layout.

The directory at `demo/workspace/` is the Workspace root. Each immediate child directory is a Topic. Each Topic keeps its working Markdown files alongside its Mochi metadata in `.mochi/`.

## Try the example

From the repository root, after installing dependencies:

```ts
import { loadWorkspace } from '@mochi/storage';
import { fileURLToPath } from 'node:url';

const workspacePath = fileURLToPath(
  new URL('./demo/workspace/', import.meta.url),
);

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

Each `.mochi/topic.json` is a versioned Topic record. Each JSON file in `.mochi/documents/` is a versioned Document record whose `path` points to the corresponding Markdown file. The Markdown files remain the source of truth for document content.

This is sample data, not application state. Copy the Workspace directory before adapting it for real work.
