import type { Dirent } from 'node:fs';
import {
  DocumentSchema,
  TopicSchema,
  type Document,
  type Topic,
} from '@mochi/contracts';
import {
  lstat,
  readFile,
  readdir,
  realpath,
  stat,
} from 'node:fs/promises';
import {
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
  posix,
} from 'node:path';

export type WorkspaceDocument = {
  filePath: string;
  document: Document;
};

export type WorkspaceTopic = {
  directoryPath: string;
  topic: Topic;
  documents: WorkspaceDocument[];
};

export type WorkspaceUnavailableTopic = {
  topicId: string;
  directoryName: string;
  reason: 'missing-directory' | 'needs-relink';
};

export type Workspace = {
  rootPath: string;
  topics: WorkspaceTopic[];
  unavailableTopics: WorkspaceUnavailableTopic[];
};

export class WorkspaceLoadError extends Error {
  constructor(
    message: string,
    readonly path: string,
    cause?: unknown,
    readonly code?: string,
  ) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = 'WorkspaceLoadError';
  }
}

function createLoadError(
  message: string,
  path: string,
  cause?: unknown,
): WorkspaceLoadError {
  return new WorkspaceLoadError(`${message}: ${path}`, path, cause);
}

function isErrno(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === code
  );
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
    throw createLoadError(
      `${description} resolves outside the containing directory`,
      errorPath,
    );
  }
}

async function getOptionalStats(path: string) {
  try {
    return await lstat(path);
  } catch (error) {
    if (isErrno(error, 'ENOENT')) {
      return undefined;
    }
    throw createLoadError('Unable to inspect filesystem entry', path, error);
  }
}

async function readDirectory(
  path: string,
): Promise<Dirent[]> {
  try {
    return await readdir(path, { withFileTypes: true });
  } catch (error) {
    throw createLoadError('Unable to read directory', path, error);
  }
}

async function readJsonMetadata(
  filePath: string,
  containingDirectory: string,
  description: string,
): Promise<unknown> {
  let metadataStats;
  try {
    metadataStats = await lstat(filePath);
  } catch (error) {
    throw createLoadError(`Unable to read ${description}`, filePath, error);
  }

  if (metadataStats.isSymbolicLink()) {
    throw createLoadError(
      `Symbolic link is not allowed for ${description}`,
      filePath,
    );
  }
  if (!metadataStats.isFile()) {
    throw createLoadError(`${description} must be a regular file`, filePath);
  }

  let canonicalPath: string;
  try {
    canonicalPath = await realpath(filePath);
  } catch (error) {
    throw createLoadError(`Unable to resolve ${description}`, filePath, error);
  }
  assertWithinDirectory(
    containingDirectory,
    canonicalPath,
    description,
    filePath,
  );

  let source: string;
  try {
    source = await readFile(canonicalPath, 'utf8');
  } catch (error) {
    throw createLoadError(`Unable to read ${description}`, filePath, error);
  }

  try {
    return JSON.parse(source) as unknown;
  } catch (error) {
    throw createLoadError(`Malformed JSON in ${description}`, filePath, error);
  }
}

async function getCanonicalDirectory(
  path: string,
  containingDirectory: string,
  description: string,
): Promise<string> {
  let entryStats;
  try {
    entryStats = await lstat(path);
  } catch (error) {
    throw createLoadError(`Unable to inspect ${description}`, path, error);
  }

  if (entryStats.isSymbolicLink()) {
    throw createLoadError(
      `Symbolic link is not allowed for ${description}`,
      path,
    );
  }
  if (!entryStats.isDirectory()) {
    throw createLoadError(`${description} must be a directory`, path);
  }

  let canonicalPath: string;
  try {
    canonicalPath = await realpath(path);
  } catch (error) {
    throw createLoadError(`Unable to resolve ${description}`, path, error);
  }
  assertWithinDirectory(containingDirectory, canonicalPath, description, path);
  return canonicalPath;
}

