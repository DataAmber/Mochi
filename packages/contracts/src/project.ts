import { z } from 'zod';
import { UlidSchema } from './primitives.js';
import {
  hasValidProjectWorkInvariants,
  ProjectWorkFieldsSchema,
} from './project-work-common.js';

export {
  FieldAuthoritySchema,
  FieldConflictSchema,
} from './project-work-common.js';

export const ProjectSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: UlidSchema,
    ...ProjectWorkFieldsSchema.shape,
  })
  .strict()
  .refine(
    (value) => hasValidProjectWorkInvariants(value, 'project', value.id),
    {
      message:
        'Project timestamps, dependencies, source references, or source metadata are inconsistent',
    },
  );

export type Project = z.infer<typeof ProjectSchema>;
