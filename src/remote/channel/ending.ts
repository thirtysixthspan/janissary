import type { AcpSessionListener } from './acp.js';
import { settleAcpTransportLoss } from './acp-transport-loss.js';
import type { SessionRouter } from './sessions.js';
import type { NavigatorListener } from './types.js';

// Every way a `RemoteChannel` ends, as data, so what an ending releases is written once and the
// channel's single teardown applies it in one fixed order.

// What happens to the listeners still attached when the channel ends:
// - `kept`: process and navigator routing survive for a reconnect or the transport's later exit;
//   only ACP sessions, which never survive a transport, are detached.
// - `released`: nothing can reconnect, so process routing is dropped and navigators are told.
// - `ended`: the session itself is over, so every process exits, navigators are told, and ACP
//   sessions end.
export type ListenerRelease = 'kept' | 'released' | 'ended';

export type ChannelEnding = {
  // What every pending agent, clone, SQL, and capture request settles with.
  reason: string;
  // The session is over for good: the owner's final cleanup runs and the channel closes, rather
  // than waiting to reconnect.
  final: boolean;
  listeners: ListenerRelease;
  // `kill` takes the transport down now, `shutdown` writes the shutdown sequence and leaves the
  // drain to close it, and `gone` is a transport that already exited.
  transport: 'kill' | 'shutdown' | 'gone';
  // The owner callback the ending reports through, if any.
  notify?: 'close' | 'error';
  // The failure is a handshake refusal the launching user should be told about.
  refused?: boolean;
};

const CONNECTION_LOST = 'Remote connection lost.';
const SESSION_ENDED = 'Remote session ended.';

export const CLOSE_ENDING: ChannelEnding = { reason: CONNECTION_LOST, final: true, listeners: 'kept', transport: 'kill' };

export const DISCONNECT_ENDING: ChannelEnding = {
  reason: 'Remote session detached.', final: true, listeners: 'kept', transport: 'kill',
};

export const FINISH_ENDING: ChannelEnding = { reason: SESSION_ENDED, final: true, listeners: 'ended', transport: 'shutdown' };

// The transport exited while a session id remains to reattach to.
export const TRANSPORT_DROPPED_ENDING: ChannelEnding = {
  reason: CONNECTION_LOST, final: false, listeners: 'kept', transport: 'gone', notify: 'close',
};

// The transport exited with no session to reattach to.
export const TRANSPORT_EXITED_ENDING: ChannelEnding = {
  reason: CONNECTION_LOST, final: true, listeners: 'released', transport: 'gone', notify: 'close',
};

export function failEnding(message: string, refused?: boolean): ChannelEnding {
  return { reason: message, final: true, listeners: 'kept', transport: 'kill', notify: 'error', ...(refused && { refused }) };
}

export type ChannelListeners = {
  router: SessionRouter;
  navigators: Map<string, NavigatorListener>;
  acpSessions: Map<string, AcpSessionListener>;
};

function closeNavigators(navigators: Map<string, NavigatorListener>): void {
  for (const listener of navigators.values()) listener.onClose?.();
  navigators.clear();
}

function endAcpSessions(sessions: Map<string, AcpSessionListener>): void {
  const listeners = [...sessions.values()];
  sessions.clear();
  for (const listener of listeners) listener.onError(SESSION_ENDED, true);
}

export function releaseChannelListeners(release: ListenerRelease, { router, navigators, acpSessions }: ChannelListeners): void {
  if (release === 'ended') {
    router.finish();
    closeNavigators(navigators);
    endAcpSessions(acpSessions);
    return;
  }
  if (release === 'released') {
    router.clear();
    closeNavigators(navigators);
  }
  settleAcpTransportLoss(acpSessions);
}
