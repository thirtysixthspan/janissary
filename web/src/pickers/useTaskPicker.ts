import { useCallback, useEffect, useMemo, useState } from 'react';
import type { TaskRow } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';
import type { CommandInputDropHandle } from '../shared/drop-handles';
import type { PluginCommandLineInsertions } from '../shared/command-bar/AppCommandBar';
import { flattenVisibleTaskRows, taskRowKey, type TaskRowIdentity } from './task-picker-keys';
import { firstSelectable, normalizeIndex } from './sectioned-rows';
import { insertIntoCommandLine } from './populate-command-line';

// State and handlers for the Ctrl+A / `tasks` picker. Selecting a task inserts an `execute …`
// command at the command line's current cursor (via the shared drop handle's `insertAtCaret`),
// leaving the rest of the line intact, and closes the popup — so the user can supplement or edit the
// command before running it themselves. A project task inserts the relative `execute ./ai/tasks/<path>`;
// a built-in (Janissary) task inserts `execute $janissary/ai/tasks/<path>`, where `$janissary` is the
// install root of whichever janissary spawned the agent — every spawned process is handed it (see
// src/janissary-root.ts), so the command resolves from any working directory and, unlike an absolute
// path this client could build, names the right installation when the agent runs on a remote machine.
// On a harness tab there is no command line, so the same text is sent straight into that harness's
// PTY input and the keyboard is handed back to that harness's terminal. Codex's composer reads a bare
// `$` as the start of a skill mention, so there, and only there, the shortcut is written `\$janissary`.
export function useTaskPicker(
  tasks: TaskRow[],
  client: JanusClient,
  harnessPtyId: string | undefined,
  dropRef: React.RefObject<CommandInputDropHandle | null>,
  focusHarness: (ptyId: string) => void,
  pluginCommandLineInsertions?: PluginCommandLineInsertions,
  shellLabel?: string,
  harnessName?: string,
) {
  const [taskPickerOpen, setTaskPickerOpen] = useState(false);
  const [taskPickerIndex, setTaskPickerIndex] = useState(0);
  const [expandedTaskDirs, setExpandedTaskDirs] = useState<Set<string>>(new Set());

  const visibleTasks = useMemo(() => flattenVisibleTaskRows(tasks, expandedTaskDirs), [tasks, expandedTaskDirs]);

  // The server rebuilds the task list on every broadcast; keep the selection on a real row when
  // the list shrinks or shifts under an open picker.
  useEffect(() => {
    setTaskPickerIndex((previous) => normalizeIndex(visibleTasks, previous));
  }, [visibleTasks]);

  const openTaskPicker = useCallback(() => {
    setTaskPickerIndex(firstSelectable(visibleTasks));
    setTaskPickerOpen(true);
  }, [visibleTasks]);

  const pickTask = useCallback(({ path, source }: TaskRowIdentity) => {
    const installRoot = harnessName === 'codex' ? String.raw`\$janissary` : '$janissary';
    const command = source === 'janissary'
      ? `execute ${installRoot}/ai/tasks/${path}`
      : `execute ./ai/tasks/${path}`;
    if (harnessPtyId) {
      insertIntoCommandLine(command, client, harnessPtyId, dropRef, focusHarness);
    } else if (shellLabel) {
      pluginCommandLineInsertions?.current.get(shellLabel)?.(command);
    } else {
      insertIntoCommandLine(command, client, undefined, dropRef, focusHarness);
    }
    setTaskPickerOpen(false);
  }, [client, harnessPtyId, harnessName, dropRef, focusHarness, pluginCommandLineInsertions, shellLabel]);

  const toggleTaskDir = useCallback(({ path, source }: TaskRowIdentity) => {
    setExpandedTaskDirs((prev) => {
      const next = new Set(prev);
      const key = taskRowKey(source, path);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }, []);

  return {
    taskPickerOpen, taskPickerIndex, setTaskPickerIndex, setTaskPickerOpen, openTaskPicker, pickTask,
    visibleTasks, toggleTaskDir,
  };
}
