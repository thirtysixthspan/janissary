import React, { useEffect, useRef } from 'react';
import type { TabView } from '@shared/protocol';
import type { JanusClient } from './shared/ws/ws';
import type { DirtyTabHandle, HarnessTabHandle } from './shared/tab/handles';
import { EditorTab } from './editor/EditorTab';
import { HarnessTabLayer } from './harness/HarnessTabLayer';
import type { PickerOverlayProps } from './pickers/picker/overlay-props';
import { TaskPicker } from './pickers/TaskPicker';
import { TabNavPicker } from './pickers/TabNavPicker';
import { QuestionPanel } from './shared/questions/QuestionPanel';
import type { QuestionPanelHandle } from './shared/tab/handles';
import { MountedTabBody, mountedTabBodyState } from './shared/tab/MountedTabBody';
import { PluginTabLayer } from './plugins/PluginTabLayer';
import { hostsCommandBar } from './shared/command-bar/hosts-command-bar';
import { indexedTabs, isHarnessTabView, isEditorTabView, isPluginTabView } from './shared/tab/view-guards';
import { useEditorPluginHost } from './useEditorPluginHost';
import { visibleTabs } from './shared/tab/visible-tabs';
import type { TabPluginState } from './plugins/api';
import { useAppSettingsContext } from './AppSettings';
import { truncateTabLabel } from './tab-label';
import { nestedStripEntries, type NestedStripEntriesView, type NestedStripEntry } from './harness/nested-strip-entries';

type Properties = {
  tabs: TabView[];
  current?: TabView;
  client: JanusClient;
  closeTab: (index: number, reason?: { terminalExited: string }) => void;
  harnessHandles: React.RefObject<Map<string, HarnessTabHandle>>;
  tabHandles: React.RefObject<Map<string, DirtyTabHandle>>;
  questionPanelRef?: React.RefObject<QuestionPanelHandle | null>;
  onQuestionPanelRemove?: (hadFocus: boolean) => void;
  visibleLabels?: string[];
  onSplit?: (index: number) => void;
  // Told when a plugin tab's unsaved state changes, so the tab strip can mark it. The handle itself
  // goes into `tabHandles` beside the editor tabs'; this is only the signal that it moved.
  onPluginDirtyHandle?: (label: string, handle: DirtyTabHandle | null) => void;
  onPluginDirty?: (label: string, dirty: boolean) => void;
  getPluginTabState?: (label: string) => TabPluginState;
  // The full overlay stack, rendered over the current editor tab: a key the buffer does not bind
  // reaches the window handler, so any overlay can open there. `overlayOpen` says one is on screen.
  pickerOverlays?: React.ReactNode;
  pickerSourceTab?: string;
  overlayOpen?: boolean;
  // Ctrl+A and Ctrl+G open the task picker and tab navigator from a focused harness tab (see
  // `HarnessTab.harnessKeyFilter`), and Ctrl+Shift+V or Cmd+Shift+V opens whatever overlay the clipboard plugin
  // contributes; those are the pickers/choosers those chords ever let bubble there, so this renders
  // just those overlays rather than the full `PickerOverlays` stack the agent-tab body uses.
} & PickerOverlayProps;

