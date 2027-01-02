import { z } from 'zod';
import {
  SourceConnectionSchema,
  SourceProviderSchema,
  SourcePageSchema,
  SourceReadResultSchema,
  type SourceConnection,
  type SourceFailure,
  type SourceObservation,
  type SourcePage,
  type SourceProvenance,
  type SourceReadResult,
  type SourceRecordIdentity,
} from '../contracts.js';
import { SourceAdapterError } from '../errors.js';
import type { SourceAdapter, SourceChangesRequest, SourceListRequest } from '../adapter.js';
import type { GitHubClient } from './client.js';
import {
  GitHubCheckRunSchema,
  GitHubCommitSchema,
  GitHubIssueSchema,
  GitHubPullRequestSchema,
  GitHubRepositorySchema,
  GitHubWorkflowRunSchema,
} from './schemas.js';

export type GitHubRecordKind =
  | 'repository'
  | 'issue'
  | 'pull_request'
  | 'commit'
  | 'workflow_run'
  | 'check_run';

export interface GitHubSourceAdapterOptions {
  readonly owner: string;
  readonly repo: string;
  readonly client: GitHubClient;
  readonly connection: SourceConnection;
  readonly now?: () => Date;
}

type GitHubPayload = Record<string, unknown>;

export function createGitHubSourceAdapter(
  options: GitHubSourceAdapterOptions,
): SourceAdapter<GitHubPayload> {
  const owner = options.owner.trim();
  const repo = options.repo.trim();
  if (!owner || !repo) {
    throw new TypeError('GitHub owner and repository are required.');
  }

  const repositoryPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
  const now = options.now ?? (() => new Date());
  const provider = SourceProviderSchema.parse({
    providerKey: 'github',
    displayName: 'GitHub',
    capabilities: ['read-records', 'list-changes', 'read-verification'],
  });
  const connection = SourceConnectionSchema.parse(options.connection);
  if (connection.providerKey !== provider.providerKey) {
    throw new TypeError('GitHub connection provider does not match the GitHub adapter.');
  }

  function assertCapability(capability: 'read-records' | 'list-changes' | 'read-verification'): void {
    if (connection.accessState === 'revoked' || connection.accessState === 'unavailable') {
      throw new SourceAdapterError('permission-denied', 'GitHub connection is not available.', {
        retryable: false,
      });
    }
    if (!connection.grantedCapabilities.includes(capability)) {
      throw new SourceAdapterError('permission-denied', `GitHub connection lacks ${capability} capability.`, {
        retryable: false,
      });
    }
  }

  function retrievedAt(): string {
    return now().toISOString();
  }

  function provenance(endpoint: string): SourceProvenance {
    return { providerKey: 'github', endpoint };
  }

  function makeObservation(
    kind: GitHubRecordKind,
    externalRecordId: string,
    url: string,
    payload: GitHubPayload,
    endpoint: string,
    revision?: string,
  ): SourceObservation<GitHubPayload> {
    const reference: SourceRecordIdentity = {
      providerKey: 'github',
      recordKind: kind,
      externalRecordId,
      canonicalUrl: url,
    };

    return {
      reference,
      ...(revision === undefined ? {} : { sourceRevision: revision }),
      retrievedAt: retrievedAt(),
      provenance: provenance(endpoint),
      availability: 'available',
      payload,
    };
  }

  function validatePageSize(pageSize: number | undefined): number {
    const value = pageSize ?? 100;
    if (!Number.isSafeInteger(value) || value < 1 || value > 100) {
      throw new SourceAdapterError('invalid-response', 'GitHub page size must be between 1 and 100.', {
        retryable: false,
      });
    }
    return value;
  }

  function issuePath(pageSize: number, since?: string): string {
    const query = new URLSearchParams({ state: 'all', per_page: String(pageSize) });
    if (since !== undefined) {
      query.set('since', since);
    }
    return `${repositoryPath}/issues?${query.toString()}`;
  }

  function commitPath(pageSize: number, since?: string): string {
    const query = new URLSearchParams({ per_page: String(pageSize) });
    if (since !== undefined) {
      query.set('since', since);
    }
    return `${repositoryPath}/commits?${query.toString()}`;
  }

  function normalizeRecord(
    kind: GitHubRecordKind,
    value: unknown,
    endpoint: string,
  ): SourceObservation<GitHubPayload> {
    if (kind === 'repository') {
      const parsed = GitHubRepositorySchema.safeParse(value);
      if (!parsed.success) {
        throw invalidRecord(kind);
      }
      return makeObservation(
        kind,
        `${owner}/${repo}`,
        parsed.data.html_url,
        parsed.data,
        endpoint,
        parsed.data.updated_at,
      );
    }

    if (kind === 'issue') {
      const parsed = GitHubIssueSchema.safeParse(value);
      if (!parsed.success || parsed.data.pull_request !== undefined) {
        throw invalidRecord(kind);
      }
      return makeObservation(
        kind,
        String(parsed.data.number),
        parsed.data.html_url,
        parsed.data,
        endpoint,
        parsed.data.updated_at,
      );
    }

    if (kind === 'pull_request') {
      const parsed = GitHubPullRequestSchema.safeParse(value);
      if (!parsed.success) {
        throw invalidRecord(kind);
      }
      return makeObservation(
        kind,
        String(parsed.data.number),
        parsed.data.html_url,
        parsed.data,
        endpoint,
        parsed.data.updated_at,
      );
    }

    if (kind === 'commit') {
      const parsed = GitHubCommitSchema.safeParse(value);
      if (!parsed.success) {
        throw invalidRecord(kind);
      }
      return makeObservation(
        kind,
        parsed.data.sha,
        parsed.data.html_url,
        parsed.data,
        endpoint,
        parsed.data.sha,
      );
    }

    if (kind === 'workflow_run') {
      const parsed = GitHubWorkflowRunSchema.safeParse(value);
      if (!parsed.success) {
        throw invalidRecord(kind);
      }
      return makeObservation(
        kind,
        String(parsed.data.id),
        parsed.data.html_url,
        parsed.data,
        endpoint,
        parsed.data.updated_at,
      );
    }

    const parsed = GitHubCheckRunSchema.safeParse(value);
    if (!parsed.success) {
      throw invalidRecord(kind);
    }
    return makeObservation(
      kind,
      String(parsed.data.id),
      parsed.data.html_url,
      parsed.data,
      endpoint,
      parsed.data.head_sha,
    );
  }

  function invalidRecord(kind: GitHubRecordKind): SourceAdapterError {
    return new SourceAdapterError(
      'invalid-response',
      `GitHub returned an invalid ${kind} record.`,
      { retryable: false },
    );
  }

  function failureFrom(error: unknown, reference?: SourceRecordIdentity): SourceFailure {
    if (error instanceof SourceAdapterError) {
      return {
        ...(reference === undefined ? {} : { reference }),
        category: error.category,
        message: error.message,
        retryable: error.retryable,
        ...(error.retryAfterMs === undefined ? {} : { retryAfterMs: error.retryAfterMs }),
      };
    }

    return {
      ...(reference === undefined ? {} : { reference }),
      category: 'unknown',
      message: 'GitHub source retrieval failed.',
      retryable: false,
    };
  }

  function pageResult(
    observations: SourceObservation<GitHubPayload>[],
    failures: SourceFailure[],
    nextCursor?: string,
  ): SourcePage<GitHubPayload> {
    const page =
      failures.length > 0
        ? { observations, failures, complete: false }
        : {
            observations,
            failures: [],
            complete: true,
            ...(nextCursor === undefined ? {} : { nextCursor }),
          };

    return SourcePageSchema.parse(page) as SourcePage<GitHubPayload>;
  }

  async function listPage(
    kind: 'issue' | 'pull_request' | 'commit',
    endpoint: string,
    cursor?: string,
  ): Promise<SourcePage<GitHubPayload>> {
    try {
      const page = await options.client.getPage<unknown>(cursor ?? endpoint);
      const observations: SourceObservation<GitHubPayload>[] = [];
      const failures: SourceFailure[] = [];

      for (const item of page.items) {
        if (kind === 'issue' && isPullRequest(item)) {
          continue;
        }
        if (kind === 'pull_request' && !isPullRequest(item)) {
          continue;
        }

        try {
          observations.push(normalizeRecord(kind, item, endpoint));
        } catch (error) {
          failures.push(failureFrom(error));
        }
      }

      return pageResult(observations, failures, page.nextCursor);
    } catch (error) {
      return pageResult([], [failureFrom(error)]);
    }
  }

  function isPullRequest(value: unknown): boolean {
    return typeof value === 'object' && value !== null && 'pull_request' in value;
  }

  async function getRecord(reference: SourceRecordIdentity): Promise<SourceReadResult<GitHubPayload>> {
    if (reference.providerKey !== 'github') {
      throw new SourceAdapterError('invalid-response', 'Source reference belongs to another provider.', {
        retryable: false,
      });
    }

    const requestedKind = reference.recordKind as GitHubRecordKind;
    assertCapability(
      requestedKind === 'workflow_run' || requestedKind === 'check_run'
        ? 'read-verification'
        : 'read-records',
    );

    let endpoint = repositoryPath;
    let kind = requestedKind;
    let payload: unknown;

    try {
      if (kind === 'repository') {
        if (reference.externalRecordId.toLowerCase() !== `${owner}/${repo}`.toLowerCase()) {
          throw new SourceAdapterError('not-found', 'GitHub repository reference does not match this adapter.', {
            retryable: false,
          });
        }
        endpoint = repositoryPath;
        payload = await options.client.get<unknown>(endpoint);
      } else if (kind === 'issue' || kind === 'pull_request') {
        if (!/^\d+$/.test(reference.externalRecordId)) {
          throw new SourceAdapterError('invalid-response', 'GitHub issue number must be numeric.', {
            retryable: false,
          });
        }
        endpoint =
          kind === 'issue'
            ? `${repositoryPath}/issues/${reference.externalRecordId}`
            : `${repositoryPath}/pulls/${reference.externalRecordId}`;
        payload = await options.client.get<unknown>(endpoint);
        if (kind === 'issue' && isPullRequest(payload)) {
          kind = 'pull_request';
        }
      } else if (kind === 'commit') {
        if (!/^[0-9a-f]{40,64}$/i.test(reference.externalRecordId)) {
          throw new SourceAdapterError('invalid-response', 'GitHub commit reference must be a SHA.', {
            retryable: false,
          });
        }
        endpoint = `${repositoryPath}/commits/${encodeURIComponent(reference.externalRecordId)}`;
        payload = await options.client.get<unknown>(endpoint);
      } else if (kind === 'workflow_run') {
        if (!/^\d+$/.test(reference.externalRecordId)) {
          throw new SourceAdapterError('invalid-response', 'GitHub workflow-run ID must be numeric.', {
            retryable: false,
          });
        }
        endpoint = `${repositoryPath}/actions/runs/${encodeURIComponent(reference.externalRecordId)}`;
        payload = await options.client.get<unknown>(endpoint);
      } else if (kind === 'check_run') {
        if (!/^\d+$/.test(reference.externalRecordId)) {
          throw new SourceAdapterError('invalid-response', 'GitHub check-run ID must be numeric.', {
            retryable: false,
          });
        }
        endpoint = `${repositoryPath}/check-runs/${encodeURIComponent(reference.externalRecordId)}`;
        payload = await options.client.get<unknown>(endpoint);
      } else {
        throw new SourceAdapterError('invalid-response', 'Unsupported GitHub record kind.', {
          retryable: false,
        });
      }

      const observation = normalizeRecord(
        kind,
        payload,
        endpoint,
      );
      return SourceReadResultSchema.parse({
        status: 'observed',
        observation,
      }) as SourceReadResult<GitHubPayload>;
    } catch (error) {
      if (error instanceof SourceAdapterError && error.category === 'not-found') {
        return SourceReadResultSchema.parse({
          status: 'unavailable',
          reference,
          availability: 'unknown',
          retrievedAt: retrievedAt(),
          provenance: provenance(endpoint),
          retryable: false,
        }) as SourceReadResult<GitHubPayload>;
      }

      if (error instanceof SourceAdapterError && error.category === 'permission-denied') {
        return SourceReadResultSchema.parse({
          status: 'unavailable',
          reference,
          availability: 'inaccessible',
          retrievedAt: retrievedAt(),
          provenance: provenance(endpoint),
          retryable: false,
        }) as SourceReadResult<GitHubPayload>;
      }

      throw error;
    }
  }

  return {
    provider,
    connection,
    getRecord,
    async listRecords(request: SourceListRequest): Promise<SourcePage<GitHubPayload>> {
      assertCapability('read-records');
      const pageSize = validatePageSize(request.pageSize);
      if (request.recordKind === 'repository') {
        const reference: SourceRecordIdentity = {
          providerKey: 'github',
          recordKind: 'repository',
          externalRecordId: `${owner}/${repo}`,
        };
        try {
          const result = await getRecord(reference);
          if (result.status === 'observed') {
            return pageResult([result.observation], []);
          }
          return pageResult([], [{
            reference,
            category:
              result.availability === 'inaccessible'
                ? 'permission-denied'
                : result.availability === 'deleted'
                  ? 'not-found'
                  : 'unknown',
            message: 'GitHub repository is not currently available.',
            retryable: result.retryable,
            ...(result.retryAfterMs === undefined ? {} : { retryAfterMs: result.retryAfterMs }),
          }]);
        } catch (error) {
          return pageResult([], [failureFrom(error, reference)]);
        }
      }

      if (request.recordKind === 'issue' || request.recordKind === 'pull_request') {
        return listPage(
          request.recordKind,
          issuePath(pageSize),
          request.cursor,
        );
      }

      if (request.recordKind === 'commit') {
        return listPage('commit', commitPath(pageSize), request.cursor);
      }

      throw new SourceAdapterError('invalid-response', 'Unsupported GitHub list record kind.', {
        retryable: false,
      });
    },
    async listChanges(request: SourceChangesRequest): Promise<SourcePage<GitHubPayload>> {
      assertCapability('list-changes');
      const pageSize = validatePageSize(request.pageSize);
      if (request.since !== undefined && !z.iso.datetime().safeParse(request.since).success) {
        throw new SourceAdapterError('invalid-response', 'GitHub change timestamp must be ISO 8601.', {
          retryable: false,
        });
      }
      if (request.recordKind === 'issue' || request.recordKind === 'pull_request') {
        return listPage(
          request.recordKind,
          issuePath(pageSize, request.since),
          request.cursor,
        );
      }

      if (request.recordKind === 'commit') {
        return listPage(
          'commit',
          commitPath(pageSize, request.since),
          request.cursor,
        );
      }

      throw new SourceAdapterError('invalid-response', 'Unsupported GitHub change record kind.', {
        retryable: false,
      });
    },
  };
}
