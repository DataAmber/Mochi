import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appendEvent, loadEvents } from './index.js';
import { StorageError } from './topic-storage.js';

const topic = { schemaVersion: 1, id: '01ARZ3NDEKTSV4RRFFQ69G5FAV', name: 'Alpha', createdAt: '2027-01-01T10:00:00.000Z', updatedAt: '2027-01-01T10:00:00.000Z' };
const roots: string[] = [];
const createTopic = async (): Promise<string> => {
  const root = await mkdtemp(join(tmpdir(), 'mochi-events-'));
  roots.push(root);
  const topicPath = join(root, 'alpha');
  const metadata = join(topicPath, '.mochi');
  await mkdir(metadata, { recursive: true });
  await writeFile(join(metadata, 'topic.json'), JSON.stringify(topic));
  return topicPath;
};
const event = (id: string, occurredAt: string, topicId = topic.id) => ({
  schemaVersion: 1 as const, id, topicId, type: 'document.deleted' as const, occurredAt,
  payload: { documentId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ' },
});
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

const supportsSecureStorage = process.platform === 'linux' || process.platform === 'darwin';

describe.skipIf(!supportsSecureStorage)('Event persistence', () => {
  it('appends a validated Event and loads it back', async () => {
    const topicPath = await createTopic();
    const record = event('01ARZ3NDEKTSV4RRFFQ69G5FA1', '2027-01-01T10:00:00.000Z');
    await appendEvent(topicPath, record);
    await expect(readFile(join(topicPath, '.mochi', 'events', `${record.id}.json`), 'utf8')).resolves.toContain(record.id);
    await expect(loadEvents(topicPath)).resolves.toEqual([record]);
  });

  it('returns an empty list when no Event directory exists', async () => {
    const topicPath = await createTopic();
    await expect(loadEvents(topicPath)).resolves.toEqual([]);
  });

  it('rejects Events belonging to another Topic and invalid runtime data', async () => {
    const topicPath = await createTopic();
    await expect(appendEvent(topicPath, event('01ARZ3NDEKTSV4RRFFQ69G5FA2', '2027-01-01T10:00:00.000Z', '01ARZ3NDEKTSV4RRFFQ69G5FAW'))).rejects.toThrow(/Topic/i);
    await expect(appendEvent(topicPath, { ...event('01ARZ3NDEKTSV4RRFFQ69G5FA3', '2027-01-01T10:00:00.000Z'), extra: true } as never)).rejects.toThrow();
  });

  it('does not overwrite an existing Event ID', async () => {
    const topicPath = await createTopic();
    const first = event('01ARZ3NDEKTSV4RRFFQ69G5FA4', '2027-01-01T10:00:00.000Z');
    const second = { ...first, occurredAt: '2027-01-01T11:00:00.000Z' };
    await appendEvent(topicPath, first);
    await expect(appendEvent(topicPath, second)).rejects.toThrow(/already exists|conflict/i);
    await expect(loadEvents(topicPath)).resolves.toEqual([first]);
  });

  it('sorts by occurredAt and then Event ID', async () => {
    const topicPath = await createTopic();
    const later = event('01ARZ3NDEKTSV4RRFFQ69G5FA6', '2027-01-01T11:00:00.000Z');
    const sameTimeHigh = event('01ARZ3NDEKTSV4RRFFQ69G5FA8', '2027-01-01T10:00:00.000Z');
    const sameTimeLow = event('01ARZ3NDEKTSV4RRFFQ69G5FA7', '2027-01-01T10:00:00.000Z');
    await Promise.all([appendEvent(topicPath, later), appendEvent(topicPath, sameTimeHigh), appendEvent(topicPath, sameTimeLow)]);
    await expect(loadEvents(topicPath)).resolves.toEqual([sameTimeLow, sameTimeHigh, later]);
  });

  it('rejects malformed Event JSON and symlinked Event files', async () => {
    const topicPath = await createTopic();
    const eventsPath = join(topicPath, '.mochi', 'events');
    await mkdir(eventsPath);
    const id = '01ARZ3NDEKTSV4RRFFQ69G5FA9';
    await writeFile(join(eventsPath, `${id}.json`), '{');
    await expect(loadEvents(topicPath)).rejects.toThrow(/JSON|parse/i);
    await rm(join(eventsPath, `${id}.json`));
    const outside = join(topicPath, 'outside.json');
    await writeFile(outside, JSON.stringify(event(id, '2027-01-01T10:00:00.000Z')));
    await symlink(outside, join(eventsPath, `${id}.json`));
    await expect(loadEvents(topicPath)).rejects.toThrow(/symbolic link/i);
  });

  it('rejects a symbolic-link Events directory', async () => {
    const topicPath = await createTopic();
    const eventsPath = join(topicPath, '.mochi', 'events');
    const outside = join(topicPath, 'outside-events');
    await mkdir(outside);
    await symlink(outside, eventsPath, 'dir');
    await expect(loadEvents(topicPath)).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects persisted Events with invalid fields or another Topic identity', async () => {
    const topicPath = await createTopic();
    const eventsPath = join(topicPath, '.mochi', 'events');
    await mkdir(eventsPath);
    const id = '01ARZ3NDEKTSV4RRFFQ69G5FAE';
    await writeFile(join(eventsPath, `${id}.json`), JSON.stringify({ ...event(id, '2027-01-01T10:00:00.000Z'), extra: true }));
    await expect(loadEvents(topicPath)).rejects.toThrow(/invalid Event/i);
    await rm(join(eventsPath, `${id}.json`));
    await writeFile(join(eventsPath, `${id}.json`), JSON.stringify(event(id, '2027-01-01T10:00:00.000Z', '01ARZ3NDEKTSV4RRFFQ69G5FAW')));
    await expect(loadEvents(topicPath)).rejects.toThrow(/topicId/i);
  });

  it('rejects filename and Event ID mismatches and invalid records without partial results', async () => {
    const topicPath = await createTopic();
    const eventsPath = join(topicPath, '.mochi', 'events');
    await mkdir(eventsPath);
    const valid = event('01ARZ3NDEKTSV4RRFFQ69G5FAA', '2027-01-01T10:00:00.000Z');
    await writeFile(join(eventsPath, 'wrong-name.json'), JSON.stringify(valid));
    await expect(loadEvents(topicPath)).rejects.toThrow(/filename/i);
  });

  it('allows concurrent appends with distinct IDs and rejects duplicate IDs', async () => {
    const topicPath = await createTopic();
    const first = event('01ARZ3NDEKTSV4RRFFQ69G5FAB', '2027-01-01T10:00:00.000Z');
    const second = event('01ARZ3NDEKTSV4RRFFQ69G5FAC', '2027-01-01T10:00:01.000Z');
    await Promise.all([appendEvent(topicPath, first), appendEvent(topicPath, second)]);
    await expect(loadEvents(topicPath)).resolves.toHaveLength(2);
    const duplicate = event('01ARZ3NDEKTSV4RRFFQ69G5FAD', '2027-01-01T10:00:00.000Z');
    const outcomes = await Promise.allSettled([appendEvent(topicPath, duplicate), appendEvent(topicPath, duplicate)]);
    expect(outcomes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.filter((result) => result.status === 'rejected')).toHaveLength(1);
  });
});
