import { describe, expect, it } from 'vitest';
import { WorkspaceStateSchema } from './ipc.js';

const topicId = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

describe('WorkspaceStateSchema', () => {
  it('accepts the unconfigured first-launch state', () => {
    expect(WorkspaceStateSchema.parse({ status: 'unconfigured' })).toEqual({
      status: 'unconfigured',
    });
  });

  it('accepts a ready Workspace with Topics and Documents', () => {
    expect(
      WorkspaceStateSchema.parse({
        status: 'ready',
        workspacePath: '/work/mochi',
        topics: [
          {
            id: topicId,
            name: 'Release preparation',
            documents: [
              { id: topicId, path: 'spec.md', format: 'markdown' },
            ],
          },
        ],
        unavailableTopics: [],
      }),
    ).toMatchObject({ status: 'ready', workspacePath: '/work/mochi' });
  });

  it('accepts an unavailable saved Workspace with an actionable error code', () => {
    expect(
      WorkspaceStateSchema.parse({
        status: 'unavailable',
        workspacePath: '/work/mochi',
        message: 'Workspace directory is missing',
        code: 'ENOENT',
      }),
    ).toMatchObject({ status: 'unavailable', code: 'ENOENT' });
  });

  it('rejects unknown fields and malformed Topic/Document summaries', () => {
    expect(
      WorkspaceStateSchema.safeParse({
        status: 'unconfigured',
        workspacePath: '/unexpected',
      }).success,
    ).toBe(false);

    expect(
      WorkspaceStateSchema.safeParse({
        status: 'ready',
        workspacePath: '/work/mochi',
        topics: [{ id: topicId, documents: [] }],
        unavailableTopics: [],
      }).success,
    ).toBe(false);
  });

  it('rejects unknown state variants', () => {
    expect(
      WorkspaceStateSchema.safeParse({ status: 'multiple-workspaces' }).success,
    ).toBe(false);
  });
});
