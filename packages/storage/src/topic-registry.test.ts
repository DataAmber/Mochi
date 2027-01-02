import { afterEach, describe, expect, it } from 'vitest';
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import type { Topic } from '@mochi/contracts';
import { join } from 'node:path';
import {
  initializeWorkspaceStorage,
  registerTopic,
  readWorkspaceRegistry,
  StorageError,
} from './index.js';

const topic: Topic = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Research',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};
const duplicateTopic: Topic = { ...topic, id: '01ARZ3NDEKTSV4RRFFQ69G5FAW', name: 'Duplicate' };

const roots: string[] = [];
const contexts: Array<{ close(): Promise<void> }> = [];
const createWorkspace = async (): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'mochi-topic-registry-'));
  roots.push(root);
  return root;
};
const createStorage = async (root: string) => {
  const context = await initializeWorkspaceStorage(root);
  contexts.push(context);
  return context;
};

afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const supportsSecureStorage = process.platform === 'linux';

describe.skipIf(!supportsSecureStorage)('registerTopic', () => {
  it('stores Topic metadata centrally and leaves the Topic directory user-owned', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    const topicDirectory = join(root, 'research');
    await mkdir(topicDirectory);
    await writeFile(join(topicDirectory, 'notes.md'), '# Keep these bytes');

    await registerTopic(context, topic, 'research');

    await expect(
      readFile(join(root, '.mochi', 'topics', topic.id, 'topic.json'), 'utf8'),
    ).resolves.toBe(JSON.stringify(topic));
    await expect(
      readFile(join(topicDirectory, 'notes.md'), 'utf8'),
    ).resolves.toBe('# Keep these bytes');
    await expect(
      import('node:fs/promises').then(({ lstat }) => lstat(join(topicDirectory, '.mochi'))),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('rejects duplicate Topic IDs', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await mkdir(join(root, 'research'));
    await registerTopic(context, topic, 'research');
    await mkdir(join(root, 'another'));

    await expect(registerTopic(context, topic, 'another')).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects duplicate directory names', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await mkdir(join(root, 'research'));
    await registerTopic(context, topic, 'research');
    await mkdir(join(root, 'another'));

    await expect(
      registerTopic(context, duplicateTopic, 'research'),
    ).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects a symbolic-link Topic directory', async () => {
    const root = await createWorkspace();
    const outside = await createWorkspace();
    const context = await createStorage(root);
    await symlink(outside, join(root, 'research'), 'dir');

    await expect(registerTopic(context, topic, 'research')).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects a nested directory path instead of a direct-child name', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await mkdir(join(root, 'parent', 'nested'), { recursive: true });

    await expect(registerTopic(context, topic, 'parent/nested')).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects malformed Topic metadata before creating central records', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await mkdir(join(root, 'research'));

    await expect(
      registerTopic(context, { ...topic, schemaVersion: 2 } as unknown as Topic, 'research'),
    ).rejects.toBeInstanceOf(StorageError);
  });

  it('serializes concurrent Topic registrations without losing either entry', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await mkdir(join(root, 'research'));
    await mkdir(join(root, 'another'));

    await Promise.all([
      registerTopic(context, topic, 'research'),
      registerTopic(context, duplicateTopic, 'another'),
    ]);

    const registry = await readWorkspaceRegistry(context);
    expect(registry.topics.map((item) => item.topicId).sort()).toEqual([
      topic.id,
      duplicateTopic.id,
    ].sort());
  });

  it('does not overwrite an existing central Topic record', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await mkdir(join(root, 'research'));
    await registerTopic(context, topic, 'research');

    await expect(registerTopic(context, topic, 'research')).rejects.toBeInstanceOf(StorageError);
    await expect(
      readFile(join(root, '.mochi', 'topics', topic.id, 'topic.json'), 'utf8'),
    ).resolves.toBe(JSON.stringify(topic));
  });
});
