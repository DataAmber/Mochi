import { describe, expect, it } from 'vitest';
import {
  FieldAuthoritySchema,
  FieldConflictSchema,
  ProjectSchema,
  SourceRecordIdentitySchema,
  SourceReferenceSchema,
  WorkSchema,
} from './index.js';

const identityA = {
  providerKey: 'github',
  recordKind: 'issue',
  externalRecordId: 'DataAmber/Mochi#29',
  canonicalUrl: 'https://github.com/DataAmber/Mochi/issues/29',
};

const identityB = {
  providerKey: 'linear',
  recordKind: 'issue',
  externalRecordId: 'MOCHI-29',
};

const sourceA = {
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
  identity: identityA,
  sourceRevision: 'abc123',
  observedAt: '2027-01-02T10:00:00.000Z',
};

const sourceB = {
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
  identity: identityB,
  observedAt: '2027-01-02T10:01:00.000Z',
};

const validProject = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Mochi',
  goals: ['Build a personal work command center'],
  desiredOutcomes: ['Understand project and work progress'],
  dependencies: [],
  sourceReferences: [sourceA, sourceB],
  fieldAuthorities: [
    { fieldPath: 'name', sourceReferenceId: sourceA.id },
  ],
  fieldConflicts: [],
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-02T10:00:00.000Z',
};

const validWork = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAY',
  projectId: validProject.id,
  name: 'Define domain contracts',
  desiredOutcomes: ['Source-neutral Project and Work records'],
  acceptanceExpectations: ['Contracts validate and normalize deterministically'],
  dependencies: [],
  sourceReferences: [sourceA],
  fieldAuthorities: [],
  fieldConflicts: [],
  createdAt: '2027-01-01T10:00:00.000Z',
  updatedAt: '2027-01-02T10:00:00.000Z',
};

describe('SourceRecordIdentitySchema', () => {
  it('accepts provider-neutral source identities shared with integrations', () => {
    expect(SourceRecordIdentitySchema.parse(identityA)).toEqual(identityA);
    expect(SourceRecordIdentitySchema.parse(identityB)).toEqual(identityB);
  });

  it.each([
    { ...identityA, providerKey: '  ' },
    { ...identityA, recordKind: '' },
    { ...identityA, externalRecordId: ' ' },
    { ...identityA, canonicalUrl: 'not-a-url' },
    { ...identityA, canonicalUrl: 'ftp://example.com/source' },
    { ...identityA, unexpected: true },
  ])('rejects malformed source identities: %o', (value) => {
    expect(SourceRecordIdentitySchema.safeParse(value).success).toBe(false);
  });
});

describe('SourceReferenceSchema', () => {
  it('accepts a source identity with optional revision and observation time', () => {
    expect(SourceReferenceSchema.parse(sourceA)).toEqual(sourceA);
    expect(SourceReferenceSchema.parse(sourceB)).toEqual(sourceB);
  });

  it.each([
    { ...sourceA, id: 'not-a-ulid' },
    { ...sourceA, sourceRevision: '   ' },
    { ...sourceA, observedAt: '2027-01-02T10:00:00+01:00' },
    { ...sourceA, unexpected: true },
  ])('rejects malformed source references: %o', (value) => {
    expect(SourceReferenceSchema.safeParse(value).success).toBe(false);
  });
});

