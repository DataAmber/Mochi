import { createHash } from 'node:crypto';
import { cp, lstat, readFile, rm, mkdtemp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import {
  loadWorkspace,
  openWorkspaceStorage,
  relinkTopicDirectory,
} from './index.js';

const demoWorkspacePath = fileURLToPath(new URL('../../../demo/workspace/', import.meta.url));

const markdownFixtures = [
  { path: 'customer-research/interview-guide.md', gitBlobSha: '99bef997738d6826c8ff5b077bd4d08e32481319' },
  { path: 'customer-research/research-plan.md', gitBlobSha: '1fedbbafb791a6ae32c8c96c001c6e34b85175c1' },
  { path: 'release-process/release-checklist.md', gitBlobSha: 'b23dac27baeea9a9e1380d51bf40c7c766c530e0' },
  { path: 'website-refresh/design-decisions.md', gitBlobSha: 'c6bf60829ec937651474c7a9a7b67ae58471880a' },
  { path: 'website-refresh/overview.md', gitBlobSha: '3b0e9e92c963372b35cc57498e66b742f8defc3c' },
];

const demoTopics = [
  { topicId: '01ARZ3NDEKTSV4RRFFQ69G5FC0', directoryName: 'website-refresh' },
  { topicId: '01ARZ3NDEKTSV4RRFFQ69G5FC1', directoryName: 'customer-research' },
  { topicId: '01ARZ3NDEKTSV4RRFFQ69G5FC2', directoryName: 'release-process' },
];

function gitBlobSha(bytes: Buffer): string {
  return createHash('sha1')
    .update(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes]))
    .digest('hex');
}

describe('Workspace demo fixture', () => {
  it('preserves Markdown Git blobs across platform checkout line endings', async () => {
    for (const fixture of markdownFixtures) {
      const bytes = await readFile(join(demoWorkspacePath, fixture.path));
      const normalizedBytes = Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
      const windowsCheckoutBytes = Buffer.from(
        normalizedBytes.toString('utf8').replace(/\n/g, '\r\n'),
        'utf8',
      );
      expect(
        bytes.equals(normalizedBytes) || bytes.equals(windowsCheckoutBytes),
        fixture.path,
      ).toBe(true);
      expect(gitBlobSha(normalizedBytes), fixture.path).toBe(fixture.gitBlobSha);
    }
  });

  it('keeps all Mochi metadata out of Topic directories', async () => {
    for (const topic of demoTopics) {
      await expect(lstat(join(demoWorkspacePath, topic.directoryName, '.mochi')))
        .rejects.toMatchObject({ code: 'ENOENT' });
    }
  });

  it.skipIf(process.platform !== 'linux')('loads the central fixture through loadWorkspace after explicit relinking', async () => {
    const temporaryRoot = await mkdtemp(join(tmpdir(), 'mochi-demo-fixture-'));
    const workspacePath = join(temporaryRoot, 'workspace');
    try {
      await cp(demoWorkspacePath, workspacePath, { recursive: true });
      const initial = await loadWorkspace(workspacePath);
      expect(initial.topics).toHaveLength(0);
      expect(initial.unavailableTopics).toHaveLength(demoTopics.length);

      const context = await openWorkspaceStorage(workspacePath);
      try {
        for (const topic of demoTopics) {
          await relinkTopicDirectory(context, topic.topicId, topic.directoryName);
        }
      } finally {
        await context.close();
      }

      const workspace = await loadWorkspace(workspacePath);
      expect(workspace.unavailableTopics).toEqual([]);
      expect(workspace.topics.map(({ topic }) => topic.id).sort()).toEqual(
        demoTopics.map(({ topicId }) => topicId).sort(),
      );
      const documentIdentities = workspace.topics
        .flatMap(({ topic, documents }) =>
          documents.map(({ document }) => ({ topicId: topic.id, documentId: document.id })),
        )
        .sort((left, right) => left.documentId.localeCompare(right.documentId));
      expect(documentIdentities).toEqual([
        { topicId: '01ARZ3NDEKTSV4RRFFQ69G5FC0', documentId: '01ARZ3NDEKTSV4RRFFQ69G5FC3' },
        { topicId: '01ARZ3NDEKTSV4RRFFQ69G5FC0', documentId: '01ARZ3NDEKTSV4RRFFQ69G5FC4' },
        { topicId: '01ARZ3NDEKTSV4RRFFQ69G5FC1', documentId: '01ARZ3NDEKTSV4RRFFQ69G5FC5' },
        { topicId: '01ARZ3NDEKTSV4RRFFQ69G5FC1', documentId: '01ARZ3NDEKTSV4RRFFQ69G5FC6' },
        { topicId: '01ARZ3NDEKTSV4RRFFQ69G5FC2', documentId: '01ARZ3NDEKTSV4RRFFQ69G5FC7' },
      ]);
    } finally {
      await rm(temporaryRoot, { recursive: true, force: true });
    }
  });
});
