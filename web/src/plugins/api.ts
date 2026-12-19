import type { ReactNode } from 'react';
export { isProgrammaticScroll, isWithinBottomFollowThreshold } from '../shared/scroll-follow';
import type { TerminalColors } from '../shared/terminal/colors';
import type { JanusClient } from '../shared/ws/ws';
import type { PluginHost } from './host';
import type { BackgroundReplyView, ConnectionView, PendingAcpReplyNameView, RemoteTargetView } from '@shared/protocol';
import type { RemoteSessionState } from '../shared/RemoteSessionButton';

export { renderMarkdown } from '../shared/transcript/markdown';
export { ReadOnlyTranscript } from './ReadOnlyTranscript';
export type { AgentRunView } from '@shared/protocol';
export { isAgentTerminalStatus, type AgentTerminalStatus } from '@shared/protocol';

// Filename detection, token scopes, and size limits are shared by editor and plugin code views.
export { createFileTokenizer } from '../shared/syntax-highlight/file-tokenize';
export type { TokenRange } from '../shared/syntax-highlight/tokenize';

// The host's command bar, published so a plugin whose tab takes a line of text renders the one the
// tab renders rather than a second textarea that drifts from it. Both are free of any feature:
// the shell is markup plus its autosize, the hook is the baseline keymap, and a plugin with keys of
// its own composes around them exactly as the tab does. Additive, so `TAB_PLUGIN_API_VERSION`
// does not move — that constant versions what a manifest must declare, which this does not change.
export { CommandBarShell,  } from '../shared/command-bar/CommandBarShell';
export { useCommandBarKeys,  } from '../shared/command-bar/useCommandBarKeys';
// The bar's caret insertion, published with it so a plugin splicing a picked line into its own bar
// keeps the same undo entry and caret placement the tab's bar does. The shell tab shipped a
// line-for-line copy of it before this. Additive, so `TAB_PLUGIN_API_VERSION` does not move.
export { spliceIntoTextarea } from '../shared/command-bar/textarea-splice';

// The application's own interception of a typed line, published beside the bar above and for the same
// reason: a plugin bar that offers every line to the server lets `quit` and a last-tab `close` tear the
// window down with nothing asked, because the interception that catches them lives in the tab's
// submit chain and a plugin bar never runs it. A plugin body asks this one question before it sends
// anything, and gets the same answer the tab's bar would give. What it reads is already bound to
// its own tab by the host: the line is intercepted as typed there, the queue popup's state arrives only
// while the popup is open over that tab, and a picked line is inserted into that tab's bar alone. The
// providers are the app shell's and are not published; `useAppCommandBar` throws without them rather
// than answering "nothing is intercepted".
export { useCommandQueue } from '../shared/command-queue/useCommandQueue';
export { CommandQueue } from '../shared/command-queue/command-queue';
export { useAppCommandBar } from '../shared/command-bar/AppCommandBar';
export type { AppCommandBar } from '../shared/command-bar/app-command-bar-scope';

// The host's "double-click to rename, Enter or blur to commit, Escape to cancel" field, published on
// the same terms and for the same reason: a plugin that renames something should rename it the way
// the tab strip and the file navigator already do.
export { InlineEditInput } from '../shared/InlineEditInput';

// The host's terse confirmation, published for the same reason and on the same terms: a plugin that
// asks the user to confirm something destructive should ask it the way the rest of the application
// does, with the same wording shape and the same keyboard contract. It shipped as two identical
// per-plugin copies before this, which is exactly the drift the published surface exists to prevent.
export { ConfirmDialog } from '../shared/ConfirmDialog';
// The raw modal primitives a plugin form composes itself: the backdrop and markup, and the app-wide
// shortcut suppression plus outside-click trapping behind it. Published additively, so
// `TAB_PLUGIN_API_VERSION` does not move.
export { ModalDialog } from '../shared/ModalDialog';
export { useDialogKeyboard } from '../shared/useDialogKeyboard';

// The host's model-search input, published so a plugin whose entry picker offers models renders the
// same filtered list and keys as the rest of the application rather than a second copy that drifts
// from it. Additive, so `TAB_PLUGIN_API_VERSION` does not move.
export { ModelSearchInput } from '../shared/model-search/ModelSearchInput';

