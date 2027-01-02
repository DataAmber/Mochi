import { createHash } from 'node:crypto';
import { join } from 'node:path';
import {
  atomicCreateFile,
  ensureStorageDirectory,
  getTopicStorageContext,
  readStorageFile,
} from './topic-storage.js';
import { StorageError, type WorkspaceStorageContext } from './workspace-storage.js';

const sha256HashPattern = /^[0-9a-f]{64}$/;

function getContentHash(content: Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

export async function storeSnapshot(
  context: WorkspaceStorageContext,
  topicId: string,
  content: string,
): Promise<string> {
  const topicContext = await getTopicStorageContext(context, topicId);
  try {
    const bytes = Buffer.from(content, 'utf8');
    const contentHash = getContentHash(bytes);
    const snapshotsDirectory = await ensureStorageDirectory(topicContext, 'snapshots', true);
    if (!snapshotsDirectory) {
      throw new StorageError('Unable to create Snapshots directory', join(topicContext.topicStoragePath, 'snapshots'));
    }

    try {
      try {
        await atomicCreateFile(snapshotsDirectory, contentHash, bytes);
        return contentHash;
      } catch (error) {
        if (!(error instanceof StorageError) || error.code !== 'EEXIST') throw error;
        const existing = await readStorageFile(snapshotsDirectory, contentHash);
        if (!existing.equals(bytes)) {
          throw new StorageError(
            'Existing Snapshot blob does not match its content hash',
            join(snapshotsDirectory.path, contentHash),
            error,
            'ERR_SNAPSHOT_HASH_MISMATCH',
          );
        }
        return contentHash;
      }
    } finally {
      await snapshotsDirectory.close();
    }
  } finally {
    await topicContext.close();
  }
}

export async function readSnapshot(
  context: WorkspaceStorageContext,
  topicId: string,
  contentHash: string,
): Promise<Buffer> {
  if (!sha256HashPattern.test(contentHash)) {
    throw new StorageError(
      'Snapshot content hash must be 64 lowercase hexadecimal characters',
      contentHash,
      undefined,
      'ERR_INVALID_SNAPSHOT_HASH',
    );
  }

  const topicContext = await getTopicStorageContext(context, topicId);
  try {
    const snapshotsDirectory = await ensureStorageDirectory(topicContext, 'snapshots', false);
    if (!snapshotsDirectory) {
      throw new StorageError(
        'Snapshots directory does not exist',
        join(topicContext.topicStoragePath, 'snapshots'),
        undefined,
        'ERR_SNAPSHOT_NOT_FOUND',
      );
    }

    try {
      const bytes = await readStorageFile(snapshotsDirectory, contentHash);
      const actualHash = getContentHash(bytes);
      if (actualHash !== contentHash) {
        throw new StorageError(
          'Snapshot content hash verification failed',
          join(snapshotsDirectory.path, contentHash),
          undefined,
          'ERR_SNAPSHOT_HASH_MISMATCH',
        );
      }
      return bytes;
    } finally {
      await snapshotsDirectory.close();
    }
  } finally {
    await topicContext.close();
  }
}
