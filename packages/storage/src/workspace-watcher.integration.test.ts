import { afterEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Topic } from '@mochi/contracts';
import {
  initializeWorkspaceStorage,
  registerTopic,
  watchWorkspace,
} from './index.js';

const topic: Topic = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Alpha',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};

const roots: string[] = [];
const contexts: Array<{ close(): Promise<void> }> = [];

afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe.skipIf(process.platform !== 'linux')('native Workspace watcher integration', () => {
  it('observes a real direct-child rename and reconciles it', async () => {
    const root = await mkdtemp(join(tmpdir(), 'mochi-watcher-native-'));
    roots.push(root);
    const context = await initializeWorkspaceStorage(root);
    contexts.push(context);
    await mkdir(join(root, 'alpha'));
    await registerTopic(context, topic, 'alpha');

    const result = await new Promise<{
      updatedTopics: Array<{ topicId: string; previousDirectoryName: string; directoryName: string }>;
    }>((resolve, reject) => {
      const timeout = setTimeout(() => {
        watcher.close();
        reject(new Error('Timed out waiting for native Workspace rename notification'));
      }, 3000);
      const watcher = watchWorkspace(context, (value) => {
        if (value.updatedTopics.length > 0) {
          clearTimeout(timeout);
          watcher.close();
          resolve(value);
        }
        if (value.error) {
          clearTimeout(timeout);
          watcher.close();
          reject(new Error(value.error.message));
        }
      });
      void rename(join(root, 'alpha'), join(root, 'renamed')).catch((error) => {
        clearTimeout(timeout);
        watcher.close();
        reject(error);
      });
    });

    expect(result.updatedTopics).toEqual([
      { topicId: topic.id, previousDirectoryName: 'alpha', directoryName: 'renamed' },
    ]);
  });
});
