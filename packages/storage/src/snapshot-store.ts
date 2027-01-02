import type { WorkspaceStorageContext } from './workspace-storage.js';

export async function storeSnapshot(
  _context: WorkspaceStorageContext,
  _topicId: string,
  _content: string,
): Promise<string> {
  throw new Error('Workspace Snapshot persistence is not implemented');
}

export async function readSnapshot(
  _context: WorkspaceStorageContext,
  _topicId: string,
  _contentHash: string,
): Promise<Buffer> {
  throw new Error('Workspace Snapshot persistence is not implemented');
}
