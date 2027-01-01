import { afterEach, describe, expect, it } from 'vitest';
import {
  mkdtemp,
  mkdir,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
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

  it('rejects a Topic candidate with missing Topic metadata', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    const path = join(root, 'broken', '.mochi');
    await mkdir(path, { recursive: true });
    await expect(loadWorkspace(root)).rejects.toMatchObject({
      name: 'WorkspaceLoadError',
      path: join(path, 'topic.json'),
    });
  });

  it('rejects malformed Topic JSON with its source path', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    const path = join(root, 'broken', '.mochi');
    await mkdir(path, { recursive: true });
    await writeFile(join(path, 'topic.json'), '{');
    await expect(loadWorkspace(root)).rejects.toMatchObject({
      name: 'WorkspaceLoadError',
      path: join(path, 'topic.json'),
    });
  });

  it('rejects unsupported Topic versions and unknown fields', async () => {
    for (const invalid of [{ ...topicA, schemaVersion: 2 }, { ...topicA, extra: true }]) {
      const root = await createWorkspace();
      temporaryDirectories.push(root);
      const path = join(root, 'broken', '.mochi');
      await mkdir(path, { recursive: true });
      await writeFile(join(path, 'topic.json'), JSON.stringify(invalid));
      await expect(loadWorkspace(root)).rejects.toThrow(/invalid Topic metadata/i);
    }
  });

  it('rejects malformed Document JSON with its source path', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    await writeTopic(root, 'alpha', topicA);
    const path = join(root, 'alpha', '.mochi', 'documents');
    const id = '01ARZ3NDEKTSV4RRFFQ69G5FB0';
    await writeFile(join(path, `${id}.json`), '{');
    await expect(loadWorkspace(root)).rejects.toMatchObject({
      name: 'WorkspaceLoadError',
      path: join(path, `${id}.json`),
    });
  });

  it('rejects a Document metadata filename that does not match its ID', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    await writeTopic(root, 'alpha', topicA);
    const path = join(root, 'alpha', '.mochi', 'documents');
    const document = {
      schemaVersion: 1, id: '01ARZ3NDEKTSV4RRFFQ69G5FB1', topicId: topicA.id,
      path: 'spec.md', format: 'markdown',
      createdAt: '2027-01-01T10:00:00.000Z', updatedAt: '2027-01-01T10:00:00.000Z',
    };
    await writeFile(join(root, 'alpha', 'spec.md'), '# Spec');
    await writeFile(join(path, 'wrong-name.json'), JSON.stringify(document));
    await expect(loadWorkspace(root)).rejects.toThrow(/filename.*document id/i);
  });

  it('rejects a Document that belongs to a different Topic', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    await writeTopic(root, 'alpha', topicA);
    const path = join(root, 'alpha', '.mochi', 'documents');
    const document = {
      schemaVersion: 1, id: '01ARZ3NDEKTSV4RRFFQ69G5FB2', topicId: topicB.id,
      path: 'spec.md', format: 'markdown',
      createdAt: '2027-01-01T10:00:00.000Z', updatedAt: '2027-01-01T10:00:00.000Z',
    };
    await writeFile(join(root, 'alpha', 'spec.md'), '# Spec');
    await writeFile(join(path, `${document.id}.json`), JSON.stringify(document));
    await expect(loadWorkspace(root)).rejects.toThrow(/does not belong to Topic/i);
  });

  it('rejects duplicate Topic IDs across directories', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    await writeTopic(root, 'alpha', topicA);
    await writeTopic(root, 'beta', { ...topicA, name: 'Beta' });
    await expect(loadWorkspace(root)).rejects.toThrow(/duplicate Topic id/i);
  });

  it('rejects duplicate Document paths within a Topic', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    await writeTopic(root, 'alpha', topicA, [{ id: '01ARZ3NDEKTSV4RRFFQ69G5FB3', path: 'same.md' }]);
    const path = join(root, 'alpha', '.mochi', 'documents');
    const duplicate = {
      schemaVersion: 1, id: '01ARZ3NDEKTSV4RRFFQ69G5FB4', topicId: topicA.id,
      path: 'same.md', format: 'markdown',
      createdAt: '2027-01-01T10:00:00.000Z', updatedAt: '2027-01-01T10:00:00.000Z',
    };
    await writeFile(join(path, `${duplicate.id}.json`), JSON.stringify(duplicate));
    await expect(loadWorkspace(root)).rejects.toThrow(/duplicate Document path/i);
  });

  it('rejects missing Markdown files referenced by Document metadata', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    await writeTopic(root, 'alpha', topicA);
    const path = join(root, 'alpha', '.mochi', 'documents');
    const document = {
      schemaVersion: 1, id: '01ARZ3NDEKTSV4RRFFQ69G5FB5', topicId: topicA.id,
      path: 'missing.md', format: 'markdown',
      createdAt: '2027-01-01T10:00:00.000Z', updatedAt: '2027-01-01T10:00:00.000Z',
    };
    await writeFile(join(path, `${document.id}.json`), JSON.stringify(document));
    await expect(loadWorkspace(root)).rejects.toMatchObject({
      name: 'WorkspaceLoadError', path: join(root, 'alpha', 'missing.md'),
    });
  });

  it('rejects the whole Workspace when one candidate Topic is invalid', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    await writeTopic(root, 'valid', topicA);
    await mkdir(join(root, 'invalid', '.mochi'), { recursive: true });
    await expect(loadWorkspace(root)).rejects.toBeInstanceOf(Error);
  });

  it('rejects a Workspace path that resolves to a regular file', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    const filePath = join(root, 'not-a-directory');
    await writeFile(filePath, 'not a directory');
    await expect(loadWorkspace(filePath)).rejects.toMatchObject({
      name: 'WorkspaceLoadError', path: filePath,
    });
  });

  it('rejects a symlinked .mochi directory', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    const outside = await createWorkspace();
    temporaryDirectories.push(outside);
    await writeTopic(outside, 'outside-topic', topicA);
    await mkdir(join(root, 'linked-topic'));
    const { symlink } = await import('node:fs/promises');
    await symlink(join(outside, 'outside-topic', '.mochi'), join(root, 'linked-topic', '.mochi'), 'dir');
    await expect(loadWorkspace(root)).rejects.toThrow(/symbolic link/i);
  });

  it('rejects a Document symlink that resolves outside its Topic', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    const outside = await createWorkspace();
    temporaryDirectories.push(outside);
    await writeTopic(root, 'alpha', topicA);
    const id = '01ARZ3NDEKTSV4RRFFQ69G5FB6';
    const path = join(root, 'alpha', '.mochi', 'documents');
    const document = {
      schemaVersion: 1, id, topicId: topicA.id, path: 'outside.md', format: 'markdown',
      createdAt: '2027-01-01T10:00:00.000Z', updatedAt: '2027-01-01T10:00:00.000Z',
    };
    const outsideFile = join(outside, 'outside.md');
    await writeFile(outsideFile, '# outside');
    const { symlink } = await import('node:fs/promises');
    await symlink(outsideFile, join(root, 'alpha', 'outside.md'));
    await writeFile(join(path, `${id}.json`), JSON.stringify(document));
    await expect(loadWorkspace(root)).rejects.toThrow(/outside the Topic directory/i);
  });


  it('does not follow a symlinked Topic directory entry', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    const outside = await createWorkspace();
    temporaryDirectories.push(outside);
    await writeTopic(outside, 'topic', topicA);
    const { symlink } = await import('node:fs/promises');
    await symlink(join(outside, 'topic'), join(root, 'linked-topic'), 'dir');

    await expect(loadWorkspace(root)).resolves.toEqual({
      rootPath: root,
      topics: [],
    });
  });

  it('rejects a symlinked Topic metadata file', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    const topicPath = join(root, 'alpha');
    const metadataPath = join(topicPath, '.mochi');
    await mkdir(metadataPath, { recursive: true });
    await writeFile(join(metadataPath, 'topic-copy.json'), JSON.stringify(topicA));
    const { symlink } = await import('node:fs/promises');
    await symlink(
      join(metadataPath, 'topic-copy.json'),
      join(metadataPath, 'topic.json'),
    );

    await expect(loadWorkspace(root)).rejects.toThrow(/symbolic link/i);
  });

  it('rejects a Document metadata directory symlink', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    const outside = await createWorkspace();
    temporaryDirectories.push(outside);
    await mkdir(join(outside, 'documents'));
    const topicPath = join(root, 'alpha');
    const metadataPath = join(topicPath, '.mochi');
    await mkdir(metadataPath, { recursive: true });
    await writeFile(join(metadataPath, 'topic.json'), JSON.stringify(topicA));
    const { symlink } = await import('node:fs/promises');
    await symlink(join(outside, 'documents'), join(metadataPath, 'documents'), 'dir');

    await expect(loadWorkspace(root)).rejects.toThrow(/symbolic link/i);
  });

  it('accepts a Document symlink whose target remains inside its Topic', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    await writeTopic(root, 'alpha', topicA);
    const topicPath = join(root, 'alpha');
    const id = '01ARZ3NDEKTSV4RRFFQ69G5FB7';
    const documentsPath = join(topicPath, '.mochi', 'documents');
    const document = {
      schemaVersion: 1,
      id,
      topicId: topicA.id,
      path: 'alias.md',
      format: 'markdown',
      createdAt: '2027-01-01T10:00:00.000Z',
      updatedAt: '2027-01-01T10:00:00.000Z',
    };
    const { symlink } = await import('node:fs/promises');
    await writeFile(join(topicPath, 'spec.md'), '# Spec');
    await symlink(join(topicPath, 'spec.md'), join(topicPath, 'alias.md'));
    await writeFile(join(documentsPath, `${id}.json`), JSON.stringify(document));

    const result = await loadWorkspace(root);

    expect(result.topics[0]?.documents[0]?.filePath).toBe(
      join(topicPath, 'spec.md'),
    );
  });

  it('rejects a Document path that resolves to a directory', async () => {
    const root = await createWorkspace();
    temporaryDirectories.push(root);
    await writeTopic(root, 'alpha', topicA);
    const topicPath = join(root, 'alpha');
    const documentsPath = join(topicPath, '.mochi', 'documents');
    const id = '01ARZ3NDEKTSV4RRFFQ69G5FB8';
    const document = {
      schemaVersion: 1,
      id,
      topicId: topicA.id,
      path: 'folder.md',
      format: 'markdown',
      createdAt: '2027-01-01T10:00:00.000Z',
      updatedAt: '2027-01-01T10:00:00.000Z',
    };
    await mkdir(join(topicPath, 'folder.md'));
    await writeFile(join(documentsPath, `${id}.json`), JSON.stringify(document));

    await expect(loadWorkspace(root)).rejects.toThrow(/regular file/i);
  });


  it('loads the checked-in demo Workspace using the public loader', async () => {
    const demoWorkspacePath = fileURLToPath(
      new URL('../../../demo/workspace/', import.meta.url),
    );

    const result = await loadWorkspace(demoWorkspacePath);

    expect(result.topics.map(({ topic }) => topic.name)).toEqual([
      'Customer research',
      'Release process',
      'Website refresh',
    ]);
    expect(
      result.topics.map(({ documents }) => documents.length),
    ).toEqual([2, 1, 2]);
  });

});
