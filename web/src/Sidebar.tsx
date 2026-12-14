import React, { useCallback, useEffect } from 'react';
import type { TabView } from '@shared/protocol';
import type { JanusClient } from './shared/ws/ws';
import type { DirtyTabHandle } from './shared/tab/handles';
import { FileNavigatorTab } from './file-navigator/FileNavigatorTab';
import { NotificationsTab } from './notifications/NotificationsTab';
import { DockedPluginBody } from './plugins/DockedPluginBody';
import { TabStrip } from './TabStrip';
import { ResizeButton } from './ResizeButton';
import { beginResizeDrag } from './shared/drag-resize';
import type { CommandInputDropHandle } from './shared/drop-handles';
import { useSidebarSelection } from './useSidebarSelection';
import { multiOpenablePaths } from './multi-open';
import { isFilesTabView } from './shared/tab/view-guards';
import { DEFAULT_SIDEBAR_WIDTH_PX } from './layout-defaults';
import type { TabPluginState } from './plugins/api';
import { useAppSettingsContext } from './AppSettings';

const MIN_WIDTH_PX = 180;
const MAX_WIDTH_PCT = 50;

// A sidebar (left or right) can dock the file navigator and the notifications tab at the same
// time — the only two dockable kinds — sharing the space via a small internal tab-switcher (only
// shown once both are present). Visibility is derived: the sidebar renders exactly when some tab
// is docked to its side. Width is a controlled prop, owned by `App` (so the `layout` command
// can drive it too — see `useLayoutState`), resized by dragging either the gutter button
// or the border divider on the sidebar's inner edge.
export function Sidebar({
  side, tabs, client, dropRef,
  pickerOverlays, pickerSourceTab,
  width = DEFAULT_SIDEBAR_WIDTH_PX, onWidthChange, focusView, onNotificationsVisibilityChange,
  onPluginDirtyHandle,
  getPluginTabState,
  dirtyPluginTabs,
}: {
  side: 'left' | 'right';
  tabs: TabView[];
  client: JanusClient;
  // The active tab's command-bar drop handle, threaded down to a docked `FileNavigatorTab` so a drag
  // can find and insert into that tab's command bar. See `App.tsx`'s `dropRef`.
  dropRef?: React.RefObject<CommandInputDropHandle | null>;
  width?: number;
  onWidthChange?: (width: number) => void;
  // The docked view this sidebar should show, when the server names one over the `layout` WS
  // event. Overrides the "most recently docked tab wins" default below — see `useLayoutState.ts`.
  focusView?: 'files' | 'notifications';
  onNotificationsVisibilityChange?: (visible: boolean) => void;
  onPluginDirtyHandle?: (label: string, handle: DirtyTabHandle | null) => void;
  getPluginTabState?: (label: string) => TabPluginState;
  dirtyPluginTabs?: ReadonlySet<string>;
  pickerOverlays?: React.ReactNode;
  pickerSourceTab?: string;
}) {
  const { tabNameMaxLength, activeTabNameMaxLength } = useAppSettingsContext();

  const onResize = useCallback((down: React.MouseEvent, move: MouseEvent) => {
    const delta = side === 'left' ? move.clientX - down.clientX : down.clientX - move.clientX;
    const maxWidth = globalThis.innerWidth * (MAX_WIDTH_PCT / 100);
    onWidthChange?.(Math.min(maxWidth, Math.max(MIN_WIDTH_PX, width + delta)));
  }, [side, width, onWidthChange]);

  const resizeButton = (
    <ResizeButton
      direction="horizontal"
      label={`Resize ${side} sidebar`}
      onResize={onResize}
      align={side === 'right' ? 'start' : 'end'}
    />
  );

  const divider = (
    <div
      className="sidebar-resize"
      onMouseDown={(down) => beginResizeDrag(down, onResize)}
    />
  );

  const { entries, setSelectedLabel, current, activeIndex, plugins } = useSidebarSelection(tabs, side, focusView, client);

  useEffect(() => {
    onNotificationsVisibilityChange?.(current?.tab.view === 'notifications');
  }, [current?.tab.view, onNotificationsVisibilityChange]);

  if (entries.length === 0 && plugins.length === 0) return null;

  return (
    <div className={`sidebar sidebar-${side}`} inert={!current} style={{ flex: `0 0 ${width}px`, display: current ? undefined : 'none' }} data-doc-shot={`sidebar-${side}`}>
      {side === 'right' && divider}
      <div className="sidebar-body" data-tab-label={current && (isFilesTabView(current.tab) || current.tab.view === 'notifications') ? current.tab.label : undefined}>
        <TabStrip
          tabs={entries.map((e) => e.tab)}
          activeTab={activeIndex}
          dirtyTabs={dirtyPluginTabs}
          onSelect={(i) => setSelectedLabel(entries[i].tab.label)}
          onClose={(i) => client.send({ method: 'closeTab', params: { label: entries[i].tab.label } })}
          onRename={(i, title) => client.renameTab(entries[i].index, title)}
          onReorder={(from, to) => client.send({
            method: 'reorderTabTo',
            params: { from: entries[from].index, to: entries[to].index },
          })}
          tabNameMaxLength={tabNameMaxLength}
          activeTabNameMaxLength={activeTabNameMaxLength}
          startControl={side === 'right' ? resizeButton : undefined}
          endControl={side === 'left' ? resizeButton : undefined}
        />
        {current && isFilesTabView(current.tab) && (
          <FileNavigatorTab
            files={current.tab.files} client={client} index={current.index} label={current.tab.label} dock={current.tab.dock} autoFocus={false}
            dropRef={dropRef}            multiOpen={multiOpenablePaths}
          />
        )}
        {current?.tab.view === 'notifications' && (
          <NotificationsTab lines={current.tab.bufferLines} client={client} index={current.index} dock={current.tab.dock} />
        )}
        {plugins.map((e) => (
          <DockedPluginBody
            key={e.tab.label}
            tab={e.tab}
            index={e.index}
            visible={e.tab.label === current?.tab.label}
            client={client}
            overlay={!e.tab.hidden && pickerSourceTab === e.tab.label ? pickerOverlays : undefined}
            onClose={() => client.send({ method: 'closeTab', params: { label: e.tab.label } })}
            onDirtyHandle={(handle) => onPluginDirtyHandle?.(e.tab.label, handle)}
            getPluginTabState={getPluginTabState}
          />
        ))}
      </div>
      {side === 'left' && divider}
    </div>
  );
}