// The two colors a terminal renders with, and the platform check that decides which modifier is the
// copy one. Published on the same terms as the components above: a plugin with its own terminal — the
// asciicast player — should read the app's colors rather than keep a second copy of the fallbacks that
// drifts from the stylesheet, and should reach for the same platform check, because getting that
// wrong breaks Cmd+C on exactly one platform and nowhere else to notice it.
export { terminalColors, type TerminalColors } from '../shared/terminal/colors';
export { copySelectionChord, isMacPlatform } from '../shared/terminal/terminal/keys';
// The one place every terminal in the app is built, so a plugin's terminal has the host's metrics,
// clipboard, and theme handling rather than a copy of them that drifts. Additive, so the plugin API
// integer is unchanged.
export { createAppTerminal, type AppTerminal, type AppTerminalOptions } from '../shared/terminal/app-terminal';
// The metadata row's recording flag, published for the same reason and on the same terms. The shell
// plugin's row deliberately does not import the host's `HarnessTabMeta` markup, but this flag is a
// component of its own rather than part of that markup — so the plugin renders the one the host
// renders instead of keeping a second copy that could drift on its icon, its label, or when it lights.
;
export { RecordingFlag } from '../shared/RecordingFlag';
export { RemoteChip } from '../shared/RemoteChip';
export { RemoteSessionButton } from '../shared/RemoteSessionButton';
export { PluginActionsHeader } from './PluginActionsHeader';

// The application's answer to "is this a place typed text can go", published for the same reason and
// on the same terms: a plugin that binds its own chords has to tell a field someone is typing into
// from everything else, and the asciicast player shipped its own copy of that test — which read every
// `<input>` as text entry and so treated the terminal's own hidden textarea, and the seek bar, as one.
// Published additively, so `TAB_PLUGIN_API_VERSION` does not move.
export { isTextEntryElement } from '../shared/text-entry';

// A connection's status glyph, and the three glyphs for the verbs that change one. Published for the
// same reason the dialog is: a remote tab's metadata row and the sessions tab both show the state of
// the same connections, and a plugin drawing its own icon for detach would be the drift this surface
// exists to prevent. Both are additive, so `TAB_PLUGIN_API_VERSION` does not move.
//
// The icons are published as the host's own icon objects rather than as `{ prefix, iconName }`
// descriptors. A descriptor carries no path data, so `FontAwesomeIcon` has to resolve it against a
// library the plugin cannot add to, and an unregistered name renders nothing at all — a control with
// no glyph and no size, which is invisible rather than obviously broken. `openFilesIcon` and
// `newTabIcon` are here for that reason: a metadata row of a plugin's own cannot draw its buttons.
export { ConnectionPlug,  } from '../shared/ConnectionPlug';
export { detachSessionIcon, attachSessionIcon,  workspacedIcon, syncIcon, connectionsWindowIcon, scheduleWindowIcon, openFilesIcon, newTabIcon, diffIcon, plusMinusIcon, viewCaptureIcon, browserIcon, selectedIcon, copyIcon, openExternalIcon } from '../shared/icons';

// The host's own floating status panels and the visibility hook that drives them, published for the
// same reason and on the same terms: a plugin whose tab offers the connections and schedule buttons
// must offer the windows the rest of the application shows, not a second pair of panels that drift
// from them. They take their rows as props rather than a whole `TabView` precisely so a plugin
// holding only its own payload can render them — the host pushes those rows into the payload when
// they change. Additive, so `TAB_PLUGIN_API_VERSION` does not move.
export { StatusPanels } from '../shared/status-windows/StatusPanels';
export {
  useStatusWindows,
  
  
} from '../shared/status-windows/useStatusWindows';
// The two controls that open those windows, published with them for the same reason: a row offering
// the windows without the buttons to open them would compute rows it can never show. `statusButton`
// builds a button's props from a window's handlers and whether it has rows, which is the only pairing
// the host's own rows use.
export { StatusWindowButton } from '../shared/status-windows/StatusWindowButton';
export { statusButton,  } from '../shared/status-windows/status-button';

// The bridge a terminal registers its selection with, which is the only way the application's own
// context menu learns what a right-click landed on: a terminal's selection is emulator state, so
// `globalThis.getSelection()` finds nothing and the menu cannot work it out for itself. Published so a
// plugin with its own terminal earns the same **Copy** entry the harness and takeover terminals get
// rather than shipping a menu of its own. Additive, so `TAB_PLUGIN_API_VERSION` does not move.
export {
  registerTerminalSelection,
} from '../shared/terminal/terminal/selection';

