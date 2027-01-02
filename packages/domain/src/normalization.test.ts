import { describe, expect, it } from 'vitest';
import { normalizeProject, normalizeWork } from './index.js';

const sourceA = {
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
  identity: {
    providerKey: 'github',
    recordKind: 'issue',
    externalRecordId: 'DataAmber/Mochi#29',
    canonicalUrl: 'https://github.com/DataAmber/Mochi/issues/29',
  },
  sourceRevision: 'abc123',
  observedAt: '2027-01-02T10:00:00.000Z',
};

const sourceB = {
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
  identity: {
    providerKey: 'linear',
    recordKind: 'issue',
    externalRecordId: 'MOCHI-29',
  },
  observedAt: '2027-01-02T10:01:00.000Z',
};

const validProject = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  name: 'Mochi',
  goals: ['First goal', 'Second goal'],
  desiredOutcomes: ['Project outcome'],
  constraints: ['First constraint', 'Second constraint'],
  scope: { included: ['First scope'], excluded: ['Excluded scope'] },
  dependencies: [
    { targetType: 'work', targetId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ', relationship: 'blocks' },
    { targetType: 'project', targetId: '01ARZ3NDEKTSV4RRFFQ69G5FAY', relationship: 'depends_on' },
  ],
  sourceReferences: [sourceB, sourceA],
  fieldAuthorities: [
    { fieldPath: 'name', sourceReferenceId: sourceB.id },
    { fieldPath: 'description', sourceReferenceId: sourceA.id },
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

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) {
      deepFreeze(child);
    }
  }
  return value;
}

