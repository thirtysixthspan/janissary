import { useEffect, useMemo, useRef, useState } from 'react';
import { useLatestRef } from './shared/useLatestRef';
import type { TabView } from '@shared/protocol';
import type { JanusClient } from './shared/ws/ws';
import { sidebarSelectionFor } from './sidebar-selection-coordinator';
import { isFilesTabView, type FilesTabView } from './shared/tab/view-guards';

type SidebarEntry = { tab: TabView; index: number };

function carriesFocusHint(entry: SidebarEntry): entry is SidebarEntry & { tab: FilesTabView } {
  return isFilesTabView(entry.tab) && entry.tab.files.restore?.focus === true;
}

export function useSidebarSelection(
  tabs: TabView[], side: 'left' | 'right', focusView: 'files' | 'notifications' | undefined, client: JanusClient,
) {
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const previousLabelsRef = useRef<Set<string>>(new Set());
  const entries = useMemo<SidebarEntry[]>(
    () => tabs.map((tab, index) => ({ tab, index })).filter((entry) => entry.tab.dock === side && !entry.tab.hidden),
    [side, tabs],
  );

  useEffect(() => {
    const newlyDocked = entries.find((entry) => !previousLabelsRef.current.has(entry.tab.label));
    if (newlyDocked) setSelectedLabel(newlyDocked.tab.label);
    previousLabelsRef.current = new Set(entries.map((entry) => entry.tab.label));
  }, [entries]);

  useEffect(() => {
    const focused = focusView && entries.find((entry) => entry.tab.view === focusView);
    if (focused) setSelectedLabel(focused.tab.label);
  }, [entries, focusView]);

  const revealedRevisionRef = useRef<number | null>(null);
  useEffect(() => {
    const revealed = entries.find(carriesFocusHint);
    if (!revealed) return;
    const revision = revealed.tab.files.restore?.revision;
    if (revision === undefined || revision === revealedRevisionRef.current) return;
    revealedRevisionRef.current = revision;
    setSelectedLabel(revealed.tab.label);
  }, [entries]);

  const entriesRef = useLatestRef(entries);
  const pendingRevealRef = useRef<'left' | 'right' | null>(null);
  const applyRevealRef = useLatestRef<(dock: 'left' | 'right') => void>((dock) => {
    if (dock !== side) return;
    const notifications = entriesRef.current.find((entry) => entry.tab.view === 'notifications');
    if (notifications) {
      pendingRevealRef.current = null;
      setSelectedLabel(notifications.tab.label);
    } else {
      pendingRevealRef.current = dock;
    }
  });

  useEffect(() => client.onNotificationsReveal?.((dock) => applyRevealRef.current(dock)), [client, applyRevealRef]);
  useEffect(() => {
    if (pendingRevealRef.current) applyRevealRef.current(pendingRevealRef.current);
  }, [entries, side, applyRevealRef]);

  const current = entries.find((entry) => entry.tab.label === selectedLabel) ?? entries[0];
  const activeIndex = current ? entries.indexOf(current) : -1;
  const currentLabel = current?.tab.label;

  useEffect(() => {
    const coordinator = sidebarSelectionFor(client);
    coordinator.publish(side, currentLabel);
    return () => coordinator.publish(side, undefined);
  }, [client, currentLabel, side]);

  useEffect(() => sidebarSelectionFor(client).register(side, (label) => {
    if (entriesRef.current.every((entry) => entry.tab.label !== label)) return false;
    setSelectedLabel(label);
    return true;
  }), [client, side, entriesRef]);
  const plugins = tabs.map((tab, index) => ({ tab, index }))
    .filter((entry) => entry.tab.dock === side && entry.tab.view === 'plugin' && entry.tab.plugin);

  return { entries, selectedLabel, setSelectedLabel, current, activeIndex, plugins };
}
