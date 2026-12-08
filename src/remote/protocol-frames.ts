import type { FileWritePolicy } from '../file-write/types.js';
import type { ProjectTokens } from '../project/tokens.js';
import type { GitIdentity } from '../git/identity.js';
import type { RootRefusal } from './root-refusal.js';
import type { ResumeReset } from '../harness/auto-resume.js';
import type { HistoryStep } from '../file-navigator/moves.js';
import type { AgentSnapshot } from '../agent/types.js';
import type { AcpActivityKind } from '../acp/activity.js';
import type { AcpRunSnapshot } from '../acp/types.js';
import type { SearchRequest } from '../protocol.js';
import type { DiffSource } from '../plugins/diff/shared.js';
import type { WebSearchCommand } from '../web/search/command.js';
import type { WebFetchCommand } from '../web/fetch/command.js';
import type { AnyRemoteFilesystemOperationResult } from './filesystem/operations.js';
import type { SqlClientFrames, SqlServerFrames } from './sql-frames.js';
import type { RemoteChildFrame } from './frame/decode-child.js';
import type { RemoteRunCloneAction, RemoteRunCloneResult } from './run-clone-frames.js';

// The frame shapes of the remote protocol, split out of `protocol.ts` so the wire *codec* and the
// wire *grammar* are two files: this one says what a frame may carry, `protocol.ts` says how one is
// encoded, split and decoded. Every symbol here is re-exported from `protocol.ts`, so the protocol
// is still imported from one module.

export type RemoteFilesystemOperation =
  | 'read-directory' | 'stat' | 'watch' | 'unwatch' | 'git' | 'git-pull' | 'git-commit' | 'search'
  | 'search-text' | 'read-file' | 'read-lines' | 'glob-paths' | 'grep-files' | 'web-search' | 'web-fetch' | 'write-file' | 'edit-file' | 'apply-patch' | 'move' | 'move-many' | 'delete' | 'delete-many' | 'rename' | 'paste'
  | 'create-file' | 'create-directory' | 'replay' | 'change-set'
  | 'list-directory' | 'stat-path' | 'path-exists' | 'head-lines' | 'tail-lines';

// The five activity kinds the ACP mapping produces (`../acp/activity.ts`), which is what travels.
export type RemoteAcpActivityKind = AcpActivityKind;

export type RemoteFilesystemArgumentsByOperation = {
  'read-directory': { path: string };
  stat: { paths: string[] };
  watch: { path: string };
  unwatch: { path: string };
  git: Record<string, never>;
  'git-pull': Record<string, never>;
  search: Record<string, never>;
  'search-text': SearchRequest & { root: string };
  'read-file': { path: string };
  'read-lines': { path: string; offset?: number; limit?: number };
  'glob-paths': { pattern: string; dir?: string; hidden?: boolean; dirs?: boolean; limit?: number };
  'list-directory': { path: string };
  'stat-path': { path: string };
  'path-exists': { path: string };
  'head-lines': { path: string; count: number };
  'tail-lines': { path: string; count: number };
  'grep-files': {
    pattern: string; include: string; exclude: string;
    literal: boolean; word: boolean; caseSensitive: boolean; limit: number; path?: string;
  };
  'web-search': WebSearchCommand;
  'web-fetch': WebFetchCommand;
  'write-file': { path: string; content: string; expectedHash?: string; policy?: FileWritePolicy; editor?: { authorizedRoot: string; sourceId: string } };
  'edit-file': { path: string; oldString: string; newString: string; replaceAll: boolean };
  'apply-patch': { patchText: string };
  move: { from: string; to: string; overwrite?: boolean };
  'move-many': { sources: string[]; destination: string; policy?: 'overwrite-all' | 'skip-conflicts' };
  delete: { path: string };
  'delete-many': { paths: string[] };
  rename: { path: string; name: string; overwrite?: boolean };
  paste: { sources: string[]; destination: string; mode: 'copy' | 'cut'; policy?: 'overwrite-all' | 'skip-conflicts' };
  'create-file': { destination: string };
  'create-directory': { destination: string };
  'git-commit': { message: string; paths: string[]; root?: string };
  'change-set': { fullFiles: string[]; source: DiffSource };
  replay: {
    undoStack: HistoryStep[]; redoStack: HistoryStep[]; direction: 'undo' | 'redo';
    overwrite: boolean; skipConflicts: boolean;
  };
};

