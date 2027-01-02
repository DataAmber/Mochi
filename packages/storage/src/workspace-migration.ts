export type WorkspaceMigrationResult = {
  migrationId: string;
  status: 'migrated' | 'resumed' | 'already-migrated';
  topicCount: number;
  fileCount: number;
};

export type WorkspaceMigrationHooks = {
  afterCopy?: () => void | Promise<void>;
  beforeRegistryCommit?: () => void | Promise<void>;
  afterRegistryCommit?: () => void | Promise<void>;
};

export async function migrateWorkspaceStorageInternal(
  workspacePath: string,
  _hooks: WorkspaceMigrationHooks = {},
): Promise<WorkspaceMigrationResult> {
  throw new Error(`Workspace migration is not implemented: ${workspacePath}`);
}

export async function migrateWorkspaceStorage(
  workspacePath: string,
): Promise<WorkspaceMigrationResult> {
  return migrateWorkspaceStorageInternal(workspacePath);
}