async function loadDocuments(
  topicDirectory: string,
  metadataDirectory: string,
  topic: Topic,
): Promise<WorkspaceDocument[]> {
  const documentsDirectoryPath = join(metadataDirectory, 'documents');
  const documentsDirectoryStats = await getOptionalStats(documentsDirectoryPath);
  if (!documentsDirectoryStats) {
    return [];
  }

  const canonicalDocumentsDirectory = await getCanonicalDirectory(
    documentsDirectoryPath,
    metadataDirectory,
    'Document metadata directory',
  );
  const entries = (await readDirectory(canonicalDocumentsDirectory)).sort(
    (left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0),
  );
  const documents: WorkspaceDocument[] = [];
  const documentPaths = new Set<string>();
  const resolvedDocumentPaths = new Set<string>();

  for (const entry of entries) {
    if (!entry.name.endsWith('.json')) {
      continue;
    }

    const metadataPath = join(canonicalDocumentsDirectory, entry.name);
    const rawDocument = await readJsonMetadata(
      metadataPath,
      canonicalDocumentsDirectory,
      'Document metadata',
    );
    const parsedDocument = DocumentSchema.safeParse(rawDocument);
    if (!parsedDocument.success) {
      throw createLoadError(
        `Invalid Document metadata: ${parsedDocument.error.message}`,
        metadataPath,
        parsedDocument.error,
      );
    }

    const document = parsedDocument.data;
    if (entry.name !== `${document.id}.json`) {
      throw createLoadError(
        'Document metadata filename must match Document ID',
        metadataPath,
      );
    }
    if (document.topicId !== topic.id) {
      throw createLoadError(
        'Document does not belong to Topic',
        metadataPath,
      );
    }
    const normalizedDocumentPath = posix.normalize(document.path);
    if (documentPaths.has(normalizedDocumentPath)) {
      throw createLoadError('Duplicate Document path', metadataPath);
    }

    const unresolvedFilePath = resolve(
      topicDirectory,
      ...document.path.split('/'),
    );
    assertWithinDirectory(
      topicDirectory,
      unresolvedFilePath,
      'Document path',
      metadataPath,
    );

    let canonicalFilePath: string;
    try {
      canonicalFilePath = await realpath(unresolvedFilePath);
    } catch (error) {
      throw createLoadError(
        'Unable to resolve referenced Markdown file',
        unresolvedFilePath,
        error,
      );
    }
    if (!isWithinDirectory(topicDirectory, canonicalFilePath)) {
      throw createLoadError(
        'Document resolves outside the Topic directory',
        unresolvedFilePath,
      );
    }

    let documentStats;
    try {
      documentStats = await stat(canonicalFilePath);
    } catch (error) {
      throw createLoadError(
        'Unable to inspect referenced Markdown file',
        canonicalFilePath,
        error,
      );
    }
    if (!documentStats.isFile()) {
      throw createLoadError(
        'Referenced Markdown path must be a regular file',
        canonicalFilePath,
      );
    }
    if (resolvedDocumentPaths.has(canonicalFilePath)) {
      throw createLoadError('Duplicate Document path', metadataPath);
    }

    documentPaths.add(normalizedDocumentPath);
    resolvedDocumentPaths.add(canonicalFilePath);
    documents.push({ filePath: canonicalFilePath, document });
  }

  return documents.sort((left, right) =>
    left.document.path < right.document.path
      ? -1
      : left.document.path > right.document.path
        ? 1
        : 0,
  );
}

async function loadTopic(
  candidateDirectory: string,
  workspaceDirectory: string,
): Promise<WorkspaceTopic | undefined> {
  let topicDirectory: string;
  try {
    topicDirectory = await realpath(candidateDirectory);
  } catch (error) {
    throw createLoadError('Unable to resolve Topic directory', candidateDirectory, error);
  }
  assertWithinDirectory(
    workspaceDirectory,
    topicDirectory,
    'Topic directory',
    candidateDirectory,
  );

  const metadataDirectoryPath = join(topicDirectory, '.mochi');
  const metadataStats = await getOptionalStats(metadataDirectoryPath);
  if (!metadataStats) {
    return undefined;
  }
  const metadataDirectory = await getCanonicalDirectory(
    metadataDirectoryPath,
    topicDirectory,
    'Topic metadata directory',
  );

  const topicMetadataPath = join(metadataDirectory, 'topic.json');
  const rawTopic = await readJsonMetadata(
    topicMetadataPath,
    metadataDirectory,
    'Topic metadata',
  );
  const parsedTopic = TopicSchema.safeParse(rawTopic);
  if (!parsedTopic.success) {
    throw createLoadError(
      `Invalid Topic metadata: ${parsedTopic.error.message}`,
      topicMetadataPath,
      parsedTopic.error,
    );
  }

  const documents = await loadDocuments(
    topicDirectory,
    metadataDirectory,
    parsedTopic.data,
  );

  return {
    directoryPath: topicDirectory,
    topic: parsedTopic.data,
    documents,
  };
}

export async function loadWorkspace(
  workspacePath: string,
): Promise<Workspace> {
  let rootPath: string;
  try {
    rootPath = await realpath(workspacePath);
  } catch (error) {
    throw createLoadError('Unable to resolve Workspace directory', workspacePath, error);
  }

  let rootStats;
  try {
    rootStats = await stat(rootPath);
  } catch (error) {
    throw createLoadError('Unable to inspect Workspace directory', rootPath, error);
  }
  if (!rootStats.isDirectory()) {
    throw createLoadError('Workspace path is not a directory', workspacePath);
  }

  const entries = (await readDirectory(rootPath)).sort(
    (left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0),
  );
  const topics: WorkspaceTopic[] = [];
  const topicIds = new Set<string>();

  for (const entry of entries) {
    // Dirent.isDirectory() is false for symlink entries; never follow them.
    if (!entry.isDirectory()) {
      continue;
    }

    const loadedTopic = await loadTopic(join(rootPath, entry.name), rootPath);
    if (!loadedTopic) {
      continue;
    }
    if (topicIds.has(loadedTopic.topic.id)) {
      throw createLoadError(
        'Duplicate Topic ID',
        loadedTopic.directoryPath,
      );
    }
    topicIds.add(loadedTopic.topic.id);
    topics.push(loadedTopic);
  }

  return { rootPath, topics, unavailableTopics: [] };
}
