import { describe, expect, it } from 'vitest';
import { WorkflowRunSchema } from './workflow-run.js';

const run = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAV',
  topicId: '01ARZ3NDEKTSV4RRFFQ69G5FAW',
  workflowId: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
  workflowVersion: 3,
  startedAt: '2027-01-01T10:00:00.000Z',
};

describe('WorkflowRunSchema', () => {
  it('accepts a valid Run bound to an exact Definition version', () => {
    expect(WorkflowRunSchema.parse(run)).toEqual(run);
  });

  it.each([
    ['unsupported schema version', { schemaVersion: 2 }],
    ['invalid Run ID', { id: 'invalid' }],
    ['invalid Topic ID', { topicId: 'invalid' }],
    ['invalid Workflow ID', { workflowId: 'invalid' }],
    ['zero Workflow version', { workflowVersion: 0 }],
    ['fractional Workflow version', { workflowVersion: 1.5 }],
    ['invalid timestamp', { startedAt: '2027-01-01T11:00:00+01:00' }],
    ['unknown field', { currentStepId: '01ARZ3NDEKTSV4RRFFQ69G5FAX' }],
  ])('rejects %s', (_description, override) => {
    expect(WorkflowRunSchema.safeParse({ ...run, ...override }).success).toBe(
      false,
    );
  });
});
