import { z } from 'zod';
import { UtcDateTimeSchema, UlidSchema } from './primitives.js';

export const TopicSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: UlidSchema,
    name: z.string().refine((value) => value.trim().length > 0),
    createdAt: UtcDateTimeSchema,
    updatedAt: UtcDateTimeSchema,
  })
  .strict()
  .refine(
    ({ createdAt, updatedAt }) =>
      Date.parse(updatedAt) >= Date.parse(createdAt),
    {
      path: ['updatedAt'],
      message: 'updatedAt must not be earlier than createdAt',
    },
  );

export type Topic = z.infer<typeof TopicSchema>;
