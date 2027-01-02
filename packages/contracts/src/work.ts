import { z } from 'zod';
import { UlidSchema } from './primitives.js';
import {
  hasValidProjectWorkInvariants,
  ProjectWorkFieldsSchema,
} from './project-work-common.js';

export const WorkSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: UlidSchema,
    projectId: UlidSchema,
    ...ProjectWorkFieldsSchema.shape,
  })
  .strict()
  .refine(
    (value) =>
      value.projectId !== value.id &&
      hasValidProjectWorkInvariants(value, 'work', value.id),
    {
      message:
        'Work parent, timestamps, dependencies, source references, or source metadata are inconsistent',
    },
  );

export type Work = z.infer<typeof WorkSchema>;
