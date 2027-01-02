import { afterEach, describe, expect, it } from 'vitest';
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Topic } from '@mochi/contracts';
import {
  appendEvent,
  initializeWorkspaceStorage,
  loadEvents,
  registerTopic,
  StorageError,
} from './index.js';

const topic: Topic = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Alpha',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};
const event = (id: string, occurredAt: string, topicId = topic.id) => ({
  schemaVersion: 1 as const,
  id,
  topicId,
  type: 'document.deleted' as const,
  occurredAt,
  payload: { documentId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ' },
});
const roots: string[] = [];
const contexts: Array<{ close(): Promise<void> }> = [];
const createWorkspace = async () => {
  const root = await mkdtemp(join(tmpdir(), 'mochi-events-central-'));
  roots.push(root);
  const context = await initializeWorkspaceStorage(root);
  contexts.push(context);
  await mkdir(join(root, 'alpha'));
  await registerTopic(context, topic, 'alpha');
  return { root, context };
};
const eventsPath = (root: string) => join(root, '.mochi', 'topics', topic.id, 'events');

afterEach(async () => {
  await Promise.all(contexts.splice(0).map((context) => context.close()));
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const supportsSecureStorage = process.platform === 'linux';

describe.skipIf(!supportsSecureStorage)('Workspace-owned Event persistence', () => {
  it('appends a validated Event and loads it from central storage', async () => {
    const { root, context } = await createWorkspace();
    const record = event('01ARZ3NDEKTSV4RRFFQ69G5FA1', '2027-01-01T10:00:00.000Z');
    await appendEvent(context, topic.id, record);

    await expect(readFile(join(eventsPath(root), `${record.id}.json`), 'utf8')).resolves.toContain(record.id);
    await expect(loadEvents(context, topic.id)).resolves.toEqual([record]);
  });

  it('returns an empty list when no Events directory exists', async () => {
    const { context } = await createWorkspace();
    await expect(loadEvents(context, topic.id)).resolves.toEqual([]);
  });

  it('rejects unknown and malformed Topic IDs', async () => {
    const { context } = await createWorkspace();
    await expect(loadEvents(context, '01ARZ3NDEKTSV4RRFFQ69G5FB0')).rejects.toBeInstanceOf(StorageError);
    await expect(loadEvents(context, '../topic')).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects Events belonging to another Topic and invalid Event data', async () => {
    const { context } = await createWorkspace();
    await expect(
      appendEvent(context, topic.id, event('01ARZ3NDEKTSV4RRFFQ69G5FA2', '2027-01-01T10:00:00.000Z', '01ARZ3NDEKTSV4RRFFQ69G5FAW')),
    ).rejects.toThrow(/topicId/i);
    await expect(
      appendEvent(context, topic.id, { ...event('01ARZ3NDEKTSV4RRFFQ69G5FA3', '2027-01-01T10:00:00.000Z'), extra: true } as never),
    ).rejects.toThrow(/invalid Event/i);
  });

  it('does not overwrite an existing Event ID', async () => {
    const { context } = await createWorkspace();
    const first = event('01ARZ3NDEKTSV4RRFFQ69G5FA4', '2027-01-01T10:00:00.000Z');
    const second = { ...first, occurredAt: '2027-01-01T11:00:00.000Z' };
    await appendEvent(context, topic.id, first);
    await expect(appendEvent(context, topic.id, second)).rejects.toThrow(/already exists|append-only/i);
    await expect(loadEvents(context, topic.id)).resolves.toEqual([first]);
  });

  it('orders Events by occurredAt and then Event ID', async () => {
    const { context } = await createWorkspace();
    const later = event('01ARZ3NDEKTSV4RRFFQ69G5FA6', '2027-01-01T11:00:00.000Z');
    const sameTimeHigh = event('01ARZ3NDEKTSV4RRFFQ69G5FA8', '2027-01-01T10:00:00.000Z');
    const sameTimeLow = event('01ARZ3NDEKTSV4RRFFQ69G5FA7', '2027-01-01T10:00:00.000Z');
    await Promise.all([
      appendEvent(context, topic.id, later),
      appendEvent(context, topic.id, sameTimeHigh),
      appendEvent(context, topic.id, sameTimeLow),
    ]);
    await expect(loadEvents(context, topic.id)).resolves.toEqual([
      sameTimeLow,
      sameTimeHigh,
      later,
    ]);
  });

  it('rejects malformed, invalid, symlinked, and non-regular Event entries', async () => {
    const { root, context } = await createWorkspace();
    await mkdir(eventsPath(root));
    const malformedId = '01ARZ3NDEKTSV4RRFFQ69G5FA9';
    await writeFile(join(eventsPath(root), `${malformedId}.json`), '{');
    await expect(loadEvents(context, topic.id)).rejects.toThrow(/malformed Event JSON/i);
    await rm(join(eventsPath(root), `${malformedId}.json`));

    await writeFile(join(eventsPath(root), `${malformedId}.json`), JSON.stringify({ ...event(malformedId, '2027-01-01T10:00:00.000Z'), extra: true }));
    await expect(loadEvents(context, topic.id)).rejects.toThrow(/invalid Event/i);
    await rm(join(eventsPath(root), `${malformedId}.json`));

    const outside = join(root, 'outside.json');
    await writeFile(outside, JSON.stringify(event(malformedId, '2027-01-01T10:00:00.000Z')));
    await symlink(outside, join(eventsPath(root), `${malformedId}.json`));
    await expect(loadEvents(context, topic.id)).rejects.toThrow(/symbolic link/i);
    await rm(join(eventsPath(root), `${malformedId}.json`));

    await mkdir(join(eventsPath(root), `${malformedId}.json`));
    await expect(loadEvents(context, topic.id)).rejects.toThrow(/regular file/i);
  });

  it('rejects filename and Event ID mismatches without returning partial results', async () => {
    const { root, context } = await createWorkspace();
    await mkdir(eventsPath(root));
    const valid = event('01ARZ3NDEKTSV4RRFFQ69G5FAA', '2027-01-01T10:00:00.000Z');
    await writeFile(join(eventsPath(root), `${valid.id}.json`), JSON.stringify(valid));
    const invalid = event('01ARZ3NDEKTSV4RRFFQ69G5FAB', '2027-01-01T10:00:00.000Z');
    await writeFile(join(eventsPath(root), 'wrong-name.json'), JSON.stringify(invalid));

    await expect(loadEvents(context, topic.id)).rejects.toThrow(/filename/i);
  });

  it('allows concurrent distinct appends and rejects duplicate IDs', async () => {
    const { context } = await createWorkspace();
    const first = event('01ARZ3NDEKTSV4RRFFQ69G5FAC', '2027-01-01T10:00:00.000Z');
    const second = event('01ARZ3NDEKTSV4RRFFQ69G5FAD', '2027-01-01T10:00:01.000Z');
    await Promise.all([
      appendEvent(context, topic.id, first),
      appendEvent(context, topic.id, second),
    ]);
    await expect(loadEvents(context, topic.id)).resolves.toHaveLength(2);

    const duplicate = event('01ARZ3NDEKTSV4RRFFQ69G5FAE', '2027-01-01T10:00:00.000Z');
    const results = await Promise.allSettled([
      appendEvent(context, topic.id, duplicate),
      appendEvent(context, topic.id, duplicate),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
  });

  it('keeps Event persistence available after the user-owned Topic directory is removed', async () => {
    const { root, context } = await createWorkspace();
    const record = event('01ARZ3NDEKTSV4RRFFQ69G5FAF', '2027-01-01T10:00:00.000Z');
    await appendEvent(context, topic.id, record);
    await rm(join(root, 'alpha'), { recursive: true });

    await expect(loadEvents(context, topic.id)).resolves.toEqual([record]);
  });
});
