import { constants as fsConstants } from 'node:fs';
import {
  lstat,
  open,
  readdir,
  realpath,
} from 'node:fs/promises';
import { join } from 'node:path';
import {
  WorkspaceTopicRegistrationSchema,
  type WorkspaceRegistry,
} from '@mochi/contracts';
import { validateDocumentFiles } from './document-validation.js';
import {
  readRegisteredTopicMetadata,
} from './topic-registry.js';
import {
  getWorkspaceStorageAccess,
  StorageError,
  type WorkspaceStorageContext,
} from './workspace-storage.js';
import {
  readWorkspaceRegistry,
  updateWorkspaceRegistry,
} from './workspace-registry.js';

export type WorkspaceReconciliationResult = {
  updatedTopics: Array<{
    topicId: string;
    previousDirectoryName: string;
    directoryName: string;
  }>;
  unavailableTopics: Array<{
    topicId: string;
    directoryName: string;
    reason: 'missing-directory' | 'needs-relink';
    candidateDirectoryNames?: string[];
  }>;
  error?: { message: string; path?: string; code?: string };
};

type DirectoryIdentity = { dev: string; ino: string };
type ScannedDirectory = { name: string; identity: DirectoryIdentity };
type IdentityMatch =
  | { kind: 'none' }
  | { kind: 'unique'; candidateDirectoryName: string }
  | { kind: 'ambiguous'; candidateDirectoryNames: string[] };

function isErrno(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function sameIdentity(left: DirectoryIdentity, right: DirectoryIdentity): boolean {
  return left.dev === right.dev && left.ino === right.ino;
}

export function findUniqueIdentityMatch(
  candidates: ScannedDirectory[],
  identity: DirectoryIdentity,
  excludedNames: Set<string>,
): IdentityMatch {
  const matches = candidates
    .filter((candidate) =>
      sameIdentity(candidate.identity, identity) &&
      !excludedNames.has(candidate.name.toLowerCase()),
    )
    .map((candidate) => candidate.name)
    .sort((left, right) => left < right ? -1 : left > right ? 1 : 0);

  if (matches.length === 0) return { kind: 'none' };
  if (matches.length === 1) {
    return { kind: 'unique', candidateDirectoryName: matches[0]! };
  }
  return { kind: 'ambiguous', candidateDirectoryNames: matches };
}

async function scanDirectChildDirectories(
  context: WorkspaceStorageContext,
): Promise<ScannedDirectory[]> {
  const access = await getWorkspaceStorageAccess(context);
  let entries;
  try {
    entries = await readdir(access.rootDescriptorPath, { withFileTypes: true });
  } catch (error) {
    throw new StorageError('Unable to enumerate Workspace direct-child directories', access.rootPath, error);
  }

  const directories: ScannedDirectory[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === '.mochi') continue;
    const descriptorPath = join(access.rootDescriptorPath, entry.name);
    const displayPath = join(access.rootPath, entry.name);
    let initialStats;
    try {
      initialStats = await lstat(descriptorPath, { bigint: true });
    } catch (error) {
      if (isErrno(error, 'ENOENT')) continue;
      throw new StorageError('Unable to inspect Workspace child directory', displayPath, error);
    }
    if (initialStats.isSymbolicLink() || !initialStats.isDirectory()) continue;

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
        continue;
      }
      if (await realpath(descriptorPath) !== displayPath) continue;
      directories.push({
        name: entry.name,
        identity: {
          dev: openedStats.dev.toString(),
          ino: openedStats.ino.toString(),
        },
      });
    } catch (error) {
      if (!isErrno(error, 'ENOENT') && !isErrno(error, 'ELOOP')) {
        throw new StorageError('Unable to safely inspect Workspace child directory', displayPath, error);
      }
    } finally {
      await handle?.close();
    }
  }

  return directories;
}

async function inspectRegisteredDirectory(
  context: WorkspaceStorageContext,
  directoryName: string,
): Promise<'missing' | 'directory' | 'other'> {
  const access = await getWorkspaceStorageAccess(context);
  const path = join(access.rootDescriptorPath, directoryName);
  try {
    const stats = await lstat(path, { bigint: true });
    if (stats.isSymbolicLink()) {
      throw new StorageError('Symbolic link is not allowed for registered Topic directory', join(access.rootPath, directoryName));
    }
    return stats.isDirectory() ? 'directory' : 'other';
  } catch (error) {
    if (isErrno(error, 'ENOENT')) return 'missing';
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to inspect registered Topic directory', join(access.rootPath, directoryName), error);
  }
}

