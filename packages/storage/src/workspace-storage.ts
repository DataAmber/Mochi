import { randomUUID } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import {
  link,
  lstat,
  mkdir,
  open,
  realpath,
  rename,
  stat,
  unlink,
} from 'node:fs/promises';
import { join } from 'node:path';

const descriptorRoot = '/proc/self/fd';
const registryFileName = 'workspace.json';
const topicsDirectoryName = 'topics';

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

declare const workspaceStorageContextBrand: unique symbol;

export interface WorkspaceStorageContext {
  readonly [workspaceStorageContextBrand]: true;
  close(): Promise<void>;
}

interface InternalWorkspaceStorageContext {
  readonly rootPath: string;
  readonly storagePath: string;
  readonly topicsPath: string;
  readonly rootHandle: FileHandle;
  readonly storageHandle: FileHandle;
  readonly topicsHandle: FileHandle;
  closed: boolean;
}

export interface WorkspaceStorageAccess {
  readonly rootPath: string;
  readonly storagePath: string;
  readonly topicsPath: string;
  readonly rootDescriptorPath: string;
  readonly storageDescriptorPath: string;
  readonly topicsDescriptorPath: string;
  readonly rootHandle: FileHandle;
  readonly storageHandle: FileHandle;
  readonly topicsHandle: FileHandle;
}

const contexts = new WeakMap<WorkspaceStorageContext, InternalWorkspaceStorageContext>();

