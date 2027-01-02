import { afterEach, describe, expect, it } from 'vitest';
import {
  mkdir,
  mkdtemp,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Topic } from '@mochi/contracts';
import {
  initializeWorkspaceStorage,
  readWorkspaceRegistry,
  reconcileWorkspace,
  registerTopic,
  relinkTopicDirectory,
  writeWorkspaceRegistry,
} from './index.js';
import { findUniqueIdentityMatch } from './workspace-reconciliation.js';

const topicA: Topic = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Alpha',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};
const topicB: Topic = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
  name: 'Beta',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};

const roots: string[] = [];
const contexts: Array<{ close(): Promise<void> }> = [];
const createWorkspace = async (): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'mochi-reconcile-'));
  roots.push(root);
  return root;
};
const createStorage = async (root: string) => {
  const context = await initializeWorkspaceStorage(root);
  contexts.push(context);
  return context;
};
const register = async (
  root: string,
  context: Awaited<ReturnType<typeof initializeWorkspaceStorage>>,
  topic: Topic,
  directoryName: string,
): Promise<void> => {
  await mkdir(join(root, directoryName), { recursive: true });
  await registerTopic(context, topic, directoryName);
};
const addDocument = async (
  root: string,
  topic: Topic,
  directoryName: string,
  path: string,
): Promise<void> => {
  const id = '01ARZ3NDEKTSV4RRFFQ69G5FAX';
  const record = {
    schemaVersion: 1,
    id,
    topicId: topic.id,
    path,
    format: 'markdown',
    createdAt: '2027-01-01T10:00:00.000Z',
    updatedAt: '2027-01-01T10:00:00.000Z',
  };
  await writeFile(join(root, directoryName, path), '# content');
  await writeFile(
    join(root, '.mochi', 'topics', topic.id, 'documents', `${id}.json`),
    JSON.stringify(record),
  );
};

afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const supportsSecureStorage = process.platform === 'linux';

