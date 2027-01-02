import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Topic } from '@mochi/contracts';
import {
  openWorkspaceStorage,
  loadWorkspace,
  migrateWorkspaceStorage,
  readSnapshot,
  registerTopic,
  StorageError,
  loadEvents,
} from './index.js';
import {
  migrateWorkspaceStorageInternal,
  type WorkspaceMigrationHooks,
} from './workspace-migration.js';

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
const documentId = '01ARZ3NDEKTSV4RRFFQ69G5FAX';
const eventId = '01ARZ3NDEKTSV4RRFFQ69G5FAY';
const createdAt = '2027-01-01T10:00:00.000Z';
const documentRecord = (topicId: string, id = documentId, path = 'spec.md') => ({
  schemaVersion: 1,
  id,
  topicId,
  path,
  format: 'markdown',
  createdAt,
  updatedAt: createdAt,
});
const eventRecord = (topicId: string, id = eventId) => ({
  schemaVersion: 1,
  id,
  topicId,
  type: 'document.deleted',
  occurredAt: createdAt,
  payload: { documentId },
});
const sha256 = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

const roots: string[] = [];
const contexts: Array<{ close(): Promise<void> }> = [];
const createWorkspace = async (): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'mochi-migration-'));
  roots.push(root);
  return root;
};
const createLegacyTopic = async (
  root: string,
  directoryName: string,
  topic: Topic,
  options: {
    documents?: Array<{ record: unknown; fileName?: string; bytes?: Buffer }>;
    events?: Array<{ record: unknown; fileName?: string; bytes?: Buffer }>;
    snapshots?: Array<{ name: string; bytes: Buffer }>;
  } = {},
): Promise<void> => {
  const metadata = join(root, directoryName, '.mochi');
  await mkdir(metadata, { recursive: true });
  await writeFile(join(metadata, 'topic.json'), JSON.stringify(topic));
  if (options.documents) {
    await mkdir(join(metadata, 'documents'), { recursive: true });
    for (const item of options.documents) {
      const record = item.record as { id?: string };
      const fileName = item.fileName ?? `${record.id}.json`;
      await writeFile(join(metadata, 'documents', fileName), item.bytes ?? Buffer.from(JSON.stringify(item.record)));
      if (item.record && typeof item.record === 'object' && 'path' in item.record) {
        const path = String((item.record as { path: unknown }).path);
        const markdownPath = join(root, directoryName, ...path.split('/'));
        await mkdir(dirname(markdownPath), { recursive: true });
        await writeFile(markdownPath, '# legacy Markdown');
      }
    }
  }
  if (options.events) {
    await mkdir(join(metadata, 'events'), { recursive: true });
    for (const item of options.events) {
      const record = item.record as { id?: string };
      await writeFile(
        join(metadata, 'events', item.fileName ?? `${record.id}.json`),
        item.bytes ?? Buffer.from(JSON.stringify(item.record)),
      );
    }
  }
  if (options.snapshots) {
    await mkdir(join(metadata, 'snapshots'), { recursive: true });
    for (const item of options.snapshots) {
      await writeFile(join(metadata, 'snapshots', item.name), item.bytes);
    }
  }
};

afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const supportsSecureStorage = process.platform === 'linux';

