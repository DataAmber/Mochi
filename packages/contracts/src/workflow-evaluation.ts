import { z } from 'zod';
import { SnapshotSchema } from './snapshot.js';
import { UtcDateTimeSchema, UlidSchema } from './primitives.js';

const WorkflowEvidenceSchema = z
  .object({
    snapshotId: UlidSchema,
    documentId: UlidSchema,
    excerpt: z
      .string()
      .refine((value) => value.trim().length > 0)
      .optional(),
  })
  .strict();

const WorkflowStepAssessmentSchema = z
  .object({
    stepId: UlidSchema,
    status: z.enum(['complete', 'incomplete', 'blocked']),
    rationale: z.string().refine((value) => value.trim().length > 0),
    evidence: z.array(WorkflowEvidenceSchema),
  })
  .strict();

export const WorkflowEvaluationSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: UlidSchema,
    workflowRunId: UlidSchema,
    workflowId: UlidSchema,
    workflowVersion: z.number().int().positive(),
    topicId: UlidSchema,
    evaluatedAt: UtcDateTimeSchema,
    documentSnapshots: z.array(SnapshotSchema),
    stepAssessments: z.array(WorkflowStepAssessmentSchema),
  })
  .strict()
  .superRefine((evaluation, context) => {
    const snapshotsById = new Map(
      evaluation.documentSnapshots.map((snapshot) => [
        snapshot.id,
        snapshot,
      ]),
    );
    const documentIds = new Set<string>();
    const snapshotIds = new Set<string>();

    evaluation.documentSnapshots.forEach((snapshot, index) => {
      if (snapshot.topicId !== evaluation.topicId) {
        context.addIssue({
          code: 'custom',
          path: ['documentSnapshots', index, 'topicId'],
          message: 'Snapshot topicId must match the Evaluation topicId',
        });
      }

      if (documentIds.has(snapshot.documentId)) {
        context.addIssue({
          code: 'custom',
          path: ['documentSnapshots', index, 'documentId'],
          message: 'An Evaluation can contain only one Snapshot per Document',
        });
      }
      documentIds.add(snapshot.documentId);

      if (snapshotIds.has(snapshot.id)) {
        context.addIssue({
          code: 'custom',
          path: ['documentSnapshots', index, 'id'],
          message: 'Snapshot IDs must be unique within an Evaluation',
        });
      }
      snapshotIds.add(snapshot.id);
    });

    const stepIds = new Set<string>();
    evaluation.stepAssessments.forEach((assessment, index) => {
      if (stepIds.has(assessment.stepId)) {
        context.addIssue({
          code: 'custom',
          path: ['stepAssessments', index, 'stepId'],
          message: 'A Step can be assessed only once per Evaluation',
        });
      }
      stepIds.add(assessment.stepId);

      if (
        assessment.status !== 'complete' &&
        index !== evaluation.stepAssessments.length - 1
      ) {
        context.addIssue({
          code: 'custom',
          path: ['stepAssessments', index, 'status'],
          message:
            'Only completed Steps may be followed by another assessment',
        });
      }

      assessment.evidence.forEach((evidence, evidenceIndex) => {
        const snapshot = snapshotsById.get(evidence.snapshotId);
        if (!snapshot) {
          context.addIssue({
            code: 'custom',
            path: [
              'stepAssessments',
              index,
              'evidence',
              evidenceIndex,
              'snapshotId',
            ],
            message: 'Evidence must reference a Snapshot in this Evaluation',
          });
          return;
        }

        if (evidence.documentId !== snapshot.documentId) {
          context.addIssue({
            code: 'custom',
            path: [
              'stepAssessments',
              index,
              'evidence',
              evidenceIndex,
              'documentId',
            ],
            message: 'Evidence documentId must match its referenced Snapshot',
          });
        }
      });
    });
  });

export type WorkflowEvidence = z.infer<typeof WorkflowEvidenceSchema>;
export type WorkflowStepAssessment = z.infer<
  typeof WorkflowStepAssessmentSchema
>;
export type WorkflowEvaluation = z.infer<typeof WorkflowEvaluationSchema>;
