// Client -> server requests that belong to no single feature domain: tab lifecycle and ordering,
// the command queue, PTY streams, dialogs, and transcript openers. Composed into the shared
// `RpcCall` union by ../protocol.ts.
import type { AcpRef } from './tab.js';

// A popup row's opener: either a durable record id, or the ACP session the requesting tab currently
// owns. `tab` is the popup-owning tab, which the server binds the request to rather than trusting it
// as a target of its own.
export type OpenConnectionRecordParams =
  | { tab: string; recordId: string }
  | { tab: string; acpRef: Extract<AcpRef, { scope: 'tab' }> };

export type LayoutSizes = {
  sidebarLeft: number;
  sidebarRight: number;
  tabAreaPct: number;
  // The left pane's share of the center area when a split is showing.
  splitPct: number;
};

// Tab creation/closing flow through `command` (`agent`, `close`); `setActiveTab`/`moveTab` are
// pure-UI shortcuts.
export type CoreRpcCall =
  | { method: 'init'; params: Record<string, never> }
  | { method: 'command'; params: { text: string; tab?: string } }
  | { method: 'setActiveTab'; params: { index: number } }
  | { method: 'focusTab'; params: { label: string } }
  | { method: 'closeTab'; params: { label: string; terminalExited?: string } }
  | { method: 'renameTab'; params: { index: number; title: string } }
  // Patch or remove one entry in a tab's command queue (see `command-queue.md`): the named tab's, or the
  // active tab's when none is named. Index-based against that tab's queue; no-ops server-side when
  // the index is out of range or the named tab is not open.
  | { method: 'editQueuedCommand'; params: { index: number; text: string; tab?: string } }
  | { method: 'deleteQueuedCommand'; params: { index: number; tab?: string } }
  | { method: 'moveTab'; params: { dir: -1 | 1 } }
  | { method: 'moveTabToOtherPane'; params: { index: number } }
  | { method: 'reorderTab'; params: { dir: -1 | 1 } }
  | { method: 'reorderTabTo'; params: { from: number; to: number } }
  | { method: 'reorderTabTo'; params: { parentIdentity: string; sourceIdentity: string; destinationIdentity: string } }
  | { method: 'resetAcp'; params: { tab: string } }
  // Close the "New harness" launch dialog without launching (Cancel/Escape).
  | { method: 'closeHarnessLaunch'; params: Record<string, never> }
  | { method: 'answerQuestion'; params: { tab: string; id: string; answer: string | string[] | Record<string, string | string[]> | null } }
  // Save the human's place in a pending batch. `id` is the batch entry's server id, not a caller
  // question id; a stale id or an out-of-range step is acknowledged and ignored by the manager.
  | { method: 'updateQuestionDraft'; params: { tab: string; id: string; step: number; answers: Record<string, string | string[]> } }
  | { method: 'complete'; params: { text: string; cursor: number } }
  | { method: 'resize'; params: { cols: number; rows: number } }
  | { method: 'ptyInput'; params: { id: string; data: string; tab?: string } }
  | { method: 'ptyResize'; params: { id: string; cols: number; rows: number; tab?: string } }
  // Ask for the current screen of a mirrored PTY as terminal output, so a terminal that attached
  // late (a reloaded page, a second window, a reconnect) can adopt the state the program on the
  // other end believes it has. The snapshot is written back as ordinary `pty` data for `id`, and a
  // PTY with no server-side mirror simply produces none.
  | { method: 'ptyResync'; params: { id: string } }
  | { method: 'pluginTerminalAttach'; params: { id: string; tab: string } }
  | { method: 'ptyKill'; params: { id: string } }
  // The terminal colors a pty-backed surface resolved, reported once after it mounts so the session's
  // recording carries the foreground and background it ran under, and the 16 ANSI colors when the
  // surface resolves them. The server holds app theme names, not the colors a theme defines, so it
  // cannot work them out for itself. `palette` is optional: a surface that reports without it still
  // records `fg`/`bg` alone.
  | { method: 'reportTerminalColors'; params: { id: string; fg: string; bg: string; palette?: readonly string[] } }
  // Report the client's current sizes on connect and after a manual resize completes, so the server
  // always holds the latest values for `layout show` to read synchronously. Client-only, no reply —
  // the reverse of the server->client `layout` event.
  | { method: 'reportLayout'; params: LayoutSizes }
  // Report a shortcut blocked by the client's disabled-command projection, so the server can re-check
  // against its own snapshot and emit the existing command-disabled notification. `tab` is ignored
  // when it names no open tab.
  | { method: 'reportBlockedCommand'; params: { text: string; tab: string } }
  // Dock a dockable tab (file navigator or notifications) into a sidebar (`'left'` | `'right'`), or
  // undock it back to the center tab strip (`null`). Explicit set, not "cycle" — the cycle order
  // lives client-side. The handler is generic, so both dockable tab kinds share this one RPC.
  | { method: 'setDock'; params: { index: number; dock: 'left' | 'right' | null } }
  | { method: 'launchShellFor'; params: { label: string } }
  // Open the diff tab on the named tab's own workspace, triggered by the Show diff in the workspace
  // button in a shell or harness tab's metadata row. No-ops when the tab has no workspace, which is
  // the same thing the button's disabled state says on screen. `label` is the requesting tab's own.
  | { method: 'openDiffFor'; params: { label: string } }
  // Open the named tab's transcript file in an editor tab: a harness tab's session transcript from
  // its tailer (the same file `harness transcript` opens), otherwise a shell tab's text transcript
  // from its tab record. Triggered by the clipboard button in a harness or shell tab's metadata row.
  // No-ops when neither exists. `label` is the requesting tab's own label.
  | { method: 'openTranscriptFileFor'; params: { label: string } }
  // Open the named tab's asciicast recording in the tab that plays it, triggered by the recording
  // flag in a harness, ssh, or shell tab's metadata row. No-ops when the tab has no recording, which
  // is the same thing the flag's disabled state says on screen. `label` is the requesting tab's own.
  | { method: 'openRecordingFor'; params: { label: string } }
  | { method: 'openMemoryFor'; params: { label: string } }
  // Write the ACP session identified by `acpRef` to a plain-text capture file and open it in a
  // read-only editor tab, triggered by the clipboard button on a connections-panel ACP row. An
  // empty exchange substitutes a `No transcript yet.` placeholder rather than no-opping.
  | { method: 'openAcpTranscript'; params: { acpRef: AcpRef } }
  // Open or focus the connection tab for a popup row: a durable record id, or the requesting tab's
  // own live ACP record. Dispatches the connections plugin's existing `connection <id>` command in
  // the owning tab; a missing record or stale tab binding is a no-op. It never opens a snapshot.
  | { method: 'openConnectionRecord'; params: OpenConnectionRecordParams }
  // List every gitignore-aware file under the project/launch directory, for the Cmd+P quick-open
  // overlay. Replies (deferred) with `{ root, paths }` — `root` is the absolute launch directory,
  // `paths` are its root-relative paths — so the client can join them into an absolute path for
  // the `edit` command regardless of the active tab's own cwd.
  | { method: 'projectFiles'; params: Record<string, never> }
  // Make the notifications feed visible, from a click on a toast. Runs the same escalation a burst
  // of notifications does: the feed docks into the right sidebar (or, if one already exists hidden
  // in the centre strip, is docked right), the active tab is left alone, and every toast on screen
  // is cleared. Writes no transcript entry anywhere — it is a UI gesture, not a command anyone typed.
  | { method: 'revealNotifications'; params: Record<string, never> };
