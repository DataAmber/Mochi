import { describe, expect, it } from 'vitest';
import { WorkflowDefinitionSchema } from './workflow.js';

const step = {
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
  name: 'Research',
  goal: 'Understand the problem',
  completionCriteria: 'The relevant evidence and constraints are documented',
};

const definition = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  version: 1,
  name: 'Research workflow',
  description: 'A user-defined research process',
  steps: [step],
};

describe('WorkflowDefinitionSchema', () => {
  it('accepts a one-Step Workflow', () => {
    expect(WorkflowDefinitionSchema.parse(definition)).toEqual(definition);
  });

  it('accepts multiple ordered Steps and optional evaluation guidance', () => {
    const secondStep = {
      ...step,
      id: '01ARZ3NDEKTSV4RRFFQ69G5FAY',
      name: 'Synthesis',
      evaluationGuidance: 'Cite source documents',
    };
    expect(
      WorkflowDefinitionSchema.safeParse({
        ...definition,
        steps: [step, secondStep],
      }).success,
    ).toBe(true);
  });

  it.each([
    ['empty name', { name: '   ' }],
    ['empty description', { description: '' }],
    ['empty Step name', { steps: [{ ...step, name: ' ' }] }],
    ['empty Step goal', { steps: [{ ...step, goal: '' }] }],
    [
      'empty completion criteria',
      { steps: [{ ...step, completionCriteria: ' ' }] },
    ],
    ['empty Steps', { steps: [] }],
    ['invalid Workflow ID', { id: 'invalid' }],
    ['invalid Step ID', { steps: [{ ...step, id: 'invalid' }] }],
    ['unsupported schema version', { schemaVersion: 2 }],
    ['non-positive Workflow version', { version: 0 }],
    ['unknown field', { unexpected: true }],
  ])('rejects %s', (_description, override) => {
    expect(
      WorkflowDefinitionSchema.safeParse({ ...definition, ...override })
        .success,
    ).toBe(false);
  });

  it('rejects duplicate Step IDs', () => {
    expect(
      WorkflowDefinitionSchema.safeParse({
        ...definition,
        steps: [step, { ...step, name: 'Duplicate' }],
      }).success,
    ).toBe(false);
  });

  it('rejects unknown Step fields', () => {
    expect(
      WorkflowDefinitionSchema.safeParse({
        ...definition,
        steps: [{ ...step, extra: true }],
      }).success,
    ).toBe(false);
  });
});
