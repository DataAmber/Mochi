import { createHash } from 'node:crypto';
import { join } from 'node:path';
import {
  atomicCreateFile,
  ensureStorageDirectory,
  getTopicStorageContext,
  readStorageFile,
  StorageError,
} from './topic-storage.js';

const Sha256HashPattern = /^[0-9a-f]{64}$/;

function getContentHash(content: Buffer): string {
  return createHash('sha256').update(content).digest('hex');
}

export async function storeSnapshot(topicDirectoryPath: string, content: string): Promise<string> {
  const context = await getTopicStorageContext(topicDirectoryPath);
  const bytes = Buffer.from(content, 'utf8');
  const contentHash = getContentHash(bytes);
  const snapshotsDirectory = await ensureStorageDirectory(context, 'snapshots', true);
  if (!snapshotsDirectory) {
    throw new StorageError('Unable to create Snapshots directory', join(context.metadataDirectoryPath, 'snapshots'));
  }
  try {
    try {
      await atomicCreateFile(snapshotsDirectory, contentHash, bytes);
      return contentHash;
    } catch (error) {
      if (!(error instanceof StorageError) || error.code !== 'EEXIST') throw error;
      const existing = await readStorageFile(snapshotsDirectory, contentHash);
      if (!existing.equals(bytes)) {
        throw new StorageError('Existing Snapshot blob does not match its content hash', join(snapshotsDirectory.path, contentHash), error);
      }
      return contentHash;
    }
  } finally {
    await snapshotsDirectory.close();
  }
}

export async function readSnapshot(topicDirectoryPath: string, contentHash: string): Promise<Buffer> {
  if (!Sha256HashPattern.test(contentHash)) {
    throw new StorageError('Snapshot content hash must be 64 lowercase hexadecimal characters', join(topicDirectoryPath, '.mochi', 'snapshots', contentHash));
  }
  const context = await getTopicStorageContext(topicDirectoryPath);
  const snapshotsDirectory = await ensureStorageDirectory(context, 'snapshots', false);
  if (!snapshotsDirectory) {
    throw new StorageError('Snapshots directory does not exist', join(context.metadataDirectoryPath, 'snapshots'));
  }
  try {
    const bytes = await readStorageFile(snapshotsDirectory, contentHash);
    const actualHash = getContentHash(bytes);
    if (actualHash !== contentHash) {
      throw new StorageError('Snapshot content hash verification failed', join(snapshotsDirectory.path, contentHash));
    }
    return bytes;
  } finally {
    await snapshotsDirectory.close();
  }
}
