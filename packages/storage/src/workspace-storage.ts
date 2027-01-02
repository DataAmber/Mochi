export class StorageError extends Error {
  constructor(
    message: string,
    readonly path: string,
    cause?: unknown,
    readonly code?: string,
  ) {
    super(`${message}: ${path}`, cause === undefined ? undefined : { cause });
    this.name = 'StorageError';
  }
}

declare const workspaceStorageContextBrand: unique symbol;

export interface WorkspaceStorageContext {
  readonly [workspaceStorageContextBrand]: true;
  close(): Promise<void>;
}

export async function openWorkspaceStorage(
  workspacePath: string,
): Promise<WorkspaceStorageContext> {
  throw new StorageError('Workspace storage is not implemented', workspacePath, undefined, 'ERR_NOT_IMPLEMENTED');
}

export async function initializeWorkspaceStorage(
  workspacePath: string,
): Promise<WorkspaceStorageContext> {
  throw new StorageError('Workspace storage is not implemented', workspacePath, undefined, 'ERR_NOT_IMPLEMENTED');
}
