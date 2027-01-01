import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { atomicCreateFile, getTopicStorageContext, StorageError } from './topic-storage.js';

const topic = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Alpha',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};
const roots: string[] = [];
const createRoot = async (): Promise<string> => {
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

describe('Topic storage helpers', () => {
  it('resolves a valid Topic and its canonical metadata directory', async () => {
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
    await expect(getTopicStorageContext(topicPath)).rejects.toThrow(/symbolic link/i);
  });

  it('publishes a file atomically without replacing an existing destination', async () => {
    const root = await createRoot();
    const directory = join(root, 'events');
    await mkdir(directory);
    await atomicCreateFile(directory, 'event.json', Buffer.from('first'));
    await expect(atomicCreateFile(directory, 'event.json', Buffer.from('second'))).rejects.toMatchObject({ code: 'EEXIST' });
    await expect(readFile(join(directory, 'event.json'), 'utf8')).resolves.toBe('first');
    await expect((await import('node:fs/promises')).readdir(directory)).resolves.toEqual(['event.json']);
  });
});
