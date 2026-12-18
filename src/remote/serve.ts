import type { WorkspaceManager } from '../workspace/manager.js';
import { decodeFrame, encodeHandshake } from './protocol.js';
import type { ClientFrame, ServerFrame } from './protocol-frames.js';
import { drainFrames } from './frame/lines.js';
import type { RootOfferRun } from './serve-root-offer.js';
import { rootForProvision, rootForRelay, settleRoot, startPeer, type SettledRoot } from './serve-root-settle.js';
import { provisionRemoteWorkspace, type ProvisionedWorkspace } from './serve-provision.js';
import { randomUUID } from 'node:crypto';
import type { Socket } from 'node:net';
import { relayPeer, type DetachedPeer } from './serve-detach.js';
import { answerCaptureRequest } from './serve-detach-query.js';
import { RemoteTranscriptFollow } from './serve-transcript.js';
import { dispatchAcpFrame } from './serve-acp-frames.js';
import { writeFrame } from './serve-write.js';
import { answerSqlRequest, settleSqlRequests } from './serve-sql.js';
import { ackSqlArtifact, cancelSqlArtifacts, startSqlArtifact } from './serve-sql-artifacts.js';
import { tearDownTargets } from './serve-shutdown.js';

// `janus remote-serve [<project-dir>]`: the far end of a remote janissary session. It runs attached
// inside an ordinary ssh session, takes no instance lock, starts no HTTP server, opens no window,
// and writes nothing to `.janissary/logs/activity/`. Its capability surface is deliberately closed — it will
// not open tabs, serve files, run anything outside the workspace it provisions, or accept a frame
// outside the union.

type ProvisionFrame = Extract<ClientFrame, { type: 'provision' }>;

export type RemoteServerOptions = {
  // The root-dependent setup (`settleRoot`), injectable so a test can settle a root without loading
  // this process's config or trusting a workspace in the real home directory.
  settle?: (root: string) => WorkspaceManager;
  // The remote user's home directory, for the root classifier and the clone lock.
  home?: string;
};

export class RemoteServer {
  private root: string | undefined;
  private workspaces: WorkspaceManager | undefined;
  // The provisioned far-side workspace owns its processes, navigators, ACP holder and run clones
  // together, so every consumer reads one owner rather than four fields that could drift apart.
  private provisioned: ProvisionedWorkspace | undefined;
  private transcripts = new RemoteTranscriptFollow((frame) => this.emit(frame));
  private buffer = '';
  private stopping = false;
  private listening = false;
  private offer: RootOfferRun | undefined;
  readonly sessionId = randomUUID();
  private peer: DetachedPeer | undefined;
  private relay: Socket | undefined;
  // A terminate attach is never relayed: what the local side sends after it is dropped, not written
  // into a parked peer that may speak another protocol version.
  private terminating = false;
  private disconnectedAt?: number;

  constructor(
    private pathArgument: string | undefined,
    private emit: (frame: ServerFrame) => void = writeFrame,
    private exit: (code: number) => void = (code) => process.exit(code),
    private options: RemoteServerOptions = {},
  ) {}