describe.skipIf(!supportsSecureStorage)('Workspace migration inventory and validation', () => {
  it('migrates a valid legacy Topic and preserves all source bytes', async () => {
    const root = await createWorkspace();
    const snapshotBytes = Buffer.from('snapshot\r\n你好');
    const snapshotHash = sha256(snapshotBytes);
    await createLegacyTopic(root, 'alpha', topicA, {
      documents: [{ record: documentRecord(topicA.id) }],
      events: [{ record: eventRecord(topicA.id) }],
      snapshots: [{ name: snapshotHash, bytes: snapshotBytes }],
    });
    const sourceFiles = [
      join(root, 'alpha', '.mochi', 'topic.json'),
      join(root, 'alpha', '.mochi', 'documents', `${documentId}.json`),
      join(root, 'alpha', '.mochi', 'events', `${eventId}.json`),
      join(root, 'alpha', '.mochi', 'snapshots', snapshotHash),
    ];
    const before = await Promise.all(sourceFiles.map((path) => readFile(path)));

    const result = await migrateWorkspaceStorage(root);

    expect(result.status).toBe('migrated');
    expect(result.topicCount).toBe(1);
    expect(result.fileCount).toBe(4);
    expect(await loadWorkspace(root)).toMatchObject({
      topics: [{ topic: { id: topicA.id }, directoryPath: join(root, 'alpha') }],
      unavailableTopics: [],
    });
    const context = await openWorkspaceStorage(root).catch(async (error) => {
      if (error instanceof StorageError) {
        throw new Error('Migration should leave Workspace Storage openable', { cause: error });
      }
      throw error;
    });
    contexts.push(context);
    await expect(loadEvents(context, topicA.id)).resolves.toMatchObject([{ id: eventId }]);
    await expect(readSnapshot(context, topicA.id, snapshotHash)).resolves.toEqual(snapshotBytes);
    const after = await Promise.all(sourceFiles.map((path) => readFile(path)));
    expect(after).toEqual(before);
  });

  it('refuses to publish an empty registry over orphaned central Topic data', async () => {
    const root = await createWorkspace();
    const centralTopic = join(root, '.mochi', 'topics', topicA.id);
    await mkdir(centralTopic, { recursive: true });
    await writeFile(join(centralTopic, 'topic.json'), JSON.stringify(topicA));

    await expect(migrateWorkspaceStorage(root)).rejects.toMatchObject({
      code: 'ERR_MIGRATION_CONFLICT',
    });
    await expect(readFile(join(root, '.mochi', 'workspace.json'))).rejects.toMatchObject({
      code: 'ENOENT',
    });
  });

  it('creates a valid empty Workspace registry when no legacy Topics exist', async () => {
    const root = await createWorkspace();
    const result = await migrateWorkspaceStorage(root);
    expect(result).toMatchObject({ status: 'migrated', topicCount: 0, fileCount: 0 });
    await expect(loadWorkspace(root)).resolves.toMatchObject({
      topics: [],
      unavailableTopics: [],
    });
  });

  it('rejects malformed Topic, Document, and Event JSON', async () => {
    const malformedTopicRoot = await createWorkspace();
    await mkdir(join(malformedTopicRoot, 'alpha', '.mochi'), { recursive: true });
    await writeFile(join(malformedTopicRoot, 'alpha', '.mochi', 'topic.json'), '{');
    await expect(migrateWorkspaceStorage(malformedTopicRoot)).rejects.toThrow(/malformed.*topic/i);

    const malformedDocumentRoot = await createWorkspace();
    await createLegacyTopic(malformedDocumentRoot, 'alpha', topicA);
    await mkdir(join(malformedDocumentRoot, 'alpha', '.mochi', 'documents'));
    await writeFile(join(malformedDocumentRoot, 'alpha', '.mochi', 'documents', `${documentId}.json`), '{');
    await expect(migrateWorkspaceStorage(malformedDocumentRoot)).rejects.toThrow(/malformed.*document/i);

    const malformedEventRoot = await createWorkspace();
    await createLegacyTopic(malformedEventRoot, 'alpha', topicA);
    await mkdir(join(malformedEventRoot, 'alpha', '.mochi', 'events'));
    await writeFile(join(malformedEventRoot, 'alpha', '.mochi', 'events', `${eventId}.json`), '{');
    await expect(migrateWorkspaceStorage(malformedEventRoot)).rejects.toThrow(/malformed.*event/i);
  });

  it('rejects duplicate Topic IDs, duplicate Document IDs, and duplicate Document paths', async () => {
    const duplicateTopics = await createWorkspace();
    await createLegacyTopic(duplicateTopics, 'alpha', topicA);
    await createLegacyTopic(duplicateTopics, 'beta', topicA);
    await expect(migrateWorkspaceStorage(duplicateTopics)).rejects.toThrow(/duplicate Topic ID/i);

    const duplicateDocuments = await createWorkspace();
    await createLegacyTopic(duplicateDocuments, 'alpha', topicA, {
      documents: [{ record: documentRecord(topicA.id) }],
    });
    await createLegacyTopic(duplicateDocuments, 'beta', topicB, {
      documents: [{ record: documentRecord(topicB.id) }],
    });
    await expect(migrateWorkspaceStorage(duplicateDocuments)).rejects.toThrow(/duplicate Document ID/i);

    const duplicatePaths = await createWorkspace();
    await createLegacyTopic(duplicatePaths, 'alpha', topicA, {
      documents: [
        { record: documentRecord(topicA.id, documentId, 'spec.md') },
        { record: documentRecord(topicA.id, '01ARZ3NDEKTSV4RRFFQ69G5FA1', 'spec.md') },
      ],
    });
    await expect(migrateWorkspaceStorage(duplicatePaths)).rejects.toThrow(/duplicate Document path/i);
  });

  it('rejects invalid Event IDs, missing Markdown files, corrupt Snapshot hashes, and unsupported entries', async () => {
    const invalidEvent = await createWorkspace();
    await createLegacyTopic(invalidEvent, 'alpha', topicA, {
      events: [{ record: eventRecord(topicA.id, 'not-a-ulid'), fileName: 'not-a-ulid.json' }],
    });
    await expect(migrateWorkspaceStorage(invalidEvent)).rejects.toThrow(/invalid Event/i);

    const missingMarkdown = await createWorkspace();
    await createLegacyTopic(missingMarkdown, 'alpha', topicA, {
      documents: [{ record: documentRecord(topicA.id) }],
    });
    await rm(join(missingMarkdown, 'alpha', 'spec.md'));
    await expect(migrateWorkspaceStorage(missingMarkdown)).rejects.toThrow(/referenced Markdown/i);

    const corruptSnapshot = await createWorkspace();
    await createLegacyTopic(corruptSnapshot, 'alpha', topicA, {
      snapshots: [{ name: '0'.repeat(64), bytes: Buffer.from('wrong') }],
    });
    await expect(migrateWorkspaceStorage(corruptSnapshot)).rejects.toThrow(/Snapshot.*hash/i);

    const unsupportedEntry = await createWorkspace();
    await createLegacyTopic(unsupportedEntry, 'alpha', topicA);
    await writeFile(join(unsupportedEntry, 'alpha', '.mochi', 'unknown.bin'), 'unsupported');
    await expect(migrateWorkspaceStorage(unsupportedEntry)).rejects.toThrow(/unsupported/i);
  });

  it('rejects symlinked legacy metadata and metadata files', async () => {
    const root = await createWorkspace();
    const outside = await createWorkspace();
    await mkdir(join(root, 'alpha'));
    await symlink(outside, join(root, 'alpha', '.mochi'), 'dir');
    await expect(migrateWorkspaceStorage(root)).rejects.toThrow(/symbolic link/i);

    const fileRoot = await createWorkspace();
    await createLegacyTopic(fileRoot, 'alpha', topicA);
    await rm(join(fileRoot, 'alpha', '.mochi', 'topic.json'));
    await writeFile(join(outside, 'topic.json'), JSON.stringify(topicA));
    await symlink(join(outside, 'topic.json'), join(fileRoot, 'alpha', '.mochi', 'topic.json'));
    await expect(migrateWorkspaceStorage(fileRoot)).rejects.toThrow(/symbolic link/i);
  });

  it('rejects conflicting pre-existing central destinations without overwriting either side', async () => {
    const root = await createWorkspace();
    await createLegacyTopic(root, 'alpha', topicA);
    const centralTopic = join(root, '.mochi', 'topics', topicA.id);
    await mkdir(centralTopic, { recursive: true });
    await writeFile(join(centralTopic, 'topic.json'), '{"conflict":true}');

    await expect(migrateWorkspaceStorage(root)).rejects.toThrow(/conflict/i);
    await expect(readFile(join(centralTopic, 'topic.json'), 'utf8')).resolves.toBe('{"conflict":true}');
    await expect(readFile(join(root, 'alpha', '.mochi', 'topic.json'), 'utf8')).resolves.toBe(JSON.stringify(topicA));
  });
});