function isErrno(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

export function isSecureWorkspaceStoragePlatform(
  platform: string,
  hasDirectoryFlag: boolean,
  hasNoFollowFlag: boolean,
): boolean {
  return platform === 'linux' && hasDirectoryFlag && hasNoFollowFlag;
}

function assertSecureFilesystemSupport(path: string): void {
  if (
!isSecureWorkspaceStoragePlatform(
      process.platform,
      fsConstants.O_DIRECTORY !== undefined,
      fsConstants.O_NOFOLLOW !== undefined,
    )
  ) {
    throw new StorageError(
      'Secure Workspace storage requires Linux descriptor-relative filesystem operations',
      path,
      undefined,
      'ERR_UNSUPPORTED_PLATFORM',
    );
  }
}

function descriptorPath(handle: FileHandle, childName?: string): string {
  const path = join(descriptorRoot, String(handle.fd));
  return childName === undefined ? path : join(path, childName);
}

function sameDirectoryIdentity(
  opened: Awaited<ReturnType<FileHandle['stat']>>,
  current: Awaited<ReturnType<typeof lstat>>,
): boolean {
  return (
    opened.isDirectory() &&
    current.isDirectory() &&
    !current.isSymbolicLink() &&
    opened.dev === current.dev &&
    opened.ino === current.ino
  );
}

async function openDirectoryHandle(path: string, description: string): Promise<FileHandle> {
  let handle: FileHandle;
  try {
    handle = await open(
      path,
      fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW,
    );
  } catch (error) {
    throw new StorageError(`Unable to safely open ${description}`, path, error);
  }

  try {
    const openedStats = await handle.stat();
    const currentStats = await lstat(path);
    if (!sameDirectoryIdentity(openedStats, currentStats)) {
      throw new StorageError(`${description} changed during validation`, path);
    }
    return handle;
  } catch (error) {
    await handle.close();
    if (error instanceof StorageError) throw error;
    throw new StorageError(`Unable to validate ${description}`, path, error);
  }
}

async function openChildDirectory(
  parentHandle: FileHandle,
  parentPath: string,
  childName: string,
  description: string,
): Promise<{ handle: FileHandle; path: string }> {
  const path = join(parentPath, childName);
  const descriptorChildPath = descriptorPath(parentHandle, childName);

  let initialStats;
  try {
    initialStats = await lstat(descriptorChildPath);
  } catch (error) {
    throw new StorageError(`Unable to inspect ${description}`, path, error);
  }
  if (initialStats.isSymbolicLink()) {
    throw new StorageError(`Symbolic link is not allowed for ${description}`, path);
  }
  if (!initialStats.isDirectory()) {
    throw new StorageError(`${description} must be a directory`, path);
  }

  const handle = await openDirectoryHandle(descriptorChildPath, description);
  try {
    const openedStats = await handle.stat();
    if (
      openedStats.dev !== initialStats.dev ||
      openedStats.ino !== initialStats.ino
    ) {
      throw new StorageError(`${description} changed during validation`, path);
    }
    const canonicalPath = await realpath(descriptorChildPath);
    if (canonicalPath !== path) {
      throw new StorageError(`${description} resolves outside its expected parent`, path);
    }
    return { handle, path };
  } catch (error) {
    await handle.close();
    if (error instanceof StorageError) throw error;
    throw new StorageError(`Unable to validate ${description}`, path, error);
  }
}

async function openWorkspaceRoot(
  workspacePath: string,
): Promise<{ handle: FileHandle; path: string }> {
  let canonicalPath: string;
  try {
    canonicalPath = await realpath(workspacePath);
  } catch (error) {
    throw new StorageError('Unable to resolve Workspace directory', workspacePath, error);
  }

  let initialStats;
  try {
    initialStats = await lstat(canonicalPath);
  } catch (error) {
    throw new StorageError('Unable to inspect Workspace directory', canonicalPath, error);
  }
  if (initialStats.isSymbolicLink() || !initialStats.isDirectory()) {
    throw new StorageError('Workspace path must resolve to a real directory', workspacePath);
  }

  const handle = await openDirectoryHandle(canonicalPath, 'Workspace directory');
  try {
    const openedStats = await handle.stat();
    if (
      openedStats.dev !== initialStats.dev ||
      openedStats.ino !== initialStats.ino ||
      (await realpath(canonicalPath)) !== canonicalPath
    ) {
      throw new StorageError('Workspace directory changed during validation', canonicalPath);
    }
    return { handle, path: canonicalPath };
  } catch (error) {
    await handle.close();
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to validate Workspace directory', canonicalPath, error);
  }
}

function createContext(
  rootPath: string,
  rootHandle: FileHandle,
  storagePath: string,
  storageHandle: FileHandle,
  topicsPath: string,
  topicsHandle: FileHandle,
): WorkspaceStorageContext {
  const internal: InternalWorkspaceStorageContext = {
    rootPath,
    storagePath,
    topicsPath,
    rootHandle,
    storageHandle,
    topicsHandle,
    closed: false,
  };

  const context = {
    async close(): Promise<void> {
      if (internal.closed) return;
      internal.closed = true;
      const results = await Promise.allSettled([
        internal.topicsHandle.close(),
        internal.storageHandle.close(),
        internal.rootHandle.close(),
      ]);
      const failed = results.find((result) => result.status === 'rejected');
      if (failed?.status === 'rejected') {
        throw new StorageError('Unable to close Workspace storage handles', internal.storagePath, failed.reason);
      }
    },
  } as WorkspaceStorageContext;

  contexts.set(context, internal);
  return context;
}

export async function getWorkspaceStorageAccess(
  context: WorkspaceStorageContext,
): Promise<WorkspaceStorageAccess> {
  const internal = contexts.get(context);
  if (!internal || internal.closed) {
    throw new StorageError('Workspace storage context is invalid or closed', '');
  }

  try {
    const rootOpened = await internal.rootHandle.stat();
    const rootCurrent = await lstat(internal.rootPath);
    if (!sameDirectoryIdentity(rootOpened, rootCurrent)) {
      throw new StorageError('Workspace directory was replaced after validation', internal.rootPath);
    }

    const storageOpened = await internal.storageHandle.stat();
    const storageCurrent = await lstat(internal.storagePath);
    if (!sameDirectoryIdentity(storageOpened, storageCurrent)) {
      throw new StorageError('Workspace .mochi directory was replaced after validation', internal.storagePath);
    }

    const topicsOpened = await internal.topicsHandle.stat();
    const topicsCurrent = await lstat(internal.topicsPath);
    if (!sameDirectoryIdentity(topicsOpened, topicsCurrent)) {
      throw new StorageError('Workspace topics directory was replaced after validation', internal.topicsPath);
    }

    if (
      (await realpath(internal.rootPath)) !== internal.rootPath ||
      (await realpath(internal.storagePath)) !== internal.storagePath ||
      (await realpath(internal.topicsPath)) !== internal.topicsPath
    ) {
      throw new StorageError('Workspace storage paths changed during validation', internal.storagePath);
    }

    return {
      rootPath: internal.rootPath,
      storagePath: internal.storagePath,
      topicsPath: internal.topicsPath,
      rootDescriptorPath: descriptorPath(internal.rootHandle),
      storageDescriptorPath: descriptorPath(internal.storageHandle),
      topicsDescriptorPath: descriptorPath(internal.topicsHandle),
      rootHandle: internal.rootHandle,
      storageHandle: internal.storageHandle,
      topicsHandle: internal.topicsHandle,
    };
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to validate Workspace storage context', internal.storagePath, error);
  }
}

async function createInitialRegistry(storageHandle: FileHandle, storagePath: string): Promise<void> {
  const destinationPath = descriptorPath(storageHandle, registryFileName);
  const temporaryPath = descriptorPath(storageHandle, `.tmp-${randomUUID()}`);
  let handle: FileHandle | undefined;
  let temporaryCreated = false;

  try {
    handle = await open(temporaryPath, 'wx', 0o600);
    temporaryCreated = true;
    await handle.writeFile('{"schemaVersion":1,"topics":[]}\n', 'utf8');
    await handle.sync();
    await handle.close();
    handle = undefined;
    await link(temporaryPath, destinationPath);
    await unlink(temporaryPath);
    temporaryCreated = false;
    await storageHandle.sync();
  } catch (error) {
    throw new StorageError('Unable to initialize Workspace registry', join(storagePath, registryFileName), error);
  } finally {
    if (handle) await handle.close().catch(() => undefined);
    if (temporaryCreated) await unlink(temporaryPath).catch((error) => {
      if (!isErrno(error, 'ENOENT')) throw new StorageError('Unable to clean up Workspace initialization file', temporaryPath, error);
    });
  }
}

async function openExistingWorkspaceStorage(
  workspacePath: string,
): Promise<WorkspaceStorageContext> {
  assertSecureFilesystemSupport(workspacePath);
  const root = await openWorkspaceRoot(workspacePath);
  let storageHandle: FileHandle | undefined;
  let topicsHandle: FileHandle | undefined;

  try {
    const storage = await openChildDirectory(root.handle, root.path, '.mochi', 'Workspace .mochi directory');
    storageHandle = storage.handle;

    const topics = await openChildDirectory(
      storage.handle,
      storage.path,
      topicsDirectoryName,
      'Workspace topics directory',
    );
    topicsHandle = topics.handle;

    return createContext(
      root.path,
      root.handle,
      storage.path,
      storage.handle,
      topics.path,
      topics.handle,
    );
  } catch (error) {
    await Promise.all([topicsHandle?.close(), storageHandle?.close(), root.handle.close()]);
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to open Workspace storage', root.path, error);
  }
}

export async function openWorkspaceStorage(
  workspacePath: string,
): Promise<WorkspaceStorageContext> {
  return openExistingWorkspaceStorage(workspacePath);
}

export async function initializeWorkspaceStorage(
  workspacePath: string,
): Promise<WorkspaceStorageContext> {
  assertSecureFilesystemSupport(workspacePath);
  const root = await openWorkspaceRoot(workspacePath);
  let storageHandle: FileHandle | undefined;
  let topicsHandle: FileHandle | undefined;
  let storagePath = join(root.path, '.mochi');
  let topicsPath = join(storagePath, topicsDirectoryName);

  try {
    const storageDescriptorPath = descriptorPath(root.handle, '.mochi');
    try {
      await lstat(storageDescriptorPath);
      throw new StorageError(
        'Workspace .mochi already exists; refusing to initialize or replace existing storage',
        storagePath,
      );
    } catch (error) {
      if (!isErrno(error, 'ENOENT')) throw error;
    }

    try {
      await mkdir(storageDescriptorPath, { mode: 0o700 });
    } catch (error) {
      throw new StorageError('Unable to create Workspace .mochi directory', storagePath, error);
    }

    const storage = await openChildDirectory(root.handle, root.path, '.mochi', 'Workspace .mochi directory');
    storageHandle = storage.handle;
    storagePath = storage.path;
    topicsPath = join(storagePath, topicsDirectoryName);

    const topicsDescriptorPath = descriptorPath(storage.handle, topicsDirectoryName);
    try {
      await mkdir(topicsDescriptorPath, { mode: 0o700 });
    } catch (error) {
      throw new StorageError('Unable to create Workspace topics directory', topicsPath, error);
    }

    const topics = await openChildDirectory(
      storage.handle,
      storage.path,
      topicsDirectoryName,
      'Workspace topics directory',
    );
    topicsHandle = topics.handle;

    await createInitialRegistry(storage.handle, storage.path);

    return createContext(
      root.path,
      root.handle,
      storage.path,
      storage.handle,
      topics.path,
      topics.handle,
    );
  } catch (error) {
    await Promise.all([topicsHandle?.close(), storageHandle?.close(), root.handle.close()]);
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to initialize Workspace storage', storagePath, error);
  }
}

export function getWorkspaceRootPath(context: WorkspaceStorageContext): string {
  const internal = contexts.get(context);
  if (!internal || internal.closed) {
    throw new StorageError('Workspace storage context is invalid or closed', '');
  }
  return internal.rootPath;
}
