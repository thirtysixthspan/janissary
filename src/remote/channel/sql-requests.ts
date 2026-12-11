import { randomUUID } from 'node:crypto';
import type { DatabaseResultView } from '../../protocol.js';
import type {
  RemoteSqlArtifactAckFrame,
  RemoteSqlArtifactChunkFrame,
  RemoteSqlArtifactKind,
  RemoteSqlArtifactRequestFrame,
  RemoteSqlOperation,
  RemoteSqlReplyFrame,
  RemoteSqlRequestFrame,
} from '../sql-frames.js';
import { CAPTURE_REPLY_TIMEOUT_MS } from './capture.js';
import { PendingRequests } from './pending-requests.js';
import { SqlArtifactStaging } from './sql-artifact-staging.js';

export type SqlReply = { result?: DatabaseResultView; error?: string; stagedPath?: boolean };

export type SqlTarget = { session: string; process: string; request?: string };

type Send = (frame: RemoteSqlRequestFrame | RemoteSqlArtifactRequestFrame | RemoteSqlArtifactAckFrame) => void;

// The per-request state the shared primitive carries beside the settlement: where the request went,
// how its artifact transfer is staged, and how to talk back. `result` and `staging` fill in as the
// reply and its chunks arrive.
type Entry = {
  target: SqlTarget;
  operation: RemoteSqlOperation;
  send: Send;
  result?: DatabaseResultView;
  staging?: SqlArtifactStaging;
};

type Completed = { target: SqlTarget; staging: SqlArtifactStaging };

function stagingKey(target: SqlTarget, request: string): string {
  return JSON.stringify([target.session, target.process, request]);
}

function artifactFor(result: DatabaseResultView, operation: RemoteSqlOperation): { kind: RemoteSqlArtifactKind; name: string } | undefined {
  if (result.kind === 'export' && !result.error && result.path === '') {
    return { kind: operation.action === 'export' ? operation.format : 'csv', name: result.name };
  }
  if (result.kind === 'query' && !result.error && result.report?.file === '') {
    return { kind: 'result', name: 'result.txt' };
  }
  return undefined;
}

function withArtifactPath(result: DatabaseResultView, file: string): DatabaseResultView {
  if (result.kind === 'export') return { ...result, path: file };
  if (result.kind === 'query' && result.report !== undefined) return { ...result, report: { ...result.report, file } };
  return result;
}

export class RemoteSqlRequests {
  private pending = new PendingRequests<SqlReply, Entry>();
  private completed = new Map<string, Completed>();

  request(target: SqlTarget, database: string, operation: RemoteSqlOperation, send: Send): Promise<SqlReply> {
    const request = target.request ?? randomUUID();
    const result = this.pending.open(request, { target, operation, send }, {
      deadlineMs: CAPTURE_REPLY_TIMEOUT_MS,
      onTimeout: (id) => { this.failArtifact(id, 'Remote SQL request timed out.'); },
    });
    const frame: RemoteSqlRequestFrame = {
      type: 'sql-request', session: target.session, id: target.process, request, database, operation,
    };
    send(frame);
    return result;
  }

  resolve(frame: RemoteSqlReplyFrame): boolean {
    const entry = this.pending.meta(frame.request);
    if (entry === undefined) return false;
    if (frame.result !== undefined) {
      const artifact = artifactFor(frame.result, entry.operation);
      if (artifact) {
        entry.result = frame.result;
        entry.staging = new SqlArtifactStaging(artifact.name);
        entry.send({
          type: 'sql-artifact-request', session: entry.target.session, id: entry.target.process,
          request: frame.request, kind: artifact.kind, name: artifact.name,
        });
        this.pending.rearm(frame.request);
        return true;
      }
    }
    this.discardStaging(frame.request);
    if (frame.result !== undefined) return this.pending.settle(frame.request, { result: frame.result });
    if (frame.error !== undefined) return this.pending.settle(frame.request, { error: frame.error });
    return this.pending.settle(frame.request, {});
  }

  acceptChunk(frame: RemoteSqlArtifactChunkFrame): boolean {
    const entry = this.pending.meta(frame.request);
    if (entry?.staging === undefined || frame.id !== entry.target.process) return false;
    const outcome = entry.staging.accept(frame);
    if (outcome === 'invalid') {
      this.failArtifact(frame.request, 'Remote SQL artifact transfer failed.');
      return false;
    }
    entry.send({
      type: 'sql-artifact-ack', session: entry.target.session, id: entry.target.process,
      request: frame.request, index: frame.index,
    });
    if (outcome === 'accepted') { this.pending.rearm(frame.request); return true; }
    const result = withArtifactPath(entry.result!, entry.staging.completedPath());
    this.discardStaging(frame.request, true);
    this.pending.settle(frame.request, { result, stagedPath: true });
    return true;
  }

  artifactRequest(target: SqlTarget, kind: RemoteSqlArtifactKind, name: string, send: (frame: RemoteSqlArtifactRequestFrame) => void): void {
    if (target.request === undefined) return;
    send({ type: 'sql-artifact-request', session: target.session, id: target.process, request: target.request, kind, name });
  }

  artifactAck(target: SqlTarget, index: number, send: (frame: RemoteSqlArtifactAckFrame) => void): void {
    if (target.request === undefined) return;
    send({ type: 'sql-artifact-ack', session: target.session, id: target.process, request: target.request, index });
  }

  discard(process?: string): void {
    for (const [request, entry] of this.pending.snapshot()) {
      if (process !== undefined && entry.target.process !== process) continue;
      this.failArtifact(request, 'Remote connection lost.');
    }
  }

  discardArtifacts(process?: string): void {
    for (const [key, completed] of this.completed) {
      if (process !== undefined && completed.target.process !== process) continue;
      this.completed.delete(key);
      completed.staging.discard();
    }
  }

  settleAll(): void {
    this.discardArtifacts();
    this.pending.settleAll((_id, entry) => {
      entry.staging?.discard();
      return { value: { error: 'Remote connection lost.' } };
    });
  }

  private failArtifact(request: string, message: string): void {
    this.discardStaging(request);
    this.pending.settle(request, { error: message });
  }

  // Settle a request's staged bytes without removing the request itself: the settlement that
  // follows immediately is what removes it from the primitive. A completed transfer's staging
  // moves to `completed` instead of being discarded.
  private discardStaging(request: string, keepArtifact = false): void {
    const entry = this.pending.meta(request);
    if (entry === undefined) return;
    if (keepArtifact && entry.staging !== undefined) {
      this.completed.set(stagingKey(entry.target, request), { target: entry.target, staging: entry.staging });
    } else {
      entry.staging?.discard();
    }
  }
}
