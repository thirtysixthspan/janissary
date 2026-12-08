import type { AgentSnapshot } from '../../agent/types.js';
import type { ClientFrame, RemoteFrame } from '../protocol-frames.js';
import type { RemoteRunCloneAction } from '../run-clone-frames.js';
import type { RemoteSqlArtifactChunkFrame, RemoteSqlOperation } from '../sql-frames.js';
import { RemoteAgentRequests } from './agent-requests.js';
import type { CaptureRequestTracker, CaptureResult } from './capture.js';
import { RemoteSqlRequests, type SqlReply, type SqlTarget } from './sql-requests.js';

export class ChannelRequests {
  private agents = new RemoteAgentRequests();
  private sql = new RemoteSqlRequests();

  constructor(private captures: CaptureRequestTracker) {}

  capture(id: string, session: string, send: (frame: Extract<ClientFrame, { type: 'capture-request' }>) => void, origin?: string): Promise<CaptureResult> {
    return this.captures.request(id, session, send, origin);
  }

  agent(attached: boolean, task: string, skills: string[], send: (frame: ClientFrame) => void, workspace?: string): Promise<AgentSnapshot> {
    if (!attached) return Promise.reject(new Error('Remote connection unavailable.'));
    return this.agents.request(task, skills, send, workspace);
  }

  clone(attached: boolean, action: RemoteRunCloneAction, label: string, send: (frame: ClientFrame) => void): Promise<string | undefined> {
    if (!attached) return Promise.reject(new Error('Remote connection unavailable.'));
    return this.agents.runClone(action, label, send);
  }

  sqlRequest(attached: boolean, target: SqlTarget, database: string, operation: RemoteSqlOperation, send: (frame: ClientFrame) => void): Promise<SqlReply> {
    if (!attached) return Promise.reject(new Error('Remote connection unavailable.'));
    return this.sql.request(target, database, operation, (frame) => { send(frame); });
  }

  sqlArtifactChunk(frame: RemoteSqlArtifactChunkFrame): void { this.sql.acceptChunk(frame); }

  discardSqlArtifacts(process?: string): void {
    this.sql.discard(process);
    this.sql.discardArtifacts(process);
  }

  resolve(frame: RemoteFrame): boolean {
    if (frame.type === 'agent-resolve-result' || frame.type === 'run-clone-result') {
      this.agents.resolve(frame);
      return true;
    }
    if (frame.type === 'sql-reply') return this.sql.resolve(frame);
    return false;
  }

  settleAll(message: string): void {
    this.captures.settleAll();
    this.agents.failAll(message);
    this.sql.settleAll();
  }
}