describe.skipIf(!supportsSecureStorage)('Workspace migration recovery', () => {
  it('resumes safely after interruption during copy and preserves legacy sources', async () => {
    const root = await createWorkspace();
    await createLegacyTopic(root, 'alpha', topicA, {
      documents: [{ record: documentRecord(topicA.id) }],
      events: [{ record: eventRecord(topicA.id) }],
    });
    let interrupted = false;
    const hooks: WorkspaceMigrationHooks = {
      afterCopy: () => {
        if (!interrupted) {
          interrupted = true;
          throw new Error('simulated interruption during copy');
        }
      },
    };

    await expect(migrateWorkspaceStorageInternal(root, hooks)).rejects.toThrow(/simulated interruption/i);
    await expect(loadWorkspace(root)).rejects.toMatchObject({ code: 'ERR_MIGRATION_INCOMPLETE' });
    await writeFile(join(root, '.mochi', 'migrations', '.tmp-interrupted-journal'), 'partial journal write');
    const resumed = await migrateWorkspaceStorage(root);
    expect(resumed.status).toBe('resumed');
    await expect(loadWorkspace(root)).resolves.toMatchObject({
      topics: [{ topic: { id: topicA.id } }],
    });
    await expect(readFile(join(root, 'alpha', '.mochi', 'topic.json'), 'utf8')).resolves.toBe(JSON.stringify(topicA));
  });

  it('detects a corrupted destination when resuming an interrupted migration', async () => {
    const root = await createWorkspace();
    await createLegacyTopic(root, 'alpha', topicA);
    let interrupted = false;
    await expect(migrateWorkspaceStorageInternal(root, {
      afterCopy: () => {
        if (!interrupted) {
          interrupted = true;
          throw new Error('simulated interruption before verification');
        }
      },
    })).rejects.toThrow(/simulated interruption/i);

    const copiedTopicPath = join(root, '.mochi', 'topics', topicA.id, 'topic.json');
    await writeFile(copiedTopicPath, '{"corrupt":true}');
    await expect(migrateWorkspaceStorage(root)).rejects.toThrow(/conflict/i);
    await expect(readFile(copiedTopicPath, 'utf8')).resolves.toBe('{"corrupt":true}');
    await expect(loadWorkspace(root)).rejects.toMatchObject({ code: 'ERR_MIGRATION_INCOMPLETE' });
  });

  it('recreates a missing destination when resuming an interrupted migration', async () => {
    const root = await createWorkspace();
    await createLegacyTopic(root, 'alpha', topicA);
    let interrupted = false;
    await expect(migrateWorkspaceStorageInternal(root, {
      afterCopy: () => {
        if (!interrupted) {
          interrupted = true;
          throw new Error('simulated interruption after copy');
        }
      },
    })).rejects.toThrow(/simulated interruption/i);

    const copiedTopicPath = join(root, '.mochi', 'topics', topicA.id, 'topic.json');
    await rm(copiedTopicPath);
    const resumed = await migrateWorkspaceStorage(root);
    expect(resumed.status).toBe('resumed');
    await expect(loadWorkspace(root)).resolves.toMatchObject({
      topics: [{ topic: { id: topicA.id } }],
      unavailableTopics: [],
    });
  });

  it('resumes after all copies but before registry publication', async () => {
    const root = await createWorkspace();
    await createLegacyTopic(root, 'alpha', topicA);
    const hooks: WorkspaceMigrationHooks = {
      beforeRegistryCommit: () => {
        throw new Error('interrupted before registry publication');
      },
    };
    await expect(migrateWorkspaceStorageInternal(root, hooks)).rejects.toThrow(/before registry/i);
    await expect(loadWorkspace(root)).rejects.toMatchObject({ code: 'ERR_MIGRATION_INCOMPLETE' });

    const result = await migrateWorkspaceStorage(root);
    expect(result.status).toBe('resumed');
    await expect(loadWorkspace(root)).resolves.toMatchObject({
      topics: [{ topic: { id: topicA.id } }],
    });
  });

  it('finishes the journal after interruption immediately after registry publication', async () => {
    const root = await createWorkspace();
    await createLegacyTopic(root, 'alpha', topicA);
    const hooks: WorkspaceMigrationHooks = {
      afterRegistryCommit: () => {
        throw new Error('interrupted after registry publication');
      },
    };
    await expect(migrateWorkspaceStorageInternal(root, hooks)).rejects.toThrow(/after registry/i);
    await expect(loadWorkspace(root)).resolves.toMatchObject({
      topics: [{ topic: { id: topicA.id } }],
    });

    const result = await migrateWorkspaceStorage(root);
    expect(['resumed', 'already-migrated']).toContain(result.status);
  });

  it('is idempotent after successful migration', async () => {
    const root = await createWorkspace();
    await createLegacyTopic(root, 'alpha', topicA);
    const first = await migrateWorkspaceStorage(root);
    const second = await migrateWorkspaceStorage(root);
    expect(first.migrationId).toBe(second.migrationId);
    expect(second.status).toBe('already-migrated');
  });
});

