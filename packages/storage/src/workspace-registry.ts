import { randomUUID } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { lstat, open, rename, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import {
  WorkspaceRegistrySchema,
  type WorkspaceRegistry,
} from '@mochi/contracts';
import {
  getWorkspaceStorageAccess,
  StorageError,
  type WorkspaceStorageContext,
} from './workspace-storage.js';

const writeQueues = new Map<string, Promise<void>>();

function isErrno(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}

function registryPath(storagePath: string): string {
  return join(storagePath, 'workspace.json');
}

async function readRegistryFile(
  descriptorPath: string,
  displayPath: string,
): Promise<Buffer> {
  let initialStats;
  try {
    initialStats = await lstat(descriptorPath);
  } catch (error) {
    const code = isErrno(error, 'ENOENT') ? 'ERR_REGISTRY_NOT_FOUND' : undefined;
    throw new StorageError('Unable to inspect Workspace registry', displayPath, error, code);
  }

  if (initialStats.isSymbolicLink()) {
    throw new StorageError('Symbolic link is not allowed for Workspace registry', displayPath);
  }
  if (!initialStats.isFile()) {
    throw new StorageError('Workspace registry must be a regular file', displayPath);
  }

  let handle;
  try {
    handle = await open(descriptorPath, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW);
    const openedStats = await handle.stat();
    if (
      !openedStats.isFile() ||
      openedStats.dev !== initialStats.dev ||
      openedStats.ino !== initialStats.ino
    ) {
      throw new StorageError('Workspace registry changed during validation', displayPath);
    }
    return await handle.readFile();
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to safely read Workspace registry', displayPath, error);
  } finally {
    await handle?.close();
  }
}

export async function readWorkspaceRegistry(
  context: WorkspaceStorageContext,
): Promise<WorkspaceRegistry> {
  const access = await getWorkspaceStorageAccess(context);
  const displayPath = registryPath(access.storagePath);
  const descriptorRegistryPath = join(access.storageDescriptorPath, 'workspace.json');
  const bytes = await readRegistryFile(descriptorRegistryPath, displayPath);
  await getWorkspaceStorageAccess(context);

  let value: unknown;
  try {
    value = JSON.parse(bytes.toString('utf8')) as unknown;
  } catch (error) {
    throw new StorageError('Malformed Workspace registry JSON', displayPath, error, 'ERR_INVALID_REGISTRY');
  }

  const parsed = WorkspaceRegistrySchema.safeParse(value);
  if (!parsed.success) {
    throw new StorageError(
      `Invalid Workspace registry: ${parsed.error.message}`,
      displayPath,
      parsed.error,
      'ERR_INVALID_REGISTRY',
    );
  }
  return parsed.data;
}

async function replaceRegistryFile(
  context: WorkspaceStorageContext,
  registry: WorkspaceRegistry,
): Promise<void> {
  const access = await getWorkspaceStorageAccess(context);
  const displayPath = registryPath(access.storagePath);
  const descriptorRegistryPath = join(access.storageDescriptorPath, 'workspace.json');

  const parsed = WorkspaceRegistrySchema.safeParse(registry);
  if (!parsed.success) {
    throw new StorageError(
      `Invalid Workspace registry: ${parsed.error.message}`,
      displayPath,
      parsed.error,
      'ERR_INVALID_REGISTRY',
    );
  }

  let existingStats;
  try {
    existingStats = await lstat(descriptorRegistryPath);
  } catch (error) {
    throw new StorageError('Unable to inspect existing Workspace registry', displayPath, error);
  }
  if (existingStats.isSymbolicLink()) {
    throw new StorageError('Symbolic link is not allowed for Workspace registry', displayPath);
  }
  if (!existingStats.isFile()) {
    throw new StorageError('Workspace registry must be a regular file', displayPath);
  }

  const temporaryPath = join(access.storageDescriptorPath, `.tmp-${randomUUID()}`);
  let handle;
  let temporaryCreated = false;
  try {
    handle = await open(temporaryPath, 'wx', 0o600);
    temporaryCreated = true;
    await handle.writeFile(`${JSON.stringify(parsed.data)}\n`, 'utf8');
    await handle.sync();
    await handle.close();
    handle = undefined;

    const currentStats = await lstat(descriptorRegistryPath);
    if (
      currentStats.isSymbolicLink() ||
      !currentStats.isFile() ||
      currentStats.dev !== existingStats.dev ||
      currentStats.ino !== existingStats.ino
    ) {
      throw new StorageError('Workspace registry changed during replacement', displayPath);
    }

    await rename(temporaryPath, descriptorRegistryPath);
    temporaryCreated = false;
    await getWorkspaceStorageAccess(context);
    await access.storageHandle.sync();
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError('Unable to atomically replace Workspace registry', displayPath, error);
  } finally {
    if (handle) await handle.close().catch(() => undefined);
    if (temporaryCreated) {
      try {
        await unlink(temporaryPath);
      } catch (error) {
        if (!isErrno(error, 'ENOENT')) {
          throw new StorageError('Unable to clean up temporary Workspace registry', temporaryPath, error);
        }
      }
    }
  }
}

async function withRegistryWriteLock<T>(
  context: WorkspaceStorageContext,
  action: () => Promise<T>,
): Promise<T> {
  const { storagePath } = await getWorkspaceStorageAccess(context);
  const previous = writeQueues.get(storagePath) ?? Promise.resolve();
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const queued = previous.then(() => gate);
  writeQueues.set(storagePath, queued);

  await previous;
  try {
    return await action();
  } finally {
    release?.();
    if (writeQueues.get(storagePath) === queued) writeQueues.delete(storagePath);
  }
}

export async function writeWorkspaceRegistry(
  context: WorkspaceStorageContext,
  registry: WorkspaceRegistry,
): Promise<void> {
  await withRegistryWriteLock(context, () => replaceRegistryFile(context, registry));
}

export async function updateWorkspaceRegistry(
  context: WorkspaceStorageContext,
  update: (current: WorkspaceRegistry) => WorkspaceRegistry,
): Promise<WorkspaceRegistry> {
  return withRegistryWriteLock(context, async () => {
    const current = await readWorkspaceRegistry(context);
    const next = update(current);
    await replaceRegistryFile(context, next);
    const parsed = WorkspaceRegistrySchema.safeParse(next);
    if (!parsed.success) {
      throw new StorageError(
        `Invalid Workspace registry: ${parsed.error.message}`,
        registryPath((await getWorkspaceStorageAccess(context)).storagePath),
        parsed.error,
        'ERR_INVALID_REGISTRY',
      );
    }
    return parsed.data;
  });
}
