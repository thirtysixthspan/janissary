import type React from 'react';
import { useMemo } from 'react';
import type { ProfileRow, TabView, TaskRow } from '@shared/protocol';
import type { PickerCommands } from '../shared/command-bar/picker-commands';
import type { JanusClient } from '../shared/ws/ws';
import type { CommandInputDropHandle } from '../shared/drop-handles';
import type { PluginCommandLineInsertions, PluginCommandLineReplacements } from '../shared/command-bar/AppCommandBar';
import { hostsCommandBar } from '../shared/command-bar/hosts-command-bar';
import { getRecentHistory } from './recent-history';
import { buildOverlayOpenState } from './overlay-registry';
import type { PickerOverlaysState } from './picker/overlays-state';
import { buildPickerOverlayView, type PickerOverlayView } from './picker/overlay-view';
import { buildPickerKeyBindings, type PickerKeySnapshot, type PickerKeyCallbacks } from './picker/key-bindings';
import { useThemePicker } from './useThemePicker';
import { useAppThemePicker } from './useAppThemePicker';
import { useHistPicker } from './useHistPicker';
import { useTabNav } from './useTabNav';
import { useQuickOpen } from './useQuickOpen';
import { useQueuePicker } from './useQueuePicker';
import { usePopulatePickers } from './usePopulatePickers';

type Input = {
  client: JanusClient;
  current: TabView | undefined;
  // The tab whose plugin bar raised the open picker, when one did. The queue and task pickers act on
  // that tab rather than on the current one, so a picker raised from a docked shell edits its queue and
  // inserts into its bar.
  sourceTab?: string;
  tabs: TabView[];
  syntaxTheme: string;
  tasks: TaskRow[];
  profiles: ProfileRow[];
  runCommand: (text: string, tab?: string) => void;
  inputRef: React.RefObject<HTMLTextAreaElement | null>;
  dropRef: React.RefObject<CommandInputDropHandle | null>;
  // Puts the keyboard on the harness terminal with this PTY id, after the task picker types into it.
  focusHarness: (ptyId: string) => void;
  pluginCommandLineInsertions: PluginCommandLineInsertions;
  pluginCommandLineReplacements: PluginCommandLineReplacements;
};

// The `commands` bag this hook builds, re-exported from the shared module both features name so a
// consumer can still reach the type through here.
export type { PickerCommands } from '../shared/command-bar/picker-commands';

// The app theme setter, written by the server state stream.
export type PickerServerSetters = {
  setTheme: (theme: string) => void;
};

// The one owner of every modal overlay's state. Eight hooks used to be called and destructured in
// `App.tsx`, and their ~fifty results re-listed by hand three more times: as props on `AppMain` and
// again on `PickerOverlays`, as an eight-field subset inside `AppMain`'s `mountedProps`, and as the
// window key handler's snapshot and callbacks under a second set of names. Each consumer now gets one
// bag built by one function, so a field can no longer be present in one restatement and missing from
// another. The bags are separate — nothing here becomes a context, and the key handler's snapshot
// stays a plain object read through `useLatestRef` at event time.
export function usePickerOverlays(input: Input): {
  overlays: ReturnType<typeof buildOverlayOpenState>;
  view: PickerOverlayView;
  keys: PickerKeySnapshot & PickerKeyCallbacks;
  commands: PickerCommands;
  serverState: PickerServerSetters;
  onEditQueued: (text: string) => void;
  onDeleteQueued: () => void;
} {
  const {
    client, current, sourceTab, tabs, syntaxTheme, tasks, profiles,
    pluginCommandLineInsertions, pluginCommandLineReplacements,
  } = input;
  const { runCommand, inputRef, dropRef, focusHarness } = input;

  // The picker lists the tab's recent history, most recent at the bottom (suppressed when empty).
  const recent = useMemo(() => getRecentHistory(current?.cmdHistory ?? [], 10), [current]);
  // The tab the queue and task pickers act on: the source tab while it is open, else the current tab.
  const pickerTab = useMemo(
    () => tabs.find((tab) => tab.label === sourceTab) ?? current,
    [tabs, sourceTab, current],
  );
  const queueItems = useMemo(() => pickerTab?.commandQueue ?? [], [pickerTab]);
  const harness = pickerTab?.view === 'harness' ? pickerTab.harness : undefined;
  const profileOwner = sourceTab === undefined ? current : tabs.find((tab) => tab.label === sourceTab);
  const profileOwnerLabel = sourceTab ?? current?.label;
  const profileHarnessPtyId = profileOwner?.view === 'harness' ? profileOwner.harness?.ptyId : undefined;

  const themes = useThemePicker(syntaxTheme, runCommand);
  const appThemes = useAppThemePicker(runCommand);
  const history = useHistPicker(recent, runCommand);
  const nav = useTabNav(client, tabs);
  const quick = useQuickOpen(client);
  const queue = useQueuePicker(client, pickerTab, tabs);
  const shellLabel = hostsCommandBar(pickerTab) ? pickerTab?.label : undefined;
  const populate = usePopulatePickers({
    tasks, profiles, client, harnessPtyId: harness?.ptyId, harnessName: harness?.name, dropRef, focusHarness,
    pluginCommandLineInsertions, profileOwnerLabel, profileHarnessPtyId,
    profileReplacements: pluginCommandLineReplacements, shellLabel,
  });

  const overlays = buildOverlayOpenState({
    themePickerOpen: themes.themePickerOpen, appThemePickerOpen: appThemes.appThemePickerOpen,
    quickOpenOpen: quick.quickOpenOpen, navOpen: nav.navOpen, pickerOpen: history.pickerOpen,
    queueOpen: queue.queueOpen, taskPickerOpen: populate.taskPickerOpen, profilePickerOpen: populate.profilePickerOpen,
  });

  const state: PickerOverlaysState = {
    ...themes, ...appThemes, ...history, ...nav, ...quick, ...queue, ...populate,
    syntaxTheme, runCommand, recent, queueItems, tabs, commandInputRef: inputRef, overlays,
  };

  return {
    overlays,
    view: buildPickerOverlayView(state),
    keys: buildPickerKeyBindings(state),
    commands: {
      openPicker: history.openPicker,
      openThemePicker: themes.openThemePicker,
      openAppThemePicker: appThemes.openAppThemePicker,
      openQueue: queue.openQueue,
      openTaskPicker: populate.openTaskPicker,
      openProfilePicker: populate.openProfilePicker,
      navOpen: nav.navOpen,
      setNavOpen: nav.setNavOpen,
      openTabNavWithQuery: nav.openTabNavWithQuery,
    },
    serverState: {
      setTheme: appThemes.setTheme,
    },
    onEditQueued: queue.onEditQueued,
    onDeleteQueued: queue.onDeleteQueued,
  };
}