// The seam a plugin tab claims a keyboard chord through while it is the visible one. The declaration
// says which chords; the host's window handler asks this registry before its own table, so a claim
// applies exactly while the tab the user is looking at is on screen and reverts the moment focus moves.
// Published because the alternative is a plugin binding its own window listener, which cannot pre-empt
// the application's and would therefore never fire for a chord the application owns.
export { usePluginChordClaims,  } from './PluginChords';

// The arrow/Home/End selection rule for a list of records, published so every plugin list moves its
// current row the same way. The conversations, sessions, and schedules lists each carried their own
// identical copy before this, kept in step only by comments. Additive, so `TAB_PLUGIN_API_VERSION`
// does not move.
export { nextListSelection } from '../shared/list-selection';
// The relative last-activity wording, published so the sessions and connections tables read the same
// age the same way. Additive, so `TAB_PLUGIN_API_VERSION` does not move.
export { relativeActivity } from '../shared/relative-activity';
// The editor's Cmd+F find overlay and its state, published so a plugin tab searching its own lines —
// the shell's terminal transcript — offers the same dialog and keys rather than a second one. Additive,
// so `TAB_PLUGIN_API_VERSION` does not move.
export { LineFind } from '../shared/line-find/LineFind';
export { useLineFind } from '../shared/line-find/useLineFind';
export { HistoryPicker } from '../shared/command-bar/HistoryPicker';
export { handlePickerKey } from '../shared/picker-keyboard';

// The "this is a JSON object rather than a scalar or an array" guard, published so a client plugin
// decodes a payload with the same rule the server side does rather than its own copy of it. It
// re-exports the canonical definition the server plugin surface already publishes, so the two sides
// agree by construction. Additive, so `TAB_PLUGIN_API_VERSION` does not move.
export { isRecord } from '@shared/value-guards';

// The one clipboard writer, published so a plugin's copy reaches the same capture seam every other
// copy in the application does rather than being invisible to the clipboard history. `copyText` is
// the fire-and-forget form every copy uses; `tryCopyText` reports whether the write landed for the
// one copy with something to say when the clipboard refuses. Publishing is additive, so
// `TAB_PLUGIN_API_VERSION` does not move.
export { copyText, tryCopyText } from '../shared/system-clipboard';

// A value that shows for a fixed time and then clears itself, published so a plugin's brief
// confirmation (a saved file name) restarts on each new one and cannot fire after unmount, instead
// of hand-rolling a timer. Additive, so `TAB_PLUGIN_API_VERSION` does not move.
export { useTransientValue } from '../shared/useTransientValue';
export { useLatestRef } from '../shared/useLatestRef';

// The selection *state* behind that rule, for a plugin list whose rows arrive whole: which row is
// highlighted, which row the user confirmed, and the three rules that keep both inside a list the
// server has since rebuilt. Published on the same terms as `nextListSelection` — the two lists that
// drive a record selection kept an identical copy of this too, down to the scroll query. Additive, so
// `TAB_PLUGIN_API_VERSION` does not move.
export {
  useListSelection,
  type ListRowClick,
  type ListSelection,
} from '../shared/list-selection';

// A plugin tab's unsaved work, in the shape the host's close guard already reasons about (see
// `DirtyTabHandle`). A plugin may not refuse a host-initiated close itself, render its own modal
// over the app, or choose a host dialog's wording — it supplies these three answers and the host
// decides when to ask, which dialog to draw, and what each button does.
//
// `save` resolves only once the work is confirmed written, and rejects when it is not. That is not a
// way to refuse a close: the host still decides what a rejection means. It is how a plugin says the
// work is still unsaved, so the host keeps the tab rather than closing over it.
export type TabDirtyHandle = {
  isDirty(): boolean;
  save(): Promise<void>;
  focus(): void;
};

// Small in-memory state scoped to one open plugin tab. The host owns its lifetime and clears it when
// the tab closes; a plugin may use it for view state that must survive a placement remount.
export type TabPluginState = {
  get<Value>(key: string): Value | undefined;
  set<Value>(key: string, value: Value): void;
  delete(key: string): void;
  // Optional change notification for a mounted body observing updates from another placement.
  subscribe?(listener: () => void): () => void;
};

// One live terminal, attached for as long as the caller holds the handle. The bytes already travel
// the application's own `pty` channel — this is the fourth consumer of it rather than a fifth
// definition of one — so the plugin gains a terminal and no new transport.
export type PluginTerminal = {
  write(data: string): void;
  resize(cols: number, rows: number): void;
  // Called once when the process behind this terminal has exited. A plugin holding a terminal whose
  // process is gone cannot tell: nothing on this side reports a death it did not witness.
  onExit(handler: () => void): void;
  detach(): void;
};

