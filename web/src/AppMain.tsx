import React, { useState } from 'react';
import type { HarnessLaunchView, ScheduleLaunchView, TabView } from '@shared/protocol';
import type { JanusClient } from './shared/ws/ws';
import { AppShell } from './AppShell';
import { AppCenterActionArea } from './AppCenterActionArea';
import { AppReportingSection } from './AppReportingSection';
import { HarnessLaunchDialog } from './harness/HarnessLaunchDialog';
import type { HarnessLaunchFields } from './harness/harness-launch-command';
import { ScheduleDialog } from './ScheduleLaunchDialog/ScheduleDialog';
import type { ScheduleFields } from './ScheduleLaunchDialog/schedule-command';
import { QuitDialog } from './QuitDialog/QuitDialog';
import { CloseSaveGuard } from './unsaved-work/CloseSaveGuard';
import { PickerOverlays } from './pickers/PickerOverlays';
import { firstOpenOverlay } from './pickers/overlay-registry';
import type { PickerOverlayView } from './pickers/picker/overlay-view';
import { mountedPickerOverlayProps } from './pickers/picker/overlay-props';
import type { TabEntry } from './tab-entries';
import type { CommandInputDropHandle } from './shared/drop-handles';
import type { LayoutState } from './useLayoutState';
import type { DirtyTabHandle, HarnessTabHandle, QuestionPanelHandle } from './shared/tab/handles';
import type { TabPluginState } from './plugins/api';

type AppMainProps = LayoutState & {
  current?: TabView;
  inputReference: React.RefObject<HTMLTextAreaElement | null>;
  dropRef: React.RefObject<CommandInputDropHandle | null>;
  quitConfirmOpen: boolean;
  // Every overlay's state, built once by `usePickerOverlays`. `PickerOverlays` takes exactly this
  // bag, and the two overlays a mounted harness tab renders are projected out of it below.
  pickers: PickerOverlayView;
  pickerSourceTab?: string;
  tabs: TabView[];
  activeTab: number;
  secondaryTab?: number;
  windowFocused: boolean;
  actionEntries: TabEntry[];
  reportingEntries: TabEntry[];
  closeTab: (index: number, reason?: { terminalExited: string }) => void;
  harnessHandles: React.RefObject<Map<string, HarnessTabHandle>>;
  questionPanelRef: React.RefObject<QuestionPanelHandle | null>;
  onQuestionPanelRemove: (hadFocus: boolean) => void;
  tabHandles: React.RefObject<Map<string, DirtyTabHandle>>;
  dirtyPluginTabs: ReadonlySet<string>;
  registerPluginDirtyHandle: (label: string, handle: DirtyTabHandle | null) => void;
  getPluginTabState: (label: string) => TabPluginState;
  harnessLaunch: HarnessLaunchView | null;
  scheduleLaunch: ScheduleLaunchView | null;
  confirmQuit: () => void;
  cancelQuit: () => void;
  quitWalkRef: React.RefObject<(() => boolean) | null>;
  saveWalkOpenRef: React.RefObject<boolean>;
  onQuit: () => void;
  revealDocked: (label: string) => boolean;
  guardRef: React.RefObject<((index: number) => boolean) | null>;
  client: JanusClient;
};

// The root render tree: the focused agent body plus the shell/sidebars/dialogs around it.
// Split out of App.tsx to keep it under the file-size limit.
export function AppMain({
  current, client, inputReference,
  pickers, pickerSourceTab, tabs,
  quitConfirmOpen, dropRef,
  activeTab, secondaryTab, windowFocused, actionEntries, reportingEntries, closeTab,
  sidebarLeftWidth, setSidebarLeftWidth, sidebarRightWidth, setSidebarRightWidth,
  reportingHeightPct, setReportingHeightPct, focusLeft, focusRight,
  splitPct, setSplitPct,
  harnessHandles, questionPanelRef, onQuestionPanelRemove, tabHandles,
  dirtyPluginTabs, registerPluginDirtyHandle, getPluginTabState,
  harnessLaunch, scheduleLaunch, confirmQuit, cancelQuit,
  quitWalkRef, saveWalkOpenRef, onQuit, revealDocked, guardRef,
}: AppMainProps) {
  const [harnessRemembered, setHarnessRemembered] = useState<HarnessLaunchFields | null>(null);
  const [scheduleRemembered, setScheduleRemembered] = useState<ScheduleFields | null>(null);
  const pickerOverlays = <PickerOverlays {...pickers} />;

  return (
    <AppShell
      tabs={tabs} client={client} dropRef={dropRef}
      notificationsVisible={current?.view === 'notifications'}
      sidebarLeftWidth={sidebarLeftWidth} onSidebarLeftWidthChange={setSidebarLeftWidth}
      sidebarRightWidth={sidebarRightWidth} onSidebarRightWidthChange={setSidebarRightWidth}
      focusLeft={focusLeft} focusRight={focusRight}
      onPluginDirtyHandle={registerPluginDirtyHandle}
      getPluginTabState={getPluginTabState}
      dirtyPluginTabs={dirtyPluginTabs}
      pickerOverlays={pickerOverlays} pickerSourceTab={pickerSourceTab}
    >
      <AppCenterActionArea
        entries={actionEntries} tabs={tabs} activeTab={activeTab} secondaryTab={secondaryTab}
        splitPct={splitPct} setSplitPct={setSplitPct}
        client={client} closeTab={closeTab}
        onFocusCommandBar={() => inputReference.current?.focus()}
        onFocusEditor={(label) => tabHandles.current.get(label)?.focus()}
        windowFocused={windowFocused}
        dirtyTabs={dirtyPluginTabs}
        mountedProps={{
          harnessHandles, tabHandles, questionPanelRef, onQuestionPanelRemove,
          onPluginDirtyHandle: registerPluginDirtyHandle,
          getPluginTabState,
          pickerOverlays,
          pickerSourceTab,
          overlayOpen: firstOpenOverlay(pickers.overlays) !== undefined,
          ...mountedPickerOverlayProps(pickers),
        }}
      />
      <AppReportingSection entries={reportingEntries} client={client} onClose={closeTab}
        heightPct={reportingHeightPct} onHeightPctChange={setReportingHeightPct} />
      {harnessLaunch && (
        <HarnessLaunchDialog view={harnessLaunch} client={client} remembered={harnessRemembered} onRemember={setHarnessRemembered} />
      )}
      {scheduleLaunch && (
        <ScheduleDialog view={scheduleLaunch} client={client} remembered={scheduleRemembered} onRemember={setScheduleRemembered} />
      )}
      {quitConfirmOpen && <QuitDialog onConfirm={confirmQuit} onCancel={cancelQuit} />}
      <CloseSaveGuard
        tabs={tabs} activeTab={activeTab} tabHandles={tabHandles} client={client} guardRef={guardRef}
        quitWalkRef={quitWalkRef} saveWalkOpenRef={saveWalkOpenRef}
        onQuit={onQuit} revealDocked={revealDocked}
      />
    </AppShell>
  );
}
