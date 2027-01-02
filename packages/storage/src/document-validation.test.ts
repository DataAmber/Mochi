import { constants as fsConstants } from 'node:fs';
import { open, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { validateDocumentFiles } from './document-validation.js';

const roots: string[] = [];

async function createDirectory(prefix: string): Promise<string> {
  const path = await mkdtemp(join(tmpdir(), prefix));
  roots.push(path);
  return path;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

describe.skipIf(process.platform !== 'linux')('openDocumentFile', () => {
  it('does not follow a document symlink substituted after its path was resolved', async () => {
    const topicDirectory = await createDirectory('mochi-topic-');
    const outsideDirectory = await createDirectory('mochi-outside-');
    const outsideFile = join(outsideDirectory, 'secret.md');
    const documentPath = 'notes.md';
    const resolvedPath = resolve(topicDirectory, documentPath);

    await writeFile(outsideFile, 'outside content');
    await writeFile(resolvedPath, 'inside content');

    const topicHandle = await open(
      topicDirectory,
      fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW,
    );
    try {
      // Model replacement after a pathname was resolved but before validation opens it.
      await rm(resolvedPath);
      await symlink(outsideFile, resolvedPath);

      await expect(
        validateDocumentFiles(topicDirectory, topicHandle, [{
          schemaVersion: 1,
          id: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
          topicId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
          path: documentPath,
          format: 'markdown',
          createdAt: '2027-01-01T10:00:00.000Z',
          updatedAt: '2027-01-01T10:00:00.000Z',
        }]),
      ).rejects.toThrow();
    } finally {
      await topicHandle.close();
    }
  });

  it('does not follow an intermediate directory symlink substituted after path resolution', async () => {
    const topicDirectory = await createDirectory('mochi-topic-');
    const outsideDirectory = await createDirectory('mochi-outside-');
    const nestedDirectory = join(topicDirectory, 'nested');
    const outsideFile = join(outsideDirectory, 'secret.md');
    const documentPath = 'nested/notes.md';
    const resolvedPath = resolve(topicDirectory, documentPath);

    await mkdir(nestedDirectory);
    await writeFile(join(nestedDirectory, 'notes.md'), 'inside content');
    await writeFile(outsideFile, 'outside content');

    const topicHandle = await open(
      topicDirectory,
      fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW,
    );
    try {
      // The path string has already been resolved; replace its parent before validation.
      await rm(nestedDirectory, { recursive: true });
      await symlink(outsideDirectory, nestedDirectory, 'dir');

      await expect(
        validateDocumentFiles(topicDirectory, topicHandle, [{
          schemaVersion: 1,
          id: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
          topicId: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
          path: documentPath,
          format: 'markdown',
          createdAt: '2027-01-01T10:00:00.000Z',
          updatedAt: '2027-01-01T10:00:00.000Z',
        }]),
      ).rejects.toThrow();
    } finally {
      await topicHandle.close();
    }
  });
});
