import type { Event } from '@mochi/contracts';
import type { WorkspaceStorageContext } from './workspace-storage.js';

export async function appendEvent(
  _context: WorkspaceStorageContext,
  _topicId: string,
  _event: Event,
): Promise<void> {
  throw new Error('Workspace Event persistence is not implemented');
}

export async function loadEvents(
  _context: WorkspaceStorageContext,
  _topicId: string,
): Promise<Event[]> {
  throw new Error('Workspace Event persistence is not implemented');
}
