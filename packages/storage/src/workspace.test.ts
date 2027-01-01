import { afterEach, describe, expect, it } from 'vitest';
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadWorkspace } from './index.js';

const topicA = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Alpha',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};

const topicB = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
  name: 'Beta',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};

const createWorkspace = async (): Promise<string> =>
  mkdtemp(join(tmpdir(), 'mochi-workspace-'));

const writeTopic = async (
  workspacePath: string,
  directoryName: string,
  topic: typeof topicA,
  documents: Array<{ id: string; path: string }> = [],
): Promise<void> => {
  const topicPath = join(workspacePath, directoryName);
  const metadataPath = join(topicPath, '.mochi');
  const documentsPath = join(metadataPath, 'documents');

  await mkdir(documentsPath, { recursive: true });
  await writeFile(join(metadataPath, 'topic.json'), JSON.stringify(topic));

  for (const document of documents) {
    const record = {
      schemaVersion: 1,
      id: document.id,
      topicId: topic.id,
      path: document.path,
      format: 'markdown',
      createdAt: '2027-01-01T10:00:00.000Z',
      updatedAt: '2027-01-01T10:00:00.000Z',
    };
    await writeFile(join(topicPath, document.path), '# content');
    await writeFile(
      join(documentsPath, `${document.id}.json`),
      JSON.stringify(record),
    );
  }
};

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((path) =>
      rm(path, { recursive: true, force: true }),
    ),
  );
});

describe('loadWorkspace', () => {
  it('loads an empty Workspace and ignores ordinary directories', async () => {
    const workspacePath = await createWorkspace();
    temporaryDirectories.push(workspacePath);
    await mkdir(join(workspacePath, 'ordinary-folder'));

    await expect(loadWorkspace(workspacePath)).resolves.toEqual({
      rootPath: workspacePath,
      topics: [],
    });
  });

  it('loads Topic and Document metadata in deterministic order', async () => {
    const workspacePath = await createWorkspace();
    temporaryDirectories.push(workspacePath);

    await writeTopic(workspacePath, 'zeta', topicB, [
      {
        id: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
        path: 'zeta.md',
      },
      {
        id: '01ARZ3NDEKTSV4RRFFQ69G5FAY',
        path: 'alpha.md',
      },
    ]);
    await writeTopic(workspacePath, 'alpha', topicA, [
      {
        id: '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
        path: 'readme.md',
      },
    ]);

    const result = await loadWorkspace(workspacePath);

    expect(result.rootPath).toBe(workspacePath);
    expect(result.topics.map(({ topic }) => topic.name)).toEqual([
      'Alpha',
      'Beta',
    ]);
    expect(
      result.topics[1]?.documents.map(({ document }) => document.path),
    ).toEqual(['alpha.md', 'zeta.md']);
    expect(
      result.topics[1]?.documents.every(({ filePath }) =>
        filePath.startsWith(join(workspacePath, 'zeta')),
      ),
    ).toBe(true);
    expect(
      'content' in (result.topics[1]?.documents[0]?.document ?? {}),
    ).toBe(false);
  });
});
