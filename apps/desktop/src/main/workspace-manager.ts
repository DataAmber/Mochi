import { randomUUID } from 'node:crypto';
import { constants as fsConstants } from 'node:fs';
import { mkdir, open, readFile, rename, unlink } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import {
  initializeWorkspaceStorage,
  loadWorkspace,
  openWorkspaceStorage,
  watchWorkspace,
  type WorkspaceStorageContext,
  type WorkspaceWatcher,
} from '@mochi/storage';
import {
  WorkspaceStateSchema,
  type WorkspaceState,
} from '@mochi/contracts';

type WorkspaceSettings = {
  schemaVersion: 1;
  workspacePath: string;
};

type WorkspaceManagerOptions = {
  userDataPath: string;
  chooseDirectory: () => Promise<string | undefined>;
  onStateChanged?: (state: WorkspaceState) => void;
};

export interface WorkspaceManager {
  initialize(): Promise<WorkspaceState>;
  getState(): WorkspaceState;
  selectWorkspace(): Promise<WorkspaceState>;
  close(): Promise<void>;
}

function errorCode(error: unknown): string | undefined {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
  ) {
    return error.code;
  }
  return undefined;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function parseSettings(content: string): WorkspaceSettings {
  let value: unknown;
  try {
    value = JSON.parse(content) as unknown;
  } catch (error) {
    throw new Error('Mochi application settings contain invalid JSON', {
      cause: error,
    });
  }

  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Mochi application settings must be an object');
  }

  const settings = value as Record<string, unknown>;
  const keys = Object.keys(settings).sort();
  if (
    keys.length !== 2 ||
    keys[0] !== 'schemaVersion' ||
    keys[1] !== 'workspacePath' ||
    settings.schemaVersion !== 1 ||
    typeof settings.workspacePath !== 'string' ||
    settings.workspacePath.length === 0 ||
    !isAbsolute(settings.workspacePath)
  ) {
    throw new Error('Mochi application settings have an unsupported or invalid format');
  }

  return { schemaVersion: 1, workspacePath: settings.workspacePath };
}

function toReadyState(
  workspace: Awaited<ReturnType<typeof loadWorkspace>>,
): WorkspaceState {
  return WorkspaceStateSchema.parse({
    status: 'ready',
    workspacePath: workspace.rootPath,
    topics: workspace.topics.map(({ topic, documents }) => ({
      id: topic.id,
      name: topic.name,
      documents: documents.map(({ document }) => ({
        id: document.id,
        path: document.path,
        format: document.format,
      })),
    })),
    unavailableTopics: workspace.unavailableTopics,
  });
}

async function writeSettings(
  userDataPath: string,
  workspacePath: string,
): Promise<void> {
  await mkdir(userDataPath, { recursive: true });
  const settingsPath = join(userDataPath, 'settings.json');
  const temporaryPath = join(userDataPath, `.settings-${randomUUID()}.tmp`);
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  let temporaryCreated = false;

  try {
    handle = await open(temporaryPath, 'wx', 0o600);
    temporaryCreated = true;
    await handle.writeFile(
      `${JSON.stringify({ schemaVersion: 1, workspacePath })}\n`,
      'utf8',
    );
    await handle.sync();
    await handle.close();
    handle = undefined;
    await rename(temporaryPath, settingsPath);
    temporaryCreated = false;

    if (process.platform !== 'win32') {
      let directoryHandle: Awaited<ReturnType<typeof open>> | undefined;
      try {
        directoryHandle = await open(userDataPath, fsConstants.O_RDONLY);
        await directoryHandle.sync();
      } catch (error) {
        console.warn('Workspace settings were replaced atomically, but directory sync failed', error);
      } finally {
        if (directoryHandle) {
          await directoryHandle.close().catch((error: unknown) => {
            console.warn('Unable to close the Workspace settings directory handle', error);
          });
        }
      }
    }
  } catch (error) {
    throw new Error('Unable to persist the selected Mochi Workspace', {
      cause: error,
    });
  } finally {
    if (handle) await handle.close();
    if (temporaryCreated) {
      try {
        await unlink(temporaryPath);
      } catch (error) {
        if (errorCode(error) !== 'ENOENT') {
          throw new Error('Unable to clean up temporary Mochi settings', {
            cause: error,
          });
        }
      }
    }
  }
}