export type RemoteFilesystemArguments<K extends RemoteFilesystemOperation = RemoteFilesystemOperation> =
  RemoteFilesystemArgumentsByOperation[K];

export type RemoteFilesystemOperationRequestFor<K extends RemoteFilesystemOperation> = {
  operation: K; args: RemoteFilesystemArguments<K>;
};

export type RemoteFilesystemOperationRequest = {
  [K in RemoteFilesystemOperation]: RemoteFilesystemOperationRequestFor<K>
}[RemoteFilesystemOperation];

export type RemoteFilesystemRequest<K extends RemoteFilesystemOperation = RemoteFilesystemOperation> = {
  [P in K]: {
    type: 'filesystem-request'; session: string; request: string;
    operation: P; args: RemoteFilesystemArguments<P>;
  }
}[K];

// Local → remote. One process family (spawn/input/resize/kill) backs remote harness tabs, remote
// tabs' persistent shells, PTY takeover, and inline terminal cards alike; `provision` is the
// only other thing the local side ever asks for.
export type ClientFrame =
  | SqlClientFrames
  | RemoteFilesystemRequest
  // Ask to take over a session that outlived its transport. `session` is the id the handshake
  // announced when the peer was first created, and it is the only credential the far side checks:
  // `relayPeer` refuses any `attach` whose id does not match the peer it found. `origin` is the
  // attaching project's, as `provision` carries it, so a relay finds the root a launch cloned into
  // the home directory. `terminate` marks the attach a sessions-tab terminate opens only to end the
  // session: it is never relayed, whatever version the parked peer speaks — the relaying server
  // writes the attach and a `shutdown` to the peer itself and passes on nothing the local side sends.
  | { type: 'attach'; session: string; restore?: boolean; origin?: string; terminate?: true }
  // No payload: there is one workspace per peer, so "which processes are alive" has a single
  // answer and nothing to address it by.
  | { type: 'session-state' }
  // No payload: the far side removes its workspace and exits, exactly as SIGTERM does — sent by
  // every local path that ends a session on purpose rather than losing its transport.
  | { type: 'shutdown' }
  // `identity` is the git name and email of the user who opened janissary locally, so commits made
  // in the remote workspace are attributed to them rather than to whatever account the ssh
  // destination resolved to. `origin` is the launching project's `origin` with any embedded
  // credential removed: the far side's root must be a clone of that repository, and a missing one
  // is offered from it. `depth` is how many commits of each branch the workspace clone keeps; without
  // it the clone keeps the full history.
  | { type: 'provision'; label: string; tokens?: ProjectTokens; identity?: GitIdentity; origin?: string; depth?: number }
  // The user's answer to `clone-offer`, typed into the placeholder tab's terminal.
  | { type: 'clone-answer'; accept: boolean }
  | {
    type: 'spawn'; id: string; program: string; command: string;
    // How the remote runs it: `pty` for anything a terminal renders (the harness itself, a PTY
    // takeover, an inline terminal card), `pipe` for a shell tab's persistent shell, whose
    // sentinel-delimited protocol would be corrupted by a tty's echo and line discipline.
    mode: 'pty' | 'pipe';
    // The harness name, when this process *is* the tab's harness: the remote uses it to build the
    // harness-specific environment and to start the transcript source for the tab.
    harness?: string;
    cols: number; rows: number; offline?: boolean; agentName?: string;
    // `-b`: start an e2e browser for this process on the remote host. A boolean rather than an
    // endpoint computed here and shipped over, following the shape `offline` and `harness` already
    // use — the remote starts its own guard, its own confined browser, and its own workspace
    // directory, exactly as `harnessEnv`'s doc comment states the general rule.
    browser?: boolean;
    // Whether this harness wants an MCP server. The far side starts its own endpoint for it and
    // publishes that endpoint's own URL and token in the harness environment; `mcpScope` is the
    // harness's own credential, recorded so an adopt can register it again.
    mcp?: boolean; mcpScope?: string;
    // Whether this harness was launched with agent memory on; absence means off.
    memory?: boolean;
    // Whether this harness process should auto-approve its own permission gates on the far side.
    // Meaningful only alongside `harness`; ignored for a plain PTY takeover or inline terminal card.
    autoApprove?: boolean;
    // Whether the far side should recognize a subscription-limit screen on this harness and report
    // it as a `resume-event`. Same shape and same scoping as `autoApprove` above.
    autoResume?: boolean;
    // An interactive zsh for a shell tab. The nonce authenticates its status markers.
    shell?: { nonce: string };
    // Requested working directory for a shell spawn, confined by the remote workspace. A delegated
    // child's spawn names its run clone here too, so the Attach inventory describes where it runs.
    cwd?: string;
    // The shell and argv supplied by a plugin terminal, when it names a launch explicitly.
    launch?: { shell?: string; args?: string[] };
    // Environment overrides supplied by a plugin terminal.
    env?: Record<string, string>;
  }
  | { type: 'input'; id: string; data: string }
  | { type: 'resize'; id: string; cols: number; rows: number }
  | { type: 'kill'; id: string }
  // The client's answer to a `resume-event`: the scheduled resume has been delivered out of the tab's
  // schedule. The far side's detector re-arms on it, so a later limit is reportable again rather
  // than suppressed as one it has already acted on — and because delivery can fail indefinitely (the
  // harness never returns, the tab is never reattached), it cannot infer the outcome from its own
  // screen. A blockage that clears re-arms on the far side's own screen change, exactly as a local
  // observer does; the ack that answers its `resume-cancel` finds nothing left to settle.
  | { type: 'resume-ack'; id: string }
  // Ask the far side for a fresh screen capture of the process `id`. `session` names the peer to ask:
  // ignored by a `RemoteServer` that already holds the live workspace (it answers from its own
  // detection pipeline instead), and required by a freshly relaying process with no workspace of its
  // own, which forwards the query into the parked peer matching `session` without attaching it.
  // `origin` finds that peer's root the way `attach.origin` does.
  | { type: 'capture-request'; session: string; id: string; request: string; origin?: string }
  | { type: 'filesystem-open'; session: string }
  | { type: 'filesystem-close'; session: string }
  | { type: 'agent-resolve'; id: string; task: string; skills: string[]; workspace?: string }
  // Ask the far side to create or release a run clone under a supplied label. A create waits for the
  // clone's readiness and answers with its directory; a release answers without one. Neither the
  // action nor the label is repeated on the reply: the request id selects the one being answered.
  | { type: 'run-clone'; id: string; action: RemoteRunCloneAction; label: string }
  // The ACP family: a remote tab's ACP client is hosted by the far side, so what crosses here is
  // runs, their turn and tool traffic, and reply text, never JSON-RPC. The local side still chooses
  // which agent and model run, which is why the open frame names the command rather than the remote
  // deciding for itself.
  | {
    type: 'acp-open'; id: string; command: string; args: string[];
    env?: Record<string, string>; offline?: boolean;
    autonomous?: true; effort?: { level: string; model: string };
    sessionMeta?: Record<string, unknown>;
    workspace?: string;
  }
  | { type: 'acp-run'; id: string; text: string; snapshot: AcpRunSnapshot }
  | { type: 'acp-tool-result'; id: string; request: number; output?: string; error?: string }
  | { type: 'mcp-result'; call: string; text: string; isError: boolean }
  | { type: 'acp-cancel'; id: string }
  | { type: 'acp-close'; id: string };

