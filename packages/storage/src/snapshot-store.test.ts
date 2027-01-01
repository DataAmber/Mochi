import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSnapshot, storeSnapshot } from './index.js';
import { StorageError } from './topic-storage.js';

const topic = { schemaVersion: 1, id: '01ARZ3NDEKTSV4RRFFQ69G5FAV', name: 'Alpha', createdAt: '2027-01-01T10:00:00.000Z', updatedAt: '2027-01-01T10:00:00.000Z' };
const roots: string[] = [];
const createTopic = async (): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'mochi-snapshots-'));
  roots.push(root);
  const topicPath = join(root, 'alpha');
  const metadata = join(topicPath, '.mochi');
  await mkdir(metadata, { recursive: true });
  await writeFile(join(metadata, 'topic.json'), JSON.stringify(topic));
  return topicPath;
};
const hash = (content: string): string => createHash('sha256').update(Buffer.from(content, 'utf8')).digest('hex');
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const supportsSecureStorage = process.platform === 'linux' || process.platform === 'darwin';

describe.skipIf(!supportsSecureStorage)('Snapshot storage', () => {
  it('stores exact UTF-8 bytes under their SHA-256 hash and reads them back', async () => {
    const topicPath = await createTopic();
    const content = '# Title\r\n你好 🌱\n';
    const contentHash = await storeSnapshot(topicPath, content);
    expect(contentHash).toBe(hash(content));
    await expect(readFile(join(topicPath, '.mochi', 'snapshots', contentHash))).resolves.toEqual(Buffer.from(content, 'utf8'));
    await expect(readSnapshot(topicPath, contentHash)).resolves.toEqual(Buffer.from(content, 'utf8'));
  });

  it('is idempotent for identical content and separates different content', async () => {
    const topicPath = await createTopic();
    const first = await storeSnapshot(topicPath, 'same');
    const again = await storeSnapshot(topicPath, 'same');
    const different = await storeSnapshot(topicPath, 'different');
    expect(again).toBe(first);
    expect(different).not.toBe(first);
  });

  it('rejects invalid hashes and missing Snapshot blobs', async () => {
    const topicPath = await createTopic();
    await expect(readSnapshot(topicPath, '../topic.json')).rejects.toThrow(/hash/i);
    await expect(readSnapshot(topicPath, '0'.repeat(64))).rejects.toThrow();
  });

  it('rejects an existing blob whose bytes do not match its content address', async () => {
    const topicPath = await createTopic();
    const content = 'expected';
    const contentHash = hash(content);
    const snapshots = join(topicPath, '.mochi', 'snapshots');
    await mkdir(snapshots);
    await writeFile(join(snapshots, contentHash), 'corrupt');
    await expect(storeSnapshot(topicPath, content)).rejects.toThrow(/corrupt|hash|match/i);
    await expect(readFile(join(snapshots, contentHash), 'utf8')).resolves.toBe('corrupt');
    await expect(readSnapshot(topicPath, contentHash)).rejects.toThrow(/corrupt|hash|match/i);
  });

  it('rejects a symbolic-link Snapshot blob', async () => {
    const topicPath = await createTopic();
    const content = 'linked';
    const contentHash = hash(content);
    const snapshots = join(topicPath, '.mochi', 'snapshots');
    await mkdir(snapshots);
    const outside = join(topicPath, 'outside.txt');
    await writeFile(outside, content);
    await symlink(outside, join(snapshots, contentHash));
    await expect(readSnapshot(topicPath, contentHash)).rejects.toThrow(/symbolic link/i);
  });

  it('rejects a symbolic-link Snapshots directory', async () => {
    const topicPath = await createTopic();
    const outside = join(topicPath, 'outside-snapshots');
    await mkdir(outside);
    await symlink(outside, join(topicPath, '.mochi', 'snapshots'), 'dir');
    await expect(storeSnapshot(topicPath, 'content')).rejects.toBeInstanceOf(StorageError);
  });

  it('converges concurrent writes of identical content on one immutable blob', async () => {
    const topicPath = await createTopic();
    const content = 'concurrent content';
    const hashes = await Promise.all(Array.from({ length: 5 }, () => storeSnapshot(topicPath, content)));
    expect(new Set(hashes).size).toBe(1);
    await expect(readSnapshot(topicPath, hashes[0]!)).resolves.toEqual(Buffer.from(content, 'utf8'));
  });
});