export function createWorkspaceManager(
  options: WorkspaceManagerOptions,
): WorkspaceManager {
  let state: WorkspaceState = { status: 'unconfigured' };
  let activeContext: WorkspaceStorageContext | undefined;
  let watcher: WorkspaceWatcher | undefined;
  let closed = false;
  let selectionInProgress = false;

  function publish(nextState: WorkspaceState): void {
    state = WorkspaceStateSchema.parse(nextState);
    try {
      options.onStateChanged?.(state);
    } catch (error) {
      console.error('Unable to publish Workspace state', error);
    }
  }

  function publishUnavailable(workspacePath: string, error: unknown): void {
    publish({
      status: 'unavailable',
      workspacePath,
      message: errorMessage(error),
      ...(errorCode(error) ? { code: errorCode(error) } : {}),
    });
  }

  function startWatcher(
    workspacePath: string,
    context: WorkspaceStorageContext,
  ): WorkspaceWatcher {
    return watchWorkspace(context, (result) => {
      if (activeContext !== context || closed) return;
      if (result.error) {
        publish({
          status: 'unavailable',
          workspacePath,
          message: result.error.message,
          ...(result.error.code ? { code: result.error.code } : {}),
        });
        return;
      }

      void loadWorkspace(workspacePath)
        .then((workspace) => {
          if (activeContext === context && !closed) {
            publish(toReadyState(workspace));
          }
        })
        .catch((error: unknown) => {
          if (activeContext === context && !closed) {
            publishUnavailable(workspacePath, error);
          }
        });
    });
  }

  async function activate(
    workspace: Awaited<ReturnType<typeof loadWorkspace>>,
    context: WorkspaceStorageContext,
  ): Promise<WorkspaceState> {
    const previousContext = activeContext;
    const previousWatcher = watcher;
    const nextState = toReadyState(workspace);

    activeContext = context;
    publish(nextState);
    watcher = startWatcher(workspace.rootPath, context);
    previousWatcher?.close();

    if (previousContext) {
      try {
        await previousContext.close();
      } catch (error) {
        console.error('Unable to close the previous Workspace storage context', error);
      }
    }

    return state;
  }

  async function initialize(): Promise<WorkspaceState> {
    if (closed) throw new Error('Workspace manager is closed');

    let settings: WorkspaceSettings | undefined;
    try {
      const content = await readFile(join(options.userDataPath, 'settings.json'), 'utf8');
      settings = parseSettings(content);
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') {
        publish({
          status: 'error',
          message: errorMessage(error),
          ...(errorCode(error) ? { code: errorCode(error) } : {}),
        });
        return state;
      }
    }

    if (!settings) {
      publish({ status: 'unconfigured' });
      return state;
    }

    try {
      const workspace = await loadWorkspace(settings.workspacePath);
      if (closed) return state;
      const context = await openWorkspaceStorage(workspace.rootPath);
      if (closed) {
        await context.close();
        return state;
      }
      return await activate(workspace, context);
    } catch (error) {
      publishUnavailable(settings.workspacePath, error);
      return state;
    }
  }

  async function performWorkspaceSelection(): Promise<WorkspaceState> {
    if (closed) throw new Error('Workspace manager is closed');
    const selectedPath = await options.chooseDirectory();
    if (closed) throw new Error('Workspace manager is closed');
    if (!selectedPath) return state;

    let workspace: Awaited<ReturnType<typeof loadWorkspace>>;
    try {
      workspace = await loadWorkspace(selectedPath);
    } catch (error) {
      if (errorCode(error) !== 'ERR_WORKSPACE_NOT_INITIALIZED') throw error;
      const initializedContext = await initializeWorkspaceStorage(selectedPath);
      await initializedContext.close();
      workspace = await loadWorkspace(selectedPath);
    }

    if (closed) throw new Error('Workspace manager is closed');
    const context = await openWorkspaceStorage(workspace.rootPath);
    if (closed) {
      await context.close();
      throw new Error('Workspace manager is closed');
    }
    try {
      await writeSettings(options.userDataPath, workspace.rootPath);
    } catch (error) {
      await context.close();
      throw error;
    }
    if (closed) {
      await context.close();
      throw new Error('Workspace manager is closed');
    }

    return activate(workspace, context);
  }

  async function selectWorkspace(): Promise<WorkspaceState> {
    if (closed) throw new Error('Workspace manager is closed');
    if (selectionInProgress) {
      throw new Error('A Workspace selection is already in progress');
    }

    selectionInProgress = true;
    try {
      return await performWorkspaceSelection();
    } finally {
      selectionInProgress = false;
    }
  }

  return {
    initialize,
    getState: () => state,
    selectWorkspace,
    async close(): Promise<void> {
      if (closed) return;
      closed = true;
      watcher?.close();
      watcher = undefined;
      const context = activeContext;
      activeContext = undefined;
      if (context) await context.close();
    },
  };
}
