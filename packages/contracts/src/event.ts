import { z } from 'zod';
import { UtcDateTimeSchema, UlidSchema } from './primitives.js';
import { DocumentSchema } from './document.js';
import { SnapshotSchema } from './snapshot.js';
import { TopicSchema } from './topic.js';
import { WorkflowEvaluationSchema } from './workflow-evaluation.js';
import { WorkflowRunSchema } from './workflow-run.js';

const EventEnvelopeShape = {
  schemaVersion: z.literal(1),
  id: UlidSchema,
  topicId: UlidSchema,
  occurredAt: UtcDateTimeSchema,
};

const TopicCreatedEventSchema = z
  .object({
    ...EventEnvelopeShape,
    type: z.literal('topic.created'),
    payload: z.object({ topic: TopicSchema }).strict(),
  })
  .strict();

const TopicUpdatedEventSchema = z
  .object({
    ...EventEnvelopeShape,
    type: z.literal('topic.updated'),
    payload: z.object({ topic: TopicSchema }).strict(),
  })
  .strict();

const DocumentCreatedEventSchema = z
  .object({
    ...EventEnvelopeShape,
    type: z.literal('document.created'),
    payload: z.object({ document: DocumentSchema }).strict(),
  })
  .strict();

const DocumentUpdatedEventSchema = z
  .object({
    ...EventEnvelopeShape,
    type: z.literal('document.updated'),
    payload: z.object({ document: DocumentSchema }).strict(),
  })
  .strict();

const DocumentDeletedEventSchema = z
  .object({
    ...EventEnvelopeShape,
    type: z.literal('document.deleted'),
    payload: z.object({ documentId: UlidSchema }).strict(),
  })
  .strict();

const WorkflowStartedEventSchema = z
  .object({
    ...EventEnvelopeShape,
    type: z.literal('workflow.started'),
    payload: z.object({ run: WorkflowRunSchema }).strict(),
  })
  .strict();

const WorkflowEvaluatedEventSchema = z
  .object({
    ...EventEnvelopeShape,
    type: z.literal('workflow.evaluated'),
    payload: z.object({ evaluation: WorkflowEvaluationSchema }).strict(),
  })
  .strict();

const ReviewCompletedEventSchema = z
  .object({
    ...EventEnvelopeShape,
    type: z.literal('review.completed'),
    payload: z.object({ snapshots: z.array(SnapshotSchema) }).strict(),
  })
  .strict();

export const EventSchema = z
  .discriminatedUnion('type', [
    TopicCreatedEventSchema,
    TopicUpdatedEventSchema,
    DocumentCreatedEventSchema,
    DocumentUpdatedEventSchema,
    DocumentDeletedEventSchema,
    ReviewCompletedEventSchema,
    WorkflowStartedEventSchema,
    WorkflowEvaluatedEventSchema,
  ])
  .superRefine((event, context) => {
    switch (event.type) {
      case 'topic.created':
      case 'topic.updated':
        if (event.payload.topic.id !== event.topicId) {
          context.addIssue({
            code: 'custom',
            path: ['payload', 'topic', 'id'],
            message: 'Topic ID must match the event topicId',
          });
        }
        break;

      case 'document.created':
      case 'document.updated':
        if (event.payload.document.topicId !== event.topicId) {
          context.addIssue({
            code: 'custom',
            path: ['payload', 'document', 'topicId'],
            message: 'Document topicId must match the event topicId',
          });
        }
        break;

      case 'review.completed': {
        const documentIds = new Set<string>();

        event.payload.snapshots.forEach((snapshot, index) => {
          if (snapshot.topicId !== event.topicId) {
            context.addIssue({
              code: 'custom',
              path: ['payload', 'snapshots', index, 'topicId'],
              message: 'Snapshot topicId must match the event topicId',
            });
          }

          if (documentIds.has(snapshot.documentId)) {
            context.addIssue({
              code: 'custom',
              path: ['payload', 'snapshots', index, 'documentId'],
              message: 'A review can contain only one snapshot per document',
            });
          }

          documentIds.add(snapshot.documentId);
        });
        break;
      }

      case 'workflow.started':
        if (event.payload.run.topicId !== event.topicId) {
          context.addIssue({
            code: 'custom',
            path: ['payload', 'run', 'topicId'],
            message: 'Workflow Run topicId must match the event topicId',
          });
        }
        break;

      case 'workflow.evaluated':
        if (event.payload.evaluation.topicId !== event.topicId) {
          context.addIssue({
            code: 'custom',
            path: ['payload', 'evaluation', 'topicId'],
            message: 'Workflow Evaluation topicId must match the event topicId',
          });
        }
        break;

      case 'document.deleted':
        break;
    }
  });

export type Event = z.infer<typeof EventSchema>;
