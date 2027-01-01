import { randomUUID } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import { lstat, mkdir, open, link, realpath, stat, unlink } from 'node:fs/promises';
import { basename, isAbsolute, join, relative, sep } from 'node:path';
import { TopicSchema, type Topic } from '@mochi/contracts';

export class StorageError extends Error {
  constructor(
    message: string,
    readonly path: string,
    cause?: unknown,
    readonly code?: string,
  ) {
    super(`${message}: ${path}`, cause === undefined ? undefined : { cause });
    this.name = 'StorageError';
  }
}

export type TopicStorageContext = {
  topicDirectoryPath: string;
  metadataDirectoryPath: string;
  metadataDirectoryDev: number;
  metadataDirectoryIno: number;
  topic: Topic;
};

export type StorageDirectory = {
  path: string;
  descriptorPath: string;
  handle: FileHandle;
  parentHandle: FileHandle;
  close(): Promise<void>;
};

type StorageDirectoryName = 'events' | 'snapshots';

function isErrno(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function assertDescriptorRelativeSupport(path: string): string {
  if (process.platform !== 'linux' && process.platform !== 'darwin') {
    throw new StorageError(
      'Secure Topic storage is unavailable on this platform because descriptor-relative filesystem operations are not supported',
      path,
      undefined,
      'ERR_UNSUPPORTED_PLATFORM',
    );
  }
  if (fsConstants.O_DIRECTORY === undefined || fsConstants.O_NOFOLLOW === undefined) {
    throw new StorageError('Required no-follow directory operations are unavailable on this platform', path, undefined, 'ERR_UNSUPPORTED_PLATFORM');
  }
  return process.platform === 'linux' ? '/proc/self/fd' : '/dev/fd';
}

function descriptorPath(fd: number, root: string): string {
  return join(root, String(fd));
}

function isWithinDirectory(directoryPath: string, candidatePath: string): boolean {
  const relativePath = relative(directoryPath, candidatePath);
  return relativePath === '' || (relativePath !== '..' && !relativePath.startsWith(`..${sep}`) && !isAbsolute(relativePath));
}

function assertWithinDirectory(directoryPath: string, candidatePath: string, description: string, errorPath: string): void {
  if (!isWithinDirectory(directoryPath, candidatePath)) {
    throw new StorageError(`${description} resolves outside the Topic directory`, errorPath);
  }
}

async function resolveRealDirectory(path: string, description: string): Promise<string> {
  let stats;
  try {
    stats = await lstat(path);
  } catch (error) {
    throw new StorageError(`Unable to inspect ${description}`, path, error);
  }
  if (stats.isSymbolicLink()) throw new StorageError(`Symbolic link is not allowed for ${description}`, path);
  if (!stats.isDirectory()) throw new StorageError(`${description} must be a directory`, path);
  try {
    return await realpath(path);
  } catch (error) {
    throw new StorageError(`Unable to resolve ${description}`, path, error);
  }
}

async function openDirectoryHandle(path: string, description: string): Promise<FileHandle> {
  const handle = await open(path, fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW);
  try {
    const opened = await handle.stat();
    const current = await lstat(path);
    if (
      !opened.isDirectory()
      || current.isSymbolicLink()
      || !current.isDirectory()
      || opened.dev !== current.dev
      || opened.ino !== current.ino
    ) {
      throw new StorageError(`${description} changed during validation`, path);
    }
    return handle;
  } catch (error) {
    await handle.close();
    if (error instanceof StorageError) throw error;
    throw new StorageError(`Unable to safely open ${description}`, path, error);
  }
}

export async function getTopicStorageContext(topicDirectoryPath: string): Promise<TopicStorageContext> {
  const descriptorRoot = assertDescriptorRelativeSupport(topicDirectoryPath);
  const topicDirectory = await resolveRealDirectory(topicDirectoryPath, 'Topic directory');
  const initialTopicStats = await lstat(topicDirectory);
  if (
    initialTopicStats.isSymbolicLink()
    || !initialTopicStats.isDirectory()
    || await realpath(topicDirectoryPath) !== topicDirectory
  ) {
    throw new StorageError('Topic directory changed during validation', topicDirectory);
  }
  const topicHandle = await openDirectoryHandle(topicDirectory, 'Topic directory');
  let metadataHandle: FileHandle | undefined;
  let metadataFileHandle: FileHandle | undefined;
  const metadataDirectoryPath = join(topicDirectory, '.mochi');
  try {
    const topicStats = await topicHandle.stat();
    if (
      topicStats.dev !== initialTopicStats.dev
      || topicStats.ino !== initialTopicStats.ino
      || await realpath(topicDirectory) !== topicDirectory
    ) {
      throw new StorageError('Topic directory changed during validation', topicDirectory);
    }
    const metadataPath = join(descriptorPath(topicHandle.fd, descriptorRoot), '.mochi');
    metadataHandle = await openDirectoryHandle(metadataPath, 'Topic metadata directory');
    const metadataStats = await metadataHandle.stat();
    const canonicalMetadataDirectory = await realpath(metadataPath);
    assertWithinDirectory(topicDirectory, canonicalMetadataDirectory, 'Topic metadata directory', metadataDirectoryPath);

    const metadataFilePath = join(descriptorPath(metadataHandle.fd, descriptorRoot), 'topic.json');
    const initialFileStats = await lstat(metadataFilePath);
    if (initialFileStats.isSymbolicLink()) throw new StorageError('Symbolic link is not allowed for Topic metadata', metadataDirectoryPath + '/topic.json');
    if (!initialFileStats.isFile()) throw new StorageError('Topic metadata must be a regular file', metadataDirectoryPath + '/topic.json');

    metadataFileHandle = await open(metadataFilePath, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const openedFileStats = await metadataFileHandle.stat();
    if (
      !openedFileStats.isFile()
      || openedFileStats.dev !== initialFileStats.dev
      || openedFileStats.ino !== initialFileStats.ino
    ) {
      throw new StorageError('Topic metadata changed during validation', metadataDirectoryPath + '/topic.json');
    }
    const canonicalMetadataFile = await realpath(metadataFilePath);
    assertWithinDirectory(canonicalMetadataDirectory, canonicalMetadataFile, 'Topic metadata file', metadataDirectoryPath + '/topic.json');
    const canonicalFileStats = await lstat(canonicalMetadataFile);
    if (canonicalFileStats.dev !== openedFileStats.dev || canonicalFileStats.ino !== openedFileStats.ino || !canonicalFileStats.isFile()) {
      throw new StorageError('Canonical Topic metadata path does not identify the opened file', metadataDirectoryPath + '/topic.json');
    }

    const source = await metadataFileHandle.readFile({ encoding: 'utf8' });
    let rawTopic: unknown;
    try {
      rawTopic = JSON.parse(source) as unknown;
    } catch (error) {
      throw new StorageError('Malformed Topic metadata JSON', metadataDirectoryPath + '/topic.json', error);
    }
    const parsedTopic = TopicSchema.safeParse(rawTopic);
    if (!parsedTopic.success) {
      throw new StorageError(`Invalid Topic metadata: ${parsedTopic.error.message}`, metadataDirectoryPath + '/topic.json', parsedTopic.error);
    }

    const currentTopic = await lstat(topicDirectory);
    const currentMetadata = await lstat(join(topicDirectory, '.mochi'));
    if (
      currentTopic.dev !== topicStats.dev || currentTopic.ino !== topicStats.ino
      || currentMetadata.dev !== metadataStats.dev || currentMetadata.ino !== metadataStats.ino
      || currentMetadata.isSymbolicLink()
    ) {
      throw new StorageError('Topic metadata directory changed during access', metadataDirectoryPath);
    }

    return {
      topicDirectoryPath: topicDirectory,
      metadataDirectoryPath: canonicalMetadataDirectory,
      metadataDirectoryDev: metadataStats.dev,
      metadataDirectoryIno: metadataStats.ino,
      topic: parsedTopic.data,
    };
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to safely read Topic metadata', metadataDirectoryPath + '/topic.json', error);
  } finally {
    await Promise.all([metadataFileHandle?.close(), metadataHandle?.close(), topicHandle.close()]);
  }
}

export async function ensureStorageDirectory(
  context: TopicStorageContext,
  name: StorageDirectoryName,
  create: boolean,
): Promise<StorageDirectory | undefined> {
  const descriptorRoot = assertDescriptorRelativeSupport(join(context.metadataDirectoryPath, name));
  let parentHandle: FileHandle | undefined;
  let storageHandle: FileHandle | undefined;
  const directoryPath = join(context.metadataDirectoryPath, name);
  try {
    parentHandle = await openDirectoryHandle(context.metadataDirectoryPath, 'Topic metadata directory');
    const parentStats = await parentHandle.stat();
    if (parentStats.dev !== context.metadataDirectoryDev || parentStats.ino !== context.metadataDirectoryIno) {
      throw new StorageError('Topic metadata directory was replaced after validation', context.metadataDirectoryPath);
    }
    const childPath = join(descriptorPath(parentHandle.fd, descriptorRoot), name);
    try {
      await lstat(childPath);
    } catch (error) {
      if (!isErrno(error, 'ENOENT')) throw error;
      if (!create) {
        await parentHandle.close();
        parentHandle = undefined;
        return undefined;
      }
      try {
        await mkdir(childPath);
      } catch (createError) {
        if (!isErrno(createError, 'EEXIST')) throw createError;
      }
    }

    storageHandle = await openDirectoryHandle(childPath, `${name} directory`);
    const openedStats = await storageHandle.stat();
    const currentStats = await lstat(childPath);
    if (
      currentStats.isSymbolicLink()
      || !currentStats.isDirectory()
      || currentStats.dev !== openedStats.dev
      || currentStats.ino !== openedStats.ino
    ) {
      throw new StorageError(`${name} directory changed during validation`, directoryPath);
    }
    const canonicalDirectory = await realpath(childPath);
    assertWithinDirectory(context.metadataDirectoryPath, canonicalDirectory, `${name} directory`, directoryPath);

    const ownedStorageHandle = storageHandle;
    const ownedParentHandle = parentHandle;
    const result: StorageDirectory = {
      path: directoryPath,
      descriptorPath: descriptorPath(ownedStorageHandle.fd, descriptorRoot),
      handle: ownedStorageHandle,
      parentHandle: ownedParentHandle,
      async close() {
        await Promise.all([ownedStorageHandle.close(), ownedParentHandle.close()]);
      },
    };
    storageHandle = undefined;
    parentHandle = undefined;
    return result;
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError(`Unable to safely access ${name} directory`, directoryPath, error);
  } finally {
    await Promise.all([storageHandle?.close(), parentHandle?.close()]);
  }
}

export async function atomicCreateFile(directory: StorageDirectory, fileName: string, content: Buffer): Promise<void> {
  if (basename(fileName) !== fileName || fileName === '.' || fileName === '..') {
    throw new StorageError('Storage filename must be a single path segment', join(directory.path, fileName));
  }
  const destinationPath = join(directory.path, fileName);
  const temporaryPath = join(directory.descriptorPath, `.tmp-${randomUUID()}`);
  assertDescriptorRelativeSupport(directory.path);
  let handle: FileHandle | undefined;
  let temporaryFileCreated = false;
  try {
    const openedDirectoryStats = await directory.handle.stat();
    const currentDirectoryStats = await stat(directory.descriptorPath);
    if (
      !openedDirectoryStats.isDirectory()
      || !currentDirectoryStats.isDirectory()
      || currentDirectoryStats.isSymbolicLink()
      || openedDirectoryStats.dev !== currentDirectoryStats.dev
      || openedDirectoryStats.ino !== currentDirectoryStats.ino
    ) {
      throw new StorageError('Storage directory handle is no longer valid', directory.path);
    }
    handle = await open(temporaryPath, 'wx', 0o600);
    temporaryFileCreated = true;
    await handle.writeFile(content);
    await handle.sync();
    await handle.close();
    handle = undefined;
    await link(temporaryPath, join(directory.descriptorPath, fileName));
  } catch (error) {
    if (isErrno(error, 'EEXIST')) {
      throw new StorageError('Storage destination already exists', destinationPath, error, 'EEXIST');
    }
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to atomically create storage file', destinationPath, error);
  } finally {
    let cleanupError: unknown;
    if (handle) {
      try { await handle.close(); } catch (error) { cleanupError = error; }
    }
    if (temporaryFileCreated) {
      try {
        await unlink(temporaryPath);
      } catch (error) {
        if (!isErrno(error, 'ENOENT') && cleanupError === undefined) cleanupError = error;
      }
    }
    if (cleanupError !== undefined) {
      throw new StorageError('Unable to clean up temporary storage file', temporaryPath, cleanupError);
    }
  }
}

export async function readStorageFile(directory: StorageDirectory, fileName: string): Promise<Buffer> {
  if (basename(fileName) !== fileName || fileName === '.' || fileName === '..') {
    throw new StorageError('Storage filename must be a single path segment', join(directory.path, fileName));
  }
  const filePath = join(directory.path, fileName);
  let fileHandle: FileHandle | undefined;
  try {
    assertDescriptorRelativeSupport(directory.path);
    const openedDirectoryStats = await directory.handle.stat();
    const currentDirectoryStats = await stat(directory.descriptorPath);
    if (
      !openedDirectoryStats.isDirectory()
      || !currentDirectoryStats.isDirectory()
      || currentDirectoryStats.isSymbolicLink()
      || openedDirectoryStats.dev !== currentDirectoryStats.dev
      || openedDirectoryStats.ino !== currentDirectoryStats.ino
    ) {
      throw new StorageError('Storage directory handle is no longer valid', directory.path);
    }

    const descriptorFilePath = join(directory.descriptorPath, fileName);
    const initialStats = await lstat(descriptorFilePath);
    if (initialStats.isSymbolicLink()) throw new StorageError('Symbolic link is not allowed for storage file', filePath);
    if (!initialStats.isFile()) throw new StorageError('Storage entry must be a regular file', filePath);
    fileHandle = await open(descriptorFilePath, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const openedStats = await fileHandle.stat();
    if (
      !openedStats.isFile()
      || openedStats.dev !== initialStats.dev
      || openedStats.ino !== initialStats.ino
    ) {
      throw new StorageError('Storage file changed during validation', filePath);
    }
    const canonicalPath = await realpath(descriptorFilePath);
    assertWithinDirectory(directory.path, canonicalPath, 'Storage file', filePath);
    const canonicalStats = await lstat(canonicalPath);
    if (
      !canonicalStats.isFile()
      || canonicalStats.dev !== openedStats.dev
      || canonicalStats.ino !== openedStats.ino
    ) {
      throw new StorageError('Canonical storage path does not identify the opened file', filePath);
    }
    return await fileHandle.readFile();
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to safely read storage file', filePath, error);
  } finally {
    await fileHandle?.close();
  }
}
