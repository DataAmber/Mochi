import { afterEach, describe, expect, it } from 'vitest';
import { mkdir, readFile, readdir, rename, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  atomicCreateFile,
  ensureStorageDirectory,
  getTopicStorageContext,
  readStorageFile,
  StorageError,
} from './topic-storage.js';

const topic = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Alpha',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};
const roots: string[] = [];
const createRoot = async (): Promise<string> => {
  const { mkdtemp } = await import('node:fs/promises');
  const root = await mkdtemp(join(tmpdir(), 'mochi-storage-'));
  roots.push(root);
  return root;
};
const createTopic = async (root: string): Promise<string> => {
  const topicPath = join(root, 'alpha');
  const metadataPath = join(topicPath, '.mochi');
  await mkdir(metadataPath, { recursive: true });
  await writeFile(join(metadataPath, 'topic.json'), JSON.stringify(topic));
  return topicPath;
};

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const supportsSecureStorage = process.platform === 'linux' || process.platform === 'darwin';

describe.skipIf(!supportsSecureStorage)('Topic storage helpers', () => {
  it('resolves valid Topic metadata through a no-follow file handle', async () => {
    const root = await createRoot();
    const topicPath = await createTopic(root);
    const context = await getTopicStorageContext(topicPath);
    expect(context.topic.id).toBe(topic.id);
    expect(context.topicDirectoryPath).toBe(topicPath);
    expect(context.metadataDirectoryPath).toBe(join(topicPath, '.mochi'));
  });

  it('rejects a Topic directory without valid metadata', async () => {
    const root = await createRoot();
    const topicPath = join(root, 'missing');
    await mkdir(topicPath);
    await expect(getTopicStorageContext(topicPath)).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects a symbolic-link .mochi directory', async () => {
    const root = await createRoot();
    const outside = await createRoot();
    const topicPath = join(root, 'alpha');
    await mkdir(topicPath);
    await createTopic(outside);
    await symlink(join(outside, 'alpha', '.mochi'), join(topicPath, '.mochi'), 'dir');
    await expect(getTopicStorageContext(topicPath)).rejects.toBeInstanceOf(StorageError);
  });

  it('never accepts metadata read through a concurrently substituted symlink', async () => {
    const root = await createRoot();
    const outside = await createRoot();
    const topicPath = await createTopic(root);
    const metadataPath = join(topicPath, '.mochi', 'topic.json');
    const outsideMetadata = join(outside, 'outside-topic.json');
    const replacement = join(topicPath, '.mochi', 'topic.original');
    await writeFile(outsideMetadata, JSON.stringify({ ...topic, id: '01ARZ3NDEKTSV4RRFFQ69G5FAWW', name: 'Outside' }));

    let swapping = true;
    const swap = async (): Promise<void> => {
      while (swapping) {
        let originalMoved = false;
        try {
          await rename(metadataPath, replacement);
          originalMoved = true;
          await symlink(outsideMetadata, metadataPath);
          await rm(metadataPath);
          await rename(replacement, metadataPath);
          originalMoved = false;
        } catch {
          if (originalMoved) {
            await rm(metadataPath, { force: true });
            await rename(replacement, metadataPath);
          }
        }
      }
    };
    const swapTask = swap();
    try {
      const results = await Promise.all(Array.from({ length: 30 }, async () => {
        try {
          return await getTopicStorageContext(topicPath);
        } catch (error) {
          expect(error).toBeInstanceOf(StorageError);
          return undefined;
        }
      }));
      for (const result of results) {
        if (result) expect(result.topic.name).toBe('Alpha');
      }
    } finally {
      swapping = false;
      await swapTask;
    }
  });

  it('rejects a symbolic-link storage file without reading its target', async () => {
    const root = await createRoot();
    const topicPath = await createTopic(root);
    const context = await getTopicStorageContext(topicPath);
    const directory = await ensureStorageDirectory(context, 'events', true);
    if (!directory) throw new Error('Events directory was not created');
    try {
      const outside = join(root, 'outside.txt');
      await writeFile(outside, 'outside');
      await symlink(outside, join(directory.descriptorPath, 'event.json'));
      await expect(readStorageFile(directory, 'event.json')).rejects.toThrow(/symbolic link/i);
    } finally {
      await directory.close();
    }
  });

  it('keeps atomic publication bound to the validated directory after its pathname is replaced', async () => {
    const root = await createRoot();
    const topicPath = await createTopic(root);
    const context = await getTopicStorageContext(topicPath);
    const directory = await ensureStorageDirectory(context, 'events', true);
    if (!directory) throw new Error('Events directory was not created');
    const outside = join(root, 'outside');
    const moved = join(root, 'events-held');
    await mkdir(outside);
    try {
      await rename(directory.path, moved);
      await symlink(outside, directory.path, 'dir');
      await atomicCreateFile(directory, 'anchored.json', Buffer.from('anchored'));
      await expect(readFile(join(moved, 'anchored.json'), 'utf8')).resolves.toBe('anchored');
      await expect(readdir(outside)).resolves.toEqual([]);
    } finally {
      await directory.close();
    }
  });

  it('publishes create-only files and removes temporary files', async () => {
    const root = await createRoot();
    const topicPath = await createTopic(root);
    const context = await getTopicStorageContext(topicPath);
    const directory = await ensureStorageDirectory(context, 'events', true);
    if (!directory) throw new Error('Events directory was not created');
    try {
      await atomicCreateFile(directory, 'event.json', Buffer.from('first'));
      await expect(atomicCreateFile(directory, 'event.json', Buffer.from('second'))).rejects.toMatchObject({ code: 'EEXIST' });
      await expect(readFile(join(directory.path, 'event.json'), 'utf8')).resolves.toBe('first');
      await expect(readdir(directory.descriptorPath)).resolves.toEqual(['event.json']);
    } finally {
      await directory.close();
    }
  });

});

it('fails closed when descriptor-relative filesystem access is unavailable', async () => {
  if (supportsSecureStorage) return;
  const root = await createRoot();
  const topicPath = await createTopic(root);
  await expect(getTopicStorageContext(topicPath)).rejects.toMatchObject({ code: 'ERR_UNSUPPORTED_PLATFORM' });
});
