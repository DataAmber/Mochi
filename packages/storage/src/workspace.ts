import { constants as fsConstants } from 'node:fs';
import {
  lstat,
  open,
  realpath,
  readdir,
  stat,
} from 'node:fs/promises';
import {
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';
import {
  openWorkspaceStorage,
  getWorkspaceStorageAccess,
  StorageError,
  type WorkspaceStorageContext,
} from './workspace-storage.js';
import { readWorkspaceRegistry } from './workspace-registry.js';
import { readRegisteredTopicMetadata } from './topic-registry.js';
import type { Document, Topic } from '@mochi/contracts';

export type WorkspaceDocument = {
  filePath: string;
  document: Document;
};

export type WorkspaceTopic = {
  directoryPath: string;
  topic: Topic;
  documents: WorkspaceDocument[];
};

export type WorkspaceUnavailableTopic = {
  topicId: string;
  directoryName: string;
  reason: 'missing-directory' | 'needs-relink';
};

export type Workspace = {
  rootPath: string;
  topics: WorkspaceTopic[];
  unavailableTopics: WorkspaceUnavailableTopic[];
};

export class WorkspaceLoadError extends Error {
  constructor(
    message: string,
    readonly path: string,
    cause?: unknown,
    readonly code?: string,
  ) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'WorkspaceLoadError';
  }
}

function createLoadError(
  message: string,
  path: string,
  cause?: unknown,
  code?: string,
): WorkspaceLoadError {
  return new WorkspaceLoadError(`${message}: ${path}`, path, cause, code);
}

function isErrno(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  );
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
    throw createLoadError(
      `${description} resolves outside the containing directory`,
      errorPath,
    );
  }
}

async function hasLegacyTopicStorage(rootPath: string): Promise<boolean> {
  let entries;
  try {
    entries = await readdir(rootPath, { withFileTypes: true });
  } catch (error) {
    throw createLoadError('Unable to inspect Workspace directories', rootPath, error);
  }

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const metadataPath = join(rootPath, entry.name, '.mochi');
    let metadataStats;
    try {
      metadataStats = await lstat(metadataPath);
    } catch (error) {
      if (isErrno(error, 'ENOENT')) continue;
      throw createLoadError('Unable to inspect legacy Topic metadata', metadataPath, error);
    }
    if (metadataStats.isSymbolicLink()) {
      throw createLoadError('Symbolic link is not allowed for legacy Topic metadata', metadataPath);
    }
    if (metadataStats.isDirectory()) return true;
  }
  return false;
}

async function validateDocumentFiles(
  topicDirectory: string,
  topicDescriptorPath: string,
  documents: Document[],
): Promise<WorkspaceDocument[]> {
  const loaded: WorkspaceDocument[] = [];
  const resolvedPaths = new Set<string>();

  for (const document of documents) {
    const unresolvedPath = resolve(topicDescriptorPath, ...document.path.split('/'));
    assertWithinDirectory(
      topicDirectory,
      unresolvedPath,
      'Document path',
      join(topicDirectory, document.path),
    );

    let canonicalPath: string;
    try {
      canonicalPath = await realpath(unresolvedPath);
    } catch (error) {
      throw createLoadError(
        'Unable to resolve referenced Markdown file',
        unresolvedPath,
        error,
      );
    }
    assertWithinDirectory(
      topicDirectory,
      canonicalPath,
      'Document',
      unresolvedPath,
    );

    let documentStats;
    try {
      documentStats = await stat(canonicalPath);
    } catch (error) {
      throw createLoadError(
        'Unable to inspect referenced Markdown file',
        canonicalPath,
        error,
      );
    }
    if (!documentStats.isFile()) {
      throw createLoadError(
        'Referenced Markdown path must be a regular file',
        canonicalPath,
      );
    }
    if (resolvedPaths.has(canonicalPath)) {
      throw createLoadError('Duplicate resolved Document path', unresolvedPath);
    }
    resolvedPaths.add(canonicalPath);
    loaded.push({ filePath: canonicalPath, document });
  }

  return loaded.sort((left, right) =>
    left.document.path < right.document.path
      ? -1
      : left.document.path > right.document.path
        ? 1
        : 0,
  );
}

async function openRegisteredTopicDirectory(
  context: WorkspaceStorageContext,
  directoryName: string,
): Promise<{ path: string; identity: { dev: string; ino: string } } | undefined> {
  const access = await getWorkspaceStorageAccess(context);
  const displayPath = join(access.rootPath, directoryName);
  const descriptorPath = join(access.rootDescriptorPath, directoryName);

  let initialStats;
  try {
    initialStats = await lstat(descriptorPath, { bigint: true });
  } catch (error) {
    if (isErrno(error, 'ENOENT')) return undefined;
    throw createLoadError('Unable to inspect registered Topic directory', displayPath, error);
  }

  if (initialStats.isSymbolicLink()) {
    throw createLoadError('Symbolic link is not allowed for registered Topic directory', displayPath);
  }
  if (!initialStats.isDirectory()) {
    throw createLoadError('Registered Topic path must be a directory', displayPath);
  }

  let handle;
  try {
    handle = await open(
      descriptorPath,
      fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW,
    );
    const openedStats = await handle.stat({ bigint: true });
    if (
      openedStats.dev !== initialStats.dev ||
      openedStats.ino !== initialStats.ino
    ) {
      throw createLoadError('Registered Topic directory changed during validation', displayPath);
    }
    const canonicalPath = await realpath(descriptorPath);
    if (canonicalPath !== displayPath) {
      throw createLoadError('Registered Topic directory is not a direct Workspace child', displayPath);
    }
    return {
      path: canonicalPath,
      handle,
      identity: {
        dev: openedStats.dev.toString(),
        ino: openedStats.ino.toString(),
      },
    };
  } catch (error) {
    if (error instanceof WorkspaceLoadError) throw error;
    if (error instanceof StorageError) {
      throw createLoadError(error.message, error.path, error, error.code);
    }
    throw createLoadError('Unable to safely open registered Topic directory', displayPath, error);
  } catch (error) {
    await handle?.close();
    throw error;
  }
}