describe.skipIf(!supportsSecureStorage)('Workspace migration loader guard', () => {
  it('refuses to load a Workspace with an incomplete migration journal and no registry', async () => {
    const root = await createWorkspace();
    const migrations = join(root, '.mochi', 'migrations');
    await mkdir(join(root, '.mochi', 'topics'), { recursive: true });
    await mkdir(migrations, { recursive: true });
    await writeFile(
      join(migrations, 'migration-in-progress.json'),
      JSON.stringify({
        schemaVersion: 1,
        migrationId: 'migration-in-progress',
        phase: 'copying',
        inventory: [],
        copiedFiles: [],
      }),
    );

    await expect(loadWorkspace(root)).rejects.toMatchObject({
      code: 'ERR_MIGRATION_INCOMPLETE',
    });
  });
});

describe('Workspace migration platform guard', () => {
  it.skipIf(process.platform === 'linux')('fails closed without creating central storage on unsupported platforms', async () => {
    const root = await createWorkspace();
    await createLegacyTopic(root, 'alpha', topicA);

    await expect(migrateWorkspaceStorage(root)).rejects.toMatchObject({
      code: 'ERR_UNSUPPORTED_PLATFORM',
    });
    await expect(readdir(root)).resolves.toEqual(['alpha']);
  });
});
