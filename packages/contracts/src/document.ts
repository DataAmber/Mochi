import { z } from 'zod';
import { UtcDateTimeSchema, UlidSchema } from './primitives.js';

const TopicRelativeMarkdownPathSchema = z.string().refine(
  (path) => {
    if (
      path.startsWith('/') ||
      /^[A-Za-z]:/.test(path) ||
      path.includes('\\') ||
      path.includes('\0')
    ) {
      return false;
    }

    const segments = path.split('/');
    if (
      segments.some(
        (segment) =>
          segment.length === 0 || segment === '.' || segment === '..',
      )
    ) {
      return false;
    }

    if (segments[0].toLowerCase() === '.mochi') {
      return false;
    }

    return /\.(md|markdown)$/i.test(path);
  },
  {
    message:
      'path must be a relative Markdown path inside the Topic directory',
  },
);

export const DocumentSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: UlidSchema,
    topicId: UlidSchema,
    path: TopicRelativeMarkdownPathSchema,
    format: z.literal('markdown'),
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

export type Document = z.infer<typeof DocumentSchema>;
