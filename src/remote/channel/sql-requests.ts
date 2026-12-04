import { randomUUID } from 'node:crypto';
import type { DatabaseResultView } from '../../protocol.js';
import type {
  RemoteSqlArtifactAckFrame,
  RemoteSqlArtifactRequestFrame,
  RemoteSqlArtifactKind,
  RemoteSqlOperation,
  RemoteSqlReplyFrame,
  RemoteSqlRequestFrame,
} from '../sql-frames.js';
import { PendingRequests } from './pending-requests.js';

export type SqlReply = { result?: DatabaseResultView; error?: string };

export type SqlTarget = { session: string; process: string; request?: string };

type Send = (frame: RemoteSqlRequestFrame) => void;

export class RemoteSqlRequests {
  private pending = new PendingRequests<SqlReply>();

  request(target: SqlTarget, database: string, operation: RemoteSqlOperation, send: Send): Promise<SqlReply> {
    const request = target.request ?? randomUUID();
    const result = this.pending.open(request);
    const frame: RemoteSqlRequestFrame = {
      type: 'sql-request', session: target.session, id: target.process, request, database, operation,
    };
    send(frame);
    return result;
  }

  resolve(frame: RemoteSqlReplyFrame): boolean {
    if ('result' in frame) return this.pending.settle(frame.request, { result: frame.result });
    if ('error' in frame) return this.pending.settle(frame.request, { error: frame.error });
    return this.pending.settle(frame.request, {});
  }

  artifactRequest(target: SqlTarget, kind: RemoteSqlArtifactKind, name: string, send: (frame: RemoteSqlArtifactRequestFrame) => void): void {
    if (target.request === undefined) return;
    send({ type: 'sql-artifact-request', session: target.session, id: target.process, request: target.request, kind, name });
  }

  artifactAck(target: SqlTarget, index: number, send: (frame: RemoteSqlArtifactAckFrame) => void): void {
    if (target.request === undefined) return;
    send({ type: 'sql-artifact-ack', session: target.session, id: target.process, request: target.request, index });
  }

  settleAll(): void {
    this.pending.settleAll(() => ({ value: { error: 'Remote connection lost.' } }));
  }
}
