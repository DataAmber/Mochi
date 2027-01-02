import { describe, expect, it } from 'vitest';
import {
  SourceConnectionSchema,
  SourceObservationSchema,
  SourcePageSchema,
  SourceProviderSchema,
  SourceReadResultSchema,
  SourceRecordIdentitySchema,
} from './contracts.js';

const reference = {
  providerKey: 'github',
  recordKind: 'issue',
  externalRecordId: '123',
  canonicalUrl: 'https://github.com/acme/project/issues/123',
};

const provenance = {
  providerKey: 'github',
  endpoint: '/repos/acme/project/issues/123',
};

describe('source integration contracts', () => {
  it('validates provider identity and declared read capabilities', () => {
    expect(
      SourceProviderSchema.parse({
        providerKey: 'github',
        displayName: 'GitHub',
        capabilities: ['read-records', 'list-changes'],
      }),
    ).toMatchObject({ providerKey: 'github', capabilities: ['read-records', 'list-changes'] });
  });

  it('validates connection metadata without requiring or accepting credentials', () => {
    expect(
      SourceConnectionSchema.parse({
        id: 'connection-1',
        providerKey: 'github',
        accessState: 'available',
        grantedCapabilities: ['read-records'],
      }),
    ).toMatchObject({ providerKey: 'github', accessState: 'available' });

    expect(() =>
      SourceConnectionSchema.parse({
        id: 'connection-1',
        providerKey: 'github',
        accessState: 'available',
        grantedCapabilities: ['read-records'],
        accessToken: 'must-not-be-persisted',
      }),
    ).toThrow();
  });

  it('requires provider-scoped source record identity', () => {
    expect(SourceRecordIdentitySchema.parse(reference)).toEqual(reference);
    expect(() =>
      SourceRecordIdentitySchema.parse({ recordKind: 'issue', externalRecordId: '123' }),
    ).toThrow();
  });

  it('requires retrieval time and provenance while allowing an unknown revision', () => {
    const observation = SourceObservationSchema.parse({
      reference,
      retrievedAt: '2027-01-02T10:00:00.000Z',
      provenance,
      availability: 'available',
      payload: { title: 'Example' },
    });

    expect(observation).not.toHaveProperty('sourceRevision');
    expect(observation.retrievedAt).toBe('2027-01-02T10:00:00.000Z');
  });

  it('represents deleted and inaccessible records as unavailable results', () => {
    expect(
      SourceReadResultSchema.parse({
        status: 'unavailable',
        reference,
        availability: 'deleted',
        retrievedAt: '2027-01-02T10:00:00.000Z',
        provenance,
        retryable: false,
      }),
    ).toMatchObject({ status: 'unavailable', availability: 'deleted' });

    expect(
      SourceReadResultSchema.parse({
        status: 'unavailable',
        reference,
        availability: 'inaccessible',
        retrievedAt: '2027-01-02T10:00:00.000Z',
        provenance,
        retryable: true,
        retryAfterMs: 1000,
      }),
    ).toMatchObject({ status: 'unavailable', availability: 'inaccessible' });
  });

  it('preserves partial page failures and opaque cursors', () => {
    expect(
      SourcePageSchema.parse({
        observations: [],
        failures: [{ category: 'rate-limited', message: 'Retry later', retryable: true }],
        complete: false,
      }),
    ).toMatchObject({ complete: false });
  });

  it('only advances an opaque cursor after a fully processed page', () => {
    expect(
      SourcePageSchema.parse({
        observations: [],
        failures: [],
        nextCursor: 'opaque:provider-cursor',
        complete: true,
      }),
    ).toMatchObject({ nextCursor: 'opaque:provider-cursor', complete: true });
  });

  it('does not advance a page cursor when item failures are present', () => {
    expect(() =>
      SourcePageSchema.parse({
        observations: [],
        failures: [{ category: 'rate-limited', message: 'Retry later', retryable: true }],
        nextCursor: 'opaque:must-not-advance',
        complete: false,
      }),
    ).toThrow();
  });

  it('does not allow unavailable records to masquerade as observations', () => {
    expect(() =>
      SourceObservationSchema.parse({
        reference,
        retrievedAt: '2027-01-02T10:00:00.000Z',
        provenance,
        availability: 'deleted',
        payload: {},
      }),
    ).toThrow();
  });
});
