import type { RemoteHandshake } from '../protocol.js';
import type { RemoteFrame, ServerFrame } from '../protocol-frames.js';
import type { SqlServerFrames } from '../sql-frames.js';
import type { RemoteChildFrame } from '../frame/decode/child.js';

// The pure type declarations `RemoteChannel` is built against, split out so the class file itself
// holds only the state machine — the same reason `SessionListener` and `AcpSessionListener` already
// live in their own modules.

// One ssh session's lifetime and its state machine. Until `remote-serve` announces itself the
// session is a plain terminal: bytes pass through to the tab's terminal and keystrokes pass through
// to the PTY, so ssh's own password, key-passphrase, host-key-verification, and keyboard-interactive
// prompts render and can be answered in the tab. The sentinel handshake line flips the channel to
// `attached`, after which every byte is a frame.
//
// The transport is injected rather than spawned here so the state machine can be driven over a fake
// PTY in tests; `RemoteManager` supplies the real one (an `ssh -t … janus remote-serve` PTY).
export type ChannelTransport = {
  id: string;
  write: (data: string) => void;
  kill: () => void;
};

// The transport a `RemoteChannel` is built over before its PTY exists. `spawnTransport` hands the
// session back synchronously, but the channel has to be constructed *first* — the spawn's `onData`
// and `onExit` callbacks need something to call — so the channel is built over this holder and the
// spawn fills it in on the next line. What a caller sees in that window is an empty id and dropped
// writes, which is all the channel can do with a transport that is not there: it reads `id` only
// after the handshake, and a write before then is a keystroke for a ssh prompt that has no PTY yet.
export function deferredChannelTransport(session: { session?: ChannelTransport }): ChannelTransport {
  return {
    get id() { return session.session?.id ?? ''; },
    write: (data) => session.session?.write(data),
    kill: () => session.session?.kill(),
  };
}

export type NavigatorListener = {
  onReply: (frame: Extract<ServerFrame, { type: 'filesystem-reply' }>) => void;
  onEvent: (path: string) => void;
  onClose?: () => void;
};

// The frames that belong to the tab rather than to one process's I/O: the provisioning answer (a
// ready workspace, a failed one, or a refused label), the transcript pushes, and the browser-started
// and browser-gone reports. Everything else inbound is routed to a `SessionListener` instead.
// `browser-started` and `browser-exited` carry a session id but are not that session's output — the
// tab they name is resolved by the manager, since joined tabs share a channel. `clone-offer` and
// `root-refused` are the provisioning answer too, for a project root that is missing or unusable.
export type ChannelFrame = Extract<ServerFrame, {
  type: 'workspace-ready' | 'workspace-failed' | 'name-in-use' | 'clone-offer' | 'root-refused' | 'transcript'
    | 'browser-exited' | 'browser-started' | 'attach-result' | 'session-state-result' | 'mcp-call' | 'mcp-cancel';
}>;

// The same list as data, keyed by the union so a frame added to `ChannelFrame` without an entry here
// is a compile error rather than one the channel refuses as unexpected.
const CHANNEL_FRAME_KEYS: Record<ChannelFrame['type'], true> = {
  'workspace-ready': true, 'workspace-failed': true, 'name-in-use': true, 'clone-offer': true, 'root-refused': true,
  transcript: true, 'browser-exited': true, 'browser-started': true, 'attach-result': true, 'session-state-result': true,
  'mcp-call': true, 'mcp-cancel': true,
};

export const CHANNEL_FRAME_TYPES: ReadonlySet<string> = new Set(Object.keys(CHANNEL_FRAME_KEYS));

export function isChannelFrame(frame: RemoteFrame): frame is ChannelFrame {
  return CHANNEL_FRAME_TYPES.has(frame.type);
}

export type RemoteChannelHandlers = {
  // Bytes produced before the handshake — ssh's banner, motd, and authentication prompts.
  onTerminalData: (data: string) => void;
  onAttached: (handshake: RemoteHandshake) => void;
  onFrame: (frame: ChannelFrame) => void;
  onSqlFrame?: (frame: SqlServerFrames) => void;
  // A protocol-level fault (a version mismatch, a frame outside the union). Closes the channel.
  onError: (message: string, refused?: boolean) => void;
  onClose: () => void;
  onFinalClose?: () => void;
  onSessionExit?: (id: string, label: string | undefined, harness: boolean) => void;
  // The set of processes this channel has spawned changed — a `spawn` went out, or a `kill` did.
  // What makes a session recordable is having something running in its workspace, so this is the
  // moment a launch becomes attachable. Per process, never per byte.
  onProcesses?: () => void;
  // The held-frame buffer overflowed and dropped its oldest frames. Reported through the same line
  // a truncated replay already has, since it is the same fact one layer further in.
  onTruncatedReplay?: () => void;
  // A child frame no process listener claimed: the caller-side projection that owns child tabs.
  onChildFrame?: (frame: RemoteChildFrame) => void;
};