  // The handshake goes out at once and carries no root: the root is settled by the first frame that
  // needs one, and until then there is no peer, so frames are written straight to stdout.
  listen(): void {
    this.listening = true;
    process.stdout.write(`${encodeHandshake(this.sessionId)}\n`);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk: string) => { this.receive(chunk); });
    process.stdin.on('end', () => { this.detach(); });
    process.stdin.on('error', () => this.detach());
    process.stdout.on('error', () => this.detach());
    process.stdout.on('close', () => this.detach());
    process.stdin.resume();
  }

  // Everything the local side wrote, in arrival order. Newline-delimited, so a frame split across
  // two reads is buffered until it is complete.
  receive(chunk: string): void {
    if (this.relay) { if (!this.terminating) this.relay.write(chunk); return; }
    this.buffer = drainFrames(this.buffer + chunk, (line) => this.dispatch(line));
  }

  // Kill every process this server started and remove its workspace clone, then exit. A pending
  // clone offer goes first: an unanswered prompt is declined, and a running root clone is killed and
  // its partial folder removed.
  async shutdown(code: number): Promise<void> {
    if (this.stopping) return;
    this.stopping = true;
    cancelSqlArtifacts();
    const settled = settleSqlRequests();
    if (settled !== undefined) await settled;
    return tearDownTargets({
      cancelOffer: () => this.offer?.cancel(),
      disposePeer: () => this.peer?.dispose(),
      destroyRelay: () => this.relay?.destroy(),
      disposeTranscripts: () => this.transcripts.dispose(),
      disposeFiles: () => this.provisioned?.files.dispose(),
      killProcesses: () => this.provisioned?.processes.killAll(),
      stopRunClones: () => this.provisioned?.runClones.stop(),
      disposeAcp: () => this.provisioned?.acp.dispose() ?? true,
    }, code, this.workspaces, this.exit);
  }

  // Every way this server can refuse or fail reaches the local side the same way: the placeholder
  // tab's `provisionError`, then an auto-close.
  private refuse(message: string): void {
    this.emit({ type: 'workspace-failed', message });
  }

  private dispatch(line: string): void {
    const frame = decodeFrame(line);
    if (!('type' in frame)) { this.refuse(frame.error); return; }
    if (dispatchAcpFrame(frame, this.provisioned, (f) => this.emit(f))) return;
    switch (frame.type) {
    case 'attach': { this.attach(frame); return; }
    // Answered before the workspace exists too, with an empty list: a peer that has not provisioned
    // is holding nothing, which is a fact worth stating rather than a refusal to explain.
    case 'session-state': {
      this.emit({ type: 'session-state-result', processes: this.provisioned?.processes.states() ?? [] });
      return;
    }
    case 'shutdown': { this.shutdown(0); return; }
    case 'provision': { void this.provision(frame); return; }
    case 'clone-answer': { if (!this.offer?.answer(frame.accept)) this.refuse('Unexpected remote frame "clone-answer".'); return; }
    case 'spawn': { void this.spawn(frame); return; }
    // Retained before it is delivered, so what the peer replays is in the order it saw the two
    // directions — which is what pairs a command with the output it produced.
    case 'input': { this.peer?.input(frame); this.provisioned?.processes.humanInput(frame.id, frame.data); return; }
    case 'resize': { this.provisioned?.processes.resize(frame.id, frame.cols, frame.rows); return; }
    case 'kill': { this.provisioned?.processes.kill(frame.id); return; }
    case 'resume-ack': { this.provisioned?.processes.resumeDelivered(frame.id); return; }
    case 'mcp-result': { this.provisioned?.processes.mcpResult(frame); return; }
    case 'capture-request': { answerCaptureRequest(frame, this.provisioned?.processes, this.lookupRoot(frame.origin), (f) => this.emit(f)); return; }
    case 'sql-request': { answerSqlRequest(frame, this.provisioned?.processes, (f) => this.emit(f), !this.stopping); return; }
    case 'sql-artifact-request': { void startSqlArtifact(frame, (f) => this.emit(f)); return; }
    case 'sql-artifact-ack': { ackSqlArtifact(frame); return; }
    case 'filesystem-open': {
      if (!this.provisioned) { this.refuse('No remote workspace has been provisioned.'); return; }
      this.provisioned.files.open(frame.session, frame.root);
      return;
    }
    case 'filesystem-close': { this.provisioned?.files.close(frame.session); return; }
    case 'filesystem-request': {
      if (!this.provisioned) { this.refuse('No remote workspace has been provisioned.'); return; }
      this.provisioned.files.request(frame);
      return;
    }
    case 'models-catalog': { this.provisioned?.delegation.updateCatalog(frame.catalog); return; }
    default: { this.refuse(`Unexpected remote frame "${frame.type}".`); }
    }
  }

  // The root a relaying process reaches a parked peer through: this server's own once settled, and
  // otherwise the one the frame's origin classifies to.
  private lookupRoot(origin: string | undefined): string | undefined {
    return this.root ?? rootForRelay(this.pathArgument, origin, this.options.home);
  }

  // A parked peer's record cannot exist without a root, so no root answers as a missing session does.
  private attach(frame: Extract<ClientFrame, { type: 'attach' }>): void {
    const root = this.provisioned ? undefined : this.lookupRoot(frame.origin);
    if (root === undefined) { this.emit({ type: 'attach-result', accepted: false }); return; }
    this.terminating = frame.terminate === true;
    this.relay = relayPeer(root, frame.session, (data) => { process.stdout.write(data); }, (terminated) => {
      if (terminated) this.emit({ type: 'attach-result', accepted: false });
      this.shutdown(terminated ? 0 : 1);
    }, frame.restore, frame.terminate);
  }

  // Settle the root if this is the first provision (see `serve-root-settle.ts`), then check the
  // label and clone the root's `origin` under it (see `serve-provision.ts`).
  private async provision(frame: ProvisionFrame): Promise<void> {
    let cloned: SettledRoot['cloned'];
    if (!this.workspaces) {
      if (this.offer) return;
      const settled = await rootForProvision(frame, {
        pathArgument: this.pathArgument, home: this.options.home, emit: (f) => this.emit(f),
        offering: (run) => { this.offer = run; }, stopping: () => this.stopping,
      });
      if (!settled || !await this.settleAt(settled.root)) return;
      cloned = settled.cloned;
    }
    const workspaces = this.workspaces;
    if (!workspaces) return;
    await provisionRemoteWorkspace({
      emit: (f) => this.emit(f),
      workspaces,
      peer: this.peer,
      idle: () => !this.provisioned && !this.stopping,
      stopping: () => this.stopping,
      provisioned: (workspace) => {
        this.provisioned = workspace;
        workspace.processes.linkChanged(this.disconnectedAt);
      },
      followTranscript: (id, harness, dir, sessionId) => { this.transcripts.follow(id, harness, dir, sessionId); },
      forgetTranscript: (id) => { this.transcripts.forget(id); },
    }, frame.label, frame.tokens ?? {}, frame.identity ?? {}, cloned, frame.depth, frame.catalog);
  }

  // Run the root-dependent setup, then start the detached peer and route every frame through it —
  // only while listening on a real transport, since only then is there a session to park.
  private async settleAt(root: string): Promise<boolean> {
    this.root = root;
    this.workspaces = (this.options.settle ?? settleRoot)(root);
    if (!this.listening) return true;
    this.peer = await startPeer(root, this.sessionId, (data) => this.receive(data), () => this.shutdown(0),
      (id) => this.provisioned?.processes.latestCapture(id), () => this.provisioned?.processes.busyStates() ?? [],
      (linked) => this.linkChanged(linked), () => this.provisioned?.processes.mcpPendingCalls());
    if (!this.peer) { this.shutdown(1); return false; }
    this.emit = (frame) => this.peer?.emit(frame);
    if (this.disconnectedAt !== undefined) this.peer.detach();
    return true;
  }

  private async spawn(frame: Extract<ClientFrame, { type: 'spawn' }>): Promise<void> {
    if (!this.requireWorkspace()) return;
    this.peer?.track(frame);
    // A process that will not start is that process's failure, not the session's: it answers as an
    // exit, which also drops what the peer tracked a line above, and every other frame keeps working.
    try {
      await this.provisioned?.processes.spawn(frame);
    } catch {
      this.emit({ type: 'exit', id: frame.id, exitCode: 1 });
      return;
    }
    if (frame.harness !== undefined) this.transcripts.follow(frame.id, frame.harness, this.provisioned?.dir);
  }

  linked(): boolean {
    return this.peer === undefined
      ? process.stdout.writable && this.disconnectedAt === undefined
      : this.peer.linked();
  }

  private linkChanged(linked: boolean): void {
    this.disconnectedAt = linked ? undefined : (this.disconnectedAt ?? performance.now());
    this.provisioned?.processes.linkChanged(this.disconnectedAt);
  }

  // Give up the transport while leaving the session running: the peer holds its workspace and its
  // processes and waits out `REMOTE_DETACH_TIMEOUT_MS` for someone to attach. Raised by SIGHUP and
  // by stdin/stdout going away, which are the same event seen from two directions.
  //
  // A process that is relaying into someone else's parked peer has no session of its own to park, so
  // it exits instead — the peer it was relaying to keeps waiting, untouched. So does one whose root
  // was never settled: there is no peer to park, only a pending offer or clone to cancel.
  detach(): void {
    cancelSqlArtifacts();
    if (this.relay || this.root === undefined) { this.shutdown(0); return; }
    this.buffer = '';
    this.provisioned?.acp.detachRuns();
    if (this.peer === undefined) this.linkChanged(false);
    else this.peer.detach();
  }

  // Nothing this server runs exists outside the clone it provisioned, so every frame that starts
  // work shares one refusal rather than inventing a second wording for the same fault.
  private requireWorkspace(): boolean {
    if (this.provisioned) return true;
    this.refuse('No remote workspace has been provisioned.');
    return false;
  }
}
