import { randomUUID } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import {
  link,
  lstat,
  mkdir,
  open,
  readdir,
  realpath,
  rmdir,
  unlink,
} from 'node:fs/promises';
import { join, posix } from 'node:path';
import {
  DocumentSchema,
  TopicSchema,
  WorkspaceTopicRegistrationSchema,
  type Document,
  type Topic,
} from '@mochi/contracts';
import {
  getWorkspaceStorageAccess,
  StorageError,
  type WorkspaceStorageContext,
} from './workspace-storage.js';
import { readWorkspaceRegistry, updateWorkspaceRegistry } from './workspace-registry.js';

export type RegisteredTopicMetadata = {
  topic: Topic;
  documents: Document[];
};

function isErrno(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function descriptorChildPath(directoryPath: string, name: string): string {
  return join(directoryPath, name);
}

async function openRealDirectory(path: string, description: string) {
  let initialStats;
  try {
    initialStats = await lstat(path);
  } catch (error) {
    throw new StorageError(`Unable to inspect ${description}`, displayPath, error);
  }
  if (initialStats.isSymbolicLink()) {
    throw new StorageError(`Symbolic link is not allowed for ${description}`, displayPath);
  }
  if (!initialStats.isDirectory()) {
    throw new StorageError(`${description} must be a directory`, path);
  }

  let handle;
  try {
    handle = await open(path, fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW);
    const openedStats = await handle.stat();
    if (
      !openedStats.isDirectory() ||
      openedStats.dev !== initialStats.dev ||
      openedStats.ino !== initialStats.ino
    ) {
      throw new StorageError(`${description} changed during validation`, displayPath);
    }
    return handle;
  } catch (error) {
    await handle?.close().catch(() => undefined);
    if (error instanceof StorageError) throw error;
    throw new StorageError(`Unable to safely open ${description}`, path, error);
  }
}

async function readJsonFile(
  path: string,
  description: string,
  displayPath = path,
): Promise<unknown> {
  let initialStats;
  try {
    initialStats = await lstat(path);
  } catch (error) {
    throw new StorageError(`Unable to inspect ${description}`, displayPath, error);
  }
  if (initialStats.isSymbolicLink()) {
    throw new StorageError(`Symbolic link is not allowed for ${description}`, displayPath);
  }
  if (!initialStats.isFile()) {
    throw new StorageError(`${description} must be a regular file`, displayPath);
  }

  let handle;
  try {
    handle = await open(path, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const openedStats = await handle.stat();
    if (
      !openedStats.isFile() ||
      openedStats.dev !== initialStats.dev ||
      openedStats.ino !== initialStats.ino
    ) {
      throw new StorageError(`${description} changed during validation`, displayPath);
    }
    const source = await handle.readFile({ encoding: 'utf8' });
    try {
      return JSON.parse(source) as unknown;
    } catch (error) {
      throw new StorageError(`Malformed JSON in ${description}`, displayPath, error, 'ERR_INVALID_METADATA');
    }
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError(`Unable to safely read ${description}`, displayPath, error);
  } finally {
    await handle?.close();
  }
}

async function createFileAtomically(
  directoryHandle: Awaited<ReturnType<typeof openRealDirectory>>,
  directoryDescriptorPath: string,
  fileName: string,
  content: string,
): Promise<void> {
  const destinationPath = descriptorChildPath(directoryDescriptorPath, fileName);
  const temporaryPath = descriptorChildPath(
    directoryDescriptorPath,
    `.tmp-${randomUUID()}`,
  );
  let handle;
  let temporaryCreated = false;
  try {
    handle = await open(temporaryPath, 'wx', 0o600);
    temporaryCreated = true;
    await handle.writeFile(content, 'utf8');
    await handle.sync();
    await handle.close();
    handle = undefined;
    await link(temporaryPath, destinationPath);
    await unlink(temporaryPath);
    temporaryCreated = false;
    await directoryHandle.sync();
  } catch (error) {
    throw new StorageError('Unable to atomically create central Topic metadata', destinationPath, error);
  } finally {
    if (handle) await handle.close().catch(() => undefined);
    if (temporaryCreated) {
      await unlink(temporaryPath).catch((error) => {
        if (!isErrno(error, 'ENOENT')) {
          throw new StorageError('Unable to clean up temporary Topic metadata', temporaryPath, error);
        }
      });
    }
  }
}

async function removeCreatedTopicDirectory(
  topicsDescriptorPath: string,
  topicId: string,
): Promise<void> {
  const topicPath = descriptorChildPath(topicsDescriptorPath, topicId);
  await unlink(descriptorChildPath(topicPath, 'topic.json')).catch((error) => {
    if (!isErrno(error, 'ENOENT')) throw error;
  });
  await rmdir(descriptorChildPath(topicPath, 'documents')).catch((error) => {
    if (!isErrno(error, 'ENOENT')) throw error;
  });
  await rmdir(topicPath).catch((error) => {
    if (!isErrno(error, 'ENOENT')) throw error;
  });
}

export async function registerTopic(
  context: WorkspaceStorageContext,
  topic: Topic,
  directoryName: string,
): Promise<void> {
  const access = await getWorkspaceStorageAccess(context);
  const parsedTopic = TopicSchema.safeParse(topic);
  if (!parsedTopic.success) {
    throw new StorageError(
      `Invalid Topic metadata: ${parsedTopic.error.message}`,
      join(access.storagePath, 'topics', topic.id, 'topic.json'),
      parsedTopic.error,
      'ERR_INVALID_TOPIC',
    );
  }

  const registrationShape = WorkspaceTopicRegistrationSchema.safeParse({
    topicId: parsedTopic.data.id,
    directoryName,
    filesystemIdentity: null,
  });
  if (!registrationShape.success) {
    throw new StorageError(
      `Invalid Topic directory name: ${registrationShape.error.message}`,
      join(access.rootPath, directoryName),
      registrationShape.error,
    );
  }

  const registry = await readWorkspaceRegistry(context);
  if (registry.topics.some((item) => item.topicId === parsedTopic.data.id)) {
    throw new StorageError('Topic ID is already registered', join(access.rootPath, directoryName), undefined, 'ERR_DUPLICATE_TOPIC');
  }
  if (registry.topics.some((item) => item.directoryName.toLowerCase() === directoryName.toLowerCase())) {
    throw new StorageError('Topic directory name is already registered', join(access.rootPath, directoryName), undefined, 'ERR_DUPLICATE_DIRECTORY');
  }

  const topicDirectoryPath = join(access.rootDescriptorPath, directoryName);
  const topicDirectoryHandle = await openRealDirectory(
    topicDirectoryPath,
    'Topic directory',
  );
  let centralTopicHandle: Awaited<ReturnType<typeof openRealDirectory>> | undefined;
  let centralDirectoryCreated = false;
  let registryCommitted = false;

  try {
    const canonicalTopicPath = await realpath(topicDirectoryPath);
    if (canonicalTopicPath !== join(access.rootPath, directoryName)) {
      throw new StorageError('Topic directory resolves outside the Workspace root', join(access.rootPath, directoryName));
    }
    const identityStats = await topicDirectoryHandle.stat({ bigint: true });
    const registration = {
      topicId: parsedTopic.data.id,
      directoryName,
      filesystemIdentity: {
        dev: identityStats.dev.toString(),
        ino: identityStats.ino.toString(),
      },
    };

    const centralTopicPath = descriptorChildPath(access.topicsDescriptorPath, parsedTopic.data.id);
    try {
      await mkdir(centralTopicPath, { mode: 0o700 });
      centralDirectoryCreated = true;
    } catch (error) {
      throw new StorageError('Central Topic storage already exists or cannot be created', join(access.storagePath, 'topics', parsedTopic.data.id), error);
    }

    centralTopicHandle = await openRealDirectory(centralTopicPath, 'Central Topic storage directory');
    const documentsPath = descriptorChildPath(centralTopicPath, 'documents');
    await mkdir(documentsPath, { mode: 0o700 });

    await createFileAtomically(
      centralTopicHandle,
      centralTopicPath,
      'topic.json',
      JSON.stringify(parsedTopic.data),
    );

    try {
      await updateWorkspaceRegistry(context, (current) => {
        if (current.topics.some((item) => item.topicId === registration.topicId)) {
          throw new StorageError('Topic ID is already registered', join(access.rootPath, directoryName), undefined, 'ERR_DUPLICATE_TOPIC');
        }
        if (current.topics.some((item) => item.directoryName.toLowerCase() === registration.directoryName.toLowerCase())) {
          throw new StorageError('Topic directory name is already registered', join(access.rootPath, directoryName), undefined, 'ERR_DUPLICATE_DIRECTORY');
        }
        return {
          schemaVersion: 1,
          topics: [...current.topics, registration],
        };
      });
      registryCommitted = true;
    } catch (error) {
      try {
        const current = await readWorkspaceRegistry(context);
        registryCommitted = current.topics.some((item) => item.topicId === parsedTopic.data.id);
      } catch {
        // Preserve the central record if registry state cannot be determined safely.
        registryCommitted = true;
      }
      throw error;
    }
  } catch (error) {
    if (centralDirectoryCreated && !registryCommitted) {
      await centralTopicHandle?.close().catch(() => undefined);
      centralTopicHandle = undefined;
      try {
        await removeCreatedTopicDirectory(access.topicsDescriptorPath, parsedTopic.data.id);
      } catch (cleanupError) {
        throw new StorageError(
          'Topic registration failed and its unregistered central record could not be cleaned up',
          join(access.storagePath, 'topics', parsedTopic.data.id),
          cleanupError,
        );
      }
    }
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to register Topic', join(access.rootPath, directoryName), error);
  } finally {
    await Promise.all([
      centralTopicHandle?.close(),
      topicDirectoryHandle.close(),
    ]);
  }
}

export async function readRegisteredTopicMetadata(
  context: WorkspaceStorageContext,
  topicId: string,
): Promise<RegisteredTopicMetadata> {
  const parsedRegistration = WorkspaceTopicRegistrationSchema.safeParse({
    topicId,
    directoryName: 'topic',
    filesystemIdentity: null,
  });
  if (!parsedRegistration.success) {
    throw new StorageError('Invalid Topic ID', topicId, parsedRegistration.error, 'ERR_INVALID_TOPIC_ID');
  }

  const access = await getWorkspaceStorageAccess(context);
  const centralTopicPath = descriptorChildPath(access.topicsDescriptorPath, topicId);
  const expectedCentralPath = join(access.storagePath, 'topics', topicId);
  const topicDisplayPath = join(expectedCentralPath, 'topic.json');
  const topicDirectoryHandle = await openRealDirectory(
    centralTopicPath,
    'Central Topic storage directory',
  );
  const topicDescriptorPath = join('/proc/self/fd', String(topicDirectoryHandle.fd));

  try {
    if (await realpath(centralTopicPath) !== expectedCentralPath) {
      throw new StorageError('Central Topic storage resolves outside Workspace .mochi', expectedCentralPath);
    }
    const rawTopic = await readJsonFile(
      descriptorChildPath(topicDescriptorPath, 'topic.json'),
      'Topic metadata',
      topicDisplayPath,
    );
    const parsedTopic = TopicSchema.safeParse(rawTopic);
    if (!parsedTopic.success) {
      throw new StorageError(
        `Invalid Topic metadata: ${parsedTopic.error.message}`,
        topicDisplayPath,
        parsedTopic.error,
        'ERR_INVALID_TOPIC',
      );
    }
    if (parsedTopic.data.id !== topicId) {
      throw new StorageError('Central Topic metadata ID does not match its directory', topicDisplayPath);
    }

    const documentsDisplayPath = join(expectedCentralPath, 'documents');
    const documentsPath = descriptorChildPath(topicDescriptorPath, 'documents');
    let documentsStats;
    try {
      documentsStats = await lstat(documentsPath);
    } catch (error) {
      if (!isErrno(error, 'ENOENT')) {
        throw new StorageError('Unable to inspect Document metadata directory', documentsDisplayPath, error);
      }
      await assertTopicDirectoryStillAttached(
        centralTopicPath,
        expectedCentralPath,
        topicDirectoryHandle,
        topicId,
      );
      await getWorkspaceStorageAccess(context);
      return { topic: parsedTopic.data, documents: [] };
    }
    if (documentsStats.isSymbolicLink()) {
      throw new StorageError('Symbolic link is not allowed for Document metadata directory', documentsDisplayPath);
    }
    if (!documentsStats.isDirectory()) {
      throw new StorageError('Document metadata entry must be a directory', documentsDisplayPath);
    }

    const documentsHandle = await openRealDirectory(documentsPath, 'Document metadata directory');
    const documentsDescriptorPath = join('/proc/self/fd', String(documentsHandle.fd));
    try {
      if (await realpath(documentsPath) !== documentsDisplayPath) {
        throw new StorageError('Document metadata directory resolves outside Workspace .mochi', documentsDisplayPath);
      }
      const entries = (await readdir(documentsDescriptorPath, { withFileTypes: true })).sort((left, right) =>
        left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
      );
      const documents: Document[] = [];
      const documentPaths = new Set<string>();

      for (const entry of entries) {
        if (!entry.name.endsWith('.json')) continue;
        const metadataPath = descriptorChildPath(documentsDescriptorPath, entry.name);
        const metadataDisplayPath = join(documentsDisplayPath, entry.name);
        const rawDocument = await readJsonFile(metadataPath, 'Document metadata', metadataDisplayPath);
        const parsedDocument = DocumentSchema.safeParse(rawDocument);
        if (!parsedDocument.success) {
          throw new StorageError(
            `Invalid Document metadata: ${parsedDocument.error.message}`,
            metadataDisplayPath,
            parsedDocument.error,
            'ERR_INVALID_DOCUMENT',
          );
        }
        const document = parsedDocument.data;
        if (entry.name !== `${document.id}.json`) {
          throw new StorageError('Document metadata filename must match Document ID', metadataDisplayPath);
        }
        if (document.topicId !== topicId) {
          throw new StorageError('Document does not belong to Topic', metadataDisplayPath);
        }
        const normalizedPath = posix.normalize(document.path);
        if (documentPaths.has(normalizedPath)) {
          throw new StorageError('Duplicate Document path', metadataDisplayPath);
        }
        documentPaths.add(normalizedPath);
        documents.push(document);
      }

      await assertDirectoryStillAttached(
        documentsPath,
        documentsDisplayPath,
        documentsHandle,
        'Document metadata directory',
      );
      documents.sort((left, right) =>
        left.path < right.path ? -1 : left.path > right.path ? 1 : 0,
      );
      await assertTopicDirectoryStillAttached(
        centralTopicPath,
        expectedCentralPath,
        topicDirectoryHandle,
        topicId,
      );
      await getWorkspaceStorageAccess(context);
      return { topic: parsedTopic.data, documents };
    } finally {
      await documentsHandle.close();
    }
  } finally {
    await topicDirectoryHandle.close();
  }
}

async function assertDirectoryStillAttached(
  descriptorPath: string,
  expectedPath: string,
  handle: Awaited<ReturnType<typeof openRealDirectory>>,
  description: string,
): Promise<void> {
  const currentStats = await lstat(descriptorPath);
  const openedStats = await handle.stat();
  if (
    currentStats.isSymbolicLink() ||
    !currentStats.isDirectory() ||
    currentStats.dev !== openedStats.dev ||
    currentStats.ino !== openedStats.ino ||
    await realpath(descriptorPath) !== expectedPath
  ) {
    throw new StorageError(`${description} changed during validation`, expectedPath);
  }
}

async function assertTopicDirectoryStillAttached(
  descriptorPath: string,
  expectedPath: string,
  handle: Awaited<ReturnType<typeof openRealDirectory>>,
  topicId: string,
): Promise<void> {
  await assertDirectoryStillAttached(
    descriptorPath,
    expectedPath,
    handle,
    `Central Topic storage directory for ${topicId}`,
  );
}