// Remote → local: the process family's output/exit, the provisioning answer, and the transcript
// blocks the remote's own `createTranscriptSource` yields.
export type ServerFrame =
  | SqlServerFrames
  // A delegated child's tab projection (see `./frame/decode-child.ts`), carried to the caller's
  // side over the same channel as its terminal: the identity a tab is created from, one lifecycle
  // edge at a time, and the terminal status that releases it. Every one is addressed by the
  // child's far-side process id, and progress, questions, and the run's answer never travel.
  | RemoteChildFrame
  // The answer to `attach`. A refusal is terminal rather than retryable — it says that session is
  // gone, not that this attempt failed — which is the distinction `src/remote/attach.ts` turns
  // into an ended tab instead of another round of backoff. `truncated` says the peer's replay buffer
  // overflowed while it waited, so what follows is missing its oldest output.
  | { type: 'attach-result'; accepted: boolean; truncated?: boolean; mcpPending?: string[] }
  // The answer to `session-state`: one entry per process still running in the workspace. An empty
  // list is a real answer and not a failure — it says the peer is holding a workspace with nothing
  // in it, which is the one case the local side ends rather than attaches.
  | { type: 'session-state-result'; processes: RemoteProcessState[] }
  // `notice` is what the remote knows about the workspace it just made and the local side cannot
  // work out for itself: whether its processes are actually confined, and which GitHub credential
  // it ended up with. Both are facts about the machine they hold on, so they are reported from
  // there; `serve-notice.ts` composes them into this one string.
  // `cleaned` is the absolute path of a leftover workspace under the same label that was removed
  // before this one was cloned, so the local side can say so. `cloned` is the project root this
  // provision cloned first, after an accepted `clone-offer`.
  | {
    type: 'workspace-ready'; dir: string; home?: string; notice?: string; cleaned?: string; cloned?: { url: string; path: string };
    elapsedMs?: number;
  }
  // The answer to a `provision` whose project root is missing: may `url` be cloned into `path`?
  // `home` is present when `path` is `<home>/<repo-name>`, so the prompt can say where it looked.
  | { type: 'clone-offer'; path: string; url: string; home?: string }
  // The answer to a `provision` whose project root cannot be used, and nothing was provisioned.
  | { type: 'root-refused'; refusal: RootRefusal }
  | { type: 'workspace-failed'; message: string }
  // The answer to a `provision` whose label is taken on this host: with neither optional field,
  // something is running under it; with both, a leftover workspace at `path` could not be removed
  // because of `reason`. Nothing is provisioned either way.
  | { type: 'name-in-use'; label: string; path?: string; reason?: string }
  | { type: 'output'; id: string; data: string }
  | { type: 'exit'; id: string; exitCode: number }
  // The remote's e2e browser for that session is gone — a failed launch, a browser that exited, or
  // a guard that died. The local side raises the same notification it would for a local one. No
  // supervisor and no restart on either side: once it is gone, `connect()` fails with a plain
  // connection error.
  //
  // `message` is what the far side composed, the confined browser's own output included. It is
  // optional because only that host can say anything useful about a host the local side never sees;
  // absent, the local side falls back to naming the remote and nothing more.
  | { type: 'browser-exited'; id: string; message?: string }
  // The remote's e2e browser for that session has come up and is listening, which is what lights the
  // local tab's browser flag as in use. The id alone: a start has nothing to say beyond that it
  // happened, and `browser-exited` ends it.
  | { type: 'browser-started'; id: string }
  | { type: 'transcript'; blocks: string[]; error?: string }
  // One piped process's retained history, as the runs the far side saw them in: what was written to
  // it and what it produced, in order. Sent only when an attach is rebuilding tabs, and never for a
  // `pty` process, whose tty already echoed its input into the retained output. It is a frame of its
  // own rather than more `output` because the recorded input carries the sentinel `echo` the shell
  // protocol delimits commands with, and a live command's scan of the output stream would match it
  // before the command had run.
  | { type: 'shell-history'; id: string; runs: ShellHistoryRun[] }
  // A detected (and, when auto-approve is on, injected-against) permission gate, or a stand-down when
  // auto-approve could not clear it — the far side's report of exactly what `HarnessAutoApprover`'s
  // own `notify` callback would have told a local detector. `capturedAt` is when the gate was seen,
  // not when this frame was sent, so a replay after reattaching shows the original timeline (a queued
  // frame can sit in `DetachedPeer.pending` for anywhere from seconds to the full detach window).
  // `capture` is the triggering screen text, inline and base64-encoded like `output`, so the client
  // writes the same capture file a local detector would have without a second round trip.
  | { type: 'gate-event'; id: string; message: string; capturedAt: number; capture?: string }
  // The harness's current busy/ready state, and whether the tab should be marked unread because of
  // this transition. A snapshot of current state rather than a log entry — see version 18's comment
  // above — so this is sent live on every real change while attached, and exactly once (reflecting
  // whatever is current) on a successful attach; never queued while detached.
  | { type: 'busy-transition'; id: string; busy: boolean; unread: boolean }
  // A subscription-limit screen the far side recognized, carrying the reset the harness stated as the
  // detector parsed it — a clock time, a date, or a duration (`ResumeReset` in
  // `../harness/auto-resume.js`, which is plain JSON). Detection runs far side for the same reason
  // gate detection does: a detached remote harness has no local screen to read. The resume itself is
  // scheduled and delivered by the client, which owns the clock the reset is stated in and the
  // schedule the entry belongs to — so the reset travels unresolved, and the client applies the
  // margin and the already-past clamp. `capture` is the triggering screen text, inline and
  // base64-encoded like `output`, so the client writes the same capture file a local detector would
  // have without a second round trip.
  | { type: 'resume-event'; id: string; reset: ResumeReset; capturedAt: number; capture?: string }
  // The limit a `resume-event` reported has cleared before its reset — the user bought credits, or
  // the limit was advisory — so the client withdraws the entry it scheduled, exactly as a local
  // detector cancels its own. The client's removal is acknowledged with the usual `resume-ack`.
  | { type: 'resume-cancel'; id: string }
  // The answer to `capture-request`: the process's latest screen capture, or no fields at all when
  // it has none yet — the same "nothing captured yet" a local `latestCapture()` can return.
  | { type: 'capture-reply'; id: string; request: string; text?: string; capturedAt?: number }
  | { type: 'filesystem-reply'; session: string; request: string; result?: AnyRemoteFilesystemOperationResult; error?: string }
  | { type: 'filesystem-event'; session: string; path: string }
  | { type: 'agent-resolve-result'; id: string; snapshot?: AgentSnapshot; error?: string }
  // The answer to a `run-clone`. A create answers with a directory, a release with no fields beyond
  // the id, and a failure with an error; a directory and an error cannot travel together.
  | ({ type: 'run-clone-result'; id: string } & RemoteRunCloneResult)
  // Readiness includes the confinement result because only the host that spawned the ACP process
  // knows whether its workspace was actually confined. `sessionId` is the provider's id when the
  // handshake supplied one; a peer that never reported one omits it.
  | { type: 'acp-ready'; id: string; sandboxed: boolean; sessionId?: string }
  // Sent the moment the far side's `newSession` succeeds, before effort configuration. `id` is the
  // transport address and `sessionId` the provider's id. It travels ahead of readiness so a failed
  // effort setup cannot lose an id that was already reported successfully.
  | { type: 'acp-session-started'; id: string; sessionId: string }
  | { type: 'acp-chunk'; id: string; text: string }
  // A turn's boundaries, so the local side can open and close a transcript entry. `first` is true
  // only for a run's opening turn. `display` is the turn's final text with the extracted command
  // removed, which cannot be rebuilt from `acp-chunk` deltas: chunks carry provider deltas, and the
  // removal happens once per turn. An empty `display` is ordinary when a reply was only a command.
  | { type: 'acp-turn'; id: string; phase: 'start'; first: boolean }
  | { type: 'acp-turn'; id: string; phase: 'end'; display: string }
  // A far-side loop's caller step, run by the local side because the tool belongs to it. `request`
  // is the run's counter value, scoped by `id`, which the local side's `acp-tool-result` echoes back
  // so the pair can be matched. The local side records and displays that step itself, so the far
  // side sends no `acp-tool-step` for it.
  | { type: 'acp-tool-request'; id: string; request: number; command: string }
  | { type: 'mcp-call'; call: string; tool: string; args: string; sourceId?: string; fileTool?: true }
  | { type: 'mcp-cancel'; call: string; received?: true }
  // A step the far side completed on its own: a workspace-tool run (`workspace: true`) or a gate
  // refusal (`workspace: false`). `refused` is present only as `'disabled'`, for a disabled or
  // agent-off refusal. `command` and `result` are base64-encoded free text, and an empty `result` is
  // a successful step, not a missing one.
  | { type: 'acp-tool-step'; id: string; command: string; result: string; workspace: boolean; refused?: 'disabled' }
  // A run's terminal frame. `answered` and `capped` are the loop's `finished` reasons; `cancelled`
  // is the far side's cancellation path. Only a `core` run can be capped, and both sides read the
  // configured tool-turn cap from their own config, so no step count travels.
  | { type: 'acp-run-end'; id: string; reason: 'answered' | 'capped' | 'cancelled' }
  | { type: 'acp-activity'; id: string; kind: RemoteAcpActivityKind; text: string }
  | { type: 'acp-closed'; id: string; released: boolean }
  // `fatal` distinguishes a session that no longer exists (a failed spawn, a dead agent) from a
  // prompt that merely failed (a rate limit). Only the remote can tell which, and the two must not
  // be collapsed: dropping a live session throws away its conversation, and keeping a dead one
  // means the next prompt writes into a corpse.
  | { type: 'acp-error'; id: string; message: string; fatal: boolean };

