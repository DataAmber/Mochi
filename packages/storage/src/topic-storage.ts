import { randomUUID } from 'node:crypto';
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
  const filePath = join(directoryPath, fileName);
  let stats;
  try {
    stats = await lstat(filePath);
  } catch (error) {
    throw new StorageError('Unable to inspect storage file', filePath, error);
  }
  if (stats.isSymbolicLink()) {
    throw new StorageError('Symbolic link is not allowed for storage file', filePath);
  }
  if (!stats.isFile()) {
    throw new StorageError('Storage entry must be a regular file', filePath);
  }
  let canonicalPath: string;
  try {
    canonicalPath = await realpath(filePath);
  } catch (error) {
    throw new StorageError('Unable to resolve storage file', filePath, error);
  }
  assertWithinDirectory(directoryPath, canonicalPath, 'Storage file', filePath);
  try {
    return await readFile(canonicalPath);
  } catch (error) {
    throw new StorageError('Unable to read storage file', filePath, error);
  }
}
