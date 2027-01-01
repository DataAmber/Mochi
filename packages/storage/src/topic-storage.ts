import { randomUUID } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import {
  lstat,
  mkdir,
  open,
  link,
  readFile,
  realpath,
  unlink,
} from 'node:fs/promises';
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
  topic: Topic;
};

type StorageDirectoryName = 'events' | 'snapshots';

function isErrno(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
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
  if (stats.isSymbolicLink()) {
    throw new StorageError(`Symbolic link is not allowed for ${description}`, path);
  }
  if (!stats.isDirectory()) {
    throw new StorageError(`${description} must be a directory`, path);
  }
  try {
    return await realpath(path);
  } catch (error) {
    throw new StorageError(`Unable to resolve ${description}`, path, error);
  }
}

export async function getTopicStorageContext(topicDirectoryPath: string): Promise<TopicStorageContext> {
  const topicDirectory = await resolveRealDirectory(topicDirectoryPath, 'Topic directory');
  const metadataDirectoryPath = join(topicDirectory, '.mochi');
  const metadataDirectory = await resolveRealDirectory(metadataDirectoryPath, 'Topic metadata directory');
  assertWithinDirectory(topicDirectory, metadataDirectory, 'Topic metadata directory', metadataDirectoryPath);
  const topicMetadataPath = join(metadataDirectory, 'topic.json');
  let metadataStats;
  try {
    metadataStats = await lstat(topicMetadataPath);
  } catch (error) {
    throw new StorageError('Unable to inspect Topic metadata', topicMetadataPath, error);
  }
  if (metadataStats.isSymbolicLink()) {
    throw new StorageError('Symbolic link is not allowed for Topic metadata', topicMetadataPath);
  }
  if (!metadataStats.isFile()) {
    throw new StorageError('Topic metadata must be a regular file', topicMetadataPath);
  }
  let source: string;
  try {
    const canonicalMetadataPath = await realpath(topicMetadataPath);
    assertWithinDirectory(metadataDirectory, canonicalMetadataPath, 'Topic metadata file', topicMetadataPath);
    source = await readFile(canonicalMetadataPath, 'utf8');
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to read Topic metadata', topicMetadataPath, error);
  }
  let rawTopic: unknown;
  try {
    rawTopic = JSON.parse(source) as unknown;
  } catch (error) {
    throw new StorageError('Malformed Topic metadata JSON', topicMetadataPath, error);
  }
  const parsedTopic = TopicSchema.safeParse(rawTopic);
  if (!parsedTopic.success) {
    throw new StorageError(`Invalid Topic metadata: ${parsedTopic.error.message}`, topicMetadataPath, parsedTopic.error);
  }
  return { topicDirectoryPath: topicDirectory, metadataDirectoryPath: metadataDirectory, topic: parsedTopic.data };
}

export async function ensureStorageDirectory(
  context: TopicStorageContext,
  name: StorageDirectoryName,
  create: boolean,
): Promise<string | undefined> {
  const directoryPath = join(context.metadataDirectoryPath, name);
  try {
    await lstat(directoryPath);
  } catch (error) {
    if (!isErrno(error, 'ENOENT')) {
      throw new StorageError(`Unable to inspect ${name} directory`, directoryPath, error);
    }
    if (!create) return undefined;
    try {
      await mkdir(directoryPath);
    } catch (createError) {
      if (!isErrno(createError, 'EEXIST')) {
        throw new StorageError(`Unable to create ${name} directory`, directoryPath, createError);
      }
    }
  }
  const canonicalDirectory = await resolveRealDirectory(directoryPath, `${name} directory`);
  assertWithinDirectory(context.metadataDirectoryPath, canonicalDirectory, `${name} directory`, directoryPath);
  return canonicalDirectory;
}

export async function atomicCreateFile(directoryPath: string, fileName: string, content: Buffer): Promise<void> {
  if (basename(fileName) !== fileName || fileName === '.' || fileName === '..') {
    throw new StorageError('Storage filename must be a single path segment', join(directoryPath, fileName));
  }
  const destinationPath = join(directoryPath, fileName);
  const temporaryPath = join(directoryPath, `.tmp-${randomUUID()}`);
  let handle: FileHandle | undefined;
  let temporaryFileCreated = false;
  try {
    handle = await open(temporaryPath, 'wx', 0o600);
    temporaryFileCreated = true;
    await handle.writeFile(content);
    await handle.sync();
    await handle.close();
    handle = undefined;
    await link(temporaryPath, destinationPath);
  } catch (error) {
    if (isErrno(error, 'EEXIST')) {
      throw new StorageError('Storage destination already exists', destinationPath, error, 'EEXIST');
    }
    throw new StorageError('Unable to atomically create storage file', destinationPath, error);
  } finally {
    let cleanupError: unknown;
    if (handle) {
      try {
        await handle.close();
      } catch (error) {
        cleanupError = error;
      }
    }
    if (temporaryFileCreated) {
      try {
        await unlink(temporaryPath);
      } catch (error) {
        if (!isErrno(error, 'ENOENT') && cleanupError === undefined) {
          cleanupError = error;
        }
      }
    }
    if (cleanupError !== undefined) {
      throw new StorageError('Unable to clean up temporary storage file', temporaryPath, cleanupError);
    }
  }
}

