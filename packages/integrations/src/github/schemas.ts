import { z } from 'zod';

const GitHubUrlSchema = z.url();
const GitHubTimestampSchema = z.iso.datetime();

export const GitHubRepositorySchema = z
  .object({
    id: z.number().int().positive(),
    full_name: z.string().min(1),
    html_url: GitHubUrlSchema,
    updated_at: GitHubTimestampSchema,
  })
  .passthrough();

export const GitHubIssueSchema = z
  .object({
    id: z.number().int().positive(),
    number: z.number().int().positive(),
    html_url: GitHubUrlSchema,
    updated_at: GitHubTimestampSchema,
    pull_request: z.unknown().optional(),
  })
  .passthrough();

export const GitHubPullRequestSchema = z
  .object({
    id: z.number().int().positive(),
    number: z.number().int().positive(),
    html_url: GitHubUrlSchema,
    updated_at: GitHubTimestampSchema,
  })
  .passthrough();

export const GitHubCommitSchema = z
  .object({
    sha: z.string().regex(/^[0-9a-f]{40,64}$/i),
    html_url: GitHubUrlSchema,
  })
  .passthrough();

export const GitHubWorkflowRunSchema = z
  .object({
    id: z.number().int().positive(),
    html_url: GitHubUrlSchema,
    updated_at: GitHubTimestampSchema,
  })
  .passthrough();

export const GitHubCheckRunSchema = z
  .object({
    id: z.number().int().positive(),
    html_url: GitHubUrlSchema,
    head_sha: z.string().regex(/^[0-9a-f]{40,64}$/i),
    updated_at: GitHubTimestampSchema,
  })
  .passthrough();