// Harness, editor, and plugin tabs stay mounted (hidden when inactive) so terminal/xterm state,
// editor buffers, undo stacks, cursor/scroll position, embedded-page navigation, and video playback
// position survive tab switches. Split out of App.tsx to keep it under the file-size limit.
export function MountedViewLayers({
  tabs, current: candidate, client, closeTab, harnessHandles, tabHandles, questionPanelRef, onQuestionPanelRemove,
  visibleLabels: requestedLabels, onSplit, onPluginDirtyHandle, onPluginDirty, getPluginTabState, pickerOverlays, pickerSourceTab, overlayOpen,
  taskPickerOpen, taskRows, taskPickerIndex, onPickTask, onToggleTaskDir,
  navOpen, navQuery, navIndex, onPickTab, contributedOverlay,
}: Properties) {
  const activeIndex = candidate ? tabs.findIndex((tab) => tab.label === candidate.label) : -1;
  const requestedSecondary = requestedLabels?.find((label) => label !== candidate?.label);
  const secondaryIndex = requestedSecondary === undefined
    ? undefined
    : tabs.findIndex((tab) => tab.label === requestedSecondary);
  const { current, visibleLabels } = visibleTabs({ tabs, activeTab: activeIndex, secondaryTab: secondaryIndex });
  // This composition mounts every editor tab, so it owns the one session plugin host they all share
  // and the disabled-plugin queue that host fills. Disabling is session-scoped rather than per tab,
  // and a plugin can be disabled before any tab has mounted to report it.
  const { host: editorPluginHost, reports: editorPluginReports } = useEditorPluginHost();
  const { tabNameMaxLength } = useAppSettingsContext();
  const nestedView = (label: string): NestedStripEntriesView => {
    const entries = nestedStripEntries(tabs, label);
    const toView = (entry: NestedStripEntry) => ({
      ...entry,
      visibleName: truncateTabLabel(entry.displayName, tabNameMaxLength),
    });
    return {
      parent: entries.parent ? toView(entries.parent) : undefined,
      children: entries.children.map((child) => toView(child)),
    };
  };
  const openNested = (label: string) => {
    if (tabs.every((tab) => tab.label !== label)) return;
    client.send({ method: 'focusTab', params: { label } });
  };
  const nestedCloseFocus = useRef<{ displayedLabel: string; closedLabel: string } | null>(null);
  useEffect(() => {
    const pending = nestedCloseFocus.current;
    if (!pending) return;
    if (tabs.some((tab) => tab.label === pending.closedLabel)) return;
    nestedCloseFocus.current = null;
    if (document.activeElement !== document.body) return;
    const displayed = tabs.find((tab) => tab.label === pending.displayedLabel);
    if (!displayed || displayed.hidden || displayed.dock) return;
    const pendingQuestion = displayed.pendingQuestion;
    if (pendingQuestion) {
      if (pendingQuestion.kind !== 'choose' && pendingQuestion.kind !== 'pick' && pendingQuestion.kind !== 'batch') {
        questionPanelRef?.current?.focusCancel();
      }
      return;
    }
    if (displayed.view === 'harness') harnessHandles.current.get(displayed.harness.ptyId)?.focus();
  });
  const closeNested = (displayedLabel: string, label: string, hadFocus: boolean) => {
    const index = tabs.findIndex((tab) => tab.label === label);
    if (index === -1) return;
    if (hadFocus) nestedCloseFocus.current = { displayedLabel, closedLabel: label };
    closeTab(index);
  };
  const pluginOverlay = (t: TabView) => {
    if (hostsCommandBar(t)) return (!pickerSourceTab || pickerSourceTab === t.label) && pickerOverlays;
    return navOpen && onPickTab && (
      <TabNavPicker tabs={tabs} query={navQuery ?? ''} selected={navIndex ?? 0} onPick={onPickTab} />
    );
  };
  return (
    <>
      {indexedTabs(tabs, isHarnessTabView).map(({ t, index }) => (
        <HarnessTabLayer
          key={t.harness.ptyId}
          t={t} current={current} client={client} harnessHandles={harnessHandles}
          visible={visibleLabels.includes(t.label)} index={index}
          onSplit={onSplit ? () => onSplit(index) : undefined}
          nestedEntries={nestedView(t.label)}
          onOpenNested={openNested}
          onCloseNested={(label, hadFocus) => closeNested(t.label, label, hadFocus)}
          taskPickerOpen={taskPickerOpen} navOpen={navOpen}
          pickerOverlays={t.label === current?.label && (
            <>
              {taskPickerOpen && onPickTask && onToggleTaskDir && (
                <TaskPicker rows={taskRows ?? []} selected={taskPickerIndex ?? 0} onPick={onPickTask} onToggleDir={onToggleTaskDir} />
              )}
              {navOpen && onPickTab && (
                <TabNavPicker tabs={tabs} query={navQuery ?? ''} selected={navIndex ?? 0} onPick={onPickTab} />
              )}
              {contributedOverlay}
            </>
          )}
        />
      ))}

      {indexedTabs(tabs, isEditorTabView).map(({ t, index }) => {
        const state = mountedTabBodyState(t, visibleLabels.includes(t.label), current);
        const ownsOverlay = pickerSourceTab ? pickerSourceTab === t.label : state.isActive;
        return (
          <MountedTabBody key={t.label} tab={t} index={index} state={state} overlay={ownsOverlay && pickerOverlays}>
            <EditorTab editor={t.editor} tab={t} client={client} active={state.isActive}
              visible={state.isVisible}
              overlayOpen={overlayOpen}
              onSplit={state.isVisible && onSplit ? () => onSplit(index) : undefined}
              pluginHost={editorPluginHost} pluginReports={editorPluginReports}
              ref={(h) => { if (h) tabHandles.current.set(t.label, h); else tabHandles.current.delete(t.label); }} />
          </MountedTabBody>
        );
      })}

      {indexedTabs(tabs, isPluginTabView)
        .filter(({ t }) => !t.dock)
        .map(({ t, index }) => (
          <PluginTabLayer
            key={t.label}
            tab={t}
            index={index}
            current={current}
            visible={visibleLabels.includes(t.label)}
            client={client}
             onClose={(reason) => closeTab(index, reason)}
            onSplit={onSplit ? () => onSplit(index) : undefined}
            onDirtyHandle={(handle) => {
              if (onPluginDirtyHandle) {
                onPluginDirtyHandle(t.label, handle);
                return;
              }
              if (handle) tabHandles.current.set(t.label, handle);
              else tabHandles.current.delete(t.label);
              onPluginDirty?.(t.label, handle?.isDirty() ?? false);
            }}
            getPluginTabState={getPluginTabState}
            overlay={t.label === current?.label ? pluginOverlay(t) : undefined}
          />
        ))}
      {current?.pendingQuestion && (
        <QuestionPanel ref={questionPanelRef} question={current.pendingQuestion} client={client} onBeforeRemove={onQuestionPanelRemove} pane={current.pane} />
      )}
    </>
  );
}
