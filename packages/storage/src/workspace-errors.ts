export class WorkspaceLoadError extends Error {
  constructor(
    message: string,
    readonly path: string,
    cause?: unknown,
    readonly code?: string,
  ) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'WorkspaceLoadError';
  }
}
