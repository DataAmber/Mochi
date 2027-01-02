import { afterEach, describe, expect, it } from 'vitest';
import {
  lstat,
  mkdir,
  mkdtemp,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  initializeWorkspaceStorage,
  openWorkspaceStorage,
  readWorkspaceRegistry,
  StorageError,
} from './index.js';

const roots: string[] = [];
const createRoot = async (): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'mochi-workspace-storage-'));
  roots.push(root);
  return root;
};

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const supportsSecureStorage = process.platform === 'linux';

describe.skipIf(!supportsSecureStorage)('Workspace storage root', () => {
  it('initializes an absent Workspace .mochi directory and empty registry', async () => {
    const root = await createRoot();
    const context = await initializeWorkspaceStorage(root);
    try {
      const registry = await readWorkspaceRegistry(context);
      expect(registry).toEqual({ schemaVersion: 1, topics: [] });
      const storageStats = await lstat(join(root, '.mochi'));
      const topicsStats = await lstat(join(root, '.mochi', 'topics'));
      expect(storageStats.isDirectory()).toBe(true);
      expect(topicsStats.isDirectory()).toBe(true);
    } finally {
      await context.close();
    }
  });

  it('opens an initialized Workspace repeatedly without changing its registry', async () => {
    const root = await createRoot();
    const initialized = await initializeWorkspaceStorage(root);
    await initialized.close();

    const first = await openWorkspaceStorage(root);
    const second = await openWorkspaceStorage(root);
    try {
      await expect(readWorkspaceRegistry(first)).resolves.toEqual({
        schemaVersion: 1,
        topics: [],
      });
      await expect(readWorkspaceRegistry(second)).resolves.toEqual({
        schemaVersion: 1,
        topics: [],
      });
    } finally {
      await Promise.all([first.close(), second.close()]);
    }
  });

  it('rejects a symbolic-link Workspace .mochi directory', async () => {
    const root = await createRoot();
    const outside = await createRoot();
    await mkdir(join(outside, 'topics'));
    await writeFile(join(outside, 'workspace.json'), JSON.stringify({ schemaVersion: 1, topics: [] }));
    await symlink(outside, join(root, '.mochi'), 'dir');

    await expect(openWorkspaceStorage(root)).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects a regular file in place of Workspace .mochi', async () => {
    const root = await createRoot();
    await writeFile(join(root, '.mochi'), 'not a directory');
    await expect(openWorkspaceStorage(root)).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects a symbolic-link topics directory', async () => {
    const root = await createRoot();
    const outside = await createRoot();
    await mkdir(join(root, '.mochi'));
    await symlink(outside, join(root, '.mochi', 'topics'), 'dir');

    await expect(openWorkspaceStorage(root)).rejects.toBeInstanceOf(StorageError);
  });

  it('does not initialize over an existing but incomplete .mochi directory', async () => {
    const root = await createRoot();
    await mkdir(join(root, '.mochi'));
    await expect(initializeWorkspaceStorage(root)).rejects.toBeInstanceOf(StorageError);
    await expect(lstat(join(root, '.mochi', 'workspace.json'))).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('rejects a Workspace path that is a regular file', async () => {
    const root = await createRoot();
    const filePath = join(root, 'not-a-workspace');
    await writeFile(filePath, 'not a directory');
    await expect(openWorkspaceStorage(filePath)).rejects.toBeInstanceOf(StorageError);
  });
});

it('fails closed when secure descriptor-relative operations are unavailable', async () => {
  if (supportsSecureStorage) return;
  const root = await createRoot();
  await expect(openWorkspaceStorage(root)).rejects.toMatchObject({
    code: 'ERR_UNSUPPORTED_PLATFORM',
  });
});
