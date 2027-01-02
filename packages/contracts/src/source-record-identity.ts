import { z } from 'zod';

const NonBlankStringSchema = z.string().refine(
  (value) => value.trim().length > 0,
  { message: 'must not be blank' },
);

/**
 * Identifies one record inside an external provider namespace.
 *
 * This identity is shared by domain links and integration observations.
 * It is not a Mochi Project or Work identifier.
 */
export const SourceRecordIdentitySchema = z
  .object({
    providerKey: NonBlankStringSchema,
    recordKind: NonBlankStringSchema,
    externalRecordId: NonBlankStringSchema,
    canonicalUrl: z
      .string()
      .url()
      .refine(
        (value) =>
          value.toLowerCase().startsWith('http://') ||
          value.toLowerCase().startsWith('https://'),
      )
      .optional(),
  })
  .strict();

export type SourceRecordIdentity = z.infer<
  typeof SourceRecordIdentitySchema
>;