describe.skipIf(!supportsSecureStorage)('Workspace reconciliation', () => {
  it('leaves an unchanged registered directory and its identity untouched', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, topicA, 'alpha');

    const before = await readWorkspaceRegistry(context);
    const result = await reconcileWorkspace(context);
    const after = await readWorkspaceRegistry(context);

    expect(result.updatedTopics).toEqual([]);
    expect(result.unavailableTopics).toEqual([]);
    expect(after).toEqual(before);
  });

  it('reconciles one unambiguous directory rename using filesystem identity', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, topicA, 'alpha');
    await addDocument(root, topicA, 'alpha', 'spec.md');
    await rename(join(root, 'alpha'), join(root, 'renamed'));

    const result = await reconcileWorkspace(context);
    const registry = await readWorkspaceRegistry(context);

    expect(result.updatedTopics).toEqual([
      { topicId: topicA.id, previousDirectoryName: 'alpha', directoryName: 'renamed' },
    ]);
    expect(result.unavailableTopics).toEqual([]);
    expect(registry.topics[0]).toMatchObject({
      topicId: topicA.id,
      directoryName: 'renamed',
    });
  });

  it('reconciles a rename performed while the application was closed', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, topicA, 'alpha');
    await rename(join(root, 'alpha'), join(root, 'after-restart'));

    const result = await reconcileWorkspace(context);
    expect(result.updatedTopics[0]).toMatchObject({
      topicId: topicA.id,
      previousDirectoryName: 'alpha',
      directoryName: 'after-restart',
    });
  });

  it('keeps a Topic moved outside the Workspace unavailable without deleting central data', async () => {
    const root = await createWorkspace();
    const outside = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, topicA, 'alpha');
    await rename(join(root, 'alpha'), join(outside, 'alpha'));

    const result = await reconcileWorkspace(context);
    const registry = await readWorkspaceRegistry(context);

    expect(result.updatedTopics).toEqual([]);
    expect(result.unavailableTopics).toEqual([
      { topicId: topicA.id, directoryName: 'alpha', reason: 'missing-directory' },
    ]);
    expect(registry.topics[0]?.topicId).toBe(topicA.id);
  });

  it('does not discover a Topic moved into a nested directory', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, topicA, 'alpha');
    await mkdir(join(root, 'nested'));
    await rename(join(root, 'alpha'), join(root, 'nested', 'alpha'));

    const result = await reconcileWorkspace(context);
    expect(result.updatedTopics).toEqual([]);
    expect(result.unavailableTopics[0]).toMatchObject({
      topicId: topicA.id,
      reason: 'missing-directory',
    });
  });

  it('requires manual relinking when stored filesystem identity is unavailable', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, topicA, 'alpha');
    const registry = await readWorkspaceRegistry(context);
    await writeWorkspaceRegistry(context, {
      schemaVersion: 1,
      topics: registry.topics.map((item) => ({ ...item, filesystemIdentity: null })),
    });
    await rename(join(root, 'alpha'), join(root, 'renamed'));

    const result = await reconcileWorkspace(context);
    expect(result.updatedTopics).toEqual([]);
    expect(result.unavailableTopics[0]).toMatchObject({
      topicId: topicA.id,
      reason: 'needs-relink',
    });
  });

  it('does not use a symlink as a rename candidate', async () => {
    const root = await createWorkspace();
    const outside = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, topicA, 'alpha');
    await rename(join(root, 'alpha'), join(outside, 'alpha'));
    await symlink(join(outside, 'alpha'), join(root, 'renamed'), 'dir');

    const result = await reconcileWorkspace(context);
    expect(result.updatedTopics).toEqual([]);
    expect(result.unavailableTopics[0]).toMatchObject({
      topicId: topicA.id,
      reason: 'missing-directory',
    });
  });

  it('does not claim a directory name already registered to another Topic', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, topicA, 'alpha');
    await register(root, context, topicB, 'beta');
    await rename(join(root, 'beta'), join(root, 'beta-old'));
    await rename(join(root, 'alpha'), join(root, 'beta'));

    const result = await reconcileWorkspace(context);
    const registry = await readWorkspaceRegistry(context);

    expect(result.updatedTopics).toEqual([
      { topicId: topicB.id, previousDirectoryName: 'beta', directoryName: 'beta-old' },
    ]);
    expect(registry.topics.find((item) => item.topicId === topicA.id)?.directoryName).toBe('alpha');
  });

  it('does not auto-rename to a candidate whose known Document is missing', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, topicA, 'alpha');
    await addDocument(root, topicA, 'alpha', 'missing.md');
    await rm(join(root, 'alpha', 'missing.md'));
    await rename(join(root, 'alpha'), join(root, 'renamed'));

    const result = await reconcileWorkspace(context);
    const registry = await readWorkspaceRegistry(context);

    expect(result.updatedTopics).toEqual([]);
    expect(result.unavailableTopics[0]).toMatchObject({
      topicId: topicA.id,
      reason: 'needs-relink',
    });
    expect(registry.topics[0]?.directoryName).toBe('alpha');
  });

  it('relinks a Topic only after validating the explicitly selected directory and Documents', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, topicA, 'alpha');
    await addDocument(root, topicA, 'alpha', 'spec.md');
    await rename(join(root, 'alpha'), join(root, 'chosen'));

    await relinkTopicDirectory(context, topicA.id, 'chosen');

    const registry = await readWorkspaceRegistry(context);
    expect(registry.topics[0]).toMatchObject({
      topicId: topicA.id,
      directoryName: 'chosen',
    });
  });

  it('rejects unknown Topic IDs, nested paths, symlinks, and directories owned by another Topic', async () => {
    const root = await createWorkspace();
    const outside = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, topicA, 'alpha');
    await register(root, context, topicB, 'beta');
    await mkdir(join(root, 'nested'), { recursive: true });
    await symlink(outside, join(root, 'linked'), 'dir');

    await expect(relinkTopicDirectory(context, '01ARZ3NDEKTSV4RRFFQ69G5FB0', 'alpha')).rejects.toThrow();
    await expect(relinkTopicDirectory(context, topicA.id, 'nested/child')).rejects.toThrow();
    await expect(relinkTopicDirectory(context, topicA.id, 'linked')).rejects.toThrow();
    await expect(relinkTopicDirectory(context, topicA.id, 'beta')).rejects.toThrow();
  });

  it('requires relink candidates to contain every known Markdown Document', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, topicA, 'alpha');
    await addDocument(root, topicA, 'alpha', 'missing.md');
    await rm(join(root, 'alpha', 'missing.md'));

    await expect(relinkTopicDirectory(context, topicA.id, 'alpha')).rejects.toThrow(/missing/i);
  });
});

describe('findUniqueIdentityMatch', () => {
  it('returns no match or an explicit ambiguous result rather than guessing', () => {
    const identity = { dev: '1', ino: '2' };
    expect(findUniqueIdentityMatch([], identity, new Set())).toEqual({ kind: 'none' });
    expect(findUniqueIdentityMatch([
      { name: 'one', identity },
      { name: 'two', identity },
    ], identity, new Set())).toEqual({ kind: 'ambiguous', candidateDirectoryNames: ['one', 'two'] });
  });
});
