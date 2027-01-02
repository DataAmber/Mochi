import { describe, expect, it } from 'vitest';
import { WorkspaceRegistrySchema } from './workspace.js';

const topicIdA = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const topicIdB = '01ARZ3NDEKTSV4RRFFQ69G5FAW';

const validRegistration = {
  topicId: topicIdA,
  directoryName: 'research',
  filesystemIdentity: { dev: '1', ino: '42' },
};

describe('WorkspaceRegistrySchema', () => {
  it('accepts an empty version 1 Workspace registry', () => {
    const registry = { schemaVersion: 1, topics: [] };
    expect(WorkspaceRegistrySchema.parse(registry)).toEqual(registry);
  });

  it('accepts a Topic registration with filesystem identity', () => {
    const registry = { schemaVersion: 1, topics: [validRegistration] };
    expect(WorkspaceRegistrySchema.parse(registry)).toEqual(registry);
  });

  it('accepts a Topic registration when filesystem identity is unavailable', () => {
    const registration = { ...validRegistration, filesystemIdentity: null };
    expect(
      WorkspaceRegistrySchema.parse({ schemaVersion: 1, topics: [registration] }),
    ).toEqual({ schemaVersion: 1, topics: [registration] });
  });

  it.each([
    { schemaVersion: 2, topics: [] },
    { schemaVersion: 1, topics: [], unexpected: true },
    { schemaVersion: 1, topics: [{ ...validRegistration, unexpected: true }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, topicId: 'invalid' }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, topicId: '81ARZ3NDEKTSV4RRFFQ69G5FAV' }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, filesystemIdentity: { dev: '-1', ino: '42' } }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, filesystemIdentity: { dev: '1', ino: '-1' } }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, filesystemIdentity: { dev: '1.5', ino: '42' } }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, filesystemIdentity: { dev: '1', ino: 42 } }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, filesystemIdentity: { dev: '1', ino: '42', extra: true } }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, filesystemIdentity: { dev: '01', ino: '42' } }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, directoryName: '' }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, directoryName: '.' }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, directoryName: '..' }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, directoryName: '.mochi' }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, directoryName: '/absolute' }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, directoryName: 'C:\\absolute' }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, directoryName: 'C:relative' }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, directoryName: 'nested/topic' }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, directoryName: 'nested\\topic' }] },
    { schemaVersion: 1, topics: [{ ...validRegistration, directoryName: 'bad\u0000name' }] },
  ])('rejects invalid Workspace registry data: %o', (registry) => {
    expect(WorkspaceRegistrySchema.safeParse(registry).success).toBe(false);
  });

  it('rejects duplicate Topic IDs', () => {
    const registry = {
      schemaVersion: 1,
      topics: [
        validRegistration,
        { ...validRegistration, directoryName: 'another-directory' },
      ],
    };
    expect(WorkspaceRegistrySchema.safeParse(registry).success).toBe(false);
  });

  it('rejects duplicate directory names', () => {
    const registry = {
      schemaVersion: 1,
      topics: [
        validRegistration,
        { ...validRegistration, topicId: topicIdB },
      ],
    };
    expect(WorkspaceRegistrySchema.safeParse(registry).success).toBe(false);
  });
});