describe('normalizeProject', () => {
  it('classifies a complete Project as valid', () => {
    expect(normalizeProject(validProject)).toEqual({
      status: 'valid',
      value: {
        ...validProject,
        dependencies: [
          { targetType: 'project', targetId: '01ARZ3NDEKTSV4RRFFQ69G5FAY', relationship: 'depends_on' },
          { targetType: 'work', targetId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ', relationship: 'blocks' },
        ],
        sourceReferences: [sourceA, sourceB],
        fieldAuthorities: [
          { fieldPath: 'description', sourceReferenceId: sourceA.id },
          { fieldPath: 'name', sourceReferenceId: sourceB.id },
        ],
      },
      missingFields: [],
    });
  });

  it('classifies missing minimum outcome signals as incomplete', () => {
    const value = { ...validProject, goals: [], desiredOutcomes: undefined };
    const result = normalizeProject(value);
    expect(result.status).toBe('incomplete');
    if (result.status === 'incomplete') {
      expect(result.missingFields).toEqual(['goals', 'desiredOutcomes']);
      expect(result.value.id).toBe(validProject.id);
    }
  });

  it('classifies declared conflicts before incompleteness and preserves claims', () => {
    const value = {
      ...validProject,
      goals: [],
      desiredOutcomes: [],
      fieldConflicts: [
        {
          fieldPath: 'name',
          claims: [
            { sourceReferenceId: sourceA.id, value: { name: 'Mochi' } },
            { sourceReferenceId: sourceB.id, value: { name: 'Workspace' } },
          ],
        },
      ],
    };
    const result = normalizeProject(value);
    expect(result.status).toBe('conflicted');
    if (result.status === 'conflicted') {
      expect(result.missingFields).toEqual(['goals', 'desiredOutcomes']);
      expect(result.value.fieldConflicts).toEqual(value.fieldConflicts);
    }
  });

  it('returns stable validation issues for structurally invalid input', () => {
    const result = normalizeProject({ ...validProject, name: ' ', unexpected: true });
    expect(result.status).toBe('invalid');
    if (result.status === 'invalid') {
      expect(result.issues.length).toBeGreaterThan(0);
      expect(result.issues).toEqual(
        [...result.issues].sort((a, b) =>
          a.path === b.path
            ? a.message < b.message ? -1 : a.message > b.message ? 1 : 0
            : a.path < b.path ? -1 : 1,
        ),
      );
    }
  });

  it('reports numeric unsupported versions separately', () => {
    expect(normalizeProject({ ...validProject, schemaVersion: 2 })).toEqual({
      status: 'unsupported-version',
      version: 2,
    });
  });

  it('does not classify malformed or non-finite versions as unsupported', () => {
    expect(normalizeProject({ ...validProject, schemaVersion: '2' }).status).toBe('invalid');
    expect(normalizeProject({ ...validProject, schemaVersion: Number.NaN }).status).toBe('invalid');
  });

  it('does not mutate deeply frozen input', () => {
    const input = deepFreeze(structuredClone(validProject));
    expect(() => normalizeProject(input)).not.toThrow();
    expect(input.sourceReferences).toEqual([sourceB, sourceA]);
    expect(input.dependencies[0].targetType).toBe('work');
  });
});

describe('normalizeWork', () => {
  it('classifies a complete Work as valid', () => {
    expect(normalizeWork(validWork)).toEqual({
      status: 'valid',
      value: validWork,
      missingFields: [],
    });
  });

  it('reports missing desired outcomes and acceptance expectations', () => {
    const result = normalizeWork({
      ...validWork,
      desiredOutcomes: [],
      acceptanceExpectations: undefined,
    });
    expect(result.status).toBe('incomplete');
    if (result.status === 'incomplete') {
      expect(result.missingFields).toEqual([
        'desiredOutcomes',
        'acceptanceExpectations',
      ]);
    }
  });

  it('classifies conflicts and preserves the source claims', () => {
    const value = {
      ...validWork,
      sourceReferences: [sourceA, sourceB],
      fieldConflicts: [
        {
          fieldPath: 'name',
          claims: [
            { sourceReferenceId: sourceA.id, value: 'Original' },
            { sourceReferenceId: sourceB.id, value: 'Alternative' },
          ],
        },
      ],
    };
    const result = normalizeWork(value);
    expect(result.status).toBe('conflicted');
    if (result.status === 'conflicted') {
      expect(result.value.fieldConflicts).toEqual(value.fieldConflicts);
    }
  });

  it('returns invalid for a missing Project parent', () => {
    const { projectId: _projectId, ...withoutParent } = validWork;
    expect(normalizeWork(withoutParent).status).toBe('invalid');
  });

  it('reports unsupported numeric versions separately', () => {
    expect(normalizeWork({ ...validWork, schemaVersion: 99 })).toEqual({
      status: 'unsupported-version',
      version: 99,
    });
  });

  it('sorts metadata deterministically while preserving authored list order', () => {
    const input = {
      ...validWork,
      goals: ['Second', 'First'],
      constraints: ['B', 'A'],
      acceptanceExpectations: ['Second expectation', 'First expectation'],
      scope: { included: ['B', 'A'], excluded: ['Y', 'X'] },
      sourceReferences: [sourceB, sourceA],
      fieldAuthorities: [
        { fieldPath: 'z', sourceReferenceId: sourceA.id },
        { fieldPath: 'a', sourceReferenceId: sourceB.id },
      ],
      fieldConflicts: [
        {
          fieldPath: 'z',
          claims: [
            { sourceReferenceId: sourceB.id, value: 'B' },
            { sourceReferenceId: sourceA.id, value: 'A' },
          ],
        },
        {
          fieldPath: 'a',
          claims: [
            { sourceReferenceId: sourceB.id, value: 'B2' },
            { sourceReferenceId: sourceA.id, value: 'A2' },
          ],
        },
      ],
      dependencies: [
        { targetType: 'work', targetId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ', relationship: 'blocks' },
        { targetType: 'project', targetId: validProject.id, relationship: 'depends_on' },
      ],
    };
    const result = normalizeWork(input);
    expect(result.status).toBe('conflicted');
    if (result.status === 'conflicted') {
      expect(result.value.sourceReferences.map(({ id }) => id)).toEqual([
        sourceA.id,
        sourceB.id,
      ]);
      expect(result.value.dependencies[0].targetType).toBe('project');
      expect(result.value.fieldAuthorities.map(({ fieldPath }) => fieldPath)).toEqual([
        'a',
        'z',
      ]);
      expect(result.value.fieldConflicts.map(({ fieldPath }) => fieldPath)).toEqual([
        'a',
        'z',
      ]);
      expect(result.value.fieldConflicts[0].claims.map(({ sourceReferenceId }) => sourceReferenceId)).toEqual([
        sourceA.id,
        sourceB.id,
      ]);
      expect(result.value.goals).toEqual(['Second', 'First']);
      expect(result.value.constraints).toEqual(['B', 'A']);
      expect(result.value.acceptanceExpectations).toEqual([
        'Second expectation',
        'First expectation',
      ]);
      expect(result.value.scope).toEqual({
        included: ['B', 'A'],
        excluded: ['Y', 'X'],
      });
    }
  });

  it('does not mutate deeply frozen input', () => {
    const input = deepFreeze(structuredClone(validWork));
    expect(() => normalizeWork(input)).not.toThrow();
    expect(input.sourceReferences).toEqual([sourceA]);
  });
});