async function openCandidateDirectory(
  context: WorkspaceStorageContext,
  directoryName: string,
) {
  const access = await getWorkspaceStorageAccess(context);
  const displayPath = join(access.rootPath, directoryName);
  const descriptorPath = join(access.rootDescriptorPath, directoryName);

  let initialStats;
  try {
    initialStats = await lstat(descriptorPath, { bigint: true });
  } catch (error) {
    throw new StorageError('Unable to inspect Topic candidate directory', displayPath, error);
  }
  if (initialStats.isSymbolicLink()) {
    throw new StorageError('Symbolic link is not allowed for Topic candidate directory', displayPath);
  }
  if (!initialStats.isDirectory()) {
    throw new StorageError('Topic candidate must be a directory', displayPath);
  }

  let handle;
  try {
    handle = await open(
      descriptorPath,
      fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW,
    );
    const openedStats = await handle.stat({ bigint: true });
    if (openedStats.dev !== initialStats.dev || openedStats.ino !== initialStats.ino) {
      throw new StorageError('Topic candidate changed during validation', displayPath);
    }
    const canonicalPath = await realpath(descriptorPath);
    if (canonicalPath !== displayPath) {
      throw new StorageError('Topic candidate is not a direct Workspace child', displayPath);
    }
    return {
      path: canonicalPath,
      descriptorPath,
      handle,
      identity: {
        dev: openedStats.dev.toString(),
        ino: openedStats.ino.toString(),
      },
    };
  } catch (error) {
    await handle?.close().catch(() => undefined);
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to safely open Topic candidate directory', displayPath, error);
  }
}

async function validateCandidate(
  context: WorkspaceStorageContext,
  topicId: string,
  directoryName: string,
): Promise<DirectoryIdentity> {
  const access = await getWorkspaceStorageAccess(context);
  const candidate = await openCandidateDirectory(context, directoryName);
  try {
    const metadata = await readRegisteredTopicMetadata(context, topicId);
    await validateDocumentFiles(candidate.path, candidate.descriptorPath, metadata.documents);

    const currentStats = await lstat(candidate.descriptorPath, { bigint: true });
    const openedStats = await candidate.handle.stat({ bigint: true });
    if (
      currentStats.isSymbolicLink() ||
      !currentStats.isDirectory() ||
      currentStats.dev !== openedStats.dev ||
      currentStats.ino !== openedStats.ino
    ) {
      throw new StorageError('Topic candidate changed during Document validation', join(access.rootPath, directoryName));
    }
    return candidate.identity;
  } finally {
    await candidate.handle.close();
  }
}

