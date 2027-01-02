import { realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import type { Document } from '@mochi/contracts';
import { WorkspaceLoadError } from './workspace-errors.js';

export type WorkspaceDocument = {
  filePath: string;
  document: Document;
};

function isWithinDirectory(directoryPath: string, candidatePath: string): boolean {
  const relativePath = relative(directoryPath, candidatePath);
  return (
    relativePath === '' ||
    (relativePath !== '..' &&
      !relativePath.startsWith(`..${sep}`) &&
      !isAbsolute(relativePath))
  );
}

function assertWithinDirectory(
  directoryPath: string,
  candidatePath: string,
  description: string,
  errorPath: string,
): void {
  if (!isWithinDirectory(directoryPath, candidatePath)) {
    throw new WorkspaceLoadError(
      `${description} resolves outside the containing directory: ${errorPath}`,
      errorPath,
    );
  }
}

export async function validateDocumentFiles(
  topicDirectory: string,
  topicDescriptorPath: string,
  documents: Document[],
): Promise<WorkspaceDocument[]> {
  const loaded: WorkspaceDocument[] = [];
  const resolvedPaths = new Set<string>();

  for (const document of documents) {
    const unresolvedPath = resolve(topicDescriptorPath, ...document.path.split('/'));
    const displayPath = join(topicDirectory, ...document.path.split('/'));
    let canonicalPath: string;
    try {
      canonicalPath = await realpath(unresolvedPath);
    } catch (error) {
      throw new WorkspaceLoadError(
        `Unable to resolve referenced Markdown file: ${displayPath}`,
        displayPath,
        error,
      );
    }
    assertWithinDirectory(topicDirectory, canonicalPath, 'Document', displayPath);

    let documentStats;
    try {
      documentStats = await stat(canonicalPath);
    } catch (error) {
      throw new WorkspaceLoadError(
        `Unable to inspect referenced Markdown file: ${displayPath}`,
        displayPath,
        error,
      );
    }
    if (!documentStats.isFile()) {
      throw new WorkspaceLoadError(
        `Referenced Markdown path must be a regular file: ${displayPath}`,
        displayPath,
      );
    }
    if (resolvedPaths.has(canonicalPath)) {
      throw new WorkspaceLoadError(`Duplicate resolved Document path: ${displayPath}`, displayPath);
    }
    resolvedPaths.add(canonicalPath);
    loaded.push({ filePath: canonicalPath, document });
  }

  return loaded.sort((left, right) =>
    left.document.path < right.document.path
      ? -1
      : left.document.path > right.document.path
        ? 1
        : 0,
  );
}
