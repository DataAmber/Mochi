import type {
  SourcePage,
  SourceProvider,
  SourceReadResult,
  SourceRecordReference,
} from './contracts.js';

export interface SourceListRequest {
  readonly recordKind: string;
  readonly cursor?: string;
  readonly pageSize?: number;
}

export interface SourceChangesRequest {
  readonly recordKind: string;
  readonly since?: string;
  readonly cursor?: string;
  readonly pageSize?: number;
}

export interface SourceAdapter<TPayload = unknown> {
  readonly provider: SourceProvider;
  getRecord(reference: SourceRecordReference): Promise<SourceReadResult<TPayload>>;
  listRecords(request: SourceListRequest): Promise<SourcePage<TPayload>>;
  listChanges(request: SourceChangesRequest): Promise<SourcePage<TPayload>>;
}
