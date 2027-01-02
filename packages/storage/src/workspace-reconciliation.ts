import type { WorkspaceStorageContext } from './workspace-storage.js';
import { StorageError } from './workspace-storage.js';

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

export function findUniqueIdentityMatch(
  _candidates: Array<{ name: string; identity: { dev: string; ino: string } }>,
  _identity: { dev: string; ino: string },
  _excludedNames: Set<string>,
): { kind: 'none' } | { kind: 'unique'; candidateDirectoryName: string } | { kind: 'ambiguous'; candidateDirectoryNames: string[] } {
  return { kind: 'none' };
}

export async function reconcileWorkspace(
  _context: WorkspaceStorageContext,
): Promise<WorkspaceReconciliationResult> {
  throw new StorageError('Workspace reconciliation is not implemented', '', undefined, 'ERR_NOT_IMPLEMENTED');
}

export async function relinkTopicDirectory(
  _context: WorkspaceStorageContext,
  _topicId: string,
  directoryName: string,
): Promise<void> {
  throw new StorageError('Topic relinking is not implemented', directoryName, undefined, 'ERR_NOT_IMPLEMENTED');
}
