import type { RpcCall } from '@shared/protocol';
import type { ConnectionPhase } from '../ws/reconnect-policy';

export type PtyActions = {
  attach: (id: string, onData: (data: string) => void) => () => void;
  input: (id: string, data: string) => void;
  resize: (id: string, cols: number, rows: number) => void;
  // Ask the server to write the PTY's current screen into the same data stream this surface reads,
  // so a terminal that attached late adopts the state the program on the other end believes it has.
  resync: (id: string) => void;
  // Calls the listener whenever the connection comes back after being lost. Returns the
  // unsubscribe, like every other subscription here.
  onReconnect: (listener: () => void) => () => void;
  reportColors: (id: string, fg: string, bg: string, palette?: readonly string[]) => void;
  kill: (id: string) => void;
};

type PtyTransport = {
  send: (call: RpcCall) => void;
  attachPty: (id: string, onData: (data: string) => void) => () => void;
  // Absent on a transport that tracks no connection state, such as a recording's read-only surface;
  // `onReconnect` then has nothing to report and stays a no-op.
  onConnectionStatus?: (listener: (phase: ConnectionPhase) => void) => () => void;
};

export function ptyActions(transport: PtyTransport): PtyActions {
  return {
    attach: (id, onData) => transport.attachPty(id, onData),
    input: (id, data) => transport.send({ method: 'ptyInput', params: { id, data } }),
    resize: (id, cols, rows) => transport.send({ method: 'ptyResize', params: { id, cols, rows } }),
    resync: (id) => transport.send({ method: 'ptyResync', params: { id } }),
    onReconnect: (listener) => transport.onConnectionStatus?.((phase) => {
      // `connected` is published only when a socket opens, so this fires on a recovery and never
      // on subscription; a failed reconnect reports its other phases and is ignored here.
      if (phase === 'connected') listener();
    }) ?? (() => {}),
    reportColors: (id, fg, bg, palette) => transport.send({
      method: 'reportTerminalColors',
      // Omitted rather than sent undefined, so a surface with no palette sends the two-color report
      // it always sent and the server's optional field stays genuinely absent.
      params: { id, fg, bg, ...(palette && { palette }) },
    }),
    kill: (id) => transport.send({ method: 'ptyKill', params: { id } }),
  };
}
