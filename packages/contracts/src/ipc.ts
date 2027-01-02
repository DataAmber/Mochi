import { z } from 'zod';
import { DocumentSchema } from './document.js';
import { TopicSchema } from './topic.js';
import { WorkspaceTopicRegistrationSchema } from './workspace.js';

export const APP_PING_CHANNEL = 'app:ping';

export const AppPingResultSchema = z
  .object({
    ok: z.literal(true),
    message: z.literal('pong'),
  })
  .strict();

export type AppPingResult = z.infer<typeof AppPingResultSchema>;


export const WORKSPACE_GET_STATE_CHANNEL = 'workspace:get-state';
export const WORKSPACE_SELECT_CHANNEL = 'workspace:select';
export const WORKSPACE_STATE_CHANGED_CHANNEL = 'workspace:state-changed';

const WorkspaceDocumentSummarySchema = z
  .object({
    id: DocumentSchema.shape.id,
    path: DocumentSchema.shape.path,
    format: DocumentSchema.shape.format,
  })
  .strict();

const WorkspaceTopicSummarySchema = z
  .object({
    id: TopicSchema.shape.id,
    name: TopicSchema.shape.name,
    documents: z.array(WorkspaceDocumentSummarySchema),
  })
  .strict();

const WorkspaceUnavailableTopicSchema = z
  .object({
    topicId: WorkspaceTopicRegistrationSchema.shape.topicId,
    directoryName: WorkspaceTopicRegistrationSchema.shape.directoryName,
    reason: z.enum(['missing-directory', 'needs-relink']),
    candidateDirectoryNames: z.array(WorkspaceTopicRegistrationSchema.shape.directoryName).optional(),
  })
  .strict();

export const WorkspaceStateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('unconfigured') }).strict(),
  z
    .object({
      status: z.literal('ready'),
      workspacePath: z.string().min(1),
      topics: z.array(WorkspaceTopicSummarySchema),
      unavailableTopics: z.array(WorkspaceUnavailableTopicSchema),
    })
    .strict(),
  z
    .object({
      status: z.literal('unavailable'),
      workspacePath: z.string().min(1),
      message: z.string().min(1),
      code: z.string().optional(),
    })
    .strict(),
  z
    .object({
      status: z.literal('error'),
      message: z.string().min(1),
      code: z.string().optional(),
    })
    .strict(),
]);

export type WorkspaceState = z.infer<typeof WorkspaceStateSchema>;
