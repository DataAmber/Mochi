import type {
  SourceConnection,
  SourcePage,
  SourceProvider,
  SourceReadResult,
  SourceRecordIdentity,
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
  readonly connection: SourceConnection;
  getRecord(reference: SourceRecordIdentity): Promise<SourceReadResult<TPayload>>;
  listRecords(request: SourceListRequest): Promise<SourcePage<TPayload>>;
  listChanges(request: SourceChangesRequest): Promise<SourcePage<TPayload>>;
}
