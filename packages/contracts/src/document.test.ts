import { describe, expect, it } from 'vitest';
import { DocumentSchema } from './document.js';

const validDocument = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  topicId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
  path: 'notes/research.md',
  format: 'markdown',
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-01T10:00:00.000Z',
};

describe('DocumentSchema', () => {
  it('accepts a valid version 1 Markdown document metadata record', () => {
    expect(DocumentSchema.parse(validDocument)).toEqual(validDocument);
  });

  it('accepts the .markdown extension', () => {
    const document = { ...validDocument, path: 'README.markdown' };
    expect(DocumentSchema.parse(document)).toEqual(document);
  });

  it.each([
    { ...validDocument, schemaVersion: 2 },
    { ...validDocument, id: 'invalid' },
    { ...validDocument, topicId: 'invalid' },
    { ...validDocument, format: 'text' },
    { ...validDocument, path: '' },
    { ...validDocument, path: '/notes/research.md' },
    { ...validDocument, path: 'C:/notes/research.md' },
    { ...validDocument, path: '../research.md' },
    { ...validDocument, path: 'notes/../research.md' },
    { ...validDocument, path: 'notes\\research.md' },
    { ...validDocument, path: '.mochi/events/event.md' },
    { ...validDocument, path: '.MOCHI/events/event.md' },
    { ...validDocument, path: 'notes//research.md' },
    { ...validDocument, path: './research.md' },
    { ...validDocument, path: 'notes/research.txt' },
    { ...validDocument, path: 'notes/research.md/' },
    { ...validDocument, createdAt: '2027-01-01T10:00:00+01:00' },
    { ...validDocument, createdAt: '2027-01-01T10:00:00.0001Z' },
    {
      ...validDocument,
      createdAt: '2027-01-02T10:00:00.000Z',
      updatedAt: '2027-01-01T10:00:00.000Z',
    },
    { ...validDocument, content: '# duplicated body' },
    { ...validDocument, unexpected: true },
  ])('rejects invalid Document records: %o', (value) => {
    expect(DocumentSchema.safeParse(value).success).toBe(false);
  });
});
