import type { DatabaseGridQuery, DatabaseResultView } from '../protocol.js';

export type RemoteSqlOperation =
  | { action: 'create' }
  | { action: 'schema' }
  | { action: 'query'; query: DatabaseGridQuery }
  | { action: 'run'; sql: string; returnsRows: boolean }
  | { action: 'updateCell'; row: string; column: string; value: string | null }
  | { action: 'insertRow'; object: string; cells: { column: string; value: string | null }[] }
  | { action: 'deleteRow'; row: string }
  | { action: 'export'; query: DatabaseGridQuery; format: 'csv' | 'json' };

export type RemoteSqlRequestFrame = {
  type: 'sql-request';
  session: string;
  id: string;
  request: string;
  database: string;
  operation: RemoteSqlOperation;
};

export type RemoteSqlReplyFrame = { type: 'sql-reply'; id: string; request: string } & (
  | { result: DatabaseResultView; error?: never }
  | { error: string; result?: never }
  | { result?: never; error?: never }
);

export type RemoteStoreReadyFrame = { type: 'store-ready'; id: string; store: string };

export const SQL_ARTIFACT_CHUNK_BYTES = 64 * 1024;
export const SQL_ARTIFACT_MAX_BYTES = 64 * 1024 * 1024;

export type RemoteSqlArtifactKind = 'csv' | 'json' | 'result';

export type RemoteSqlArtifactRequestFrame = {
  type: 'sql-artifact-request';
  session: string;
  id: string;
  request: string;
  kind: RemoteSqlArtifactKind;
  name: string;
};

export type RemoteSqlArtifactChunkFrame = {
  type: 'sql-artifact-chunk';
  id: string;
  request: string;
  index: number;
  total: number;
  length: number;
  bytes: string;
  final: boolean;
};

export type RemoteSqlArtifactAckFrame = {
  type: 'sql-artifact-ack';
  session: string;
  id: string;
  request: string;
  index: number;
};

export type SqlClientFrames =
  | RemoteSqlRequestFrame
  | RemoteSqlArtifactRequestFrame
  | RemoteSqlArtifactAckFrame;

export type SqlServerFrames =
  | RemoteStoreReadyFrame
  | RemoteSqlReplyFrame
  | RemoteSqlArtifactChunkFrame;
