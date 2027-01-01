import type { LogEntry, Tab, PluginTabRecord, EditorView } from './types.js';
import type { FileNavigatorView } from './file-navigator-view.js';
import type { HarnessView } from './harness-view.js';
import { defaultGroupName } from './groups.js';

export const makeTab = (label: string, dotColor: string, number: number = 1, commandHistory: string[] = [], log: LogEntry[] = [], workspaceDirectory?: string, group: number = 1, groupColor: string = dotColor, groupName = defaultGroupName(group)): Tab => ({
  label,
  dotColor,
  number,
  group,
  groupName,
  groupColor,
  log,
  cmdHistory: commandHistory,
  cmdHistoryIdx: -1,
  scrollOffset: 0,
  runtime: { busy: false, context: [], queue: [] },
  workspaceDir: workspaceDirectory,
});

// A bundled-plugin view tab (opened via `open <image>`, `open <video>`, or a plugin's own command).
// It carries no transcript/history/shell — just the plugin's payload — and keeps a unique `label`
// derived from the plugin's label prefix so several can coexist.
export const makePluginTab = (
  label: string, dotColor: string, number: number, group: number, groupColor: string,
  title: string, plugin: PluginTabRecord, groupName = defaultGroupName(group),
): Tab => ({
  ...makeTab(label, dotColor, number, [], [], undefined, group, groupColor, groupName),
  view: 'plugin',
  title,
  plugin,
});


// An editor view tab (opened via `open <text file>` or `edit <file>`). Hosts the plain-text editor.
export const makeEditorTab = (label: string, dotColor: string, number: number, group: number, groupColor: string, editor: EditorView, groupName = defaultGroupName(group)): Tab => ({
  ...makeTab(label, dotColor, number, [], [], undefined, group, groupColor, groupName),
  view: 'editor',
  title: editor.name,
  editor,
});

// A harness view tab (opened via `harness <name>`). The entire tab body is a live PTY terminal.
export const makeHarnessTab = (label: string, dotColor: string, number: number, group: number, groupColor: string, harness: HarnessView, workspaceDirectory?: string, groupName = defaultGroupName(group)): Tab => ({
  ...makeTab(label, dotColor, number, [], [], workspaceDirectory, group, groupColor, groupName),
  view: 'harness', title: label, harness,
});

// A file navigator view tab (opened via `files [path]`). Shows a directory tree rooted at `files.root`.
export const makeFilesTab = (label: string, dotColor: string, number: number, group: number, groupColor: string, files: FileNavigatorView, groupName = defaultGroupName(group)): Tab => ({
  ...makeTab(label, dotColor, number, [], [], undefined, group, groupColor, groupName),
  view: 'files',
  title: 'navigator',
  files,
});

// A notifications view tab (opened via `notifications`). A singleton, view-only feed whose body is
// the standard transcript fed by its own `log`; it takes no typed input. Live and in-memory like
// the file navigator tab — never persisted, never restored on launch.
export const makeNotificationsTab = (label: string, dotColor: string, number: number, group: number, groupColor: string, groupName = defaultGroupName(group)): Tab => ({
  ...makeTab(label, dotColor, number, [], [], undefined, group, groupColor, groupName),
  view: 'notifications',
  title: 'notifications',
});