describe('ProjectSchema', () => {
  it('accepts a version 1 Project with independent domain identity and multiple sources', () => {
    expect(ProjectSchema.parse(validProject)).toEqual(validProject);
  });

  it.each([
    { ...validProject, schemaVersion: 2 },
    { ...validProject, id: 'not-a-ulid' },
    { ...validProject, name: '' },
    { ...validProject, name: '   ' },
    { ...validProject, goals: ['  '] },
    { ...validProject, createdAt: '2027-01-02T10:00:00+01:00' },
    {
      ...validProject,
      createdAt: '2027-01-02T10:00:00.000Z',
      updatedAt: '2027-01-01T10:00:00.000Z',
    },
    { ...validProject, unexpected: true },
    {
      ...validProject,
      sourceReferences: [sourceA, { ...sourceA, id: sourceB.id }],
    },
    {
      ...validProject,
      sourceReferences: [
        sourceA,
        { ...sourceB, identity: { ...identityA, canonicalUrl: 'https://example.com/another-url' } },
      ],
    },
    {
      ...validProject,
      dependencies: [
        { targetType: 'project', targetId: sourceA.id, relationship: 'depends_on' },
        { targetType: 'project', targetId: sourceA.id, relationship: 'depends_on' },
      ],
    },
    {
      ...validProject,
      dependencies: [
        { targetType: 'project', targetId: validProject.id, relationship: 'depends_on' },
      ],
    },
    {
      ...validProject,
      owner: { kind: 'person', identifier: '   ' },
    },
  ])('rejects invalid Project records: %o', (value) => {
    expect(ProjectSchema.safeParse(value).success).toBe(false);
  });

  it('rejects an authority that references an undeclared source record', () => {
    const value = {
      ...validProject,
      fieldAuthorities: [
        { fieldPath: 'name', sourceReferenceId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ' },
      ],
    };
    expect(ProjectSchema.safeParse(value).success).toBe(false);
  });

  it('rejects duplicate field authority declarations', () => {
    const value = {
      ...validProject,
      fieldAuthorities: [
        { fieldPath: 'name', sourceReferenceId: sourceA.id },
        { fieldPath: 'name', sourceReferenceId: sourceB.id },
      ],
    };
    expect(ProjectSchema.safeParse(value).success).toBe(false);
  });

  it('accepts and preserves multiple conflicting source claims', () => {
    const value = {
      ...validProject,
      fieldConflicts: [
        {
          fieldPath: 'name',
          claims: [
            { sourceReferenceId: sourceA.id, value: 'Mochi' },
            { sourceReferenceId: sourceB.id, value: 'Mochi Workspace' },
          ],
        },
      ],
    };
    expect(ProjectSchema.parse(value)).toEqual(value);
  });

  it.each([
    {
      fieldPath: 'name',
      claims: [{ sourceReferenceId: sourceA.id, value: 'Mochi' }],
    },
    {
      fieldPath: 'name',
      claims: [
        { sourceReferenceId: sourceA.id, value: 'Mochi' },
        { sourceReferenceId: sourceA.id, value: 'Other' },
      ],
    },
  ])('rejects invalid conflict claims: %o', (conflict) => {
    expect(FieldConflictSchema.safeParse(conflict).success).toBe(false);
  });

  it('rejects conflict claims that reference an undeclared source record', () => {
    const value = {
      ...validProject,
      fieldConflicts: [
        {
          fieldPath: 'name',
          claims: [
            { sourceReferenceId: sourceA.id, value: 'Mochi' },
            { sourceReferenceId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ', value: 'Other' },
          ],
        },
      ],
    };
    expect(ProjectSchema.safeParse(value).success).toBe(false);
  });

  it('rejects duplicate conflict paths', () => {
    const conflict = {
      fieldPath: 'name',
      claims: [
        { sourceReferenceId: sourceA.id, value: 'Mochi' },
        { sourceReferenceId: sourceB.id, value: 'Mochi Workspace' },
      ],
    };
    const value = {
      ...validProject,
      fieldConflicts: [conflict, conflict],
    };
    expect(ProjectSchema.safeParse(value).success).toBe(false);
  });
});

describe('WorkSchema', () => {
  it('accepts a version 1 Work linked to its parent Project', () => {
    expect(WorkSchema.parse(validWork)).toEqual(validWork);
  });

  it('requires an explicit parent Project identity', () => {
    const { projectId: _projectId, ...withoutProject } = validWork;
    expect(WorkSchema.safeParse(withoutProject).success).toBe(false);
  });

  it('rejects a Work dependency on itself', () => {
    const value = {
      ...validWork,
      dependencies: [
        { targetType: 'work', targetId: validWork.id, relationship: 'blocks' },
      ],
    };
    expect(WorkSchema.safeParse(value).success).toBe(false);
  });

  it('rejects duplicate Work dependency tuples', () => {
    const dependency = {
      targetType: 'work',
      targetId: sourceA.id,
      relationship: 'depends_on',
    };
    const value = {
      ...validWork,
      dependencies: [dependency, dependency],
    };
    expect(WorkSchema.safeParse(value).success).toBe(false);
  });

  it('rejects unsupported versions and unknown properties', () => {
    expect(
      WorkSchema.safeParse({ ...validWork, schemaVersion: 2 }).success,
    ).toBe(false);
    expect(
      WorkSchema.safeParse({ ...validWork, extra: true }).success,
    ).toBe(false);
  });
});

describe('FieldAuthoritySchema', () => {
  it('accepts a canonical field path and source reference identity', () => {
    const authority = {
      fieldPath: 'acceptanceExpectations[0]',
      sourceReferenceId: sourceA.id,
    };
    expect(FieldAuthoritySchema.parse(authority)).toEqual(authority);
  });

  it.each([
    { fieldPath: '', sourceReferenceId: sourceA.id },
    { fieldPath: 'name', sourceReferenceId: 'invalid' },
  ])('rejects malformed field authorities: %o', (value) => {
    expect(FieldAuthoritySchema.safeParse(value).success).toBe(false);
  });
});
