import { createHash, randomUUID } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import {
  link,
  lstat,
  mkdir,
  open,
  readdir,
  realpath,
  rename,
  stat,
  unlink,
} from 'node:fs/promises';
import { dirname, join, relative, sep, isAbsolute } from 'node:path';
import {
  DocumentSchema,
  EventSchema,
  TopicSchema,
  WorkspaceRegistrySchema,
  WorkspaceTopicRegistrationSchema,
  type WorkspaceTopicRegistration,
} from '@mochi/contracts';
import {
  getWorkspaceStorageAccess,
  openWorkspaceStorage,
  StorageError,
} from './workspace-storage.js';

const journalDirectoryName = 'migrations';
const journalSchemaVersion = 1 as const;
const snapshotHashPattern = /^[0-9a-f]{64}$/;

type MigrationPhase = 'copying' | 'ready-to-commit' | 'registry-committed' | 'complete';

type MigrationFile = {
  sourcePath: string;
  destinationPath: string;
  sha256: string;
  size: number;
};

type MigrationJournal = {
  schemaVersion: typeof journalSchemaVersion;
  migrationId: string;
  phase: MigrationPhase;
  topics: WorkspaceTopicRegistration[];
  files: MigrationFile[];
  copiedFiles: string[];
};

export type WorkspaceMigrationResult = {
  migrationId: string;
  status: 'migrated' | 'resumed' | 'already-migrated';
  topicCount: number;
  fileCount: number;
};

export type WorkspaceMigrationHooks = {
  afterCopy?: () => void | Promise<void>;
  beforeRegistryCommit?: () => void | Promise<void>;
  afterRegistryCommit?: () => void | Promise<void>;
};

