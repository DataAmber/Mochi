import { z } from 'zod';
import { UlidSchema } from './primitives.js';

const DecimalIdentityPartSchema = z.string().regex(/^(0|[1-9][0-9]*)$/);

const FilesystemIdentitySchema = z
  .object({
    dev: DecimalIdentityPartSchema,
    ino: DecimalIdentityPartSchema,
  })
  .strict();

const WorkspaceTopicDirectoryNameSchema = z.string().min(1).refine(
  (name) =>
    name !== '.' &&
    name !== '..' &&
    name.toLowerCase() !== '.mochi' &&
    !name.startsWith('/') &&
    !/^[A-Za-z]:/.test(name) &&
    !name.includes('/') &&
    !name.includes('\\') &&
    !name.includes('\0'),
  {
    message:
      'directoryName must be one direct-child path segment and cannot be a reserved or absolute path',
  },
);

export const WorkspaceTopicRegistrationSchema = z
  .object({
    topicId: UlidSchema,
    directoryName: WorkspaceTopicDirectoryNameSchema,
    filesystemIdentity: FilesystemIdentitySchema.nullable(),
  })
  .strict();

export const WorkspaceRegistrySchema = z
  .object({
    schemaVersion: z.literal(1),
    topics: z.array(WorkspaceTopicRegistrationSchema),
  })
  .strict()
  .superRefine(({ topics }, context) => {
    const topicIds = new Set<string>();
    const directoryNames = new Set<string>();

    topics.forEach((topic, index) => {
      if (topicIds.has(topic.topicId)) {
        context.addIssue({
          code: 'custom',
          path: ['topics', index, 'topicId'],
          message: 'Topic IDs must be unique',
        });
      }
      topicIds.add(topic.topicId);

      const normalizedDirectoryName = topic.directoryName.toLowerCase();
      if (directoryNames.has(normalizedDirectoryName)) {
        context.addIssue({
          code: 'custom',
          path: ['topics', index, 'directoryName'],
          message: 'Topic directory names must be unique',
        });
      }
      directoryNames.add(normalizedDirectoryName);
    });
  });

export type WorkspaceTopicRegistration = z.infer<
  typeof WorkspaceTopicRegistrationSchema
>;
export type WorkspaceRegistry = z.infer<typeof WorkspaceRegistrySchema>;
