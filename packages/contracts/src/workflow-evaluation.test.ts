import { describe, expect, it } from 'vitest';
import { WorkflowEvaluationSchema } from './workflow-evaluation.js';

const topicId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';
const documentId = '01ARZ3NDEKTSV4RRFFQ69G5FAW';
const snapshot = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAX',
  topicId,
  documentId,
  contentHash: 'a'.repeat(64),
  createdAt: '2027-01-01T10:00:00.000Z',
};
const evaluation = {
  schemaVersion: 1,
  id: '01ARZ3NDEKTSV4RRFFQ69G5FAY',
  workflowRunId: '01ARZ3NDEKTSV4RRFFQ69G5FAZ',
  workflowId: '01ARZ3NDEKTSV4RRFFQ69G5FB0',
  workflowVersion: 1,
  topicId,
  evaluatedAt: '2027-01-01T10:01:00.000Z',
  documentSnapshots: [snapshot],
  stepAssessments: [
    {
      stepId: '01ARZ3NDEKTSV4RRFFQ69G5FB1',
      status: 'complete',
      rationale: 'The completion criteria are supported by the document.',
      evidence: [
        {
          snapshotId: snapshot.id,
          documentId,
          excerpt: 'The required evidence is recorded.',
        },
      ],
    },
    {
      stepId: '01ARZ3NDEKTSV4RRFFQ69G5FB2',
      status: 'incomplete',
      rationale: 'One required decision is still missing.',
      evidence: [],
    },
  ],
};

describe('WorkflowEvaluationSchema', () => {
  it('accepts an initial evaluation with no assessed Steps or documents', () => {
    expect(
      WorkflowEvaluationSchema.safeParse({
        ...evaluation,
        documentSnapshots: [],
        stepAssessments: [],
      }).success,
    ).toBe(true);
  });

  it('accepts a completed prefix followed by one incomplete Step', () => {
    expect(WorkflowEvaluationSchema.safeParse(evaluation).success).toBe(true);
  });

  it('accepts a terminal blocked Step', () => {
    expect(
      WorkflowEvaluationSchema.safeParse({
        ...evaluation,
        stepAssessments: [
          { ...evaluation.stepAssessments[0], status: 'blocked' },
        ],
      }).success,
    ).toBe(true);
  });

  it('accepts a completed one-Step Workflow evaluation', () => {
    expect(
      WorkflowEvaluationSchema.safeParse({
        ...evaluation,
        stepAssessments: [
          { ...evaluation.stepAssessments[0], status: 'complete' },
        ],
      }).success,
    ).toBe(true);
  });

  it('accepts a fully completed Workflow', () => {
    expect(
      WorkflowEvaluationSchema.safeParse({
        ...evaluation,
        stepAssessments: [
          { ...evaluation.stepAssessments[0] },
          {
            ...evaluation.stepAssessments[1],
            status: 'complete',
            rationale: 'All requirements are now met.',
          },
        ],
      }).success,
    ).toBe(true);
  });

  it.each([
    [
      'assessment after an incomplete Step',
      [
        ...evaluation.stepAssessments,
        {
          stepId: '01ARZ3NDEKTSV4RRFFQ69G5FB3',
          status: 'complete',
          rationale: 'Must not be reached.',
          evidence: [],
        },
      ],
    ],
    [
      'assessment after a blocked Step',
      [
        { ...evaluation.stepAssessments[0], status: 'blocked' },
        evaluation.stepAssessments[1],
      ],
    ],
    [
      'duplicate Step IDs',
      [evaluation.stepAssessments[0], evaluation.stepAssessments[0]],
    ],
    [
      'empty rationale',
      [{ ...evaluation.stepAssessments[0], rationale: ' ' }],
    ],
    [
      'unknown assessment status',
      [{ ...evaluation.stepAssessments[0], status: 'pending' }],
    ],
  ])('rejects %s', (_description, stepAssessments) => {
    expect(
      WorkflowEvaluationSchema.safeParse({
        ...evaluation,
        stepAssessments,
      }).success,
    ).toBe(false);
  });

  it('rejects duplicate Document Snapshots', () => {
    expect(
      WorkflowEvaluationSchema.safeParse({
        ...evaluation,
        documentSnapshots: [
          snapshot,
          { ...snapshot, id: '01ARZ3NDEKTSV4RRFFQ69G5FB3' },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejects a Snapshot owned by another Topic', () => {
    expect(
      WorkflowEvaluationSchema.safeParse({
        ...evaluation,
        documentSnapshots: [
          { ...snapshot, topicId: '01ARZ3NDEKTSV4RRFFQ69G5FB4' },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejects evidence that references a Snapshot not in the Evaluation', () => {
    expect(
      WorkflowEvaluationSchema.safeParse({
        ...evaluation,
        stepAssessments: [
          {
            ...evaluation.stepAssessments[0],
            evidence: [
              {
                snapshotId: '01ARZ3NDEKTSV4RRFFQ69G5FB5',
                documentId,
              },
            ],
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejects evidence whose Document ID differs from its Snapshot', () => {
    expect(
      WorkflowEvaluationSchema.safeParse({
        ...evaluation,
        stepAssessments: [
          {
            ...evaluation.stepAssessments[0],
            evidence: [
              {
                snapshotId: snapshot.id,
                documentId: '01ARZ3NDEKTSV4RRFFQ69G5FB6',
              },
            ],
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('rejects invalid identity, timestamp, and unknown fields', () => {
    expect(
      WorkflowEvaluationSchema.safeParse({
        ...evaluation,
        workflowVersion: 0,
      }).success,
    ).toBe(false);
    expect(
      WorkflowEvaluationSchema.safeParse({
        ...evaluation,
        evaluatedAt: '2027-01-01T11:00:00+01:00',
      }).success,
    ).toBe(false);
    expect(
      WorkflowEvaluationSchema.safeParse({
        ...evaluation,
        extra: true,
      }).success,
    ).toBe(false);
  });
});
