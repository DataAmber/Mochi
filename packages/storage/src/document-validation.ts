import { constants as fsConstants } from 'node:fs';
import type { FileHandle } from 'node:fs/promises';
import { lstat, open, realpath } from 'node:fs/promises';
import { join, relative, sep, isAbsolute } from 'node:path';
import type { Document } from '@mochi/contracts';
import { WorkspaceLoadError } from './workspace-errors.js';

export type WorkspaceDocument = {
  document: Document;
};

const descriptorRoot = '/proc/self/fd';

function descriptorPath(handle: FileHandle, childName?: string): string {
  const path = join(descriptorRoot, String(handle.fd));
  return childName === undefined ? path : join(path, childName);
}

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

/**
 * Opens a Topic-relative document through the already validated Topic directory
 * descriptor. Every intermediate component is opened as a real directory with
 * O_NOFOLLOW, and the final object is checked through its opened file handle.
 */
async function openDocumentFile(
  topicDirectory: string,
  topicDirectoryHandle: FileHandle,
  documentPath: string,
  displayPath: string,
): Promise<{ handle: FileHandle; canonicalPath: string }> {
  const segments = documentPath.split('/');
  const openedDirectories: FileHandle[] = [];
  let parentHandle = topicDirectoryHandle;
  let fileHandle: FileHandle | undefined;

  try {
    for (const segment of segments.slice(0, -1)) {
      const childPath = descriptorPath(parentHandle, segment);
      const childHandle = await open(
        childPath,
        fsConstants.O_RDONLY | fsConstants.O_DIRECTORY | fsConstants.O_NOFOLLOW,
      );
      openedDirectories.push(childHandle);
      const childStats = await childHandle.stat({ bigint: true });
      if (!childStats.isDirectory()) {
        throw new WorkspaceLoadError(
          `Document path component must be a directory: ${displayPath}`,
          displayPath,
        );
      }

      const canonicalDirectory = await realpath(descriptorPath(childHandle));
      assertWithinDirectory(
        topicDirectory,
        canonicalDirectory,
        'Document directory',
        displayPath,
      );
      parentHandle = childHandle;
    }

    const finalSegment = segments.at(-1);
    if (!finalSegment) {
      throw new WorkspaceLoadError('Document path must not be empty', displayPath);
    }

    const descriptorFilePath = descriptorPath(parentHandle, finalSegment);
    try {
      fileHandle = await open(
        descriptorFilePath,
        fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW | fsConstants.O_NONBLOCK,
      );
      const openedStats = await fileHandle.stat({ bigint: true });
      if (!openedStats.isFile()) {
        throw new WorkspaceLoadError(
          `Referenced Markdown path must be a regular file: ${displayPath}`,
          displayPath,
        );
      }

      const canonicalPath = await realpath(descriptorPath(fileHandle));
      assertWithinDirectory(topicDirectory, canonicalPath, 'Document', displayPath);

      const currentStats = await lstat(descriptorFilePath, { bigint: true });
      if (
        currentStats.isSymbolicLink() ||
        !currentStats.isFile() ||
        currentStats.dev !== openedStats.dev ||
        currentStats.ino !== openedStats.ino
      ) {
        throw new WorkspaceLoadError(
          `Referenced Markdown file changed during validation: ${displayPath}`,
          displayPath,
        );
      }

      return { handle: fileHandle, canonicalPath };
    } catch (error) {
      await fileHandle?.close().catch(() => undefined);
      throw error;
    }
  } catch (error) {
    if (error instanceof WorkspaceLoadError) throw error;
    throw new WorkspaceLoadError(
      `Unable to safely open referenced Markdown file: ${displayPath}`,
      displayPath,
      error,
    );
  } finally {
    await Promise.all(openedDirectories.map((handle) => handle.close()));
  }
}

export async function readDocumentFile(
  topicDirectory: string,
  topicDirectoryHandle: FileHandle,
  documentPath: string,
  displayPath: string,
): Promise<string> {
  const opened = await openDocumentFile(
    topicDirectory,
    topicDirectoryHandle,
    documentPath,
    displayPath,
  );
  try {
    return await opened.handle.readFile({ encoding: 'utf8' });
  } finally {
    await opened.handle.close();
  }
}

export async function validateDocumentFiles(
  topicDirectory: string,
  topicDirectoryHandle: FileHandle,
  documents: Document[],
): Promise<WorkspaceDocument[]> {
  const loaded: WorkspaceDocument[] = [];
  const resolvedPaths = new Set<string>();

  for (const document of documents) {
    const displayPath = join(topicDirectory, ...document.path.split('/'));
    const opened = await openDocumentFile(
      topicDirectory,
      topicDirectoryHandle,
      document.path,
      displayPath,
    );
    try {
      if (resolvedPaths.has(opened.canonicalPath)) {
        throw new WorkspaceLoadError(`Duplicate resolved Document path: ${displayPath}`, displayPath);
      }
      resolvedPaths.add(opened.canonicalPath);
      loaded.push({ document });
    } finally {
      await opened.handle.close();
    }
  }

  return loaded.sort((left, right) =>
    left.document.path < right.document.path
      ? -1
      : left.document.path > right.document.path
        ? 1
        : 0,
  );
}