// One unbroken stretch of a piped shell's history, tagged with the direction it travelled. Tagged
// rather than inferred: the local side reconstructs a transcript entry per command from these, and
// guessing which text was a command from its shape would mistake output that happens to look like
// one.
export type ShellHistoryRun = { source: 'input' | 'output'; text: string };

// One live process as the far side describes it. The fields are exactly what the local side needs to
// rebuild the tab that was driving it: the spawn id its output is routed by, what is running, how it
// was started, and the harness or agent name that decides which kind of tab it belongs in.
export type RemoteProcessState = {
  id: string;
  program: string;
  mode: 'pty' | 'pipe';
  harness?: string;
  autoApprove?: boolean;
  autoResume?: boolean;
  mcp?: boolean; mcpScope?: string;
  memory?: boolean;
  store?: string;
  agentName?: string;
  shell?: { nonce: string };
  offline?: boolean;
  cwd?: string;
  // A delegated child's identity, present only for a process a run owns: the run it belongs to,
  // the title its caller-side tab is projected under, and the caller's process id on this host,
  // whose owning tab's group receives it.
  // The process id above is the child's transport key and `harness` names the projected harness.
  runId?: string; title?: string; caller?: string;
};

export type RemoteFrame = ClientFrame | ServerFrame;

// The admitted frame types as data, keyed by the unions above rather than re-listed as strings —
// the idiom `CAPABILITIES` in `src/plugins/api.ts` uses and explains: adding a name to `ClientFrame`
// or `ServerFrame` without an entry here is a compile error, instead of a frame type that encodes,
// ships, and is then silently refused by the receiving end as unknown.
export const CLIENT_FRAME_TYPES: Record<ClientFrame['type'], true> = {
  attach: true, 'session-state': true, shutdown: true,
  provision: true, 'clone-answer': true, spawn: true, input: true, resize: true, kill: true, 'capture-request': true, 'resume-ack': true,
  'filesystem-open': true, 'filesystem-close': true, 'filesystem-request': true,
  'agent-resolve': true, 'run-clone': true,
  'acp-open': true, 'acp-run': true, 'acp-tool-result': true, 'acp-cancel': true, 'acp-close': true, 'mcp-result': true, 'sql-request': true, 'sql-artifact-request': true, 'sql-artifact-ack': true,
};
export const SERVER_FRAME_TYPES: Record<ServerFrame['type'], true> = {
  'attach-result': true, 'session-state-result': true, 'clone-offer': true, 'root-refused': true,
  'workspace-ready': true, 'workspace-failed': true, 'name-in-use': true, output: true, exit: true, transcript: true,
  'shell-history': true, 'browser-exited': true, 'browser-started': true, 'gate-event': true, 'busy-transition': true, 'capture-reply': true, 'resume-event': true,
  'resume-cancel': true,
  'filesystem-reply': true, 'filesystem-event': true,
  'agent-resolve-result': true, 'run-clone-result': true,
  'acp-ready': true, 'acp-session-started': true, 'acp-chunk': true, 'acp-turn': true, 'acp-tool-request': true, 'acp-tool-step': true,
  'acp-run-end': true,
  'acp-activity': true, 'acp-closed': true, 'acp-error': true, 'mcp-call': true, 'mcp-cancel': true, 'store-ready': true, 'sql-reply': true, 'sql-artifact-chunk': true,
  'child-created': true, 'child-state': true, 'child-closed': true,
};
