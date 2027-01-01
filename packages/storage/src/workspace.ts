import type { Document, Topic } from '@mochi/contracts';

export type WorkspaceDocument = {
  filePath: string;
  document: Document;
};

export type WorkspaceTopic = {
  directoryPath: string;
  topic: Topic;
  documents: WorkspaceDocument[];
};

export type Workspace = {
  rootPath: string;
  topics: WorkspaceTopic[];
};

export class WorkspaceLoadError extends Error {
  constructor(
    message: string,
    readonly path: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'WorkspaceLoadError';
  }
}

// Temporary compile-safe stub used only to execute the test-first RED phase.
export async function loadWorkspace(
  workspacePath: string,
): Promise<Workspace> {
  throw new WorkspaceLoadError(
    'Workspace loading is not implemented',
    workspacePath,
  );
}
