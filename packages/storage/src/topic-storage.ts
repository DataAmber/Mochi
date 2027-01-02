import type { FileHandle } from 'node:fs/promises';
import type { WorkspaceStorageContext } from './workspace-storage.js';
import { StorageError } from './workspace-storage.js';

export type TopicStorageContext = {
  workspaceContext: WorkspaceStorageContext;
  topicId: string;
  topicStoragePath: string;
  topicStorageDescriptorPath: string;
  topicHandle: FileHandle;
  close(): Promise<void>;
};

export type StorageDirectory = {
  name: 'events' | 'snapshots';
  path: string;
  descriptorPath: string;
  handle: FileHandle;
  topicContext: TopicStorageContext;
  close(): Promise<void>;
};

export async function getTopicStorageContext(
  _context: WorkspaceStorageContext,
  topicId: string,
): Promise<TopicStorageContext> {
  throw new StorageError('Workspace Topic storage is not implemented', topicId, undefined, 'ERR_NOT_IMPLEMENTED');
}

export async function ensureStorageDirectory(
  context: TopicStorageContext,
  _name: 'events' | 'snapshots',
  _create: boolean,
): Promise<StorageDirectory | undefined> {
  throw new StorageError('Workspace storage directory is not implemented', context.topicId, undefined, 'ERR_NOT_IMPLEMENTED');
}

export async function atomicCreateFile(
  directory: StorageDirectory,
  fileName: string,
  _content: Buffer,
): Promise<void> {
  throw new StorageError('Atomic file creation is not implemented', `${directory.path}/${fileName}`, undefined, 'ERR_NOT_IMPLEMENTED');
}

export async function readStorageFile(
  directory: StorageDirectory,
  fileName: string,
): Promise<Buffer> {
  throw new StorageError('Storage file read is not implemented', `${directory.path}/${fileName}`, undefined, 'ERR_NOT_IMPLEMENTED');
}
