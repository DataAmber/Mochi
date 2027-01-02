import { afterEach, describe, expect, it } from 'vitest';
import {
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Topic, WorkspaceRegistry } from '@mochi/contracts';
import {
  initializeWorkspaceStorage,
  openWorkspaceStorage,
  readWorkspaceRegistry,
  registerTopic,
  StorageError,
  writeWorkspaceRegistry,
} from './index.js';
import { isSecureWorkspaceStoragePlatform } from './workspace-storage.js';

const roots: string[] = [];
const createRoot = async (): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'mochi-workspace-registry-'));
  roots.push(root);
  return root;
};

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const supportsSecureStorage = process.platform === 'linux';
const topicId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const registryA: WorkspaceRegistry = {
  schemaVersion: 1,
  topics: [{ topicId, directoryName: 'alpha', filesystemIdentity: { dev: '1', ino: '2' } }],
};
const registryB: WorkspaceRegistry = {
  schemaVersion: 1,
  topics: [{ topicId, directoryName: 'beta', filesystemIdentity: null }],
};

describe.skipIf(!supportsSecureStorage)('Workspace registry persistence', () => {
  it('rejects a missing registry in an existing Workspace storage root', async () => {
    const root = await createRoot();
    await mkdir(join(root, '.mochi', 'topics'), { recursive: true });
    const context = await openWorkspaceStorage(root);
    try {
      await expect(readWorkspaceRegistry(context)).rejects.toBeInstanceOf(StorageError);
    } finally {
      await context.close();
    }
  });

  it('rejects malformed registry JSON', async () => {
    const root = await createRoot();
    const context = await initializeWorkspaceStorage(root);
    try {
      await writeFile(join(root, '.mochi', 'workspace.json'), '{');
      await expect(readWorkspaceRegistry(context)).rejects.toBeInstanceOf(StorageError);
    } finally {
      await context.close();
    }
  });

  it('rejects a non-regular registry entry', async () => {
    const root = await createRoot();
    const context = await initializeWorkspaceStorage(root);
    try {
      await rm(join(root, '.mochi', 'workspace.json'));
      await mkdir(join(root, '.mochi', 'workspace.json'));
      await expect(readWorkspaceRegistry(context)).rejects.toBeInstanceOf(StorageError);
    } finally {
      await context.close();
    }
  });

  it('rejects a symbolic-link registry file', async () => {
    const root = await createRoot();
    const outside = await createRoot();
    const context = await initializeWorkspaceStorage(root);
    try {
      await writeFile(join(outside, 'registry.json'), JSON.stringify(registryA));
      await rm(join(root, '.mochi', 'workspace.json'));
      await symlink(join(outside, 'registry.json'), join(root, '.mochi', 'workspace.json'));
      await expect(readWorkspaceRegistry(context)).rejects.toBeInstanceOf(StorageError);
    } finally {
      await context.close();
    }
  });

  it('atomically replaces a complete registry without leaving temporary files', async () => {
    const root = await createRoot();
    const context = await initializeWorkspaceStorage(root);
    try {
      await writeWorkspaceRegistry(context, registryA);
      await writeWorkspaceRegistry(context, registryB);
      await expect(readWorkspaceRegistry(context)).resolves.toEqual(registryB);
      await expect(readdir(join(root, '.mochi'))).resolves.toEqual([
        'topics',
        'workspace.json',
      ]);
      const source = await readFile(join(root, '.mochi', 'workspace.json'), 'utf8');
      expect(JSON.parse(source)).toEqual(registryB);
    } finally {
      await context.close();
    }
  });

  it('cleans up its temporary file when registry replacement is rejected', async () => {
    const root = await createRoot();
    const context = await initializeWorkspaceStorage(root);
    try {
      await rm(join(root, '.mochi', 'workspace.json'));
      await mkdir(join(root, '.mochi', 'workspace.json'));
      await expect(writeWorkspaceRegistry(context, registryA)).rejects.toBeInstanceOf(StorageError);
      await expect(readdir(join(root, '.mochi'))).resolves.toEqual([
        'topics',
        'workspace.json',
      ]);
    } finally {
      await context.close();
    }
  });

  it('rejects an invalid registry before changing the persisted value', async () => {
    const root = await createRoot();
    const context = await initializeWorkspaceStorage(root);
    try {
      const invalid = { schemaVersion: 2, topics: [] } as unknown as WorkspaceRegistry;
      await expect(writeWorkspaceRegistry(context, invalid)).rejects.toBeInstanceOf(StorageError);
      await expect(readWorkspaceRegistry(context)).resolves.toEqual({
        schemaVersion: 1,
        topics: [],
      });
    } finally {
      await context.close();
    }
  });

  it('serializes Topic registration across separate contexts for the same Workspace', async () => {
    const root = await createRoot();
    const firstContext = await initializeWorkspaceStorage(root);
    const secondContext = await openWorkspaceStorage(root);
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
    try {
      await mkdir(join(root, 'alpha'));
      await mkdir(join(root, 'beta'));
      await Promise.all([
        registerTopic(firstContext, topicA, 'alpha'),
        registerTopic(secondContext, topicB, 'beta'),
      ]);

      const registry = await readWorkspaceRegistry(firstContext);
      expect(registry.topics.map((item) => item.topicId).sort()).toEqual([
        topicA.id,
        topicB.id,
      ].sort());
    } finally {
      await Promise.all([firstContext.close(), secondContext.close()]);
    }
  });

  it('serializes concurrent registry replacements within one process', async () => {
    const root = await createRoot();
    const context = await initializeWorkspaceStorage(root);
    try {
      await Promise.all([
        writeWorkspaceRegistry(context, registryA),
        writeWorkspaceRegistry(context, registryB),
      ]);
      const result = await readWorkspaceRegistry(context);
      expect([registryA, registryB]).toContainEqual(result);
    } finally {
      await context.close();
    }
  });
});

describe('secure Workspace storage platform guard', () => {
  it('enables descriptor-relative storage only on Linux with required flags', () => {
    expect(isSecureWorkspaceStoragePlatform('linux', true, true)).toBe(true);
    expect(isSecureWorkspaceStoragePlatform('linux', false, true)).toBe(false);
    expect(isSecureWorkspaceStoragePlatform('linux', true, false)).toBe(false);
    expect(isSecureWorkspaceStoragePlatform('darwin', true, true)).toBe(false);
    expect(isSecureWorkspaceStoragePlatform('win32', true, true)).toBe(false);
  });
});
