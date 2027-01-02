import { createHash } from 'node:crypto';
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
import { join } from 'node:path';
import type { Topic } from '@mochi/contracts';
import {
  initializeWorkspaceStorage,
  readSnapshot,
  registerTopic,
  StorageError,
  storeSnapshot,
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
  const root = await mkdtemp(join(tmpdir(), 'mochi-snapshots-central-'));
  roots.push(root);
  const context = await initializeWorkspaceStorage(root);
  contexts.push(context);
  await mkdir(join(root, 'alpha'));
  await registerTopic(context, topic, 'alpha');
  return { root, context };
};
const snapshotsPath = (root: string) => join(root, '.mochi', 'topics', topic.id, 'snapshots');
const hash = (content: string): string =>
  createHash('sha256').update(Buffer.from(content, 'utf8')).digest('hex');

afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const supportsSecureStorage = process.platform === 'linux';

describe.skipIf(!supportsSecureStorage)('Workspace-owned Snapshot storage', () => {
  it('stores exact UTF-8 bytes under their SHA-256 hash and reads them back', async () => {
    const { root, context } = await createWorkspace();
    const content = '# Title\r\n你好 🌱\n';
    const contentHash = await storeSnapshot(context, topic.id, content);
    expect(contentHash).toBe(hash(content));
    await expect(readFile(join(snapshotsPath(root), contentHash))).resolves.toEqual(Buffer.from(content, 'utf8'));
    await expect(readSnapshot(context, topic.id, contentHash)).resolves.toEqual(Buffer.from(content, 'utf8'));
  });

  it('is idempotent for identical content and separates different content', async () => {
    const { context } = await createWorkspace();
    const first = await storeSnapshot(context, topic.id, 'same');
    const again = await storeSnapshot(context, topic.id, 'same');
    const different = await storeSnapshot(context, topic.id, 'different');
    expect(again).toBe(first);
    expect(different).not.toBe(first);
  });

  it('rejects unknown Topic IDs, invalid hashes, and missing Snapshot blobs', async () => {
    const { context } = await createWorkspace();
    await expect(readSnapshot(context, '01ARZ3NDEKTSV4RRFFQ69G5FB0', '0'.repeat(64))).rejects.toBeInstanceOf(StorageError);
    await expect(readSnapshot(context, topic.id, '../topic.json')).rejects.toThrow(/hash/i);
    await expect(readSnapshot(context, topic.id, '0'.repeat(64))).rejects.toThrow(/does not exist|not found/i);
  });

  it('does not overwrite an existing blob whose bytes do not match its content address', async () => {
    const { root, context } = await createWorkspace();
    const content = 'expected';
    const contentHash = hash(content);
    await mkdir(snapshotsPath(root));
    await writeFile(join(snapshotsPath(root), contentHash), 'corrupt');

    await expect(storeSnapshot(context, topic.id, content)).rejects.toThrow(/does not match|corrupt/i);
    await expect(readFile(join(snapshotsPath(root), contentHash), 'utf8')).resolves.toBe('corrupt');
    await expect(readSnapshot(context, topic.id, contentHash)).rejects.toThrow(/hash verification/i);
  });

  it('rejects symbolic-link Snapshot blobs and directories', async () => {
    const { root, context } = await createWorkspace();
    const content = 'linked';
    const contentHash = hash(content);
    const outside = join(root, 'outside.txt');
    await writeFile(outside, content);
    await mkdir(snapshotsPath(root));
    await symlink(outside, join(snapshotsPath(root), contentHash));
    await expect(readSnapshot(context, topic.id, contentHash)).rejects.toThrow(/symbolic link/i);

    await rm(snapshotsPath(root), { recursive: true });
    const outsideDirectory = join(root, 'outside-snapshots');
    await mkdir(outsideDirectory);
    await symlink(outsideDirectory, snapshotsPath(root), 'dir');
    await expect(storeSnapshot(context, topic.id, 'new content')).rejects.toBeInstanceOf(StorageError);
  });

  it('converges concurrent writes of identical content on one immutable blob', async () => {
    const { context } = await createWorkspace();
    const content = 'concurrent content';
    const hashes = await Promise.all(
      Array.from({ length: 5 }, () => storeSnapshot(context, topic.id, content)),
    );
    expect(new Set(hashes).size).toBe(1);
    await expect(readSnapshot(context, topic.id, hashes[0]!)).resolves.toEqual(Buffer.from(content, 'utf8'));
  });

  it('keeps Snapshot persistence available after the user-owned Topic directory is removed', async () => {
    const { root, context } = await createWorkspace();
    const content = 'still here';
    const contentHash = await storeSnapshot(context, topic.id, content);
    await rm(join(root, 'alpha'), { recursive: true });

    await expect(readSnapshot(context, topic.id, contentHash)).resolves.toEqual(Buffer.from(content, 'utf8'));
  });
});
