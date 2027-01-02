import { afterEach, describe, expect, it } from 'vitest';
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Topic } from '@mochi/contracts';
import {
  atomicCreateFile,
  ensureStorageDirectory,
  getTopicStorageContext,
  readStorageFile,
} from './topic-storage.js';
import {
  initializeWorkspaceStorage,
  registerTopic,
  StorageError,
} from './index.js';

const topic: Topic = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Alpha',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};
const roots: string[] = [];
const contexts: Array<{ close(): Promise<void> }> = [];
const createWorkspace = async () => {
  const root = await mkdtemp(join(tmpdir(), 'mochi-central-topic-storage-'));
  roots.push(root);
  const context = await initializeWorkspaceStorage(root);
  contexts.push(context);
  await mkdir(join(root, 'alpha'));
  await registerTopic(context, topic, 'alpha');
  return { root, context };
};

afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const supportsSecureStorage = process.platform === 'linux';

describe.skipIf(!supportsSecureStorage)('Workspace-owned Topic storage helpers', () => {
  it('opens the registered central Topic directory without relying on the user Topic folder', async () => {
    const { root, context } = await createWorkspace();
    const topicContext = await getTopicStorageContext(context, topic.id);
    try {
      await rm(join(root, 'alpha'), { recursive: true });
      expect(topicContext.topicId).toBe(topic.id);
      const events = await ensureStorageDirectory(topicContext, 'events', true);
      expect(events?.path).toBe(join(root, '.mochi', 'topics', topic.id, 'events'));
      await events?.close();
    } finally {
      await topicContext.close();
    }
  });

  it('rejects unknown and malformed Topic IDs', async () => {
    const { context } = await createWorkspace();
    await expect(getTopicStorageContext(context, '01ARZ3NDEKTSV4RRFFQ69G5FB0')).rejects.toBeInstanceOf(StorageError);
    await expect(getTopicStorageContext(context, '../topic')).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects a symbolic-link central Topic storage directory', async () => {
    const { root, context } = await createWorkspace();
    const outside = await mkdtemp(join(tmpdir(), 'mochi-outside-topic-'));
    roots.push(outside);
    const centralTopic = join(root, '.mochi', 'topics', topic.id);
    await rm(centralTopic, { recursive: true });
    await symlink(outside, centralTopic, 'dir');

    await expect(getTopicStorageContext(context, topic.id)).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects a symbolic-link Events directory', async () => {
    const { root, context } = await createWorkspace();
    const outside = await mkdtemp(join(tmpdir(), 'mochi-outside-events-'));
    roots.push(outside);
    const topicContext = await getTopicStorageContext(context, topic.id);
    try {
      await symlink(outside, join(root, '.mochi', 'topics', topic.id, 'events'), 'dir');
      await expect(ensureStorageDirectory(topicContext, 'events', true)).rejects.toBeInstanceOf(StorageError);
    } finally {
      await topicContext.close();
    }
  });

  it('rejects non-directory storage entries and non-regular storage files', async () => {
    const { root, context } = await createWorkspace();
    const topicContext = await getTopicStorageContext(context, topic.id);
    try {
      await writeFile(join(root, '.mochi', 'topics', topic.id, 'events'), 'not a directory');
      await expect(ensureStorageDirectory(topicContext, 'events', true)).rejects.toBeInstanceOf(StorageError);
      await rm(join(root, '.mochi', 'topics', topic.id, 'events'));
      const directory = await ensureStorageDirectory(topicContext, 'events', true);
      if (!directory) throw new Error('Events directory was not created');
      try {
        await mkdir(join(directory.descriptorPath, 'event.json'));
        await expect(readStorageFile(directory, 'event.json')).rejects.toBeInstanceOf(StorageError);
      } finally {
        await directory.close();
      }
    } finally {
      await topicContext.close();
    }
  });

  it('rejects symlinked storage files without reading their targets', async () => {
    const { root, context } = await createWorkspace();
    const outside = join(root, 'outside.json');
    await writeFile(outside, 'outside');
    const topicContext = await getTopicStorageContext(context, topic.id);
    const directory = await ensureStorageDirectory(topicContext, 'events', true);
    if (!directory) throw new Error('Events directory was not created');
    try {
      await symlink(outside, join(directory.descriptorPath, 'event.json'));
      await expect(readStorageFile(directory, 'event.json')).rejects.toThrow(/symbolic link/i);
    } finally {
      await directory.close();
      await topicContext.close();
    }
  });

  it('rejects path traversal storage filenames', async () => {
    const { context } = await createWorkspace();
    const topicContext = await getTopicStorageContext(context, topic.id);
    const directory = await ensureStorageDirectory(topicContext, 'events', true);
    if (!directory) throw new Error('Events directory was not created');
    try {
      await expect(atomicCreateFile(directory, '../outside.json', Buffer.from('bad'))).rejects.toBeInstanceOf(StorageError);
      await expect(readStorageFile(directory, '../workspace.json')).rejects.toBeInstanceOf(StorageError);
    } finally {
      await directory.close();
      await topicContext.close();
    }
  });

  it('rejects a detached Events directory after it is moved outside its expected parent', async () => {
    const { root, context } = await createWorkspace();
    const outside = join(root, 'events-held');
    const topicContext = await getTopicStorageContext(context, topic.id);
    const directory = await ensureStorageDirectory(topicContext, 'events', true);
    if (!directory) throw new Error('Events directory was not created');
    try {
      await rename(directory.path, outside);
      await symlink(outside, directory.path, 'dir');
      await expect(atomicCreateFile(directory, 'detached.json', Buffer.from('nope'))).rejects.toBeInstanceOf(StorageError);
      await expect(readFile(join(outside, 'detached.json'))).rejects.toMatchObject({ code: 'ENOENT' });
    } finally {
      await directory.close();
      await topicContext.close();
    }
  });

  it('fails closed if the Workspace-owned .mochi root is replaced', async () => {
    const { root, context } = await createWorkspace();
    const outside = await mkdtemp(join(tmpdir(), 'mochi-outside-root-'));
    roots.push(outside);
    const topicContext = await getTopicStorageContext(context, topic.id);
    const directory = await ensureStorageDirectory(topicContext, 'events', true);
    if (!directory) throw new Error('Events directory was not created');
    try {
      await rename(join(root, '.mochi'), join(root, '.mochi-held'));
      await symlink(outside, join(root, '.mochi'), 'dir');
      await expect(atomicCreateFile(directory, 'detached.json', Buffer.from('nope'))).rejects.toBeInstanceOf(StorageError);
      await expect(readFile(join(root, '.mochi-held', 'topics', topic.id, 'events', 'detached.json'))).rejects.toMatchObject({ code: 'ENOENT' });
    } finally {
      await directory.close();
      await topicContext.close();
    }
  });
});

it('fails closed when secure Workspace storage is unavailable', async () => {
  if (supportsSecureStorage) return;
  const root = await mkdtemp(join(tmpdir(), 'mochi-unsupported-'));
  await expect(initializeWorkspaceStorage(root)).rejects.toMatchObject({
    code: 'ERR_UNSUPPORTED_PLATFORM',
  });
  await rm(root, { recursive: true, force: true });
});