export async function readStorageFile(directoryPath: string, fileName: string): Promise<Buffer> {
  if (basename(fileName) !== fileName || fileName === '.' || fileName === '..') {
    throw new StorageError('Storage filename must be a single path segment', join(directoryPath, fileName));
  }

  const filePath = join(directoryPath, fileName);
  let directoryHandle: FileHandle | undefined;
  let fileHandle: FileHandle | undefined;

  try {
    // Keep the parent directory open while resolving and reading its child. This
    // lets us verify that the pathname still identifies the same directory.
    const directoryFlags = fsConstants.O_RDONLY
      | (fsConstants.O_DIRECTORY ?? 0)
      | (fsConstants.O_NOFOLLOW ?? 0);
    directoryHandle = await open(directoryPath, directoryFlags);
    const openedDirectoryStats = await directoryHandle.stat();
    if (!openedDirectoryStats.isDirectory()) {
      throw new StorageError('Storage parent must be a directory', directoryPath);
    }

    const directoryStats = await lstat(directoryPath);
    if (
      directoryStats.isSymbolicLink()
      || !directoryStats.isDirectory()
      || directoryStats.dev !== openedDirectoryStats.dev
      || directoryStats.ino !== openedDirectoryStats.ino
    ) {
      throw new StorageError('Storage parent directory changed during validation', directoryPath);
    }

    const canonicalDirectory = await realpath(directoryPath);
    if (canonicalDirectory !== directoryPath) {
      throw new StorageError('Storage parent directory is not canonical', directoryPath);
    }

    // Node does not expose openat(). On Linux and macOS, resolve the child
    // through the already-open directory descriptor so a renamed/replaced
    // parent pathname cannot redirect the child lookup.
    const descriptorDirectoryPath = process.platform === 'linux'
      ? join('/proc/self/fd', String(directoryHandle.fd))
      : process.platform === 'darwin'
        ? join('/dev/fd', String(directoryHandle.fd))
        : directoryPath;
    const openedFilePath = join(descriptorDirectoryPath, fileName);

    let initialFileStats;
    try {
      initialFileStats = await lstat(openedFilePath);
    } catch (error) {
      throw new StorageError('Unable to inspect storage file', filePath, error);
    }
    if (initialFileStats.isSymbolicLink()) {
      throw new StorageError('Symbolic link is not allowed for storage file', filePath);
    }
    if (!initialFileStats.isFile()) {
      throw new StorageError('Storage entry must be a regular file', filePath);
    }

    // O_NOFOLLOW makes the final path component non-following, while fstat
    // proves that the opened handle is the same regular file inspected above.
    const fileFlags = fsConstants.O_RDONLY | (fsConstants.O_NOFOLLOW ?? 0);
    fileHandle = await open(openedFilePath, fileFlags);
    const openedFileStats = await fileHandle.stat();
    if (
      !openedFileStats.isFile()
      || openedFileStats.dev !== initialFileStats.dev
      || openedFileStats.ino !== initialFileStats.ino
    ) {
      throw new StorageError('Storage file changed during validation', filePath);
    }

    const canonicalPath = await realpath(openedFilePath);
    assertWithinDirectory(canonicalDirectory, canonicalPath, 'Storage file', filePath);
    const canonicalFileStats = await lstat(canonicalPath);
    if (
      !canonicalFileStats.isFile()
      || canonicalFileStats.dev !== openedFileStats.dev
      || canonicalFileStats.ino !== openedFileStats.ino
    ) {
      throw new StorageError('Canonical storage path does not identify the opened file', filePath);
    }

    // Re-check the parent after opening the child so a replaced storage
    // directory cannot silently redirect the pathname-based open.
    const currentDirectoryStats = await lstat(directoryPath);
    if (
      currentDirectoryStats.isSymbolicLink()
      || !currentDirectoryStats.isDirectory()
      || currentDirectoryStats.dev !== openedDirectoryStats.dev
      || currentDirectoryStats.ino !== openedDirectoryStats.ino
      || await realpath(directoryPath) !== canonicalDirectory
    ) {
      throw new StorageError('Storage parent directory changed during file access', directoryPath);
    }

    return await fileHandle.readFile();
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to safely read storage file', filePath, error);
  } finally {
    await Promise.all([
      fileHandle?.close(),
      directoryHandle?.close(),
    ]);
  }
}