export async function loadWorkspace(
  workspacePath: string,
): Promise<Workspace> {
  let rootPath: string;
  try {
    rootPath = await realpath(workspacePath);
  } catch (error) {
    throw createLoadError('Unable to resolve Workspace directory', workspacePath, error);
  }

  let rootStats;
  try {
    rootStats = await lstat(rootPath);
  } catch (error) {
    throw createLoadError('Unable to inspect Workspace directory', rootPath, error);
  }
  if (!rootStats.isDirectory() || rootStats.isSymbolicLink()) {
    throw createLoadError('Workspace path is not a directory', workspacePath);
  }

  const storagePath = join(rootPath, '.mochi');
  let storageStats;
  try {
    storageStats = await lstat(storagePath);
  } catch (error) {
    if (!isErrno(error, 'ENOENT')) {
      throw createLoadError('Unable to inspect Workspace storage', storagePath, error);
    }
    if (await hasLegacyTopicStorage(rootPath)) {
      throw createLoadError(
        'Legacy Topic-local Storage requires explicit migration',
        storagePath,
        undefined,
        'ERR_MIGRATION_REQUIRED',
      );
    }
    throw createLoadError(
      'Workspace Storage has not been initialized',
      storagePath,
      undefined,
      'ERR_WORKSPACE_NOT_INITIALIZED',
    );
  }
  if (storageStats.isSymbolicLink()) {
    throw createLoadError('Symbolic link is not allowed for Workspace storage', storagePath);
  }
  if (!storageStats.isDirectory()) {
    throw createLoadError('Workspace storage must be a directory', storagePath);
  }

  const registryPath = join(storagePath, 'workspace.json');
  try {
    await lstat(registryPath);
  } catch (error) {
    if (isErrno(error, 'ENOENT') && await hasLegacyTopicStorage(rootPath)) {
      throw createLoadError(
        'Legacy Topic-local Storage requires explicit migration',
        registryPath,
        error,
        'ERR_MIGRATION_REQUIRED',
      );
    }
  }

  let context: WorkspaceStorageContext;
  try {
    context = await openWorkspaceStorage(rootPath);
  } catch (error) {
    if (error instanceof StorageError) {
      throw createLoadError(error.message, error.path, error, error.code);
    }
    throw createLoadError('Unable to open Workspace Storage', storagePath, error);
  }

  try {
    const registry = await readWorkspaceRegistry(context);
    const access = await getWorkspaceStorageAccess(context);
    const topics: WorkspaceTopic[] = [];
    const unavailableTopics: WorkspaceUnavailableTopic[] = [];

    const registrations = [...registry.topics].sort((left, right) =>
      left.directoryName < right.directoryName
        ? -1
        : left.directoryName > right.directoryName
          ? 1
          : 0,
    );

    for (const registration of registrations) {
      const directory = await openRegisteredTopicDirectory(
        context,
        registration.directoryName,
      );
      if (!directory) {
        unavailableTopics.push({
          topicId: registration.topicId,
          directoryName: registration.directoryName,
          reason: 'missing-directory',
        });
        continue;
      }

      if (
        registration.filesystemIdentity === null ||
        registration.filesystemIdentity.dev !== directory.identity.dev ||
        registration.filesystemIdentity.ino !== directory.identity.ino
      ) {
        unavailableTopics.push({
          topicId: registration.topicId,
          directoryName: registration.directoryName,
          reason: 'needs-relink',
        });
        continue;
      }

      try {
        const metadata = await readRegisteredTopicMetadata(
          context,
          registration.topicId,
        );
        const documents = await validateDocumentFiles(
          directory.path,
          join(access.rootDescriptorPath, registration.directoryName),
          metadata.documents,
        );
        const currentStats = await lstat(join(access.rootDescriptorPath, registration.directoryName), { bigint: true });
        const openedStats = await directory.handle.stat({ bigint: true });
        if (currentStats.isSymbolicLink() || !currentStats.isDirectory() || currentStats.dev !== openedStats.dev || currentStats.ino !== openedStats.ino) {
          throw createLoadError('Registered Topic directory changed during Workspace loading', join(access.rootPath, registration.directoryName));
        }
        topics.push({
          directoryPath: directory.path,
          topic: metadata.topic,
          documents,
        });
      } catch (error) {
        if (error instanceof StorageError) {
          throw createLoadError(error.message, error.path, error, error.code);
        }
        throw error;
      } finally {
        await directory.handle.close();
      }
    }

    return {
      rootPath: access.rootPath,
      topics,
      unavailableTopics,
    };
  } catch (error) {
    if (error instanceof WorkspaceLoadError) throw error;
    if (error instanceof StorageError) {
      throw createLoadError(error.message, error.path, error, error.code);
    }
    throw createLoadError('Unable to load Workspace', storagePath, error);
  } finally {
    await context.close();
  }
}
