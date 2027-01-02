import { describe, expect, it, vi } from 'vitest';
import { SourceConnectionSchema } from '../contracts.js';
import { SourceAdapterError } from '../errors.js';
import type { GitHubClient } from './client.js';
import { createGitHubSourceAdapter } from './adapter.js';

const now = () => new Date('2027-01-02T12:00:00.000Z');
const connection = SourceConnectionSchema.parse({
  id: 'github-connection',
  providerKey: 'github',
  accessState: 'available',
  grantedCapabilities: ['read-records', 'list-changes', 'read-verification'],
});

function issue(number: number, extra: Record<string, unknown> = {}) {
  return {
    id: number * 10,
    number,
    title: `Issue ${number}`,
    html_url: `https://github.com/acme/mochi/issues/${number}`,
    updated_at: '2027-01-02T11:00:00Z',
    ...extra,
  };
}

function adapterWithPage(items: unknown[], nextCursor?: string) {
  const client = {
    get: vi.fn(),
    getPage: vi.fn(async () => ({
      items,
      ...(nextCursor === undefined ? {} : { nextCursor }),
    })),
  } as unknown as GitHubClient;

  return {
    adapter: createGitHubSourceAdapter({ owner: 'acme', repo: 'mochi', client, now, connection }),
    client,
  };
}

