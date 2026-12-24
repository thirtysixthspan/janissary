// Generic typed pub/sub bus. Channels are named keys of the ChannelMap type parameter; within
// each channel events are discriminated by a `type` string. Listeners are isolated via per-call
// try/catch so a throwing subscriber never breaks the emit path.

import { errorText } from './error-text.js';
import type { LogEntry, Tab } from './tab/types.js';
import type { LayoutUpdate, NativeNotificationEvent } from './protocol/events.js';
import type { AgentRunView } from './agent/types.js';

export type Subscription = { unsubscribe: () => void };
export type Listener<E> = (event: E) => void;

// Each channel value must be a discriminated union with a string `type` field.
export type ChannelMap = Record<string, { type: string }>;

// Listeners are stored under the widest compatible parameter type and cast at subscribe/emit
// time. C[K] always extends BaseEvent by the ChannelMap constraint, so the runtime call is safe.
type BaseEvent = { type: string };
type AnyListener = Listener<BaseEvent>;

// Where a caught listener error goes. Injectable so no particular reporting module is wired in
// here; the default writes one line to stderr. The sink runs inside its own try in `emit`, so a
// throwing sink cannot break the emit path it was added to protect.
export type ListenerErrorSink = (channel: string, type: string, error: unknown) => void;

function defaultListenerError(channel: string, type: string, error: unknown): void {
  process.stderr.write(`message bus: ${channel}:${type} listener failed: ${errorText(error)}\n`);
}

export class MessageBus<C extends ChannelMap> {
  private listeners = new Map<string, Set<AnyListener>>();
  // Listeners whose failure on a `channel:type` key has already been reported. A listener failing
  // on every event of a high-frequency channel would otherwise produce one report per event; a
  // successful call clears the listener from the key, so a recovery is visible on its next failure.
  private reported = new Map<string, Set<AnyListener>>();
  private readonly onListenerError: ListenerErrorSink;

  constructor(onListenerError: ListenerErrorSink = defaultListenerError) {
    this.onListenerError = onListenerError;
  }

  private key(channel: keyof C, type: string): string {
    return `${String(channel)}:${type}`;
  }

  private removeListener(registry: Map<string, Set<AnyListener>>, key: string, listener: AnyListener): void {
    const set = registry.get(key);
    if (!set) return;
    set.delete(listener);
    if (set.size === 0) registry.delete(key);
  }

  on<K extends keyof C>(
    channel: K,
    types: C[K]['type'] | Array<C[K]['type']>,
    listener: Listener<C[K]>
  ): Subscription {
    const typeArr = Array.isArray(types) ? types : [types];
    for (const type of typeArr) {
      const k = this.key(channel, type);
      const set = this.listeners.get(k) ?? new Set<AnyListener>();
      set.add(listener as unknown as AnyListener);
      this.listeners.set(k, set);
    }
    return {
      unsubscribe: () => {
        for (const type of typeArr) {
          const key = this.key(channel, type);
          const registered = listener as unknown as AnyListener;
          this.removeListener(this.listeners, key, registered);
          this.removeListener(this.reported, key, registered);
        }
      },
    };
  }

  once<K extends keyof C>(
    channel: K,
    types: C[K]['type'] | Array<C[K]['type']>,
    listener: Listener<C[K]>
  ): Subscription {
    const ref: { sub?: Subscription } = {};
    const wrapper = (event: C[K]): void => {
      ref.sub?.unsubscribe();
      listener(event);
    };
    ref.sub = this.on(channel, types, wrapper);
    return ref.sub;
  }

  emit<K extends keyof C>(channel: K, event: C[K]): unknown[] {
    const failures: unknown[] = [];
    const k = this.key(channel, event.type);
    const set = this.listeners.get(k);
    if (!set) return failures;
    const snapshot = [...set];
    for (const fn of snapshot) {
      try {
        fn(event);
        this.removeListener(this.reported, k, fn);
      } catch (error) {
        failures.push(error);
        // Isolate subscriber errors so a throwing listener cannot break the emit path, but do not
        // discard them where nothing can see them: report through the sink, deduplicated per
        // listener until a subsequent successful call clears it.
        const active = this.listeners.get(k)?.has(fn) ?? false;
        const reported = this.reported.get(k);
        if (!reported?.has(fn)) {
          if (active) {
            const seen = reported ?? new Set<AnyListener>();
            seen.add(fn);
            this.reported.set(k, seen);
          }
          try {
            this.onListenerError(String(channel), event.type, error);
          } catch {
            // A throwing sink must not break the emit path it was added to protect.
          }
        }
      }
    }
    return failures;
  }

  clear(): void {
    this.listeners.clear();
    this.reported.clear();
  }
}

