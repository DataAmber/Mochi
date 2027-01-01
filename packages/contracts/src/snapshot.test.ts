import { describe, expect, it } from 'vitest';
import { SnapshotSchema } from './snapshot.js';

const validSnapshot = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  topicId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
  documentId: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
  contentHash: 'a'.repeat(64),
  createdAt: '2027-01-01T10:00:00.000Z',
};

describe('SnapshotSchema', () => {
  it('accepts a valid snapshot descriptor', () => {
    expect(SnapshotSchema.parse(validSnapshot)).toEqual(validSnapshot);
  });

  it('accepts a lowercase SHA-256 hexadecimal digest', () => {
    expect(
      SnapshotSchema.safeParse({
        ...validSnapshot,
        contentHash: '0123456789abcdef'.repeat(4),
      }).success,
    ).toBe(true);
  });

  it.each<[string, string]>([
    ['uppercase hexadecimal', 'A'.repeat(64)],
    ['short digest', 'a'.repeat(63)],
    ['long digest', 'a'.repeat(65)],
    ['non-hexadecimal characters', 'g'.repeat(64)],
  ])('rejects a %s content hash', (_description, contentHash) => {
    expect(
      SnapshotSchema.safeParse({ ...validSnapshot, contentHash }).success,
    ).toBe(false);
  });

  it('rejects unsupported schema versions', () => {
    expect(
      SnapshotSchema.safeParse({ ...validSnapshot, schemaVersion: 2 }).success,
    ).toBe(false);
  });

  it('rejects invalid ULIDs', () => {
    expect(
      SnapshotSchema.safeParse({ ...validSnapshot, documentId: 'invalid' })
        .success,
    ).toBe(false);
  });

  it('rejects non-canonical timestamps', () => {
    expect(
      SnapshotSchema.safeParse({
        ...validSnapshot,
        createdAt: '2027-01-01T11:00:00+01:00',
      }).success,
    ).toBe(false);
  });

  it('rejects unknown fields and embedded content', () => {
    expect(
      SnapshotSchema.safeParse({ ...validSnapshot, content: '# duplicated' })
        .success,
    ).toBe(false);
    expect(
      SnapshotSchema.safeParse({ ...validSnapshot, extra: true }).success,
    ).toBe(false);
  });
});
