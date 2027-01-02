export {
  loadWorkspace,
  WorkspaceLoadError,
} from './workspace.js';
export type {
  Workspace,
  WorkspaceDocument,
  WorkspaceTopic,
  WorkspaceUnavailableTopic,
} from './workspace.js';

export {
  initializeWorkspaceStorage,
  openWorkspaceStorage,
  StorageError,
} from './workspace-storage.js';
export type { WorkspaceStorageContext } from './workspace-storage.js';
export {
  readWorkspaceRegistry,
  writeWorkspaceRegistry,
} from './workspace-registry.js';

export { registerTopic } from './topic-registry.js';

export {
  reconcileWorkspace,
  relinkTopicDirectory,
} from './workspace-reconciliation.js';
export type { WorkspaceReconciliationResult } from './workspace-reconciliation.js';
export { watchWorkspace } from './workspace-watcher.js';
export type { WorkspaceWatcher } from './workspace-watcher.js';

export { appendEvent, loadEvents } from './event-store.js';
export { storeSnapshot, readSnapshot } from './snapshot-store.js';

export { migrateWorkspaceStorage } from './workspace-migration.js';
export type { WorkspaceMigrationResult } from './workspace-migration.js';
