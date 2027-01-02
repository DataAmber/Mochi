import { randomUUID } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import {
  link,
  lstat,
  mkdir,
  open,
  realpath,
  stat,
  unlink,
} from 'node:fs/promises';
import { basename, join, relative, sep, isAbsolute } from 'node:path';
import {
  WorkspaceTopicRegistrationSchema,
} from '@mochi/contracts';
import {
  getWorkspaceStorageAccess,
  StorageError,
  type WorkspaceStorageContext,
} from './workspace-storage.js';
import { readWorkspaceRegistry } from './workspace-registry.js';
import { readRegisteredTopicMetadata } from './topic-registry.js';

type StorageDirectoryName = 'events' | 'snapshots';

export type TopicStorageContext = {
  readonly workspaceContext: WorkspaceStorageContext;
  readonly topicId: string;
  readonly topicStoragePath: string;
  readonly topicStorageDescriptorPath: string;
  readonly topicHandle: FileHandle;
  close(): Promise<void>;
};

export type StorageDirectory = {
  readonly name: StorageDirectoryName;
  readonly path: string;
  readonly descriptorPath: string;
  readonly handle: FileHandle;
  readonly topicContext: TopicStorageContext;
  close(): Promise<void>;
};

function isErrno(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function descriptorPath(handle: FileHandle): string {
  return join('/proc/self/fd', String(handle.fd));
}

function assertLinuxDescriptorSupport(path: string): void {
  if (
    process.platform !== 'linux' ||
    fsConstants.O_DIRECTORY === undefined ||
    fsConstants.O_NOFOLLOW === undefined
  ) {
    throw new StorageError(
      'Secure Workspace Event and Snapshot storage requires Linux descriptor-relative filesystem operations',
      path,
      undefined,
      'ERR_UNSUPPORTED_PLATFORM',
    );
  }
}

function assertSafeFileName(fileName: string, directoryPath: string): void {
  if (
    fileName.length === 0 ||
    basename(fileName) !== fileName ||
    fileName === '.' ||
    fileName === '..' ||
    fileName.includes('/') ||
    fileName.includes('\\') ||
    fileName.includes('\0')
  ) {
    throw new StorageError('Storage filename must be one safe path segment', join(directoryPath, fileName));
  }
}

function isWithinDirectory(directoryPath: string, candidatePath: string): boolean {
  const relativePath = relative(directoryPath, candidatePath);
  return (
    relativePath === '' ||
    (relativePath !== '..' &&
      !relativePath.startsWith(`..${sep}`) &&
      !isAbsolute(relativePath))
  );
}

function assertWithinDirectory(
  directoryPath: string,
  candidatePath: string,
  description: string,
  errorPath: string,
): void {
  if (!isWithinDirectory(directoryPath, candidatePath)) {
    throw new StorageError(`${description} resolves outside Workspace-owned Topic storage`, errorPath);
  }
}

async function validateTopicStorageContext(
  context: TopicStorageContext,
): Promise<Awaited<ReturnType<typeof getWorkspaceStorageAccess>>> {
  const access = await getWorkspaceStorageAccess(context.workspaceContext);
  const expectedTopicPath = join(access.storagePath, 'topics', context.topicId);
  const descriptorTopicPath = join(access.topicsDescriptorPath, context.topicId);

  let currentStats;
  try {
    currentStats = await lstat(descriptorTopicPath, { bigint: true });
  } catch (error) {
    throw new StorageError('Unable to inspect central Topic storage directory', expectedTopicPath, error);
  }
  if (currentStats.isSymbolicLink() || !currentStats.isDirectory()) {
    throw new StorageError('Central Topic storage must remain a real directory', expectedTopicPath);
  }

  const openedStats = await context.topicHandle.stat({ bigint: true });
  if (
    openedStats.dev !== currentStats.dev ||
    openedStats.ino !== currentStats.ino
  ) {
    throw new StorageError('Central Topic storage directory was replaced after validation', expectedTopicPath);
  }

  const canonicalPath = await realpath(descriptorTopicPath);
  if (canonicalPath !== expectedTopicPath || canonicalPath !== context.topicStoragePath) {
    throw new StorageError('Central Topic storage directory no longer resolves beneath Workspace .mochi', expectedTopicPath);
  }
  return access;
}

export async function getTopicStorageContext(
  workspaceContext: WorkspaceStorageContext,
  topicId: string,
): Promise<TopicStorageContext> {
  assertLinuxDescriptorSupport(topicId);
  const access = await getWorkspaceStorageAccess(workspaceContext);
  const registrationShape = WorkspaceTopicRegistrationSchema.safeParse({
    topicId,
    directoryName: 'topic',
    filesystemIdentity: null,
  });
  if (!registrationShape.success) {
    throw new StorageError('Invalid Topic ID', topicId, registrationShape.error, 'ERR_INVALID_TOPIC_ID');
  }

  const registry = await readWorkspaceRegistry(workspaceContext);
  if (!registry.topics.some((registration) => registration.topicId === topicId)) {
    throw new StorageError(
      'Topic ID is not registered in this Workspace',
      join(access.storagePath, 'workspace.json'),
      undefined,
      'ERR_TOPIC_NOT_REGISTERED',
    );
  }

  await readRegisteredTopicMetadata(workspaceContext, topicId);

  const topicStoragePath = join(access.storagePath, 'topics', topicId);
  const topicStorageDescriptorPath = join(access.topicsDescriptorPath, topicId);
  let initialStats;
  try {
    initialStats = await lstat(topicStorageDescriptorPath, { bigint: true });
  } catch (error) {
    throw new StorageError('Unable to inspect central Topic storage directory', topicStoragePath, error);
  }
  if (initialStats.isSymbolicLink()) {
    throw new StorageError('Symbolic link is not allowed for central Topic storage', topicStoragePath);
  }
  if (!initialStats.isDirectory()) {
    throw new StorageError('Central Topic storage entry must be a directory', topicStoragePath);
  }

  let topicHandle: FileHandle | undefined;
  try {
    topicHandle = await open(
      topicStorageDescriptorPath,
      fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW,
    );
    const openedStats = await topicHandle.stat({ bigint: true });
    if (openedStats.dev !== initialStats.dev || openedStats.ino !== initialStats.ino) {
      throw new StorageError('Central Topic storage changed during validation', topicStoragePath);
    }
    const canonicalPath = await realpath(topicStorageDescriptorPath);
    if (canonicalPath !== topicStoragePath) {
      throw new StorageError('Central Topic storage resolves outside Workspace .mochi', topicStoragePath);
    }

    const ownedHandle = topicHandle;
    let closed = false;
    const result: TopicStorageContext = {
      workspaceContext,
      topicId,
      topicStoragePath,
      topicStorageDescriptorPath,
      topicHandle: ownedHandle,
      async close(): Promise<void> {
        if (closed) return;
        closed = true;
        await ownedHandle.close();
      },
    };
    topicHandle = undefined;
    return result;
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to safely open central Topic storage', topicStoragePath, error);
  } finally {
    await topicHandle?.close();
  }
}

export async function ensureStorageDirectory(
  context: TopicStorageContext,
  name: StorageDirectoryName,
  create: boolean,
): Promise<StorageDirectory | undefined> {
  const access = await validateTopicStorageContext(context);
  const directoryPath = join(context.topicStoragePath, name);
  const childDescriptorPath = join(descriptorPath(context.topicHandle), name);

  let initialStats;
  try {
    initialStats = await lstat(childDescriptorPath, { bigint: true });
  } catch (error) {
    if (!isErrno(error, 'ENOENT')) {
      throw new StorageError(`Unable to inspect ${name} directory`, directoryPath, error);
    }
    if (!create) return undefined;
    try {
      await mkdir(childDescriptorPath, { mode: 0o700 });
    } catch (createError) {
      if (!isErrno(createError, 'EEXIST')) {
        throw new StorageError(`Unable to create ${name} directory`, directoryPath, createError);
      }
    }
    try {
      initialStats = await lstat(childDescriptorPath, { bigint: true });
    } catch (error) {
      throw new StorageError(`Unable to inspect created ${name} directory`, directoryPath, error);
    }
  }

  if (initialStats.isSymbolicLink()) {
    throw new StorageError(`Symbolic link is not allowed for ${name} directory`, directoryPath);
  }
  if (!initialStats.isDirectory()) {
    throw new StorageError(`${name} storage entry must be a directory`, directoryPath);
  }

  let handle: FileHandle | undefined;
  try {
    handle = await open(
      childDescriptorPath,
      fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW,
    );
    const openedStats = await handle.stat({ bigint: true });
    if (openedStats.dev !== initialStats.dev || openedStats.ino !== initialStats.ino) {
      throw new StorageError(`${name} directory changed during validation`, directoryPath);
    }
    const canonicalPath = await realpath(childDescriptorPath);
    if (canonicalPath !== directoryPath) {
      throw new StorageError(`${name} directory resolves outside central Topic storage`, directoryPath);
    }

    const ownedHandle = handle;
    let closed = false;
    const result: StorageDirectory = {
      name,
      path: directoryPath,
      descriptorPath: descriptorPath(ownedHandle),
      handle: ownedHandle,
      topicContext: context,
      async close(): Promise<void> {
        if (closed) return;
        closed = true;
        await ownedHandle.close();
      },
    };
    handle = undefined;
    await access.topicsHandle.stat();
    return result;
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError(`Unable to safely open ${name} directory`, directoryPath, error);
  } finally {
    await handle?.close();
  }
}

async function validateStorageDirectory(
  directory: StorageDirectory,
): Promise<void> {
  const access = await validateTopicStorageContext(directory.topicContext);
  const expectedPath = join(directory.topicContext.topicStoragePath, directory.name);
  const descriptorChildPath = join(
    descriptorPath(directory.topicContext.topicHandle),
    directory.name,
  );

  let currentStats;
  try {
    currentStats = await lstat(descriptorChildPath, { bigint: true });
  } catch (error) {
    throw new StorageError('Unable to inspect Workspace storage directory', expectedPath, error);
  }
  if (currentStats.isSymbolicLink() || !currentStats.isDirectory()) {
    throw new StorageError('Workspace storage directory must remain a real directory', expectedPath);
  }

  const openedStats = await directory.handle.stat({ bigint: true });
  if (openedStats.dev !== currentStats.dev || openedStats.ino !== currentStats.ino) {
    throw new StorageError('Workspace storage directory was moved or replaced', expectedPath);
  }
  const canonicalPath = await realpath(descriptorChildPath);
  if (canonicalPath !== expectedPath || canonicalPath !== directory.path) {
    throw new StorageError('Workspace storage directory is no longer beneath its Topic directory', expectedPath);
  }
  assertWithinDirectory(access.storagePath, canonicalPath, 'Storage directory', expectedPath);
}

export async function atomicCreateFile(
  directory: StorageDirectory,
  fileName: string,
  content: Buffer,
): Promise<void> {
  assertSafeFileName(fileName, directory.path);
  const destinationPath = join(directory.path, fileName);
  const descriptorDestinationPath = join(directory.descriptorPath, fileName);
  const temporaryPath = join(directory.descriptorPath, `.tmp-${randomUUID()}`);
  let handle: FileHandle | undefined;
  let temporaryCreated = false;
  let destinationCreated = false;

  try {
    await validateStorageDirectory(directory);
    handle = await open(temporaryPath, 'wx', 0o600);
    temporaryCreated = true;
    await handle.writeFile(content);
    await handle.sync();
    await handle.close();
    handle = undefined;

    await validateStorageDirectory(directory);
    await link(temporaryPath, descriptorDestinationPath);
    destinationCreated = true;
    await unlink(temporaryPath);
    temporaryCreated = false;
    await directory.handle.sync();

    try {
      await validateStorageDirectory(directory);
    } catch (error) {
      await unlink(descriptorDestinationPath).catch(() => undefined);
      destinationCreated = false;
      throw error;
    }
  } catch (error) {
    if (isErrno(error, 'EEXIST')) {
      throw new StorageError('Storage destination already exists; records are create-only', destinationPath, error, 'EEXIST');
    }
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to atomically create Workspace storage file', destinationPath, error);
  } finally {
    let cleanupError: unknown;
    if (handle) {
      try {
        await handle.close();
      } catch (error) {
        cleanupError = error;
      }
    }
    if (temporaryCreated) {
      try {
        await unlink(temporaryPath);
      } catch (error) {
        if (!isErrno(error, 'ENOENT') && cleanupError === undefined) cleanupError = error;
      }
    }
    if (cleanupError !== undefined) {
      throw new StorageError('Unable to clean up temporary Workspace storage file', temporaryPath, cleanupError);
    }
    if (destinationCreated) {
      // The create-only destination is intentionally retained after successful validation.
    }
  }
}

export async function readStorageFile(
  directory: StorageDirectory,
  fileName: string,
): Promise<Buffer> {
  assertSafeFileName(fileName, directory.path);
  const displayPath = join(directory.path, fileName);
  const descriptorFilePath = join(directory.descriptorPath, fileName);
  let handle: FileHandle | undefined;

  try {
    await validateStorageDirectory(directory);
    const initialStats = await lstat(descriptorFilePath, { bigint: true });
    if (initialStats.isSymbolicLink()) {
      throw new StorageError('Symbolic link is not allowed for Workspace storage file', displayPath);
    }
    if (!initialStats.isFile()) {
      throw new StorageError('Workspace storage entry must be a regular file', displayPath);
    }

    handle = await open(descriptorFilePath, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const openedStats = await handle.stat({ bigint: true });
    if (
      !openedStats.isFile() ||
      openedStats.dev !== initialStats.dev ||
      openedStats.ino !== initialStats.ino
    ) {
      throw new StorageError('Workspace storage file changed during validation', displayPath);
    }

    const canonicalPath = await realpath(descriptorFilePath);
    assertWithinDirectory(directory.path, canonicalPath, 'Storage file', displayPath);
    const canonicalStats = await lstat(canonicalPath, { bigint: true });
    if (
      canonicalStats.isSymbolicLink() ||
      !canonicalStats.isFile() ||
      canonicalStats.dev !== openedStats.dev ||
      canonicalStats.ino !== openedStats.ino
    ) {
      throw new StorageError('Canonical storage path does not identify the opened file', displayPath);
    }

    const bytes = await handle.readFile();
    await validateStorageDirectory(directory);
    return bytes;
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to safely read Workspace storage file', displayPath, error);
  } finally {
    await handle?.close();
  }
}
