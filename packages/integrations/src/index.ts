export {
  SourceAvailabilitySchema,
  SourceCapabilitySchema,
  SourceConnectionSchema,
  SourceFailureSchema,
  SourceObservationSchema,
  SourcePageSchema,
  SourceProviderSchema,
  SourceProvenanceSchema,
  SourceReadResultSchema,
  SourceRecordReferenceSchema,
  SourceUnavailableResultSchema,
} from './contracts.js';

export type {
  SourceAvailability,
  SourceCapability,
  SourceConnection,
  SourceFailure,
  SourceObservation,
  SourcePage,
  SourceProvider,
  SourceProvenance,
  SourceReadResult,
  SourceRecordReference,
  SourceUnavailableResult,
} from './contracts.js';

export type {
  SourceAdapter,
  SourceChangesRequest,
  SourceListRequest,
} from './adapter.js';
export { SourceAdapterError } from './errors.js';
export type { SourceAdapterErrorOptions, SourceAdapterErrorCategory } from './errors.js';

export { createGitHubClient } from './github/client.js';
export type {
  GitHubClient,
  GitHubClientOptions,
  GitHubPage,
} from './github/client.js';

export { createGitHubSourceAdapter } from './github/adapter.js';
export type { GitHubRecordKind, GitHubSourceAdapterOptions } from './github/adapter.js';
