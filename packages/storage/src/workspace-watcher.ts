import { watch as watchNative, type FSWatcher } from 'node:fs';
import {
  getWorkspaceRootPath,
  getWorkspaceStorageAccess,
  type WorkspaceStorageContext,
} from './workspace-storage.js';
import {
  reconcileWorkspace,
  type WorkspaceReconciliationResult,
} from './workspace-reconciliation.js';

export interface WorkspaceWatcher {
  close(): void;
}

const debounceMilliseconds = 50;
const rearmMilliseconds = 100;

function toErrorResult(error: unknown): WorkspaceReconciliationResult {
  const source = error instanceof Error ? error : new Error(String(error));
  const candidate = error as { path?: unknown; code?: unknown } | null;
  return {
    updatedTopics: [],
    unavailableTopics: [],
    error: {
      message: source.message,
      ...(typeof candidate?.path === 'string' ? { path: candidate.path } : {}),
      ...(typeof candidate?.code === 'string' ? { code: candidate.code } : {}),
    },
  };
}

export function watchWorkspace(
  context: WorkspaceStorageContext,
  onChange: (result: WorkspaceReconciliationResult) => void,
): WorkspaceWatcher {
  const rootPath = getWorkspaceRootPath(context);
  let watcher: FSWatcher | undefined;
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;
  let rearmTimer: ReturnType<typeof setTimeout> | undefined;
  let closed = false;

  const notify = (result: WorkspaceReconciliationResult): void => {
    try {
      onChange(result);
    } catch {
      // A consumer callback must not terminate filesystem monitoring.
    }
  };

  const runReconciliation = (): void => {
    debounceTimer = undefined;
    if (closed) return;
    void reconcileWorkspace(context)
      .then(notify)
      .catch((error: unknown) => notify(toErrorResult(error)));
  };

  const scheduleReconciliation = (): void => {
    if (closed) return;
    if (debounceTimer !== undefined) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(runReconciliation, debounceMilliseconds);
  };

  const scheduleRearm = (): void => {
    if (closed || rearmTimer !== undefined) return;
    rearmTimer = setTimeout(() => {
      rearmTimer = undefined;
      void getWorkspaceStorageAccess(context)
        .then(() => attach())
        .catch((error: unknown) => {
          notify(toErrorResult(error));
          scheduleRearm();
        });
    }, rearmMilliseconds);
  };


  const attach = (): void => {
    if (closed) return;
    try {
      const nextWatcher = watchNative(
        rootPath,
        { persistent: false },
        () => scheduleReconciliation(),
      );
      watcher = nextWatcher;
      nextWatcher.on('error', (error) => {
        if (watcher !== nextWatcher) {
          nextWatcher.close();
          return;
        }
        watcher = undefined;
        nextWatcher.close();
        notify(toErrorResult(error));
        scheduleRearm();
      });
    } catch (error) {
      notify(toErrorResult(error));
      scheduleRearm();
    }
  };

  attach();

  return {
    close(): void {
      if (closed) return;
      closed = true;
      if (debounceTimer !== undefined) clearTimeout(debounceTimer);
      if (rearmTimer !== undefined) clearTimeout(rearmTimer);
      debounceTimer = undefined;
      rearmTimer = undefined;
      watcher?.close();
      watcher = undefined;
    },
  };
}
