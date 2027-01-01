import { z } from 'zod';
import { UtcDateTimeSchema, UlidSchema } from './primitives.js';

const Sha256ContentHashSchema = z.string().regex(/^[0-9a-f]{64}$/);

export const SnapshotSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: UlidSchema,
    topicId: UlidSchema,
    documentId: UlidSchema,
    contentHash: Sha256ContentHashSchema,
    createdAt: UtcDateTimeSchema,
  })
  .strict();

export type Snapshot = z.infer<typeof SnapshotSchema>;
