import { describe, expect, it, vi } from 'vitest';
import { createGitHubClient } from './client.js';

function response(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(body), { status, headers });
}

describe('GitHub REST client', () => {
  it('uses GET and injects authorization only for the configured API origin', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => response({ id: 1 }));
    const client = createGitHubClient({
      fetch: fetcher as typeof fetch,
      getToken: () => 'secret-token',
    });

    await client.get('/repos/acme/project');

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0]?.[1]?.method).toBe('GET');
    expect(fetcher.mock.calls[0]?.[1]?.redirect).toBe('error');
    expect(new Headers(fetcher.mock.calls[0]?.[1]?.headers).get('authorization')).toBe(
      'Bearer secret-token',
    );
  });

  it('parses the next page link as an opaque cursor', async () => {
    const next = 'https://api.github.com/repos/acme/project/issues?page=2';
    const fetcher = vi.fn<typeof fetch>(async () =>
      response([{ id: 1 }], 200, { link: `<${next}>; rel="next"` }),
    );
    const client = createGitHubClient({ fetch: fetcher as typeof fetch });

    await expect(client.getPage('/repos/acme/project/issues')).resolves.toEqual({
      items: [{ id: 1 }],
      nextCursor: next,
    });
  });

  it('rejects cross-origin pagination links before making another request', async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      response([], 200, { link: '<https://attacker.example/collect>; rel="next"' }),
    );
    const client = createGitHubClient({
      fetch: fetcher as typeof fetch,
      getToken: () => 'secret-token',
    });

    await expect(client.getPage('/repos/acme/project/issues')).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('does not expose credentials in transport errors', async () => {
    const fetcher = vi.fn<typeof fetch>(async () => {
      throw new Error('request failed with Bearer secret-token');
    });
    const client = createGitHubClient({
      fetch: fetcher as typeof fetch,
      getToken: () => 'secret-token',
    });

    const error: unknown = await client
      .get('/repos/acme/project')
      .catch((value: unknown) => value);
    expect(error).toBeInstanceOf(Error);
    const message = error instanceof Error ? error.message : String(error);
    expect(message).toBe('GitHub request failed.');
    expect(message).not.toContain('secret-token');
  });

  it('maps rate limits and preserves retry-after metadata', async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      response(
        { message: 'API rate limit exceeded' },
        403,
        { 'x-ratelimit-remaining': '0', 'retry-after': '30' },
      ),
    );
    const client = createGitHubClient({ fetch: fetcher as typeof fetch });

    await expect(client.get('/repos/acme/project')).rejects.toMatchObject({
      category: 'rate-limited',
      retryable: true,
      retryAfterMs: 30_000,
    });
  });

  it('classifies HTTP 429 as retryable and rejects insecure API origins', async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      response({ message: 'Secondary rate limit' }, 429, { 'retry-after': '5' }),
    );
    const client = createGitHubClient({ fetch: fetcher as typeof fetch });

    await expect(client.get('/repos/acme/project')).rejects.toMatchObject({
      category: 'rate-limited',
      retryable: true,
      retryAfterMs: 5_000,
    });
    expect(() =>
      createGitHubClient({
        fetch: fetcher as typeof fetch,
        apiBaseUrl: 'http://api.github.com/',
      }),
    ).toThrow('GitHub API base URL must use HTTPS');
    expect(() =>
      createGitHubClient({
        fetch: fetcher as typeof fetch,
        apiBaseUrl: 'https://user:password@api.github.com/',
      }),
    ).toThrow('GitHub API base URL must not include credentials.');
  });

  it('classifies secondary 403 rate limits when Retry-After is supplied', async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      response(
        { message: 'Secondary rate limit' },
        403,
        { 'x-ratelimit-remaining': '50', 'retry-after': '7' },
      ),
    );
    const client = createGitHubClient({ fetch: fetcher as typeof fetch });

    await expect(client.get('/repos/acme/project')).rejects.toMatchObject({
      category: 'rate-limited',
      retryable: true,
      retryAfterMs: 7_000,
    });
  });

  it('maps missing resources and permission failures distinctly', async () => {
    const missingClient = createGitHubClient({
      fetch: vi.fn<typeof fetch>(async () => response({ message: 'Not Found' }, 404)) as typeof fetch,
    });
    const deniedClient = createGitHubClient({
      fetch: vi.fn<typeof fetch>(async () => response({ message: 'Forbidden' }, 403)) as typeof fetch,
    });

    await expect(missingClient.get('/repos/acme/project')).rejects.toMatchObject({
      category: 'not-found',
      retryable: false,
    });
    await expect(deniedClient.get('/repos/acme/project')).rejects.toMatchObject({
      category: 'permission-denied',
      retryable: false,
    });
  });
});
