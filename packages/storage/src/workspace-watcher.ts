import type { WorkspaceStorageContext } from './workspace-storage.js';
import type { WorkspaceReconciliationResult } from './workspace-reconciliation.js';

export interface WorkspaceWatcher {
  close(): void;
}

export function watchWorkspace(
  _context: WorkspaceStorageContext,
  _onChange: (result: WorkspaceReconciliationResult) => void,
): WorkspaceWatcher {
  return { close() {} };
}
