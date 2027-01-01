import { describe, expect, it } from 'vitest';
import { TopicSchema } from './topic.js';

const validTopic = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Research',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};

describe('TopicSchema', () => {
  it('accepts a valid version 1 Topic record', () => {
    expect(TopicSchema.parse(validTopic)).toEqual(validTopic);
  });

  it.each([
    { ...validTopic, schemaVersion: 2 },
    { ...validTopic, id: 'not-a-ulid' },
    { ...validTopic, id: '81ARZ3NDEKTSV4RRFFQ69G5FAV' },
    { ...validTopic, name: '' },
    { ...validTopic, name: '   ' },
    { ...validTopic, createdAt: '2027-01-01T10:00:00+01:00' },
    { ...validTopic, createdAt: 'not-a-date' },
    { ...validTopic, createdAt: '2027-01-01T10:00:00.0001Z' },
    {
      ...validTopic,
      createdAt: '2027-01-02T10:00:00.000Z',
      updatedAt: '2027-01-01T10:00:00.000Z',
    },
    { ...validTopic, unexpected: true },
  ])('rejects invalid Topic records: %o', (value) => {
    expect(TopicSchema.safeParse(value).success).toBe(false);
  });
});
