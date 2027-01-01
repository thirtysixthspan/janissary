import { z } from 'zod';
import { isRecord, isStringArray } from '../value-guards.js';

const noFields = z.object({});
const byLabel = z.object({ label: z.string() });
const byTab = z.object({ tab: z.string() });
const byId = z.object({ id: z.string() });
const byIndex = z.object({ index: z.int() });
const byDir = z.object({ dir: z.literal([-1, 1]) });

// One shape shared by a batch answer and a draft update: a flat record keyed by caller question id,
// where a pick stays a list and every other kind is a string. `isRecord` rules out arrays and null.
const answerRecord = z.custom<Record<string, string | string[]>>(
  (value) => isRecord(value) && Object.values(value).every((answer) => typeof answer === 'string' || isStringArray(answer)),
);

// `AcpRef` is a discriminated union of two arms, so the scope decides which fields are read.
const tabAcpRef = z.object({
  scope: z.literal('tab'),
  label: z.string(),
  role: z.string().refine((role) => role.trim().length > 0),
});
const monitorAcpRef = z.object({ scope: z.literal('monitor'), name: z.string() });

export const CORE_SCHEMAS = {
  init: noFields,
  command: z.object({ text: z.string(), tab: z.string().optional() }),
  setActiveTab: byIndex,
  focusTab: byLabel,
  closeTab: z.object({ label: z.string(), terminalExited: z.string().optional() }),
  renameTab: z.object({ index: z.int(), title: z.string() }),
  // Patch or remove one entry in a tab's command queue (see `command-queue.md`): the named tab's, or the
  // active tab's when none is named. Index-based against that tab's queue; no-ops server-side when
  // the index is out of range or the named tab is not open.
  editQueuedCommand: z.object({ index: z.int(), text: z.string(), tab: z.string().optional() }),
  deleteQueuedCommand: z.object({ index: z.int(), tab: z.string().optional() }),
  moveTab: byDir,
  moveTabToOtherPane: byIndex,
  reorderTab: byDir,
  reorderTabTo: z.union([
    z.object({
      from: z.int(),
      to: z.int(),
      parentIdentity: z.undefined().optional(),
      sourceIdentity: z.undefined().optional(),
      destinationIdentity: z.undefined().optional(),
    }),
    z.object({
      parentIdentity: z.string(),
      sourceIdentity: z.string(),
      destinationIdentity: z.string(),
      from: z.undefined().optional(),
      to: z.undefined().optional(),
    }),
  ]),
  resetAcp: byTab,
  // Close the "New harness" launch dialog without launching (Cancel/Escape).
  closeHarnessLaunch: noFields,
  answerQuestion: z.object({
    tab: z.string(),
    id: z.string(),
    answer: z.union([z.string(), z.array(z.string()), answerRecord]).nullable(),
  }),
  // Save the human's place in a pending batch. `id` is the batch entry's server id, not a caller
  // question id; a stale id or an out-of-range step is acknowledged and ignored by the manager.
  updateQuestionDraft: z.object({ tab: z.string(), id: z.string(), step: z.int(), answers: answerRecord }),
  complete: z.object({ text: z.string(), cursor: z.int() }),
  resize: z.object({ cols: z.int(), rows: z.int() }),
  ptyInput: z.object({ id: z.string(), data: z.string(), tab: z.string().optional() }),
  ptyResize: z.object({ id: z.string(), cols: z.int(), rows: z.int(), tab: z.string().optional() }),
  // Ask for the current screen of a mirrored PTY as terminal output, so a terminal that attached
  // late (a reloaded page, a second window, a reconnect) can adopt the state the program on the
  // other end believes it has. The snapshot is written back as ordinary `pty` data for `id`, and a
  // PTY with no server-side mirror simply produces none.
  ptyResync: byId,
  pluginTerminalAttach: z.object({ id: z.string(), tab: z.string() }),
  ptyKill: byId,
  // Sizes reported after a manual drag are fractional pixels and a percentage, so they are checked
  // for being a real number rather than for being whole.
  // Report the client's current sizes on connect and after a manual resize completes, so the server
  // always holds the latest values for `layout show` to read synchronously. Client-only, no reply —
  // the reverse of the server->client `layout` event.
  reportLayout: z.object({
    sidebarLeft: z.number(),
    sidebarRight: z.number(),
    tabAreaPct: z.number(),
    // The left pane's share of the center area when a split is showing.
    splitPct: z.number(),
  }),
  // Report a shortcut blocked by the client's disabled-command projection, so the server can re-check
  // against its own snapshot and emit the existing command-disabled notification. `tab` is ignored
  // when it names no open tab.
  reportBlockedCommand: z.object({ text: z.string(), tab: z.string() }),
  // The terminal colors a pty-backed surface resolved, reported once after it mounts so the session's
  // recording carries the foreground and background it ran under, and the 16 ANSI colors when the
  // surface resolves them. The server holds app theme names, not the colors a theme defines, so it
  // cannot work them out for itself. `palette` is optional: a surface that reports without it still
  // records `fg`/`bg` alone.
  // Checked as plain strings here and as hex colors at the point of use: this schema's job is
  // shape, and refusing to admit a color would answer a formatting mistake the same way it answers a
  // malformed frame. `palette` is shape-checked as an optional array of 16 strings here and refused
  // for its hex values by `isTerminalColors`, the one place that decides what a valid color is.
  reportTerminalColors: z.object({
    id: z.string(),
    fg: z.string(),
    bg: z.string(),
    palette: z.array(z.string()).length(16).readonly().optional(),
  }),
  // Dock a dockable tab (file navigator or notifications) into a sidebar (`'left'` | `'right'`), or
  // undock it back to the center tab strip (`null`). Explicit set, not "cycle" — the cycle order
  // lives client-side. The handler is generic, so both dockable tab kinds share this one RPC.
  setDock: z.object({ index: z.int(), dock: z.literal(['left', 'right', null]) }),
  launchShellFor: byLabel,
  // Open the diff tab on the named tab's own workspace, triggered by the Show diff in the workspace
  // button in a shell or harness tab's metadata row. No-ops when the tab has no workspace, which is
  // the same thing the button's disabled state says on screen. `label` is the requesting tab's own.
  openDiffFor: byLabel,
  // Open the named tab's transcript file in an editor tab: a harness tab's session transcript from
  // its tailer (the same file `harness transcript` opens), otherwise a shell tab's text transcript
  // from its tab record. Triggered by the clipboard button in a harness or shell tab's metadata row.
  // No-ops when neither exists. `label` is the requesting tab's own label.
  openTranscriptFileFor: byLabel,
  // Open the named tab's asciicast recording in the tab that plays it, triggered by the recording
  // flag in a harness, ssh, or shell tab's metadata row. No-ops when the tab has no recording, which
  // is the same thing the flag's disabled state says on screen. `label` is the requesting tab's own.
  openRecordingFor: byLabel,
  openMemoryFor: byLabel,
  // Write the ACP session identified by `acpRef` to a plain-text capture file and open it in a
  // read-only editor tab, triggered by the clipboard button on a connections-panel ACP row. An
  // empty exchange substitutes a `No transcript yet.` placeholder rather than no-opping.
  openAcpTranscript: z.object({ acpRef: z.union([tabAcpRef, monitorAcpRef]) }),
  // Open or focus the connection tab for a popup row: a durable record id, or the requesting tab's
  // own live ACP record. Dispatches the connections plugin's existing `connection <id>` command in
  // the owning tab; a missing record or stale tab binding is a no-op. It never opens a snapshot.
  // Exactly one target, and a tab-scoped reference must name the popup-owning tab itself. Monitor
  // scope is snapshot-only and never reaches the record opener.
  openConnectionRecord: z.union([
    z.object({ tab: z.string(), recordId: z.string(), acpRef: z.undefined().optional() }),
    z.object({ tab: z.string(), recordId: z.undefined().optional(), acpRef: tabAcpRef })
      .refine((params) => params.acpRef.label === params.tab),
  ]),
  // List every gitignore-aware file under the project/launch directory, for the Cmd+P quick-open
  // overlay. Replies (deferred) with `{ root, paths }` — `root` is the absolute launch directory,
  // `paths` are its root-relative paths — so the client can join them into an absolute path for
  // the `edit` command regardless of the active tab's own cwd.
  projectFiles: noFields,
  // Make the notifications feed visible, from a click on a toast. Runs the same escalation a burst
  // of notifications does: the feed docks into the right sidebar (or, if one already exists hidden
  // in the centre strip, is docked right), the active tab is left alone, and every toast on screen
  // is cleared. Writes no transcript entry anywhere — it is a UI gesture, not a command anyone typed.
  revealNotifications: noFields,
};
