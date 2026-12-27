import { useEffect, useRef } from 'react';
import type React from 'react';
import type { TabView } from '@shared/protocol';
import type { JanusClient } from './shared/ws/ws';
import type { HarnessTabHandle, QuestionPanelHandle } from './shared/tab/handles';
import { nestedStripEntries, type NestedStripEntriesView, type NestedStripEntry } from './harness/nested-strip-entries';
import { truncateTabLabel } from './tab-label';

export function useNestedHarnessTabs(
  tabs: TabView[],
  current: TabView | undefined,
  client: JanusClient,
  closeTab: (index: number, reason?: { terminalExited: string }) => void,
  harnessHandles: React.RefObject<Map<string, HarnessTabHandle>>,
  questionPanelRef: React.RefObject<QuestionPanelHandle | null> | undefined,
  tabNameMaxLength: number,
) {
  const nestedView = (label: string): NestedStripEntriesView => {
    const entries = nestedStripEntries(tabs, label);
    const toView = (entry: NestedStripEntry) => ({
      ...entry,
      visibleName: truncateTabLabel(entry.fullName, tabNameMaxLength),
    });
    return {
      parent: entries.parent ? toView(entries.parent) : undefined,
      siblings: entries.siblings.map((sibling) => toView(sibling)),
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
    if (displayed.pendingQuestion && displayed.label === current?.label) {
      questionPanelRef?.current?.focusCancel();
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
  return { nestedView, openNested, closeNested };
}