export type BusEvent =
  | { type: 'entry:appended'; tabLabel: string; entry: LogEntry; tab: Readonly<Tab>; invocationId?: string }
  | { type: 'entry:updated'; tabLabel: string; tab: Readonly<Tab> }
  | { type: 'entries:trimmed'; tabLabel: string; count: number }
  | { type: 'tab:cleared'; tabLabel: string }
  | { type: 'tab:removed'; tabLabel: string };

// `tab` names the one tab a transcript write changed, so the controller can send that tab's view
// alone; every other subscriber still sees a plain `dirty`.
type StateEvent = { type: 'dirty'; tab?: string };
type AppEvent = { type: 'exit' };
type PtyEvent =
  | { type: 'data'; id: string; data: string }
  | { type: 'exit'; id: string; exitCode: number }
  | { type: 'resize'; id: string; cols: number; rows: number }
  | { type: 'human-input'; id: string; data: string }
  | { type: 'prompt-submitted'; id: string };
type LayoutEvent = { type: 'update' } & LayoutUpdate;
// A one-shot request for every connected client's file-navigator selections, used by `files print`
// (see src/file-navigator/selection-request.ts) and broadcast as `collect-tree-state`.
type FileNavigatorEvent = { type: 'collect'; id: number };
// The schedules channel carries two variants at different rates. `changed` is raised when the
// scheduled-command set changes. It is the named, low-frequency signal a tab plugin may subscribe to
// (see src/plugins/notifications.ts), and it is its own channel rather than a reason carried on
// `state: dirty`, which fires on essentially every mutation. `tick` is raised on every scheduler tick,
// about once a second, and stays internal to the host.
type ScheduleEvent =
  | { type: 'changed' }
  // Raised on every scheduler tick, changed or not.
  | { type: 'tick' };
type ConversationsEvent = { type: 'changed' };
type ModelsEvent = { type: 'changed' };
// The remote-session set changed: one was launched, joined, detached, attached, ended, forgotten,
// or lost its transport — or a plain `ssh <destination>` tab, which the list carries a row for and
// which belongs to no channel at all, was opened or closed. Its own channel for the same reason `schedules` has one — a named,
// low-frequency signal a tab plugin may subscribe to, rather than a reason carried on `state: dirty`,
// which fires on every mutation.
//
// Low-frequency still holds now that `RemoteManager` raises it from the channel lifecycle: what is
// reported here is per channel and per process — a launch, a join, a spawn, an exit, a release, a
// park, a transport loss — never per frame or per byte. A channel's own output does not come through
// this at all, and `SessionsManager`'s record comparison keeps a burst of transitions from becoming
// a write apiece.
type SessionsEvent = { type: 'changed' };
// A database browser request finished — a schema read, a grid page, a write, a statistics read, or an
// export. Its own channel for the same reason `schedules` has one: a named, low-frequency signal a
// tab plugin may subscribe to. It is raised once per request the user or the plugin issued, never per
// row, so the rate is bounded by what a person did rather than by how much data came back.
type DatabasesEvent = { type: 'changed' };
type MemoryEvent = { type: 'store-ready'; memory: string };
// A tab's unread badge was cleared. Its own channel for the same reason `schedules` has one: a
// named, low-frequency signal rather than a reason carried on `state: dirty`, which fires on
// essentially every mutation. It is raised only when the badge was actually set, so a subscriber can
// treat it as "this tab was badged and no longer is" — which is what lets the harness's idle
// escalation cancel on the badge's real lifetime rather than on every request to clear it.
type TabsEvent = { type: 'unread-cleared'; label: string };
type AgentEvent = { type: 'run-updated'; tab: string; view: AgentRunView };
// What the notification path asks the client to show in the corner. `toast` is one notification
// with no feed on screen to carry it; `clear` empties the corner at once, which is what escalation
// and a toast click both do once the feed becomes visible and starts showing those same lines.
// One-shot signals, not state: nothing about a toast survives a reconnect.
type NotificationsEvent =
  | { type: 'toast'; from: string; message: string; color?: string }
  | { type: 'clear' }
  | { type: 'reveal'; dock: 'left' | 'right' }
  | ({ type: 'native-notification' } & Omit<NativeNotificationEvent, 't'>);
export type BusChannels = {
  system: { type: 'resumed'; sleptMs: number };
  transcript: BusEvent; state: StateEvent; app: AppEvent; pty: PtyEvent; layout: LayoutEvent;
  fileNavigator: FileNavigatorEvent; schedules: ScheduleEvent; conversations: ConversationsEvent; models: ModelsEvent;
  sessions: SessionsEvent; notifications: NotificationsEvent; databases: DatabasesEvent;
  memory: MemoryEvent;
  tabs: TabsEvent;
  agent: AgentEvent;
  delegation: {
    type: 'outstanding-changed';
    callerIncarnation: string;
    childIncarnation?: string;
    delivered?: true;
  };
  runscripts: { type: 'changed' };
  connections: { type: 'changed' };
};
export const messageBus = new MessageBus<BusChannels>();
