import { EventSchema, type Event } from '@mochi/contracts';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  atomicCreateFile,
  ensureStorageDirectory,
  getTopicStorageContext,
  readStorageFile,
  StorageError,
} from './topic-storage.js';

export async function appendEvent(topicDirectoryPath: string, event: Event): Promise<void> {
  const context = await getTopicStorageContext(topicDirectoryPath);
  const parsedEvent = EventSchema.safeParse(event);
  if (!parsedEvent.success) {
    throw new StorageError(`Invalid Event: ${parsedEvent.error.message}`, join(context.metadataDirectoryPath, 'events'));
  }
  if (parsedEvent.data.topicId !== context.topic.id) {
    throw new StorageError('Event topicId does not match Topic metadata', join(context.metadataDirectoryPath, 'topic.json'));
  }
  const eventsDirectory = await ensureStorageDirectory(context, 'events', true);
  if (!eventsDirectory) {
    throw new StorageError('Unable to create Events directory', join(context.metadataDirectoryPath, 'events'));
  }
  const fileName = `${parsedEvent.data.id}.json`;
  const content = Buffer.from(`${JSON.stringify(parsedEvent.data, null, 2)}\n`, 'utf8');
  try {
    await atomicCreateFile(eventsDirectory, fileName, content);
  } catch (error) {
    if (error instanceof StorageError && error.code === 'EEXIST') {
      throw new StorageError('Event ID already exists; append is append-only', join(eventsDirectory, fileName), error, 'EEXIST');
    }
    throw error;
  }
}

export async function loadEvents(topicDirectoryPath: string): Promise<Event[]> {
  const context = await getTopicStorageContext(topicDirectoryPath);
  const eventsDirectory = await ensureStorageDirectory(context, 'events', false);
  if (!eventsDirectory) return [];
  let entries: string[];
  try {
    entries = await readdir(eventsDirectory);
  } catch (error) {
    throw new StorageError('Unable to read Events directory', eventsDirectory, error);
  }
  const events: Event[] = [];
  for (const entry of entries.sort()) {
    if (!entry.endsWith('.json')) continue;
    const filePath = join(eventsDirectory, entry);
    const bytes = await readStorageFile(eventsDirectory, entry);
    let rawEvent: unknown;
    try {
      rawEvent = JSON.parse(bytes.toString('utf8')) as unknown;
    } catch (error) {
      throw new StorageError('Malformed Event JSON', filePath, error);
    }
    const parsedEvent = EventSchema.safeParse(rawEvent);
    if (!parsedEvent.success) {
      throw new StorageError(`Invalid Event: ${parsedEvent.error.message}`, filePath, parsedEvent.error);
    }
    if (entry !== `${parsedEvent.data.id}.json`) {
      throw new StorageError('Event filename must match Event ID', filePath);
    }
    if (parsedEvent.data.topicId !== context.topic.id) {
      throw new StorageError('Event topicId does not match Topic metadata', filePath);
    }
    events.push(parsedEvent.data);
  }
  return events.sort((left, right) => {
    if (left.occurredAt !== right.occurredAt) {
      return left.occurredAt < right.occurredAt ? -1 : 1;
    }
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  });
}
