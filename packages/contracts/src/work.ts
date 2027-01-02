import { z } from 'zod';
import { UtcDateTimeSchema, UlidSchema } from './primitives.js';
import {
  FieldAuthoritySchema,
  FieldConflictSchema,
} from './project.js';
import { SourceReferenceSchema } from './source-reference.js';

const NonBlankStringSchema = z.string().refine(
  (value) => value.trim().length > 0,
  { message: 'must not be blank' },
);

const OwnerSchema = z
  .object({
    kind: z.enum(['person', 'team', 'organization']),
    identifier: NonBlankStringSchema,
    displayName: NonBlankStringSchema.optional(),
  })
  .strict();

const ScopeSchema = z
  .object({
    included: z.array(NonBlankStringSchema),
    excluded: z.array(NonBlankStringSchema),
  })
  .strict();

const DependencySchema = z
  .object({
    targetType: z.enum(['project', 'work']),
    targetId: UlidSchema,
    relationship: z.enum(['depends_on', 'blocks', 'related_to']),
  })
  .strict();

const ProjectWorkFields = {
  name: NonBlankStringSchema,
  description: NonBlankStringSchema.optional(),
  owner: OwnerSchema.optional(),
  goals: z.array(NonBlankStringSchema).optional(),
  desiredOutcomes: z.array(NonBlankStringSchema).optional(),
  scope: ScopeSchema.optional(),
  constraints: z.array(NonBlankStringSchema).optional(),
  acceptanceExpectations: z.array(NonBlankStringSchema).optional(),
  dependencies: z.array(DependencySchema),
  sourceReferences: z.array(SourceReferenceSchema),
  fieldAuthorities: z.array(FieldAuthoritySchema),
  fieldConflicts: z.array(FieldConflictSchema),
  createdAt: UtcDateTimeSchema,
  updatedAt: UtcDateTimeSchema,
};

function hasUniqueValues(values: string[]): boolean {
  return new Set(values).size === values.length;
}

function hasUniqueDependencies(
  dependencies: Array<z.infer<typeof DependencySchema>>,
): boolean {
  const keys = dependencies.map(
    ({ targetType, targetId, relationship }) =>
      JSON.stringify([targetType, targetId, relationship]),
  );
  return hasUniqueValues(keys);
}

function hasUniqueSourceReferences(
  references: Array<z.infer<typeof SourceReferenceSchema>>,
): boolean {
  const ids = references.map(({ id }) => id);
  const identities = references.map(({ identity }) =>
    JSON.stringify([
      identity.providerKey,
      identity.recordKind,
      identity.externalRecordId,
    ]),
  );
  return hasUniqueValues(ids) && hasUniqueValues(identities);
}

function hasValidSourceMetadata(
  references: Array<z.infer<typeof SourceReferenceSchema>>,
  authorities: Array<z.infer<typeof FieldAuthoritySchema>>,
  conflicts: Array<z.infer<typeof FieldConflictSchema>>,
): boolean {
  const sourceIds = new Set(references.map(({ id }) => id));
  const authorityPaths = authorities.map(({ fieldPath }) => fieldPath);
  const conflictPaths = conflicts.map(({ fieldPath }) => fieldPath);

  return (
    authorities.every(({ sourceReferenceId }) =>
      sourceIds.has(sourceReferenceId),
    ) &&
    conflicts.every(({ claims }) =>
      claims.every(({ sourceReferenceId }) => sourceIds.has(sourceReferenceId)),
    ) &&
    hasUniqueValues(authorityPaths) &&
    hasUniqueValues(conflictPaths)
  );
}

export const WorkSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: UlidSchema,
    projectId: UlidSchema,
    ...ProjectWorkFields,
  })
  .strict()
  .refine(
    (value) =>
      value.projectId !== value.id &&
      Date.parse(value.updatedAt) >= Date.parse(value.createdAt) &&
      value.dependencies.every(
        ({ targetType, targetId }) =>
          !(targetType === 'work' && targetId === value.id),
      ) &&
      hasUniqueDependencies(value.dependencies) &&
      hasUniqueSourceReferences(value.sourceReferences) &&
      hasValidSourceMetadata(
        value.sourceReferences,
        value.fieldAuthorities,
        value.fieldConflicts,
      ),
    {
      message:
        'Work parent, timestamps, dependencies, source references, or source metadata are inconsistent',
    },
  );

export type Work = z.infer<typeof WorkSchema>;
