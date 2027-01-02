import { describe, expect, it, vi } from 'vitest';
import { SourceConnectionSchema } from './contracts.js';
import { SourceProviderSchema } from './contracts.js';
import type { SourceAdapter } from './adapter.js';
import { SourceAdapterError } from './errors.js';

const provider = SourceProviderSchema.parse({
  providerKey: 'github',
  displayName: 'GitHub',
  capabilities: ['read-records', 'list-changes'],
});
const connection = SourceConnectionSchema.parse({
  id: 'github-connection',
  providerKey: 'github',
  accessState: 'available',
  grantedCapabilities: ['read-records', 'list-changes'],
});

describe('source adapter boundary', () => {
  it('exposes only read operations', () => {
    const adapter = {
      provider,
      connection,
      getRecord: vi.fn(),
      listRecords: vi.fn(),
      listChanges: vi.fn(),
    } satisfies SourceAdapter;

    expect(Object.keys(adapter).sort()).toEqual([
      'connection',
      'getRecord',
      'listChanges',
      'listRecords',
      'provider',
    ]);
    expect(adapter).not.toHaveProperty('writeRecord');
  });

  it('preserves retry classification and retry-after metadata', () => {
    const error = new SourceAdapterError('rate-limited', 'GitHub rate limit reached', {
      retryable: true,
      retryAfterMs: 30_000,
    });

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('SourceAdapterError');
    expect(error.category).toBe('rate-limited');
    expect(error.retryable).toBe(true);
    expect(error.retryAfterMs).toBe(30_000);
  });

  it('supports permanent permission failures without retry metadata', () => {
    const error = new SourceAdapterError('permission-denied', 'Access denied', {
      retryable: false,
    });

    expect(error.category).toBe('permission-denied');
    expect(error.retryable).toBe(false);
    expect(error.retryAfterMs).toBeUndefined();
  });
});
