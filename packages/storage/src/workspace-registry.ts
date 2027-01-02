import type { WorkspaceRegistry } from '@mochi/contracts';
import type { WorkspaceStorageContext } from './workspace-storage.js';

export async function readWorkspaceRegistry(
  _context: WorkspaceStorageContext,
): Promise<WorkspaceRegistry> {
  throw new Error('Workspace registry read is not implemented');
}

export async function writeWorkspaceRegistry(
  _context: WorkspaceStorageContext,
  _registry: WorkspaceRegistry,
): Promise<void> {
  throw new Error('Workspace registry write is not implemented');
}
