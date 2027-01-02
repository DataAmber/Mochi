import { z } from 'zod';
import { UtcDateTimeSchema, UlidSchema } from './primitives.js';
import { SourceRecordIdentitySchema } from './source-record-identity.js';

const NonBlankStringSchema = z.string().refine(
  (value) => value.trim().length > 0,
  { message: 'must not be blank' },
);

/**
 * A Mochi-owned link to a provider-scoped external record.
 * The nested identity is the shared contract also used by Integrations.
 */
export const SourceReferenceSchema = z
  .object({
    id: UlidSchema,
    identity: SourceRecordIdentitySchema,
    sourceRevision: NonBlankStringSchema.optional(),
    observedAt: UtcDateTimeSchema,
  })
  .strict();

export type SourceReference = z.infer<typeof SourceReferenceSchema>;
