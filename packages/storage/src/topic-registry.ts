import type { Topic } from '@mochi/contracts';
import type { WorkspaceStorageContext } from './workspace-storage.js';
import { StorageError } from './workspace-storage.js';

export async function registerTopic(
  _context: WorkspaceStorageContext,
  _topic: Topic,
  directoryName: string,
): Promise<void> {
  throw new StorageError('Topic registration is not implemented', directoryName, undefined, 'ERR_NOT_IMPLEMENTED');
}
