import { constants as fsConstants } from 'node:fs';
import {
  lstat,
  open,
  realpath,
  readdir,
} from 'node:fs/promises';
import {
  isAbsolute,
  join,
  relative,
  sep,
} from 'node:path';
import {
  openWorkspaceStorage,
  getWorkspaceRootPath,
  getWorkspaceStorageAccess,
  StorageError,
  type WorkspaceStorageContext,
} from './workspace-storage.js';
import { readWorkspaceRegistry } from './workspace-registry.js';
import { readRegisteredTopicMetadata } from './topic-registry.js';
import { reconcileWorkspace } from './workspace-reconciliation.js';
import { readDocumentFile, validateDocumentFiles, type WorkspaceDocument } from './document-validation.js';
export type { WorkspaceDocument } from './document-validation.js';
import type { Topic } from '@mochi/contracts';
import { WorkspaceLoadError } from './workspace-errors.js';
export { WorkspaceLoadError } from './workspace-errors.js';

export type WorkspaceTopic = {
  directoryPath: string;
  topic: Topic;
  documents: WorkspaceDocument[];
};

export type WorkspaceUnavailableTopic = {
  topicId: string;
  directoryName: string;
  reason: 'missing-directory' | 'needs-relink';
  candidateDirectoryNames?: string[];
};

export type Workspace = {
  rootPath: string;
  topics: WorkspaceTopic[];
  unavailableTopics: WorkspaceUnavailableTopic[];
};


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

async function openRegisteredTopicDirectory(
  context: WorkspaceStorageContext,
  directoryName: string,
): Promise<{
  path: string;
  identity: { dev: string; ino: string };
  handle: Awaited<ReturnType<typeof open>>;
} | undefined> {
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
    await handle?.close().catch(() => undefined);
    if (error instanceof WorkspaceLoadError) throw error;
    if (error instanceof StorageError) {
      throw createLoadError(error.message, error.path, error, error.code);
    }
    throw createLoadError('Unable to safely open registered Topic directory', displayPath, error);
  }
}

export async function readDocumentContent(
  context: WorkspaceStorageContext,
  topicId: string,
  documentId: string,
): Promise<string> {
  const reconciliation = await reconcileWorkspace(context);
  const registry = await readWorkspaceRegistry(context);
  const registration = registry.topics.find((item) => item.topicId === topicId);
  if (!registration) {
    throw new StorageError('Topic is not registered in this Workspace', topicId, undefined, 'ERR_TOPIC_NOT_REGISTERED');
  }
  if (reconciliation.unavailableTopics.some((item) => item.topicId === topicId)) {
    throw createLoadError('Topic directory is unavailable and requires relinking', join(getWorkspaceRootPath(context), registration.directoryName));
  }

  const directory = await openRegisteredTopicDirectory(context, registration.directoryName);
  if (!directory) {
    throw createLoadError('Registered Topic directory is missing', join(getWorkspaceRootPath(context), registration.directoryName));
  }

  try {
    if (
      registration.filesystemIdentity === null ||
      registration.filesystemIdentity.dev !== directory.identity.dev ||
      registration.filesystemIdentity.ino !== directory.identity.ino
    ) {
      throw createLoadError('Registered Topic directory identity changed; relinking is required', directory.path);
    }

    const metadata = await readRegisteredTopicMetadata(context, topicId);
    const document = metadata.documents.find((item) => item.id === documentId);
    if (!document) {
      throw createLoadError('Document is not registered for this Topic', join(directory.path, documentId));
    }

    const content = await readDocumentFile(
      directory.path,
      directory.handle,
      document.path,
      join(directory.path, ...document.path.split('/')),
    );

    const access = await getWorkspaceStorageAccess(context);
    const currentStats = await lstat(join(access.rootDescriptorPath, registration.directoryName), { bigint: true });
    const openedStats = await directory.handle.stat({ bigint: true });
    if (
      currentStats.isSymbolicLink() ||
      !currentStats.isDirectory() ||
      currentStats.dev !== openedStats.dev ||
      currentStats.ino !== openedStats.ino
    ) {
      throw createLoadError('Registered Topic directory changed during Document reading', directory.path);
    }
    await getWorkspaceStorageAccess(context);
    return content;
  } finally {
    await directory.handle.close();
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
    if (isErrno(error, 'ENOENT')) {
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
    const reconciliation = await reconcileWorkspace(context);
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
      const recovery = reconciliation.unavailableTopics.find((item) => item.topicId === registration.topicId && item.directoryName === registration.directoryName);
      if (recovery) {
        unavailableTopics.push(recovery);
        continue;
      }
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
        await directory.handle.close();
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
          directory.handle,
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

    await getWorkspaceStorageAccess(context);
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