export type TabPluginClientCapabilities = {
  resourceUrl(reference: string): string;
  intent<Result>(name: string, payload: unknown): Promise<Result>;
  // A control the host rendered and this module only carries. The node is built one layer up, in the
  // component that already renders around the plugin, so this contract never imports a component of
  // its own — see `PluginBody`.
  splitAction: ReactNode;
  // Whether this plugin's tab is the visible one in its pane. A plugin tab stays mounted while
  // hidden — that is what preserves video playback and editor-style view state across tab switches —
  // so anything a plugin binds globally (a window key listener, say) has to consult this rather than
  // assume it is on screen. The host owns the answer; a plugin must never read it off the DOM.
  active: boolean;
  // This tab's own label, stable for as long as it is open. A plugin needs it wherever the host asks a
  // view to key per-tab state on something — `useStatusWindows` re-arms its auto-show when this
  // changes — and has no other way to learn it, since the capability object deliberately withholds the
  // client and a plugin must not read the DOM. Optional for the reason `attachTerminal` is: the host
  // always knows the label, but fourteen plugin fixtures build this object and none of them keys
  // anything by it. Absent means "no per-tab identity is available to you".
  label?: string;
  // Ephemeral state owned by this tab and cleared when it closes. Optional for older capability
  // fixtures; plugins that use it can preserve local view state across host placement remounts.
  tabState?: TabPluginState;
  dotColor?: string;
  // The remote target and its session control, present together only for a remote tab. The host
  // resolves the target from this tab's view and scopes each action to this tab's label.
  remote?: RemoteTargetView;
  remoteSession?: {
    state: RemoteSessionState;
    onAction(action: 'detach' | 'attach'): Promise<boolean>;
  };
  // Which sidebar this tab is docked into, or `null` when it sits in the centre strip. Placement is
  // host-owned, and a plugin that lays itself out differently in a narrow sidebar reads it here
  // rather than measuring the host's frame or sniffing its DOM.
  dock: 'left' | 'right' | null;
  // The chord ids this plugin's declaration claimed, as the host accepted them at activation and sends
  // them on this tab's view. Read them here rather than writing them out in the plugin: a second copy
  // is a second thing that can disagree with the claim actually enforced, and nothing would notice
  // when it did. Optional, like `attachTerminal`, so the plugin fixtures that build a capability
  // object are not churned for a field none of them claims; absent means the declaration claimed none.
  claimedChords?: readonly string[];
  // Close this tab. Unlike `splitAction` this is a callback rather than a host-rendered control,
  // because a plugin may need to close on something other than a click of its own button — an
  // embedded cross-origin page swallows the host's Cmd+W and has to answer for it itself. The host
  // honours `terminalExited` only when this tab's own payload carries that terminal's id as a
  // top-level string `ptyId` and the terminal no longer runs for the tab; otherwise the tab stays open.
  close(reason?: { terminalExited: string }): void;
  // Register this tab's unsaved work with the host, or pass `null` to drop the registration, even
  // while the tab remains open. Optional so a plugin that has nothing to save behaves exactly as it
  // did before this existed. Call it again whenever the answer to `isDirty` changes: re-registering
  // is how the host learns, and it is what puts the unsaved marker in the tab strip beside this tab's
  // name. A placement change can unmount the view without closing the tab, so keep the registration
  // when work should survive that move; the host removes it when the tab closes.
  registerDirtyHandle?(handle: TabDirtyHandle | null): void;
  // Write text to the system clipboard through the same helper every other surface in the
  // application copies with, so a plugin does not carry a second implementation of it — a plugin
  // cannot reach that helper, and a lazily loaded chunk that grows its own would be a second place a
  // copy is observed and could drift.
  copyText(text: string): void;
  // Attach to a terminal this plugin's tab owns, by the id its payload carries, handing every byte it
  // produces to `onData`. Bytes already produced are flushed into `onData` before this returns, so a
  // plugin attaching late still renders what the shell said before it did. Returns a handle whose
  // `detach` releases the attachment; call it on teardown, or a hidden tab keeps a live subscription
  // to a terminal nothing is rendering. Optional, like `registerDirtyHandle`, because a plugin with no
  // terminal behaves exactly as it did before this existed.
  attachTerminal?(ptyId: string, onData: (data: string) => void): Promise<PluginTerminal>;
  // Open a file navigator rooted at this tab through a tab-scoped RPC rather than a command.
  // Optional for the same reason as `attachTerminal`.
  openFileNavigator?(): void;
  // Open the diff tab on this tab's own workspace. Like the navigator action above, this is a
  // tab-scoped RPC rather than a command: a command run in
  // this tab would diff whatever its command line resolves, not the environment this tab is working
  // in. Optional for the same reason as `attachTerminal`.
  openDiffHere?(): void;
  // Open the New schedule dialog, the same one typing bare `schedule` opens. Sent as the command
  // rather than as a tab-scoped RPC because the dialog is the command's answer, and the schedules
  // tab reaches it the same way a shell or harness tab's command bar does.
  openScheduleLaunch?(): void;
  // Open or focus the app-wide connections tab by sending the bare `connections` command, the same
  // answer a typed command gets. Optional so the capability fixtures that build this object need no
  // change, like the other tab-scoped openers.
  openConnections?(): void;
  // Open this plugin tab's own ACP transcript as an editor tab. The host supplies the label so a
  // plugin cannot ask to open another tab's transcript.
  openAcpTranscript?(): void;
  // Open or focus the connection tab behind a popup row. Bound to this plugin tab's label by the
  // host, and only a durable `recordId` or a tab-scoped `acpRef` is sent: monitor and editor rows
  // stay snapshot-only. Additive, so the plugin API version does not move.
  openConnection?(row: ConnectionView): void;
  onBackgroundReply?(receive: (reply: BackgroundReplyView) => void): () => void;
  onPendingAcpReplyName?(receive: (update: PendingAcpReplyNameView) => void): () => void;
  // This tab's asciicast recording, or absent before the tab's terminal has produced any output. Its
  // presence is also what makes the recording flag pressable, so a plugin drawing that flag reads
  // this field rather than keeping its own state — the host is the only thing that knows when the
  // recorder opened its file. Only for a plugin whose declaration asked for `recordsTerminal`.
  recording?: string;
  // Open this tab's recording in the tab that plays it. Supplied together with `recording` and
  // absent without it, for the same reason: an inert flag is a flag with no button behind it.
  openRecording?(): void;
  // Present when this tab will never record because `logEnabled` is false, so the recording flag
  // reads "not recording". Additive: older hosts never send it, and the plugin API version is unchanged.
  recordingOff?: true;
  // This tab's plain-text transcript, or absent before the transcript file has opened — and always
  // absent under `logEnabled: false`, because the server never sets it then.
  transcript?: string;
  // Open this tab's transcript in an editor tab. Supplied together with `transcript` and absent
  // without it, for the same reason as `openRecording`.
  openTranscript?(): void;
  // Report the colors this plugin's own terminal resolved, so its session's recording carries the
  // foreground, background and 16 ANSI colors it ran under rather than whatever theme is active when
  // it is replayed. The same report the host's own terminal surfaces make through the same RPC; the
  // server cannot work the colors out itself, because they live only in the web stylesheet. Optional
  // because a plugin with no terminal of its own has nothing to report.
  reportTerminalColors?(id: string, colors: TerminalColors): void;
  // Open a link the way a click on it in a shell tab's transcript does: a web address through `open`,
  // a `path:line` reference in an editor tab, and anything else not at all. A plugin rendering markdown
  // of its own needs it because the default for an anchor click is to navigate the whole application
  // window away. Optional for the same reason as `attachTerminal`.
  openLink?(href: string): void;
  reportFailure(reason: string): void;
};

export type PluginClientCapabilityOptions = {
  host: PluginHost;
  pluginId: string;
  label: string;
  client: JanusClient;
  active: boolean;
  dock: 'left' | 'right' | null;
  onClose: (reason?: { terminalExited: string }) => void;
  splitAction?: ReactNode;
  onDirtyHandle?: (handle: TabDirtyHandle | null) => void;
  tabState?: TabPluginState;
  claimedChords?: readonly string[];
  dotColor?: string;
  recording?: string;
  recordingOff?: true;
  transcript?: string;
  remoteCapabilities?: {
    remote?: RemoteTargetView;
    remoteSession?: TabPluginClientCapabilities['remoteSession'];
  };
};

export { createPluginClientCapabilities } from './plugin-client-capabilities';
export { fireIntent } from './fire-intent';
