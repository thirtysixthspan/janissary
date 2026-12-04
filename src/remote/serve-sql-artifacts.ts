import { createReadStream, statSync, type ReadStream } from 'node:fs';
import path from 'node:path';
import type { DatabaseResultView } from '../protocol.js';
import { withholdRemotePaths } from '../protocol/database.js';
import type { ServerFrame } from './protocol-frames.js';
import {
  SQL_ARTIFACT_CHUNK_BYTES,
  type RemoteSqlArtifactAckFrame,
  type RemoteSqlArtifactKind,
  type RemoteSqlArtifactRequestFrame,
} from './sql-frames.js';

type Emit = (frame: ServerFrame) => void;
type Transfer = {
  path: string;
  name: string;
  kind: RemoteSqlArtifactKind;
  pendingAck: number | undefined;
  ack: (() => void) | undefined;
  stream: ReadStream | undefined;
};

const transfers = new Map<string, Transfer>();

function key(process: string, request: string): string { return `${process}\u{0}${request}`; }

function artifactOf(result: DatabaseResultView): { path: string; name: string; kind: RemoteSqlArtifactKind } | undefined {
  if (result.kind === 'export' && !result.error && result.path) {
    const kind = path.extname(result.path).toLowerCase() === '.json' ? 'json' : 'csv';
    return { path: result.path, name: result.name, kind };
  }
  if (result.kind === 'query' && !result.error && result.report?.file) {
    return { path: result.report.file, name: path.basename(result.report.file), kind: 'result' };
  }
  return undefined;
}

export function emitSqlResult(process: string, result: DatabaseResultView, emit: Emit): void {
  const artifact = artifactOf(result);
  if (artifact) {
    transfers.set(key(process, result.requestId), { ...artifact, pendingAck: undefined, ack: undefined, stream: undefined });
  }
  emit({ type: 'sql-reply', id: process, request: result.requestId, result: withholdRemotePaths(result) });
}

function waitForAck(transfer: Transfer): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  transfer.ack = resolve;
  return promise;
}

export async function startSqlArtifact(frame: RemoteSqlArtifactRequestFrame, emit: Emit): Promise<void> {
  const id = key(frame.id, frame.request);
  const transfer = transfers.get(id);
  if (transfer === undefined || transfer.kind !== frame.kind) return;
  let size: number;
  try { size = statSync(transfer.path).size; } catch { transfers.delete(id); return; }
  const total = Math.max(1, Math.ceil(size / SQL_ARTIFACT_CHUNK_BYTES));
  const stream = createReadStream(transfer.path, { highWaterMark: SQL_ARTIFACT_CHUNK_BYTES });
  transfer.stream = stream;
  let index = 0;
  try {
    for await (const data of stream) {
      let buffer = data as Buffer;
      while (buffer.length > 0 && index < total) {
        const slice = buffer.subarray(0, SQL_ARTIFACT_CHUNK_BYTES);
        buffer = buffer.subarray(SQL_ARTIFACT_CHUNK_BYTES);
        transfer.pendingAck = index;
        emit({
          type: 'sql-artifact-chunk', id: frame.id, request: frame.request,
          index, total, length: slice.length, bytes: slice.toString('base64'), final: index === total - 1,
        });
        await waitForAck(transfer);
        index += 1;
      }
    }
  } catch {
    return;
  } finally {
    transfer.ack = undefined;
    stream.destroy();
    transfers.delete(id);
  }
}

export function ackSqlArtifact(frame: RemoteSqlArtifactAckFrame): void {
  const transfer = transfers.get(key(frame.id, frame.request));
  if (transfer === undefined || frame.index !== transfer.pendingAck) return;
  transfer.pendingAck = undefined;
  const resume = transfer.ack;
  transfer.ack = undefined;
  resume?.();
}

export function cancelSqlArtifacts(process?: string): void {
  for (const [id, transfer] of transfers) {
    if (process !== undefined && id.slice(0, id.indexOf('\u{0}')) !== process) continue;
    const resume = transfer.ack;
    transfer.ack = undefined;
    resume?.();
    transfer.stream?.destroy();
    transfers.delete(id);
  }
}