function isErrno(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function isWithinDirectory(directoryPath: string, candidatePath: string): boolean {
  const relativePath = relative(directoryPath, candidatePath);
  return relativePath === '' ||
    (relativePath !== '..' && !relativePath.startsWith(`..${sep}`) && !isAbsolute(relativePath));
}

function assertSafeRelativePath(path: string, description: string): void {
  if (
    path.length === 0 ||
    path.startsWith('/') ||
    path.includes('\\') ||
    path.includes('\0') ||
    path.split('/').some((part) => part.length === 0 || part === '.' || part === '..')
  ) {
    throw new StorageError(`Invalid ${description} path`, path, undefined, 'ERR_INVALID_MIGRATION_PATH');
  }
}

async function assertRealDirectory(path: string, description: string): Promise<void> {
  let stats;
  try {
    stats = await lstat(path, { bigint: true });
  } catch (error) {
    throw new StorageError(`Unable to inspect ${description}`, path, error);
  }
  if (stats.isSymbolicLink()) {
    throw new StorageError(`Symbolic link is not allowed for ${description}`, path);
  }
  if (!stats.isDirectory()) {
    throw new StorageError(`${description} must be a directory`, path);
  }
  if (await realpath(path) !== path) {
    throw new StorageError(`${description} resolves outside its expected location`, path);
  }
}

async function readRegularFile(path: string, description: string): Promise<Buffer> {
  let initialStats;
  try {
    initialStats = await lstat(path, { bigint: true });
  } catch (error) {
    throw new StorageError(`Unable to inspect ${description}`, path, error);
  }
  if (initialStats.isSymbolicLink()) {
    throw new StorageError(`Symbolic link is not allowed for ${description}`, path);
  }
  if (!initialStats.isFile()) {
    throw new StorageError(`${description} must be a regular file`, path);
  }

  let handle;
  try {
    handle = await open(path, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const openedStats = await handle.stat({ bigint: true });
    if (
      !openedStats.isFile() ||
      openedStats.dev !== initialStats.dev ||
      openedStats.ino !== initialStats.ino
    ) {
      throw new StorageError(`${description} changed during validation`, path);
    }
    const canonicalPath = await realpath(path);
    if (canonicalPath !== path) {
      throw new StorageError(`${description} resolves outside its expected directory`, path);
    }
    const bytes = await handle.readFile();
    const currentStats = await lstat(path, { bigint: true });
    if (
      currentStats.isSymbolicLink() ||
      currentStats.dev !== openedStats.dev ||
      currentStats.ino !== openedStats.ino
    ) {
      throw new StorageError(`${description} changed while being read`, path);
    }
    return bytes;
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError(`Unable to safely read ${description}`, path, error);
  } finally {
    await handle?.close();
  }
}

function parseJson(bytes: Buffer, path: string, description: string): unknown {
  try {
    return JSON.parse(bytes.toString('utf8')) as unknown;
  } catch (error) {
    throw new StorageError(`Malformed ${description} JSON`, path, error, 'ERR_INVALID_MIGRATION_RECORD');
  }
}

function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

async function validateMarkdownReference(topicPath: string, relativePath: string): Promise<void> {
  assertSafeRelativePath(relativePath, 'Markdown');
  const candidate = join(topicPath, ...relativePath.split('/'));
  if (!isWithinDirectory(topicPath, candidate)) {
    throw new StorageError('Referenced Markdown path resolves outside its Topic directory', candidate);
  }

  let current = topicPath;
  const segments = relativePath.split('/');
  for (let index = 0; index < segments.length; index += 1) {
    current = join(current, segments[index]!);
    let entryStats;
    try {
      entryStats = await lstat(current, { bigint: true });
    } catch (error) {
      throw new StorageError('Referenced Markdown file does not exist', current, error, 'ERR_MISSING_MARKDOWN');
    }
    if (entryStats.isSymbolicLink()) {
      throw new StorageError('Symbolic link is not allowed in referenced Markdown path', current);
    }
    const isLast = index === segments.length - 1;
    if (isLast ? !entryStats.isFile() : !entryStats.isDirectory()) {
      throw new StorageError('Referenced Markdown path contains an unsupported filesystem entry', current);
    }
    if (await realpath(current) !== current) {
      throw new StorageError('Referenced Markdown path resolves outside its Topic directory', current);
    }
  }

  let handle;
  try {
    handle = await open(candidate, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const openedStats = await handle.stat({ bigint: true });
    const currentStats = await lstat(candidate, { bigint: true });
    if (
      !openedStats.isFile() ||
      currentStats.isSymbolicLink() ||
      openedStats.dev !== currentStats.dev ||
      openedStats.ino !== currentStats.ino ||
      await realpath(candidate) !== candidate
    ) {
      throw new StorageError('Referenced Markdown file changed during migration validation', candidate);
    }
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to safely validate referenced Markdown file', candidate, error);
  } finally {
    await handle?.close();
  }
}

async function readDirectoryEntries(path: string, description: string) {
  await assertRealDirectory(path, description);
  try {
    return await readdir(path, { withFileTypes: true });
  } catch (error) {
    throw new StorageError(`Unable to enumerate ${description}`, path, error);
  }
}

async function inventoryLegacyWorkspace(workspacePath: string): Promise<{
  topics: WorkspaceTopicRegistration[];
  files: MigrationFile[];
}> {
  const entries = await readDirectoryEntries(workspacePath, 'Workspace root');
  const topics: WorkspaceTopicRegistration[] = [];
  const files: MigrationFile[] = [];
  const topicIds = new Set<string>();
  const documentIds = new Set<string>();
  const documentPathsByTopic = new Map<string, Set<string>>();

  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    if (entry.name === '.mochi' || !entry.isDirectory()) continue;
    const topicPath = join(workspacePath, entry.name);
    await assertRealDirectory(topicPath, 'legacy Topic directory');
    const metadataPath = join(topicPath, '.mochi');

    let metadataStats;
    try {
      metadataStats = await lstat(metadataPath, { bigint: true });
    } catch (error) {
      if (isErrno(error, 'ENOENT')) continue;
      throw new StorageError('Unable to inspect legacy Topic metadata', metadataPath, error);
    }
    if (metadataStats.isSymbolicLink()) {
      throw new StorageError('Symbolic link is not allowed for legacy Topic metadata', metadataPath);
    }
    if (!metadataStats.isDirectory()) {
      throw new StorageError('Legacy Topic metadata entry must be a directory', metadataPath);
    }
    await assertRealDirectory(metadataPath, 'legacy Topic metadata directory');

    const topicMetadataPath = join(metadataPath, 'topic.json');
    const topicBytes = await readRegularFile(topicMetadataPath, 'legacy Topic metadata');
    const rawTopic = parseJson(topicBytes, topicMetadataPath, 'Topic');
    const parsedTopic = TopicSchema.safeParse(rawTopic);
    if (!parsedTopic.success) {
      throw new StorageError(`Invalid Topic metadata: ${parsedTopic.error.message}`, topicMetadataPath, parsedTopic.error);
    }
    const topic = parsedTopic.data;
    if (topicIds.has(topic.id)) {
      throw new StorageError(`Duplicate Topic ID: ${topic.id}`, topicMetadataPath, undefined, 'ERR_DUPLICATE_TOPIC');
    }
    topicIds.add(topic.id);

    const topicStats = await stat(topicPath, { bigint: true });
    const registrationResult = WorkspaceTopicRegistrationSchema.safeParse({
      topicId: topic.id,
      directoryName: entry.name,
      filesystemIdentity: { dev: topicStats.dev.toString(), ino: topicStats.ino.toString() },
    });
    if (!registrationResult.success) {
      throw new StorageError(`Invalid legacy Topic directory name: ${entry.name}`, topicPath, registrationResult.error);
    }
    topics.push(registrationResult.data);
    files.push({
      sourcePath: relative(workspacePath, topicMetadataPath),
      destinationPath: `topics/${topic.id}/topic.json`,
      sha256: sha256(topicBytes),
      size: topicBytes.length,
    });

    const metadataEntries = await readDirectoryEntries(metadataPath, 'legacy Topic metadata directory');
    const allowed = new Set(['topic.json', 'documents', 'events', 'snapshots']);
    for (const child of metadataEntries) {
      if (!allowed.has(child.name)) {
        throw new StorageError(`Unsupported legacy Topic metadata entry: ${child.name}`, join(metadataPath, child.name));
      }
    }

    for (const collectionName of ['documents', 'events', 'snapshots'] as const) {
      const collectionPath = join(metadataPath, collectionName);
      let collectionStats;
      try {
        collectionStats = await lstat(collectionPath, { bigint: true });
      } catch (error) {
        if (isErrno(error, 'ENOENT')) continue;
        throw new StorageError(`Unable to inspect legacy ${collectionName} directory`, collectionPath, error);
      }
      if (collectionStats.isSymbolicLink()) {
        throw new StorageError(`Symbolic link is not allowed for legacy ${collectionName} directory`, collectionPath);
      }
      if (!collectionStats.isDirectory()) {
        throw new StorageError(`Legacy ${collectionName} entry must be a directory`, collectionPath);
      }

      const childEntries = await readDirectoryEntries(collectionPath, `legacy ${collectionName} directory`);
      for (const child of childEntries.sort((left, right) => left.name.localeCompare(right.name))) {
        if (!child.isFile()) {
          throw new StorageError(`Unsupported legacy ${collectionName} entry: ${child.name}`, join(collectionPath, child.name));
        }
        const sourcePath = join(collectionPath, child.name);
        const bytes = await readRegularFile(sourcePath, `legacy ${collectionName} file`);
        let destinationName = child.name;

        if (collectionName === 'documents') {
          if (!child.name.endsWith('.json')) {
            throw new StorageError(`Unsupported legacy Document entry: ${child.name}`, sourcePath);
          }
          const rawDocument = parseJson(bytes, sourcePath, 'Document');
          const parsedDocument = DocumentSchema.safeParse(rawDocument);
          if (!parsedDocument.success) {
            throw new StorageError(`Invalid Document metadata: ${parsedDocument.error.message}`, sourcePath, parsedDocument.error);
          }
          const document = parsedDocument.data;
          if (document.topicId !== topic.id || child.name !== `${document.id}.json`) {
            throw new StorageError('Document identity or filename does not match its Topic', sourcePath);
          }
          if (documentIds.has(document.id)) {
            throw new StorageError(`Duplicate Document ID: ${document.id}`, sourcePath, undefined, 'ERR_DUPLICATE_DOCUMENT');
          }
          documentIds.add(document.id);
          const documentPaths = documentPathsByTopic.get(topic.id) ?? new Set<string>();
          if (documentPaths.has(document.path)) {
            throw new StorageError(`Duplicate Document path: ${document.path}`, sourcePath, undefined, 'ERR_DUPLICATE_DOCUMENT_PATH');
          }
          documentPaths.add(document.path);
          documentPathsByTopic.set(topic.id, documentPaths);
          await validateMarkdownReference(topicPath, document.path);
        } else if (collectionName === 'events') {
          if (!child.name.endsWith('.json')) {
            throw new StorageError(`Unsupported legacy Event entry: ${child.name}`, sourcePath);
          }
          const rawEvent = parseJson(bytes, sourcePath, 'Event');
          const parsedEvent = EventSchema.safeParse(rawEvent);
          if (!parsedEvent.success || parsedEvent.data.topicId !== topic.id || child.name !== `${parsedEvent.data.id}.json`) {
            throw new StorageError('Invalid Event record or Event filename', sourcePath, parsedEvent.success ? undefined : parsedEvent.error, 'ERR_INVALID_EVENT');
          }
        } else {
          if (!snapshotHashPattern.test(child.name) || sha256(bytes) !== child.name) {
            throw new StorageError('Snapshot filename or content hash is invalid', sourcePath, undefined, 'ERR_INVALID_SNAPSHOT_HASH');
          }
        }

        destinationName = child.name;
        files.push({
          sourcePath: relative(workspacePath, sourcePath),
          destinationPath: `topics/${topic.id}/${collectionName}/${destinationName}`,
          sha256: sha256(bytes),
          size: bytes.length,
        });
      }
    }
  }

  topics.sort((left, right) => left.topicId.localeCompare(right.topicId));
  files.sort((left, right) => left.destinationPath.localeCompare(right.destinationPath));
  return { topics, files };
}

async function ensureDirectory(path: string, description: string): Promise<void> {
  try {
    await mkdir(path, { mode: 0o700 });
  } catch (error) {
    if (!isErrno(error, 'EEXIST')) {
      throw new StorageError(`Unable to create ${description}`, path, error);
    }
  }
  let stats;
  try {
    stats = await lstat(path, { bigint: true });
  } catch (error) {
    throw new StorageError(`Unable to inspect ${description}`, path, error);
  }
  if (stats.isSymbolicLink() || !stats.isDirectory()) {
    throw new StorageError(`${description} must be a real directory`, path);
  }
}

async function writeAtomicReplace(path: string, bytes: Buffer, description: string): Promise<void> {
  const parentPath = dirname(path);
  const temporaryPath = join(parentPath, `.tmp-${randomUUID()}`);
  let handle;
  let temporaryCreated = false;
  try {
    handle = await open(temporaryPath, 'wx', 0o600);
    temporaryCreated = true;
    await handle.writeFile(bytes);
    await handle.sync();
    await handle.close();
    handle = undefined;
    await rename(temporaryPath, path);
    temporaryCreated = false;
    const parentHandle = await open(parentPath, fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW);
    try {
      await parentHandle.sync();
    } finally {
      await parentHandle.close();
    }
  } catch (error) {
    throw new StorageError(`Unable to atomically update ${description}`, path, error);
  } finally {
    await handle?.close().catch(() => undefined);
    if (temporaryCreated) await unlink(temporaryPath).catch((error) => {
      if (!isErrno(error, 'ENOENT')) throw new StorageError(`Unable to clean up temporary ${description}`, temporaryPath, error);
    });
  }
}

function parseJournal(value: unknown, path: string): MigrationJournal {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new StorageError('Invalid Workspace migration journal', path);
  }
  const journal = value as Partial<MigrationJournal>;
  const phases: MigrationPhase[] = ['copying', 'ready-to-commit', 'registry-committed', 'complete'];
  if (
    journal.schemaVersion !== journalSchemaVersion ||
    typeof journal.migrationId !== 'string' ||
    journal.migrationId.length === 0 ||
    !phases.includes(journal.phase as MigrationPhase) ||
    !Array.isArray(journal.topics) ||
    !Array.isArray(journal.files) ||
    !Array.isArray(journal.copiedFiles)
  ) {
    throw new StorageError('Invalid Workspace migration journal', path);
  }
  const parsedRegistry = WorkspaceRegistrySchema.safeParse({ schemaVersion: 1, topics: journal.topics });
  if (!parsedRegistry.success) {
    throw new StorageError('Invalid Workspace migration journal Topic inventory', path, parsedRegistry.error);
  }
  for (const file of journal.files) {
    if (
      typeof file !== 'object' ||
      file === null ||
      typeof file.sourcePath !== 'string' ||
      typeof file.destinationPath !== 'string' ||
      !/^[0-9a-f]{64}$/.test(file.sha256) ||
      !Number.isSafeInteger(file.size) ||
      file.size < 0
    ) {
      throw new StorageError('Invalid Workspace migration journal file inventory', path);
    }
    assertSafeRelativePath(file.sourcePath, 'migration source');
    assertSafeRelativePath(file.destinationPath, 'migration destination');
  }
  if (journal.copiedFiles.some((file) => typeof file !== 'string')) {
    throw new StorageError('Invalid Workspace migration journal progress', path);
  }
  return journal as MigrationJournal;
}

async function readJournal(path: string): Promise<MigrationJournal> {
  const bytes = await readRegularFile(path, 'Workspace migration journal');
  return parseJournal(parseJson(bytes, path, 'Workspace migration journal'), path);
}

async function saveJournal(path: string, journal: MigrationJournal): Promise<void> {
  await writeAtomicReplace(path, Buffer.from(`${JSON.stringify(journal)}\n`, 'utf8'), 'Workspace migration journal');
}

async function copyImmutableFile(
  workspacePath: string,
  storageContext: Awaited<ReturnType<typeof openWorkspaceStorage>>,
  file: MigrationFile,
): Promise<void> {
  const sourcePath = join(workspacePath, ...file.sourcePath.split('/'));
  const sourceBytes = await readRegularFile(sourcePath, 'legacy migration source');
  if (sourceBytes.length !== file.size || sha256(sourceBytes) !== file.sha256) {
    throw new StorageError('Legacy source changed after migration inventory was created', sourcePath, undefined, 'ERR_MIGRATION_SOURCE_CHANGED');
  }

  const access = await getWorkspaceStorageAccess(storageContext);
  const destinationPath = join(access.storageDescriptorPath, ...file.destinationPath.split('/'));
  const displayDestinationPath = join(access.topicsPath, ...file.destinationPath.split('/').slice(1));
  const destinationParent = dirname(destinationPath);
  const relativeParent = relative(access.storageDescriptorPath, destinationParent);
  let current = access.storageDescriptorPath;
  for (const segment of relativeParent.split(sep).filter(Boolean)) {
    current = join(current, segment);
    await ensureDirectory(current, 'central migration destination directory');
  }

  let destinationStats;
  try {
    destinationStats = await lstat(destinationPath, { bigint: true });
  } catch (error) {
    if (!isErrno(error, 'ENOENT')) throw new StorageError('Unable to inspect central migration destination', destinationPath, error);
  }
  if (destinationStats) {
    if (destinationStats.isSymbolicLink() || !destinationStats.isFile()) {
      throw new StorageError('Central migration destination is not a regular file', destinationPath);
    }
    const existing = await readRegularFile(displayDestinationPath, 'central migration destination');
    if (!existing.equals(sourceBytes)) {
      throw new StorageError('Migration destination conflict: existing central bytes differ from legacy source', destinationPath, undefined, 'ERR_MIGRATION_CONFLICT');
    }
    await getWorkspaceStorageAccess(storageContext);
    return;
  }

  const temporaryPath = join(destinationParent, `.tmp-${randomUUID()}`);
  let handle;
  let temporaryCreated = false;
  try {
    handle = await open(temporaryPath, 'wx', 0o600);
    temporaryCreated = true;
    await handle.writeFile(sourceBytes);
    await handle.sync();
    await handle.close();
    handle = undefined;
    await getWorkspaceStorageAccess(storageContext);
    try {
      await link(temporaryPath, destinationPath);
    } catch (error) {
      if (!isErrno(error, 'EEXIST')) throw error;
      const existing = await readRegularFile(displayDestinationPath, 'central migration destination');
      if (!existing.equals(sourceBytes)) {
        throw new StorageError('Migration destination conflict: existing central bytes differ from legacy source', destinationPath, undefined, 'ERR_MIGRATION_CONFLICT');
      }
    }
    await unlink(temporaryPath);
    temporaryCreated = false;
    const parentHandle = await open(destinationParent, fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW);
    try {
      await parentHandle.sync();
    } finally {
      await parentHandle.close();
    }
    const verified = await readRegularFile(displayDestinationPath, 'copied central migration destination');
    if (!verified.equals(sourceBytes)) {
      throw new StorageError('Copied migration destination failed byte verification', destinationPath);
    }
    await getWorkspaceStorageAccess(storageContext);
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to copy legacy Workspace data safely', destinationPath, error);
  } finally {
    await handle?.close().catch(() => undefined);
    if (temporaryCreated) await unlink(temporaryPath).catch((error) => {
      if (!isErrno(error, 'ENOENT')) throw new StorageError('Unable to clean up migration temporary file', temporaryPath, error);
    });
  }
}

async function publishRegistry(
  storageContext: Awaited<ReturnType<typeof openWorkspaceStorage>>,
  topics: WorkspaceTopicRegistration[],
): Promise<void> {
  const access = await getWorkspaceStorageAccess(storageContext);
  const registry = WorkspaceRegistrySchema.parse({ schemaVersion: 1, topics });
  const destination = join(access.storageDescriptorPath, 'workspace.json');
  const temporary = join(access.storageDescriptorPath, `.tmp-${randomUUID()}`);
  let handle;
  let temporaryCreated = false;
  try {
    handle = await open(temporary, 'wx', 0o600);
    temporaryCreated = true;
    await handle.writeFile(`${JSON.stringify(registry)}\n`, 'utf8');
    await handle.sync();
    await handle.close();
    handle = undefined;
    await getWorkspaceStorageAccess(storageContext);
    await link(temporary, destination);
    await unlink(temporary);
    temporaryCreated = false;
    await access.storageHandle.sync();
  } catch (error) {
    if (isErrno(error, 'EEXIST')) {
      throw new StorageError('Workspace registry already exists; refusing to replace it during migration', destination, error, 'ERR_MIGRATION_CONFLICT');
    }
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to publish Workspace registry after migration', destination, error);
  } finally {
    await handle?.close().catch(() => undefined);
    if (temporaryCreated) await unlink(temporary).catch((error) => {
      if (!isErrno(error, 'ENOENT')) throw new StorageError('Unable to clean up temporary Workspace registry', temporary, error);
    });
  }
}

async function listJournals(migrationsPath: string): Promise<string[]> {
  const entries = await readDirectoryEntries(migrationsPath, 'Workspace migration journal directory');
  const journals: string[] = [];
  for (const entry of entries) {
    const entryPath = join(migrationsPath, entry.name);
    if (entry.name.startsWith('.tmp-')) {
      if (!entry.isFile()) {
        throw new StorageError('Interrupted migration temporary entries must be regular files', entryPath);
      }
      // A process may stop after writing the temporary journal but before its atomic rename.
      // Ignore that uncommitted file; the last published journal remains authoritative.
      continue;
    }
    if (!entry.name.endsWith('.json')) {
      throw new StorageError(`Unsupported migration journal entry: ${entry.name}`, entryPath);
    }
    if (!entry.isFile()) {
      throw new StorageError('Migration journal entries must be regular files', entryPath);
    }
    journals.push(entryPath);
  }
  return journals.sort();
}

async function preflightDestinations(
  workspacePath: string,
  storagePath: string,
  files: MigrationFile[],
): Promise<void> {
  const topicsPath = join(storagePath, 'topics');
  let topicsStats;
  try {
    topicsStats = await lstat(topicsPath, { bigint: true });
  } catch (error) {
    if (isErrno(error, 'ENOENT')) return;
    throw new StorageError('Unable to inspect central Topic storage', topicsPath, error);
  }
  if (topicsStats.isSymbolicLink() || !topicsStats.isDirectory()) {
    throw new StorageError('Central Topic storage must be a real directory', topicsPath);
  }
  await assertRealDirectory(topicsPath, 'central Topic storage directory');

  const expectedTopicIds = new Set(
    files.map((file) => file.destinationPath.split('/')[1]!),
  );
  const expectedDestinations = new Set(files.map((file) => file.destinationPath));
  const existingTopics = await readDirectoryEntries(topicsPath, 'central Topic storage directory');
  for (const topicEntry of existingTopics) {
    const topicPath = join(topicsPath, topicEntry.name);
    if (!expectedTopicIds.has(topicEntry.name)) {
      throw new StorageError(
        'Central Topic data has no matching legacy Topic registration',
        topicPath,
        undefined,
        'ERR_MIGRATION_CONFLICT',
      );
    }
    if (!topicEntry.isDirectory()) {
      throw new StorageError('Central Topic entries must be real directories', topicPath);
    }

    const topicEntries = await readDirectoryEntries(topicPath, 'central Topic migration directory');
    for (const child of topicEntries) {
      const childPath = join(topicPath, child.name);
      if (child.name.startsWith('.tmp-')) {
        if (!child.isFile()) {
          throw new StorageError('Central migration temporary entries must be regular files', childPath);
        }
        continue;
      }

      if (child.name === 'topic.json') {
        const destination = `topics/${topicEntry.name}/topic.json`;
        if (!child.isFile() || !expectedDestinations.has(destination)) {
          throw new StorageError('Unexpected central Topic metadata entry', childPath, undefined, 'ERR_MIGRATION_CONFLICT');
        }
        continue;
      }

      if (child.name === 'documents' || child.name === 'events' || child.name === 'snapshots') {
        if (!child.isDirectory()) {
          throw new StorageError('Central Topic collection entries must be real directories', childPath);
        }
        const collectionEntries = await readDirectoryEntries(childPath, 'central Topic collection directory');
        for (const collectionEntry of collectionEntries) {
          const collectionFilePath = join(childPath, collectionEntry.name);
          if (collectionEntry.name.startsWith('.tmp-')) {
            if (!collectionEntry.isFile()) {
              throw new StorageError('Central migration temporary entries must be regular files', collectionFilePath);
            }
            continue;
          }
          const destination = `topics/${topicEntry.name}/${child.name}/${collectionEntry.name}`;
          if (!collectionEntry.isFile() || !expectedDestinations.has(destination)) {
            throw new StorageError(
              'Central Topic contains data that is not present in the validated legacy inventory',
              collectionFilePath,
              undefined,
              'ERR_MIGRATION_CONFLICT',
            );
          }
        }
        continue;
      }

      throw new StorageError('Unsupported central Topic migration entry', childPath, undefined, 'ERR_MIGRATION_CONFLICT');
    }
  }

  for (const file of files) {
    const destination = join(topicsPath, ...file.destinationPath.split('/').slice(1));
    let current = topicsPath;
    const parentSegments = file.destinationPath.split('/').slice(1, -1);
    let missing = false;
    for (const segment of parentSegments) {
      current = join(current, segment);
      try {
        const stats = await lstat(current, { bigint: true });
        if (stats.isSymbolicLink() || !stats.isDirectory()) {
          throw new StorageError('Central migration destination parent must be a real directory', current);
        }
      } catch (error) {
        if (isErrno(error, 'ENOENT')) {
          missing = true;
          break;
        }
        throw error;
      }
    }
    if (missing) continue;
    try {
      const stats = await lstat(destination, { bigint: true });
      if (stats.isSymbolicLink() || !stats.isFile()) {
        throw new StorageError('Central migration destination must be a regular file', destination);
      }
      const source = await readRegularFile(join(workspacePath, ...file.sourcePath.split('/')), 'legacy migration source');
      const existing = await readRegularFile(destination, 'central migration destination');
      if (!existing.equals(source)) {
        throw new StorageError('Migration destination conflict: existing central bytes differ from legacy source', destination, undefined, 'ERR_MIGRATION_CONFLICT');
      }
    } catch (error) {
      if (!isErrno(error, 'ENOENT')) throw error;
    }
  }
}

function sameInventory(left: MigrationFile[], right: MigrationFile[]): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

export async function migrateWorkspaceStorageInternal(
  workspacePath: string,
  hooks: WorkspaceMigrationHooks = {},
): Promise<WorkspaceMigrationResult> {
  if (
    process.platform !== 'linux' ||
    fsConstants.O_DIRECTORY === undefined ||
    fsConstants.O_NOFOLLOW === undefined
  ) {
    throw new StorageError('Secure Workspace migration requires Linux descriptor-safe filesystem support', workspacePath, undefined, 'ERR_UNSUPPORTED_PLATFORM');
  }

  let rootPath: string;
  try {
    rootPath = await realpath(workspacePath);
  } catch (error) {
    throw new StorageError('Unable to resolve Workspace root for migration', workspacePath, error);
  }
  await assertRealDirectory(rootPath, 'Workspace root');

  const inventory = await inventoryLegacyWorkspace(rootPath);
  const storagePath = join(rootPath, '.mochi');
  let storageStats;
  try {
    storageStats = await lstat(storagePath, { bigint: true });
  } catch (error) {
    if (!isErrno(error, 'ENOENT')) throw new StorageError('Unable to inspect Workspace storage', storagePath, error);
  }
  if (storageStats && (storageStats.isSymbolicLink() || !storageStats.isDirectory())) {
    throw new StorageError('Workspace .mochi must be a real directory', storagePath);
  }

  let existingRegistry: ReturnType<typeof WorkspaceRegistrySchema.parse> | undefined;
  if (storageStats) {
    const registryPath = join(storagePath, 'workspace.json');
    let registryStats;
    try {
      registryStats = await lstat(registryPath, { bigint: true });
    } catch (error) {
      if (!isErrno(error, 'ENOENT')) throw new StorageError('Unable to inspect existing Workspace registry', registryPath, error);
    }
    if (registryStats) {
      if (registryStats.isSymbolicLink() || !registryStats.isFile()) {
        throw new StorageError('Existing Workspace registry must be a regular file', registryPath);
      }
      const registryBytes = await readRegularFile(registryPath, 'Workspace registry');
      const registryValue = parseJson(registryBytes, registryPath, 'Workspace registry');
      const parsedRegistry = WorkspaceRegistrySchema.safeParse(registryValue);
      if (!parsedRegistry.success) {
        throw new StorageError('Existing Workspace registry is invalid', registryPath, parsedRegistry.error);
      }
      existingRegistry = parsedRegistry.data;
      if (inventory.topics.length === 0) {
        return { migrationId: 'already-migrated', status: 'already-migrated', topicCount: existingRegistry.topics.length, fileCount: 0 };
      }
    }
  }

  await preflightDestinations(rootPath, storagePath, inventory.files);
  if (!storageStats) await ensureDirectory(storagePath, 'Workspace .mochi directory');
  const topicsPath = join(storagePath, 'topics');
  const migrationsPath = join(storagePath, journalDirectoryName);
  await ensureDirectory(topicsPath, 'central Topic storage directory');
  await ensureDirectory(migrationsPath, 'Workspace migration journal directory');

  const journalPaths = await listJournals(migrationsPath);
  if (journalPaths.length > 1) {
    throw new StorageError('Multiple Workspace migration journals require manual recovery', migrationsPath, undefined, 'ERR_MIGRATION_AMBIGUOUS');
  }
  const resumed = journalPaths.length === 1;
  let journal: MigrationJournal;
  let journalPath: string;
  if (resumed) {
    journalPath = journalPaths[0]!;
    journal = await readJournal(journalPath);
    if (!sameInventory(journal.files, inventory.files) || JSON.stringify(journal.topics) !== JSON.stringify(inventory.topics)) {
      throw new StorageError('Legacy Workspace inventory changed since migration started', journalPath, undefined, 'ERR_MIGRATION_SOURCE_CHANGED');
    }
  } else {
    if (existingRegistry) {
      throw new StorageError('Workspace registry already exists alongside legacy Topic storage without a migration journal', join(storagePath, 'workspace.json'), undefined, 'ERR_MIGRATION_CONFLICT');
    }
    const migrationId = randomUUID();
    journalPath = join(migrationsPath, `${migrationId}.json`);
    journal = {
      schemaVersion: journalSchemaVersion,
      migrationId,
      phase: 'copying',
      topics: inventory.topics,
      files: inventory.files,
      copiedFiles: [],
    };
    await saveJournal(journalPath, journal);
  }

  if (existingRegistry) {
    if (JSON.stringify(existingRegistry.topics) !== JSON.stringify(journal.topics)) {
      throw new StorageError('Committed Workspace registry does not match the migration journal', join(storagePath, 'workspace.json'), undefined, 'ERR_MIGRATION_CONFLICT');
    }
    if (journal.phase === 'copying') {
      throw new StorageError('Workspace registry exists before migration reached its commit phase', join(storagePath, 'workspace.json'), undefined, 'ERR_MIGRATION_CONFLICT');
    }
  } else if (journal.phase === 'registry-committed' || journal.phase === 'complete') {
    throw new StorageError('Migration journal records a committed registry that is missing', join(storagePath, 'workspace.json'), undefined, 'ERR_MIGRATION_INCOMPLETE');
  }

  if (journal.phase === 'complete') {
    return {
      migrationId: journal.migrationId,
      status: 'already-migrated',
      topicCount: journal.topics.length,
      fileCount: journal.files.length,
    };
  }

  const storageContext = await openWorkspaceStorage(rootPath);
  try {
    if (journal.phase === 'copying' || journal.phase === 'ready-to-commit' || journal.phase === 'registry-committed') {
      for (const file of journal.files) {
        const alreadyRecorded = journal.copiedFiles.includes(file.destinationPath);
        await copyImmutableFile(rootPath, storageContext, file);
        if (!alreadyRecorded) {
          journal.copiedFiles.push(file.destinationPath);
          await saveJournal(journalPath, journal);
          if (journal.phase === 'copying') await hooks.afterCopy?.();
        }
      }
      if (journal.phase === 'copying') {
        journal.phase = 'ready-to-commit';
        await saveJournal(journalPath, journal);
      }
    }

    if (journal.phase === 'ready-to-commit') {
      if (existingRegistry) {
        journal.phase = 'registry-committed';
        await saveJournal(journalPath, journal);
      } else {
        await hooks.beforeRegistryCommit?.();
        await getWorkspaceStorageAccess(storageContext);
        await publishRegistry(storageContext, journal.topics);
        journal.phase = 'registry-committed';
        await saveJournal(journalPath, journal);
      }
    }

    if (journal.phase === 'registry-committed') {
      await hooks.afterRegistryCommit?.();
      journal.phase = 'complete';
      await saveJournal(journalPath, journal);
    }
  } finally {
    await storageContext.close();
  }

  return {
    migrationId: journal.migrationId,
    status: resumed ? 'resumed' : 'migrated',
    topicCount: journal.topics.length,
    fileCount: journal.files.length,
  };
}

export async function migrateWorkspaceStorage(
  workspacePath: string,
): Promise<WorkspaceMigrationResult> {
  return migrateWorkspaceStorageInternal(workspacePath);
}