export async function reconcileWorkspace(
  context: WorkspaceStorageContext,
): Promise<WorkspaceReconciliationResult> {
  const registry = await readWorkspaceRegistry(context);
  const directories = await scanDirectChildDirectories(context);
  const access = await getWorkspaceStorageAccess(context);
  const registeredNames = new Set(
    registry.topics.map((topic) => topic.directoryName.toLowerCase()),
  );
  const updates: WorkspaceReconciliationResult['updatedTopics'] = [];
  const unavailableTopics: WorkspaceReconciliationResult['unavailableTopics'] = [];

  for (const registration of registry.topics) {
    const currentStatus = await inspectRegisteredDirectory(context, registration.directoryName);
    const identity = registration.filesystemIdentity;
    if (identity === null) {
      unavailableTopics.push({
        topicId: registration.topicId,
        directoryName: registration.directoryName,
        reason: 'needs-relink',
      });
      continue;
    }

    const excludedNames = new Set(
      [...registeredNames].filter((name) => name !== registration.directoryName.toLowerCase()),
    );
    const match = findUniqueIdentityMatch(directories, identity, excludedNames);

    if (match.kind === 'ambiguous') {
      unavailableTopics.push({
        topicId: registration.topicId,
        directoryName: registration.directoryName,
        reason: 'needs-relink',
        candidateDirectoryNames: match.candidateDirectoryNames,
      });
      continue;
    }

    if (match.kind === 'none') {
      unavailableTopics.push({
        topicId: registration.topicId,
        directoryName: registration.directoryName,
        reason: currentStatus === 'missing' ? 'missing-directory' : 'needs-relink',
      });
      continue;
    }

    if (match.candidateDirectoryName === registration.directoryName) {
      continue;
    }

    try {
      const validatedIdentity = await validateCandidate(
        context,
        registration.topicId,
        match.candidateDirectoryName,
      );
      if (!sameIdentity(validatedIdentity, identity)) {
        unavailableTopics.push({
          topicId: registration.topicId,
          directoryName: registration.directoryName,
          reason: 'needs-relink',
          candidateDirectoryNames: [match.candidateDirectoryName],
        });
        continue;
      }
      updates.push({
        topicId: registration.topicId,
        previousDirectoryName: registration.directoryName,
        directoryName: match.candidateDirectoryName,
      });
    } catch {
      await getWorkspaceStorageAccess(context);
      unavailableTopics.push({
        topicId: registration.topicId,
        directoryName: registration.directoryName,
        reason: 'needs-relink',
        candidateDirectoryNames: [match.candidateDirectoryName],
      });
    }
  }

  if (updates.length > 0) {
    await updateWorkspaceRegistry(context, (current: WorkspaceRegistry) => {
      const nextTopics = current.topics.map((registration) => {
        const update = updates.find((item) => item.topicId === registration.topicId);
        if (!update) return registration;
        const original = registry.topics.find((item) => item.topicId === registration.topicId);
        if (
          !original ||
          registration.directoryName !== original.directoryName ||
          registration.filesystemIdentity?.dev !== original.filesystemIdentity?.dev ||
          registration.filesystemIdentity?.ino !== original.filesystemIdentity?.ino
        ) {
          throw new StorageError('Workspace registry changed during reconciliation', access.storagePath);
        }
        return { ...registration, directoryName: update.directoryName };
      });
      return { schemaVersion: 1, topics: nextTopics };
    });
  }

  await getWorkspaceStorageAccess(context);
  return { updatedTopics: updates, unavailableTopics };
}

export async function relinkTopicDirectory(
  context: WorkspaceStorageContext,
  topicId: string,
  directoryName: string,
): Promise<void> {
  const access = await getWorkspaceStorageAccess(context);
  const candidateRegistration = WorkspaceTopicRegistrationSchema.safeParse({
    topicId,
    directoryName,
    filesystemIdentity: null,
  });
  if (!candidateRegistration.success) {
    throw new StorageError('Invalid Topic ID or directory name for relinking', join(access.rootPath, directoryName), candidateRegistration.error);
  }

  const registry = await readWorkspaceRegistry(context);
  const existing = registry.topics.find((item) => item.topicId === topicId);
  if (!existing) {
    throw new StorageError('Cannot relink an unknown Topic ID', join(access.storagePath, 'workspace.json'), undefined, 'ERR_TOPIC_NOT_REGISTERED');
  }
  if (registry.topics.some((item) =>
    item.topicId !== topicId &&
    item.directoryName.toLowerCase() === directoryName.toLowerCase(),
  )) {
    throw new StorageError('Topic directory is already registered to another Topic', join(access.rootPath, directoryName), undefined, 'ERR_DUPLICATE_DIRECTORY');
  }

  const identity = await validateCandidate(context, topicId, directoryName);
  await updateWorkspaceRegistry(context, (current) => {
    const currentTopic = current.topics.find((item) => item.topicId === topicId);
    if (!currentTopic) {
      throw new StorageError('Topic registration disappeared during relinking', join(access.storagePath, 'workspace.json'));
    }
    if (
      currentTopic.directoryName !== existing.directoryName ||
      currentTopic.filesystemIdentity?.dev !== existing.filesystemIdentity?.dev ||
      currentTopic.filesystemIdentity?.ino !== existing.filesystemIdentity?.ino
    ) {
      throw new StorageError('Topic registration changed during relinking', join(access.storagePath, 'workspace.json'));
    }
    if (current.topics.some((item) =>
      item.topicId !== topicId &&
      item.directoryName.toLowerCase() === directoryName.toLowerCase(),
    )) {
      throw new StorageError('Topic directory is already registered to another Topic', join(access.rootPath, directoryName), undefined, 'ERR_DUPLICATE_DIRECTORY');
    }
    return {
      schemaVersion: 1,
      topics: current.topics.map((item) =>
        item.topicId === topicId
          ? { ...item, directoryName, filesystemIdentity: identity }
          : item,
      ),
    };
  });
}
