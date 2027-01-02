import { SourceAdapterError } from '../errors.js';

export function createGitHubResponseError(response: Response): SourceAdapterError {
  const status = response.status;
  const retryAfterMs = readRetryAfterMs(response.headers);
  const remaining = response.headers.get('x-ratelimit-remaining');

  if (status === 429 || (status === 403 && (remaining === '0' || response.headers.has('retry-after')))) {
    return new SourceAdapterError('rate-limited', `GitHub rate limit response (${status}).`, {
      retryable: true,
      ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
    });
  }

  if (status === 401 || status === 403) {
    return new SourceAdapterError('permission-denied', `GitHub denied access (${status}).`, {
      retryable: false,
    });
  }

  if (status === 404) {
    return new SourceAdapterError('not-found', 'GitHub resource was not found.', {
      retryable: false,
    });
  }

  if (status === 408 || status === 425 || status >= 500) {
    return new SourceAdapterError('transport', `GitHub server error (${status}).`, {
      retryable: true,
      ...(retryAfterMs === undefined ? {} : { retryAfterMs }),
    });
  }

  return new SourceAdapterError('invalid-response', `GitHub returned an unexpected status (${status}).`, {
    retryable: false,
  });
}

function readRetryAfterMs(headers: Headers): number | undefined {
  const retryAfter = headers.get('retry-after');
  if (retryAfter !== null) {
    const seconds = Number(retryAfter);
    if (retryAfter.trim().length > 0 && Number.isFinite(seconds) && seconds >= 0) {
      const milliseconds = Math.ceil(seconds * 1000);
      return Number.isSafeInteger(milliseconds) ? milliseconds : undefined;
    }

    const retryAt = Date.parse(retryAfter);
    if (Number.isFinite(retryAt)) {
      const milliseconds = Math.max(0, retryAt - Date.now());
      return Number.isSafeInteger(milliseconds) ? milliseconds : undefined;
    }
  }

  const reset = headers.get('x-ratelimit-reset');
  if (reset !== null) {
    const resetAt = Number(reset);
    if (Number.isFinite(resetAt) && resetAt >= 0) {
      const milliseconds = Math.max(0, resetAt * 1000 - Date.now());
      return Number.isSafeInteger(milliseconds) ? milliseconds : undefined;
    }
  }

  return undefined;
}
