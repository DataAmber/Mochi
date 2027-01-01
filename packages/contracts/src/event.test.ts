import { describe, expect, it } from 'vitest';
import { EventSchema } from './event.js';

const topic = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Research',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};

const document = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
  topicId: topic.id,
  path: 'notes/research.md',
  format: 'markdown',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};

const snapshot = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAY',
  topicId: topic.id,
  documentId: document.id,
  contentHash: 'b'.repeat(64),
  createdAt: '2027-01-01T10:00:00.000Z',
};

const event = (type: string, payload: unknown, topicId = topic.id) => ({
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
  topicId,
  type,
  occurredAt: '2027-01-01T10:00:00.000Z',
  payload,
});

describe('EventSchema', () => {
  it.each<[string, unknown]>([
    ['topic.created', { topic }],
    ['topic.updated', { topic }],
    ['document.created', { document }],
    ['document.updated', { document }],
    ['document.deleted', { documentId: document.id }],
    ['review.completed', { snapshots: [snapshot] }],
  ])('accepts a valid %s event', (type, payload) => {
    expect(EventSchema.safeParse(event(type, payload)).success).toBe(true);
  });

  it('accepts review completion with no document snapshots', () => {
    expect(
      EventSchema.safeParse(event('review.completed', { snapshots: [] }))
        .success,
    ).toBe(true);
  });

  it('accepts a workflow.started event', () => {
    const run = {
      schemaVersion: 1,
      id: '01ARZ3NDEKTSV4RRFFQ69G5FB0',
      topicId: topic.id,
      workflowId: '01ARZ3NDEKTSV4RRFFQ69G5FB1',
      workflowVersion: 1,
      startedAt: '2027-01-01T10:00:00.000Z',
    };
    expect(EventSchema.safeParse(event('workflow.started', { run })).success)
      .toBe(true);
  });

  it('accepts a workflow.evaluated event', () => {
    const evaluation = {
      schemaVersion: 1,
      id: '01ARZ3NDEKTSV4RRFFQ69G5FB2',
      workflowRunId: '01ARZ3NDEKTSV4RRFFQ69G5FB0',
      workflowId: '01ARZ3NDEKTSV4RRFFQ69G5FB1',
      workflowVersion: 1,
      topicId: topic.id,
      evaluatedAt: '2027-01-01T10:01:00.000Z',
      documentSnapshots: [],
      stepAssessments: [],
    };
    expect(
      EventSchema.safeParse(event('workflow.evaluated', { evaluation })).success,
    ).toBe(true);
  });

  it('rejects Workflow event records owned by another Topic', () => {
    const otherTopicId = '01ARZ3NDEKTSV4RRFFQ69G5FB3';
    const run = {
      schemaVersion: 1,
      id: '01ARZ3NDEKTSV4RRFFQ69G5FB0',
      topicId: otherTopicId,
      workflowId: '01ARZ3NDEKTSV4RRFFQ69G5FB1',
      workflowVersion: 1,
      startedAt: '2027-01-01T10:00:00.000Z',
    };
    expect(EventSchema.safeParse(event('workflow.started', { run })).success)
      .toBe(false);

    const evaluation = {
      schemaVersion: 1,
      id: '01ARZ3NDEKTSV4RRFFQ69G5FB2',
      workflowRunId: '01ARZ3NDEKTSV4RRFFQ69G5FB0',
      workflowId: '01ARZ3NDEKTSV4RRFFQ69G5FB1',
      workflowVersion: 1,
      topicId: otherTopicId,
      evaluatedAt: '2027-01-01T10:01:00.000Z',
      documentSnapshots: [],
      stepAssessments: [],
    };
    expect(
      EventSchema.safeParse(event('workflow.evaluated', { evaluation })).success,
    ).toBe(false);
  });

  it('rejects an unknown event type', () => {
    expect(
      EventSchema.safeParse(event('document.restored', {})).success,
    ).toBe(false);
  });

  it('rejects invalid envelope fields', () => {
    expect(
      EventSchema.safeParse({
        ...event('document.deleted', { documentId: document.id }),
        schemaVersion: 2,
      }).success,
    ).toBe(false);
    expect(
      EventSchema.safeParse({
        ...event('document.deleted', { documentId: document.id }),
        occurredAt: '2027-01-01T11:00:00+01:00',
      }).success,
    ).toBe(false);
  });

  it('rejects unknown envelope and payload fields', () => {
    expect(
      EventSchema.safeParse({
        ...event('document.deleted', { documentId: document.id }),
        unexpected: true,
      }).success,
    ).toBe(false);
    expect(
      EventSchema.safeParse(
        event('document.deleted', { documentId: document.id, extra: true }),
      ).success,
    ).toBe(false);
  });

  it('rejects invalid nested Topic and Document records', () => {
    expect(
      EventSchema.safeParse(event('topic.created', { topic: { ...topic, name: '' } }))
        .success,
    ).toBe(false);
    expect(
      EventSchema.safeParse(
        event('document.created', {
          document: { ...document, path: '../outside.md' },
        }),
      ).success,
    ).toBe(false);
  });

  it.each(['topic.created', 'topic.updated'])(
    'rejects a %s Topic record whose ID differs from the event Topic',
    (type) => {
      const otherTopic = { ...topic, id: '01ARZ3NDEKTSV4RRFFQ69G5FB0' };
      expect(EventSchema.safeParse(event(type, { topic: otherTopic })).success)
        .toBe(false);
    },
  );

  it.each(['document.created', 'document.updated'])(
    'rejects a %s Document record owned by another Topic',
    (type) => {
      const otherTopicId = '01ARZ3NDEKTSV4RRFFQ69G5FB0';
      expect(
        EventSchema.safeParse(
          event(type, {
            document: { ...document, topicId: otherTopicId },
          }),
        ).success,
      ).toBe(false);
    },
  );

  it('rejects review snapshots owned by another Topic', () => {
    const otherTopicId = '01ARZ3NDEKTSV4RRFFQ69G5FB0';
    expect(
      EventSchema.safeParse(
        event('review.completed', {
          snapshots: [{ ...snapshot, topicId: otherTopicId }],
        }),
      ).success,
    ).toBe(false);
  });

  it('rejects more than one snapshot for the same Document', () => {
    const secondSnapshot = {
      ...snapshot,
      id: '01ARZ3NDEKTSV4RRFFQ69G5FB1',
      contentHash: 'c'.repeat(64),
    };
    expect(
      EventSchema.safeParse(
        event('review.completed', { snapshots: [snapshot, secondSnapshot] }),
      ).success,
    ).toBe(false);
  });
});
