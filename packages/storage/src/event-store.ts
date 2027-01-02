import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { EventSchema, type Event } from '@mochi/contracts';
import {
  atomicCreateFile,
  ensureStorageDirectory,
  getTopicStorageContext,
  readStorageFile,
} from './topic-storage.js';
import { StorageError, type WorkspaceStorageContext } from './workspace-storage.js';

export async function appendEvent(
  context: WorkspaceStorageContext,
  topicId: string,
  event: Event,
): Promise<void> {
  const topicContext = await getTopicStorageContext(context, topicId);
  try {
    const parsedEvent = EventSchema.safeParse(event);
    if (!parsedEvent.success) {
      throw new StorageError(
        `Invalid Event: ${parsedEvent.error.message}`,
        join(topicContext.topicStoragePath, 'events'),
        parsedEvent.error,
        'ERR_INVALID_EVENT',
      );
    }
    if (parsedEvent.data.topicId !== topicId) {
      throw new StorageError(
        'Event topicId does not match the requested Topic ID',
        join(topicContext.topicStoragePath, 'topic.json'),
        undefined,
        'ERR_EVENT_TOPIC_MISMATCH',
      );
    }

    const eventsDirectory = await ensureStorageDirectory(topicContext, 'events', true);
    if (!eventsDirectory) {
      throw new StorageError('Unable to create Events directory', join(topicContext.topicStoragePath, 'events'));
    }
    try {
      const fileName = `${parsedEvent.data.id}.json`;
      const content = Buffer.from(`${JSON.stringify(parsedEvent.data, null, 2)}\n`, 'utf8');
      try {
        await atomicCreateFile(eventsDirectory, fileName, content);
      } catch (error) {
        if (error instanceof StorageError && error.code === 'EEXIST') {
          throw new StorageError(
            'Event ID already exists; Event records are append-only',
            join(eventsDirectory.path, fileName),
            error,
            'ERR_DUPLICATE_EVENT',
          );
        }
        throw error;
      }
    } finally {
      await eventsDirectory.close();
    }
  } finally {
    await topicContext.close();
  }
}

export async function loadEvents(
  context: WorkspaceStorageContext,
  topicId: string,
): Promise<Event[]> {
  const topicContext = await getTopicStorageContext(context, topicId);
  try {
    const eventsDirectory = await ensureStorageDirectory(topicContext, 'events', false);
    if (!eventsDirectory) return [];

    try {
      let entries: string[];
      try {
        entries = await readdir(eventsDirectory.descriptorPath);
      } catch (error) {
        throw new StorageError('Unable to enumerate Events directory', eventsDirectory.path, error);
      }

      const events: Event[] = [];
      for (const entry of entries.sort()) {
        if (!entry.endsWith('.json')) continue;
        const filePath = join(eventsDirectory.path, entry);
        const bytes = await readStorageFile(eventsDirectory, entry);
        let rawEvent: unknown;
        try {
          rawEvent = JSON.parse(bytes.toString('utf8')) as unknown;
        } catch (error) {
          throw new StorageError('Malformed Event JSON', filePath, error, 'ERR_INVALID_EVENT');
        }

        const parsedEvent = EventSchema.safeParse(rawEvent);
        if (!parsedEvent.success) {
          throw new StorageError(
            `Invalid Event: ${parsedEvent.error.message}`,
            filePath,
            parsedEvent.error,
            'ERR_INVALID_EVENT',
          );
        }
        if (entry !== `${parsedEvent.data.id}.json`) {
          throw new StorageError('Event filename must match Event ID', filePath, undefined, 'ERR_EVENT_FILENAME_MISMATCH');
        }
        if (parsedEvent.data.topicId !== topicId) {
          throw new StorageError('Event topicId does not match registered Topic ID', filePath, undefined, 'ERR_EVENT_TOPIC_MISMATCH');
        }
        events.push(parsedEvent.data);
      }

      return events.sort((left, right) => {
        if (left.occurredAt !== right.occurredAt) {
          return left.occurredAt < right.occurredAt ? -1 : 1;
        }
        return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
      });
    } finally {
      await eventsDirectory.close();
    }
  } finally {
    await topicContext.close();
  }
}
