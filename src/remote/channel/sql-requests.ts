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

type Entry = {
  target: SqlTarget;
  operation: RemoteSqlOperation;
  send: Send;
  result?: DatabaseResultView;
  staging?: SqlArtifactStaging;
  timer?: ReturnType<typeof setTimeout>;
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
  private pending = new PendingRequests<SqlReply>();
  private entries = new Map<string, Entry>();
  private completed = new Map<string, Completed>();

  request(target: SqlTarget, database: string, operation: RemoteSqlOperation, send: Send): Promise<SqlReply> {
    const request = target.request ?? randomUUID();
    this.entries.set(request, { target, operation, send });
    const result = this.pending.open(request);
    const frame: RemoteSqlRequestFrame = {
      type: 'sql-request', session: target.session, id: target.process, request, database, operation,
    };
    send(frame);
    this.rearm(request);
    return result;
  }

  resolve(frame: RemoteSqlReplyFrame): boolean {
    const entry = this.entries.get(frame.request);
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
        this.rearm(frame.request);
        return true;
      }
    }
    this.finish(frame.request);
    if (frame.result !== undefined) return this.pending.settle(frame.request, { result: frame.result });
    if (frame.error !== undefined) return this.pending.settle(frame.request, { error: frame.error });
    return this.pending.settle(frame.request, {});
  }

  acceptChunk(frame: RemoteSqlArtifactChunkFrame): boolean {
    const entry = this.entries.get(frame.request);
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
    if (outcome === 'accepted') { this.rearm(frame.request); return true; }
    const result = withArtifactPath(entry.result!, entry.staging.completedPath());
    this.finish(frame.request, true);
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
    for (const [request, entry] of this.entries) {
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
    for (const request of this.entries.keys()) this.finish(request);
    this.discardArtifacts();
    this.pending.settleAll(() => ({ value: { error: 'Remote connection lost.' } }));
  }

  private rearm(request: string): void {
    const entry = this.entries.get(request);
    if (entry === undefined) return;
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => this.failArtifact(request, 'Remote SQL request timed out.'), CAPTURE_REPLY_TIMEOUT_MS);
    entry.timer.unref?.();
  }

  private failArtifact(request: string, message: string): void {
    this.finish(request);
    this.pending.settle(request, { error: message });
  }

  private finish(request: string, keepArtifact = false): void {
    const entry = this.entries.get(request);
    if (entry === undefined) return;
    clearTimeout(entry.timer);
    if (keepArtifact && entry.staging !== undefined) {
      this.completed.set(stagingKey(entry.target, request), { target: entry.target, staging: entry.staging });
    } else {
      entry.staging?.discard();
    }
    this.entries.delete(request);
  }
}
