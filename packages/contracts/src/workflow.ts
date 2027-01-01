import { z } from 'zod';
import { UlidSchema } from './primitives.js';

export const WorkflowStepDefinitionSchema = z
  .object({
    id: UlidSchema,
    name: z.string().refine((value) => value.trim().length > 0),
    goal: z.string().refine((value) => value.trim().length > 0),
    completionCriteria: z
      .string()
      .refine((value) => value.trim().length > 0),
    evaluationGuidance: z
      .string()
      .refine((value) => value.trim().length > 0)
      .optional(),
  })
  .strict();

export const WorkflowDefinitionSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: UlidSchema,
    version: z.number().int().positive(),
    name: z.string().refine((value) => value.trim().length > 0),
    description: z.string().refine((value) => value.trim().length > 0),
    steps: z.array(WorkflowStepDefinitionSchema).min(1),
  })
  .strict()
  .superRefine(({ steps }, context) => {
    const stepIds = new Set<string>();

    steps.forEach((step, index) => {
      if (stepIds.has(step.id)) {
        context.addIssue({
          code: 'custom',
          path: ['steps', index, 'id'],
          message: 'Step IDs must be unique within a Workflow Definition',
        });
      }
      stepIds.add(step.id);
    });
  });

export type WorkflowStepDefinition = z.infer<
  typeof WorkflowStepDefinitionSchema
>;
export type WorkflowDefinition = z.infer<typeof WorkflowDefinitionSchema>;
