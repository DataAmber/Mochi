import { SourceAdapterError } from '../errors.js';
import { createGitHubResponseError } from './errors.js';

export interface GitHubClientOptions {
  readonly fetch: typeof fetch;
  readonly getToken?: () => string | undefined | Promise<string | undefined>;
  readonly apiBaseUrl?: string;
  readonly apiVersion?: string;
}

export interface GitHubPage<T> {
  readonly items: T[];
  readonly nextCursor?: string;
}

export interface GitHubClient {
  get<T>(pathOrUrl: string): Promise<T>;
  getPage<T>(pathOrUrl: string): Promise<GitHubPage<T>>;
}

interface GitHubResponse<T> {
  readonly response: Response;
  readonly data: T;
}

export function createGitHubClient(options: GitHubClientOptions): GitHubClient {
  const apiBase = new URL(options.apiBaseUrl ?? 'https://api.github.com/');
  if (apiBase.username || apiBase.password) {
    throw new TypeError('GitHub API base URL must not include credentials.');
  }
  if (apiBase.protocol !== 'https:' || apiBase.search || apiBase.hash) {
    throw new TypeError('GitHub API base URL must use HTTPS and cannot include a query or fragment.');
  }
  const basePath = apiBase.pathname.endsWith('/') ? apiBase.pathname : `${apiBase.pathname}/`;
  const apiOrigin = apiBase.origin;
  const fetcher = options.fetch;

  function resolveApiUrl(pathOrUrl: string): URL {
    const url = /^https?:\/\//i.test(pathOrUrl)
      ? new URL(pathOrUrl)
      : new URL(pathOrUrl.replace(/^\/+/, ''), `${apiOrigin}${basePath}`);

    if (url.origin !== apiOrigin || !url.pathname.startsWith(basePath)) {
      throw new SourceAdapterError(
        'invalid-response',
        'GitHub API URL is outside the configured API origin.',
        { retryable: false },
      );
    }

    return url;
  }

  async function request<T>(pathOrUrl: string): Promise<GitHubResponse<T>> {
    const url = resolveApiUrl(pathOrUrl);
    const headers = new Headers({
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': options.apiVersion ?? '2022-11-28',
    });

    if (options.getToken) {
      let token: string | undefined;
      try {
        token = await options.getToken();
      } catch {
        throw new SourceAdapterError(
          'permission-denied',
          'GitHub authentication could not be resolved.',
          { retryable: false },
        );
      }

      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
    }

    let response: Response;
    try {
      response = await fetcher(url, { method: 'GET', headers, redirect: 'error' });
    } catch {
      throw new SourceAdapterError('transport', 'GitHub request failed.', {
        retryable: true,
      });
    }

    if (!response.ok) {
      throw createGitHubResponseError(response);
    }

    let data: T;
    try {
      data = (await response.json()) as T;
    } catch {
      throw new SourceAdapterError('invalid-response', 'GitHub returned invalid JSON.', {
        retryable: false,
      });
    }

    return { response, data };
  }

  return {
    async get<T>(pathOrUrl: string): Promise<T> {
      const result = await request<T>(pathOrUrl);
      return result.data;
    },

    async getPage<T>(pathOrUrl: string): Promise<GitHubPage<T>> {
      const result = await request<unknown>(pathOrUrl);
      if (!Array.isArray(result.data)) {
        throw new SourceAdapterError('invalid-response', 'GitHub page response was not an array.', {
          retryable: false,
        });
      }

      const nextCursor = parseNextCursor(result.response.headers.get('link'));
      if (nextCursor !== undefined) {
        resolveApiUrl(nextCursor);
      }

      return {
        items: result.data as T[],
        ...(nextCursor === undefined ? {} : { nextCursor }),
      };
    },
  };
}

function parseNextCursor(linkHeader: string | null): string | undefined {
  if (!linkHeader) {
    return undefined;
  }

  const nextLink = linkHeader
    .split(',')
    .map((part) => part.trim())
    .find((part) => /;\s*rel="?next"?\s*(?:;|$)/i.test(part));

  if (!nextLink) {
    return undefined;
  }

  const match = nextLink.match(/^<([^>]+)>/);
  if (!match?.[1]) {
    throw new SourceAdapterError('invalid-response', 'GitHub returned a malformed pagination link.', {
      retryable: false,
    });
  }

  return match[1];
}
