import type {
  AgentRunUpdatedEvent, FileNavigatorSelectionRecord, LayoutEvent, LayoutUpdate, NativeNotificationEvent,
  RpcCall, ServerEvent, StateEvent, TabViewUpdatedEvent,
} from '@shared/protocol';
import type { NotificationsRevealListener, ToastListener } from './notification-event-listeners';

const layoutUpdateOf = ({ t: _t, ...update }: LayoutEvent): LayoutUpdate => update;

// The effects a server event can have on the client, one method per kind of event. `JanusClient`
// supplies these from its own fields and listeners, so the dispatch below stays a plain switch over
// the wire union and the client's state ownership does not move.
export type ServerEventClient = {
  publishState: (snapshot: StateEvent) => void;
  publishPartialState: (event: TabViewUpdatedEvent | AgentRunUpdatedEvent) => void;
  deliverPtyData: (id: string, data: string) => void;
  ptyExited: (id: string, exitCode: number) => void;
  layoutUpdated: (update: LayoutUpdate) => void;
  fileNavigatorSelections: () => FileNavigatorSelectionRecord[];
  send: (call: RpcCall) => void;
  toast: (event: Parameters<ToastListener>[0]) => void;
  clearToasts: () => void;
  revealNotifications: (dock: Parameters<NotificationsRevealListener>[0]) => void;
  nativeNotification: (event: NativeNotificationEvent) => void;
  closeWindow: () => void;
  settleRpcReply: (id: number, result: unknown, error?: string) => void;
};

// The `default` branch of the switch below. The `never` parameter is the point: the call only
// typechecks while every event in the `ServerEvent` union has a case, so an event added to the
// protocol but not to this dispatcher fails the build rather than being silently dropped by every
// client. The throw is the runtime backstop for an event kind this build does not know.
function unhandledServerEvent(event: never): never {
  throw new Error(`Unhandled server event: ${(event as ServerEvent).t}`);
}

export function dispatchServerEvent(client: ServerEventClient, event: ServerEvent): void {
  switch (event.t) {
  case 'state': {
    const snapshot: StateEvent = {
      ...event,
      harnessLaunch: event.harnessLaunch ?? null, scheduleLaunch: event.scheduleLaunch ?? null,
    };
    client.publishState(snapshot);
    break;
  }
  case 'tab-view-updated':
  case 'agent-run-updated': {
    client.publishPartialState(event);
    break;
  }
  case 'pty': {
    client.deliverPtyData(event.id, event.data);
    break;
  }
  case 'pty-exit': {
    client.ptyExited(event.id, event.exitCode);
    break;
  }
  case 'layout': {
    client.layoutUpdated(layoutUpdateOf(event));
    break;
  }
  case 'collect-tree-state': {
    // `files print` is asking for the tree selections only this client knows about. Answer with
    // whatever the registered collector reports, or an empty list when nothing has registered one.
    client.send({
      method: 'reportFileNavigatorSelection',
      params: { id: event.id, navigators: client.fileNavigatorSelections() },
    });
    break;
  }
  case 'toast': {
    client.toast({ from: event.from, message: event.message, color: event.color });
    break;
  }
  case 'toast-clear': {
    client.clearToasts();
    break;
  }
  case 'notifications-reveal': {
    client.revealNotifications(event.dock);
    break;
  }
  case 'native-notification': {
    client.nativeNotification(event);
    break;
  }
  case 'bye': {
    // The server is shutting down (quit/exit); close this window.
    client.closeWindow();
    break;
  }
  case 'rpc-reply': {
    client.settleRpcReply(event.id, event.result, event.error);
    break;
  }
  default: { return unhandledServerEvent(event); }
  }
}
