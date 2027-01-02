import { z } from 'zod';

const UtcDateTimeSchema = z.iso.datetime({ precision: 3 });

export const SourceCapabilitySchema = z.enum([
  'read-records',
  'list-changes',
  'read-verification',
]);

export const SourceProviderSchema = z
  .object({
    id: z.string().min(1),
    displayName: z.string().min(1),
    capabilities: z.array(SourceCapabilitySchema),
  })
  .strict();

export const SourceConnectionSchema = z
  .object({
    id: z.string().min(1),
    providerId: z.string().min(1),
    accessState: z.enum(['available', 'limited', 'revoked', 'unavailable']),
    grantedCapabilities: z.array(SourceCapabilitySchema),
  })
  .strict();

export const SourceRecordReferenceSchema = z
  .object({
    providerId: z.string().min(1),
    recordKind: z.string().min(1),
    externalId: z.string().min(1),
    url: z.url().optional(),
  })
  .strict();

export const SourceProvenanceSchema = z
  .object({
    providerId: z.string().min(1),
    endpoint: z.string().min(1),
    requestId: z.string().min(1).optional(),
  })
  .strict();

export const SourceAvailabilitySchema = z.enum([
  'available',
  'inaccessible',
  'deleted',
  'unknown',
]);

export const SourceObservationSchema = z
  .object({
    reference: SourceRecordReferenceSchema,
    sourceRevision: z.string().min(1).optional(),
    retrievedAt: UtcDateTimeSchema,
    provenance: SourceProvenanceSchema,
    availability: z.literal('available'),
    payload: z.unknown(),
  })
  .strict();

export const SourceUnavailableResultSchema = z
  .object({
    status: z.literal('unavailable'),
    reference: SourceRecordReferenceSchema,
    availability: z.enum(['inaccessible', 'deleted', 'unknown']),
    retrievedAt: UtcDateTimeSchema,
    provenance: SourceProvenanceSchema,
    retryable: z.boolean(),
    retryAfterMs: z.number().int().nonnegative().optional(),
  })
  .strict();

export const SourceReadResultSchema = z.discriminatedUnion('status', [
  z
    .object({
      status: z.literal('observed'),
      observation: SourceObservationSchema,
    })
    .strict(),
  SourceUnavailableResultSchema,
]);

export const SourceFailureSchema = z
  .object({
    reference: SourceRecordReferenceSchema.optional(),
    category: z.enum([
      'rate-limited',
      'permission-denied',
      'not-found',
      'transport',
      'invalid-response',
      'unknown',
    ]),
    message: z.string().min(1),
    retryable: z.boolean(),
    retryAfterMs: z.number().int().nonnegative().optional(),
  })
  .strict();

export const SourcePageSchema = z
  .object({
    observations: z.array(SourceObservationSchema),
    failures: z.array(SourceFailureSchema),
    nextCursor: z.string().min(1).optional(),
    complete: z.boolean(),
  })
  .strict()
  .superRefine((page, context) => {
    if (page.failures.length > 0 && page.nextCursor !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['nextCursor'],
        message: 'A page with item failures cannot advance its cursor.',
      });
    }

    if (page.failures.length > 0 && page.complete) {
      context.addIssue({
        code: 'custom',
        path: ['complete'],
        message: 'A page with item failures cannot be complete.',
      });
    }

    if (!page.complete && page.nextCursor !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['nextCursor'],
        message: 'An incomplete page cannot advance its cursor.',
      });
    }
  });

export type SourceCapability = z.infer<typeof SourceCapabilitySchema>;
export type SourceProvider = z.infer<typeof SourceProviderSchema>;
export type SourceConnection = z.infer<typeof SourceConnectionSchema>;
export type SourceRecordReference = z.infer<typeof SourceRecordReferenceSchema>;
export type SourceProvenance = z.infer<typeof SourceProvenanceSchema>;
export type SourceAvailability = z.infer<typeof SourceAvailabilitySchema>;
export type SourceObservation<TPayload = unknown> = Omit<
  z.infer<typeof SourceObservationSchema>,
  'payload'
> & { payload: TPayload };
export type SourceUnavailableResult = z.infer<typeof SourceUnavailableResultSchema>;
export type SourceReadResult<TPayload = unknown> =
  | { status: 'observed'; observation: SourceObservation<TPayload> }
  | SourceUnavailableResult;
export type SourceFailure = z.infer<typeof SourceFailureSchema>;
export type SourcePage<TPayload = unknown> = Omit<
  z.infer<typeof SourcePageSchema>,
  'observations'
> & { observations: SourceObservation<TPayload>[] };
