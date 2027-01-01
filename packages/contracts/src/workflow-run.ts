import { z } from 'zod';
import { UtcDateTimeSchema, UlidSchema } from './primitives.js';

export const WorkflowRunSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: UlidSchema,
    topicId: UlidSchema,
    workflowId: UlidSchema,
    workflowVersion: z.number().int().positive(),
    startedAt: UtcDateTimeSchema,
  })
  .strict();

export type WorkflowRun = z.infer<typeof WorkflowRunSchema>;
