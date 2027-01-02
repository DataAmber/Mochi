import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import {
  mkdir,
  mkdtemp,
  rename,
  rm,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Topic } from '@mochi/contracts';
import {
  initializeWorkspaceStorage,
  registerTopic,
  watchWorkspace,
} from './index.js';

const watcherHarness = vi.hoisted(() => ({
  instances: [] as Array<{
    notify: () => void;
    emitError: (error: Error) => void;
    close: ReturnType<typeof vi.fn>;
  }>,
}));

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs')>();
  return {
    ...actual,
    watch: (_path: string, _options: unknown, listener: (event: string, filename: string | null) => void) => {
      const emitter = new EventEmitter() as EventEmitter & { close: () => void };
      const close = vi.fn();
      emitter.close = close;
      watcherHarness.instances.push({
        notify: () => listener('rename', 'ignored-by-design'),
        emitError: (error) => emitter.emit('error', error),
        close,
      });
      return emitter;
    },
  };
});

const topic: Topic = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Alpha',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};

const roots: string[] = [];
const contexts: Array<{ close(): Promise<void> }> = [];
const createWorkspace = async (): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'mochi-watcher-'));
  roots.push(root);
  return root;
};
const createStorage = async (root: string) => {
  const context = await initializeWorkspaceStorage(root);
  contexts.push(context);
  await mkdir(join(root, 'alpha'));
  await registerTopic(context, topic, 'alpha');
  return context;
};
const wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const waitFor = async (predicate: () => boolean, timeout = 1_500): Promise<void> => {
  const deadline = Date.now() + timeout;
  while (!predicate()) {
    if (Date.now() >= deadline) {
      throw new Error('Timed out waiting for Workspace watcher activity');
    }
    await wait(10);
  }
};

afterEach(async () => {
  watcherHarness.instances.splice(0);
  await Promise.all(contexts.splice(0).map((context) => context.close()));
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe.skipIf(process.platform !== 'linux')('watchWorkspace', () => {
  it('reconciles the current filesystem state after a direct-child rename notification', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    const results: Array<{ updatedTopics: Array<{ topicId: string; previousDirectoryName: string; directoryName: string }> }> = [];
    const watcher = watchWorkspace(context, (result) => results.push(result));

    await rename(join(root, 'alpha'), join(root, 'renamed'));
    watcherHarness.instances[0]?.notify();
    await waitFor(() => results.length === 1);
    watcher.close();

    expect(results[0]?.updatedTopics).toEqual([
      { topicId: topic.id, previousDirectoryName: 'alpha', directoryName: 'renamed' },
    ]);
  });

  it('coalesces repeated filesystem notifications into one reconciliation', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    const results: unknown[] = [];
    const watcher = watchWorkspace(context, (result) => results.push(result));

    for (let index = 0; index < 5; index += 1) {
      await mkdir(join(root, `ordinary-${index}`));
      watcherHarness.instances[0]?.notify();
    }
    await waitFor(() => results.length === 1);
    await wait(80);
    watcher.close();

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ updatedTopics: [], unavailableTopics: [] });
  });

  it('stops notifications after close', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    const results: unknown[] = [];
    const watcher = watchWorkspace(context, (result) => results.push(result));
    watcher.close();

    watcherHarness.instances[0]?.notify();
    await wait(100);

    expect(results).toEqual([]);
    expect(watcherHarness.instances[0]?.close).toHaveBeenCalledOnce();
  });

  it('re-arms the native watcher after an error', async () => {
    const root = await createWorkspace();
    const context = await createStorage(root);
    const watcher = watchWorkspace(context, () => undefined);
    const first = watcherHarness.instances[0];

    first?.emitError(new Error('simulated watcher error'));
    await waitFor(() => watcherHarness.instances.length === 2);
    watcher.close();

    expect(watcherHarness.instances).toHaveLength(2);
    expect(first?.close).toHaveBeenCalledOnce();
    expect(watcherHarness.instances[1]?.close).toHaveBeenCalledOnce();
  });
});
