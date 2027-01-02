import { afterEach, describe, expect, it } from 'vitest';
import {
  lstat,
  mkdir,
  mkdtemp,
  rename,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import type { Topic } from '@mochi/contracts';
import { dirname, join } from 'node:path';
import {
  initializeWorkspaceStorage,
  loadWorkspace,
  readDocumentContent,
  registerTopic,
} from './index.js';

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
  const root = await mkdtemp(join(tmpdir(), 'mochi-workspace-'));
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
  directoryName: string,
  topic: typeof topicA,
): Promise<void> => {
  await mkdir(join(root, directoryName), { recursive: true });
  await registerTopic(context, topic, directoryName);
};
const writeDocument = async (
  root: string,
  topic: typeof topicA,
  id: string,
  path: string,
  directoryName = 'alpha',
): Promise<void> => {
  const document = {
    schemaVersion: 1,
    id,
    topicId: topic.id,
    path,
    format: 'markdown',
    createdAt: '2027-01-01T10:00:00.000Z',
    updatedAt: '2027-01-01T10:00:00.000Z',
  };
  await mkdir(dirname(join(root, directoryName, path)), { recursive: true });
  await writeFile(join(root, directoryName, path), '# content');
  await writeFile(
    join(root, '.mochi', 'topics', topic.id, 'documents', `${id}.json`),
    JSON.stringify(document),
  );
};

afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe.skipIf(process.platform !== 'linux')('loadWorkspace', () => {
  it('loads an initialized empty Workspace and ignores ordinary directories', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await mkdir(join(root, 'ordinary-folder'));

    await expect(loadWorkspace(root)).resolves.toEqual({
      rootPath: root,
      topics: [],
      unavailableTopics: [],
    });
    await context.close();
  });

  it('loads registered Topics and Documents in deterministic order from central metadata', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, 'zeta', topicB);
    await register(root, context, 'alpha', topicA);
    await writeDocument(root, topicB, '01ARZ3NDEKTSV4RRFFQ69G5FAX', 'zeta.md', 'zeta');
    await writeDocument(root, topicB, '01ARZ3NDEKTSV4RRFFQ69G5FAY', 'alpha.md', 'zeta');

    const result = await loadWorkspace(root);
    expect(result.rootPath).toBe(root);
    expect(result.topics.map(({ topic }) => topic.name)).toEqual(['Alpha', 'Beta']);
    expect(result.topics[1]?.documents.map(({ document }) => document.path)).toEqual([
      'alpha.md',
      'zeta.md',
    ]);
    expect(result.unavailableTopics).toEqual([]);
    expect(result.topics[0]?.directoryPath).toBe(join(root, 'alpha'));
  });

  it('reads Markdown through Storage and rejects a symlink substituted after Workspace loading', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, 'alpha', topicA);
    const documentId = '01ARZ3NDEKTSV4RRFFQ69G5FAX';
    await writeDocument(root, topicA, documentId, 'notes.md');

    const workspace = await loadWorkspace(root);
    expect(workspace.topics[0]?.documents.map(({ document }) => document.id)).toEqual([documentId]);
    await expect(readDocumentContent(context, topicA.id, documentId)).resolves.toBe('# content');

    const outside = await createWorkspace();
    const outsideFile = join(outside, 'secret.md');
    await writeFile(outsideFile, 'outside secret');
    await rm(join(root, 'alpha', 'notes.md'));
    await symlink(outsideFile, join(root, 'alpha', 'notes.md'));

    await expect(readDocumentContent(context, topicA.id, documentId)).rejects.toThrow();
  });

  it('reconciles a unique Topic rename automatically when the Workspace is loaded', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, 'alpha', topicA);
    await rename(join(root, 'alpha'), join(root, 'renamed'));

    const result = await loadWorkspace(root);
    expect(result.topics.map((item) => item.directoryPath)).toEqual([
      join(root, 'renamed'),
    ]);
    expect(result.unavailableTopics).toEqual([]);
  });

  it('reports a registered Topic whose direct-child directory is missing without deleting it', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, 'alpha', topicA);
    await rm(join(root, 'alpha'), { recursive: true });

    const result = await loadWorkspace(root);
    expect(result.topics).toEqual([]);
    expect(result.unavailableTopics).toEqual([
      { topicId: topicA.id, directoryName: 'alpha', reason: 'missing-directory' },
    ]);
  });

  it('requires explicit relinking when the registered directory name now identifies another inode', async () => {
    const root = await createWorkspace();
    const outside = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, 'alpha', topicA);
    await rename(join(root, 'alpha'), join(outside, 'alpha-moved'));
    await mkdir(join(root, 'alpha'));

    const result = await loadWorkspace(root);
    expect(result.topics).toEqual([]);
    expect(result.unavailableTopics).toEqual([
      { topicId: topicA.id, directoryName: 'alpha', reason: 'needs-relink' },
    ]);
  });

  it('does not recursively discover nested Topic-like directories', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await mkdir(join(root, 'parent', 'nested', '.mochi'), { recursive: true });
    await writeFile(join(root, 'parent', 'nested', '.mochi', 'topic.json'), JSON.stringify(topicA));

    const result = await loadWorkspace(root);
    expect(result.topics).toEqual([]);
    expect(result.unavailableTopics).toEqual([]);
    await context.close();
  });

  it('does not import legacy Topic-local metadata into a new Workspace', async () => {
    const root = await createWorkspace();
    await mkdir(join(root, 'alpha', '.mochi'), { recursive: true });
    await writeFile(join(root, 'alpha', '.mochi', 'topic.json'), JSON.stringify(topicA));

    await expect(loadWorkspace(root)).rejects.toMatchObject({
      code: 'ERR_WORKSPACE_NOT_INITIALIZED',
    });
    await expect(lstat(join(root, '.mochi')))
      .rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('rejects a registered Topic with malformed central Topic JSON', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, 'alpha', topicA);
    await writeFile(join(root, '.mochi', 'topics', topicA.id, 'topic.json'), '{');

    await expect(loadWorkspace(root)).rejects.toThrow(/malformed.*topic/i);
  });

  it('rejects malformed central Document JSON', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, 'alpha', topicA);
    await writeFile(
      join(root, '.mochi', 'topics', topicA.id, 'documents', '01ARZ3NDEKTSV4RRFFQ69G5FAX.json'),
      '{',
    );

    await expect(loadWorkspace(root)).rejects.toThrow(/malformed.*document/i);
  });

  it('rejects a Document whose referenced Markdown file is missing', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, 'alpha', topicA);
    const document = {
      schemaVersion: 1,
      id: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
      topicId: topicA.id,
      path: 'missing.md',
      format: 'markdown',
      createdAt: '2027-01-01T10:00:00.000Z',
      updatedAt: '2027-01-01T10:00:00.000Z',
    };
    await writeFile(
      join(root, '.mochi', 'topics', topicA.id, 'documents', `${document.id}.json`),
      JSON.stringify(document),
    );

    await expect(loadWorkspace(root)).rejects.toMatchObject({
      path: join(root, 'alpha', 'missing.md'),
    });
  });

  it('rejects a Document path that escapes the registered Topic directory', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    await register(root, context, 'alpha', topicA);
    const document = {
      schemaVersion: 1,
      id: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
      topicId: topicA.id,
      path: '../outside.md',
      format: 'markdown',
      createdAt: '2027-01-01T10:00:00.000Z',
      updatedAt: '2027-01-01T10:00:00.000Z',
    };
    await writeFile(
      join(root, '.mochi', 'topics', topicA.id, 'documents', `${document.id}.json`),
      JSON.stringify(document),
    );

    await expect(loadWorkspace(root)).rejects.toThrow(/invalid.*document/i);
  });

  it('rejects a symlinked registered Topic directory', async () => {
    const root = await createWorkspace();
    const outside = await createWorkspace();
    const context = await createStorage(root);
    await mkdir(join(outside, 'alpha'));
    await register(root, context, 'alpha', topicA);
    await rm(join(root, 'alpha'), { recursive: true });
    await symlink(join(outside, 'alpha'), join(root, 'alpha'), 'dir');

    await expect(loadWorkspace(root)).rejects.toThrow(/symbolic link/i);
  });

});

describe('loadWorkspace platform guard', () => {
  it.skipIf(process.platform === 'linux')('fails closed for an initialized Workspace on unsupported platforms', async () => {
    const root = await createWorkspace();
    await mkdir(join(root, '.mochi', 'topics'), { recursive: true });
    await writeFile(
      join(root, '.mochi', 'workspace.json'),
      '{"schemaVersion":1,"topics":[]}\n',
    );

    await expect(loadWorkspace(root)).rejects.toMatchObject({
      code: 'ERR_UNSUPPORTED_PLATFORM',
    });
  });
});