describe('GitHub source adapter', () => {
  it('normalizes repository issues into provider-scoped observations', async () => {
    const nextCursor = 'https://api.github.com/repos/acme/mochi/issues?page=2';
    const { adapter } = adapterWithPage([issue(17)], nextCursor);

    const page = await adapter.listRecords({ recordKind: 'issue', pageSize: 50 });

    expect(page.observations).toHaveLength(1);
    expect(page.observations[0]).toMatchObject({
      reference: {
        providerKey: 'github',
        recordKind: 'issue',
        externalRecordId: '17',
        canonicalUrl: 'https://github.com/acme/mochi/issues/17',
      },
      sourceRevision: '2027-01-02T11:00:00Z',
      retrievedAt: '2027-01-02T12:00:00.000Z',
      provenance: {
        providerKey: 'github',
        endpoint: '/repos/acme/mochi/issues?state=all&per_page=50',
      },
      availability: 'available',
    });
    expect(page.nextCursor).toBe(nextCursor);
    expect(page.complete).toBe(true);
  });

  it('keeps pull requests distinct from issues returned by the shared issues endpoint', async () => {
    const { adapter } = adapterWithPage([
      issue(17),
      issue(18, { pull_request: { url: 'https://api.github.com/repos/acme/mochi/pulls/18' } }),
    ]);

    const issuePage = await adapter.listRecords({ recordKind: 'issue' });
    const pullRequestPage = await adapter.listRecords({ recordKind: 'pull_request' });

    expect(issuePage.observations.map((item) => item.reference.recordKind)).toEqual(['issue']);
    expect(pullRequestPage.observations.map((item) => item.reference.recordKind)).toEqual([
      'pull_request',
    ]);
  });

  it('preserves duplicate delivery rather than silently dropping source observations', async () => {
    const duplicate = issue(17);
    const { adapter } = adapterWithPage([duplicate, duplicate]);

    const page = await adapter.listRecords({ recordKind: 'issue' });

    expect(page.observations).toHaveLength(2);
    expect(page.observations[0]?.reference).toEqual(page.observations[1]?.reference);
  });

  it('keeps malformed item failures explicit and does not advance the page cursor', async () => {
    const { adapter } = adapterWithPage(
      [issue(17), { id: 2, title: 'Missing required identity and revision metadata' }],
      'https://api.github.com/repos/acme/mochi/issues?page=2',
    );

    const page = await adapter.listRecords({ recordKind: 'issue' });

    expect(page.observations).toHaveLength(1);
    expect(page.failures).toHaveLength(1);
    expect(page.complete).toBe(false);
    expect(page).not.toHaveProperty('nextCursor');
  });

  it('validates commit and workflow-run identifiers before issuing requests', async () => {
    const client = {
      get: vi.fn(),
      getPage: vi.fn(),
    } as unknown as GitHubClient;
    const adapter = createGitHubSourceAdapter({ owner: 'acme', repo: 'mochi', client, now, connection });

    await expect(
      adapter.getRecord({ providerKey: 'github', recordKind: 'commit', externalRecordId: 'not-a-sha' }),
    ).rejects.toMatchObject({ category: 'invalid-response' });
    await expect(
      adapter.getRecord({ providerKey: 'github', recordKind: 'workflow_run', externalRecordId: 'not-a-number' }),
    ).rejects.toMatchObject({ category: 'invalid-response' });
    expect(client.get).not.toHaveBeenCalled();
  });

  it('preserves permission failures when listing the repository record', async () => {
    const client = {
      get: vi.fn(async () => {
        throw new SourceAdapterError('permission-denied', 'Denied', { retryable: false });
      }),
      getPage: vi.fn(),
    } as unknown as GitHubClient;
    const adapter = createGitHubSourceAdapter({ owner: 'acme', repo: 'mochi', client, now, connection });

    const page = await adapter.listRecords({ recordKind: 'repository' });

    expect(page.failures).toMatchObject([{ category: 'permission-denied', retryable: false }]);
    expect(page.complete).toBe(false);
  });

  it('maps a GitHub commit to its exact SHA revision', async () => {
    const sha = 'a'.repeat(40);
    const payload = {
      sha,
      html_url: `https://github.com/acme/mochi/commit/${sha}`,
      commit: { message: 'Initial commit' },
    };
    const client = {
      get: vi.fn(async () => payload),
      getPage: vi.fn(),
    } as unknown as GitHubClient;
    const adapter = createGitHubSourceAdapter({ owner: 'acme', repo: 'mochi', client, now, connection });

    const result = await adapter.getRecord({
      providerKey: 'github',
      recordKind: 'commit',
      externalRecordId: sha,
    });

    expect(result).toMatchObject({
      status: 'observed',
      observation: {
        reference: { recordKind: 'commit', externalRecordId: sha },
        sourceRevision: sha,
        availability: 'available',
      },
    });
  });

  it('represents deleted and inaccessible resources as unavailable results', async () => {
    const missingClient = {
      get: vi.fn(async () => {
        throw new SourceAdapterError('not-found', 'Not found', { retryable: false });
      }),
      getPage: vi.fn(),
    } as unknown as GitHubClient;
    const deniedClient = {
      get: vi.fn(async () => {
        throw new SourceAdapterError('permission-denied', 'Denied', { retryable: false });
      }),
      getPage: vi.fn(),
    } as unknown as GitHubClient;

    const missing = await createGitHubSourceAdapter({
      owner: 'acme',
      repo: 'mochi',
      client: missingClient,
      now,
      connection,
    }).getRecord({ providerKey: 'github', recordKind: 'issue', externalRecordId: '17' });

    const denied = await createGitHubSourceAdapter({
      owner: 'acme',
      repo: 'mochi',
      client: deniedClient,
      now,
      connection,
    }).getRecord({ providerKey: 'github', recordKind: 'issue', externalRecordId: '17' });

    expect(missing).toMatchObject({ status: 'unavailable', availability: 'unknown' });
    expect(denied).toMatchObject({
      status: 'unavailable',
      availability: 'inaccessible',
      provenance: { endpoint: '/repos/acme/mochi/issues/17' },
    });
  });

  it('retrieves a check run by its provider-scoped numeric ID', async () => {
    const sha = 'c'.repeat(40);
    const payload = {
      id: 42,
      head_sha: sha,
      html_url: `https://github.com/acme/mochi/runs/42`,
      conclusion: 'success',
    };
    const client = {
      get: vi.fn(async () => payload),
      getPage: vi.fn(),
    } as unknown as GitHubClient;
    const adapter = createGitHubSourceAdapter({ owner: 'acme', repo: 'mochi', client, now, connection });

    const result = await adapter.getRecord({
      providerKey: 'github',
      recordKind: 'check_run',
      externalRecordId: '42',
    });

    expect(result).toMatchObject({
      status: 'observed',
      observation: {
        reference: { recordKind: 'check_run', externalRecordId: '42' },
        sourceRevision: sha,
        payload: { conclusion: 'success' },
      },
    });
  });


  it('does not advance an incremental cursor after a rate-limit failure', async () => {
    const client = {
      get: vi.fn(),
      getPage: vi.fn(async () => {
        throw new SourceAdapterError('rate-limited', 'Rate limited', {
          retryable: true,
          retryAfterMs: 30_000,
        });
      }),
    } as unknown as GitHubClient;
    const adapter = createGitHubSourceAdapter({ owner: 'acme', repo: 'mochi', client, now, connection });

    const page = await adapter.listChanges({
      recordKind: 'issue',
      cursor: 'opaque:current-page',
    });

    expect(page).toMatchObject({
      observations: [],
      complete: false,
      failures: [{ category: 'rate-limited', retryable: true, retryAfterMs: 30_000 }],
    });
    expect(page).not.toHaveProperty('nextCursor');
  });

  it('uses the opaque cursor instead of reconstructing it from since metadata', async () => {
    const { adapter, client } = adapterWithPage([issue(17)]);
    const cursor = 'https://api.github.com/repos/acme/mochi/issues?page=4';

    await adapter.listChanges({
      recordKind: 'issue',
      since: '2027-01-01T00:00:00.000Z',
      cursor,
    });

    expect(client.getPage).toHaveBeenCalledWith(cursor);
  });

  it('supports incremental commit enumeration with the provider since filter', async () => {
    const sha = 'd'.repeat(40);
    const client = {
      get: vi.fn(),
      getPage: vi.fn(async () => ({
        items: [{ sha, html_url: `https://github.com/acme/mochi/commit/${sha}` }],
      })),
    } as unknown as GitHubClient;
    const adapter = createGitHubSourceAdapter({ owner: 'acme', repo: 'mochi', client, now, connection });

    const page = await adapter.listChanges({
      recordKind: 'commit',
      since: '2027-01-01T00:00:00.000Z',
    });

    expect(client.getPage).toHaveBeenCalledWith(
      expect.stringContaining('since=2027-01-01T00%3A00%3A00.000Z'),
    );
    expect(page.observations[0]).toMatchObject({
      reference: { recordKind: 'commit', externalRecordId: sha },
      sourceRevision: sha,
    });
  });

  it('blocks reads when the connection is revoked', async () => {
    const { client } = adapterWithPage([]);
    const revokedConnection = { ...connection, accessState: 'revoked' as const };
    const adapter = createGitHubSourceAdapter({
      owner: 'acme',
      repo: 'mochi',
      client,
      now,
      connection: revokedConnection,
    });

    await expect(adapter.listRecords({ recordKind: 'issue' })).rejects.toMatchObject({
      category: 'permission-denied',
      retryable: false,
    });
    expect(client.getPage).not.toHaveBeenCalled();
  });

  it('rejects a connection whose provider does not match the adapter', () => {
    const { client } = adapterWithPage([]);
    expect(() =>
      createGitHubSourceAdapter({
        owner: 'acme',
        repo: 'mochi',
        client,
        now,
        connection: { ...connection, providerKey: 'other-provider' },
      }),
    ).toThrow('GitHub connection provider does not match the GitHub adapter.');
  });

  it('requires the read-verification capability for workflow evidence', async () => {
    const client = {
      get: vi.fn(),
      getPage: vi.fn(),
    } as unknown as GitHubClient;
    const restrictedConnection = SourceConnectionSchema.parse({
      ...connection,
      grantedCapabilities: ['read-records', 'list-changes'],
    });
    const adapter = createGitHubSourceAdapter({
      owner: 'acme',
      repo: 'mochi',
      client,
      now,
      connection: restrictedConnection,
    });

    await expect(
      adapter.getRecord({ providerKey: 'github', recordKind: 'workflow_run', externalRecordId: '9001' }),
    ).rejects.toMatchObject({ category: 'permission-denied' });
    expect(client.get).not.toHaveBeenCalled();
  });

  it('rejects malformed incremental timestamps before making a provider request', async () => {
    const { adapter, client } = adapterWithPage([]);

    await expect(
      adapter.listChanges({ recordKind: 'issue', since: 'not-a-date' }),
    ).rejects.toThrow('GitHub change timestamp must be ISO 8601.');
    expect(client.getPage).not.toHaveBeenCalled();
  });

  it('rejects invalid page sizes before making a provider request', async () => {
    const { adapter, client } = adapterWithPage([]);

    await expect(adapter.listRecords({ recordKind: 'issue', pageSize: 101 })).rejects.toThrow(
      'GitHub page size must be between 1 and 100.',
    );
    expect(client.getPage).not.toHaveBeenCalled();
  });

  it('uses the supplied since timestamp for incremental issue changes', async () => {
    const { adapter, client } = adapterWithPage([issue(17)]);
    const since = '2027-01-01T00:00:00.000Z';

    await adapter.listChanges({ recordKind: 'issue', since });

    expect(client.getPage).toHaveBeenCalledWith(
      expect.stringContaining(`since=${encodeURIComponent(since)}`),
    );
  });

  it('retrieves workflow-run evidence without treating it as an assessment', async () => {
    const payload = {
      id: 9001,
      html_url: 'https://github.com/acme/mochi/actions/runs/9001',
      updated_at: '2027-01-02T11:00:00Z',
      conclusion: 'success',
      head_sha: 'b'.repeat(40),
    };
    const client = {
      get: vi.fn(async () => payload),
      getPage: vi.fn(),
    } as unknown as GitHubClient;
    const adapter = createGitHubSourceAdapter({ owner: 'acme', repo: 'mochi', client, now, connection });

    const result = await adapter.getRecord({
      providerKey: 'github',
      recordKind: 'workflow_run',
      externalRecordId: '9001',
    });

    expect(result).toMatchObject({
      status: 'observed',
      observation: {
        reference: { recordKind: 'workflow_run', externalRecordId: '9001' },
        payload: { conclusion: 'success' },
      },
    });
  });
});
