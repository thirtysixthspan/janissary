import type { ReactNode } from 'react';
import type { TabView } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';
import { tabBodyBorder } from '../shared/tab/body-border';
import type { TabDirtyHandle, TabPluginState } from './api';
import { PluginBody } from './PluginBody';

// The host-owned frame around one plugin tab: the `.tab-body` element, its focus border, its split
// grid column, and the display toggle that keeps a hidden plugin tab mounted. A plugin never renders
// or styles any of this, and its own body is confined to the children of this element.
export function PluginTabLayer({
  tab,
  index,
  current,
  visible,
  client,
  onClose,
  onSplit,
  onDirtyHandle,
  getPluginTabState,
  overlay,
}: {
  tab: TabView;
  index: number;
  current?: TabView;
  visible: boolean;
  client: JanusClient;
  onClose: (reason?: { terminalExited: string }) => void;
  onSplit?: () => void;
  onDirtyHandle?: (handle: TabDirtyHandle | null) => void;
  getPluginTabState?: (label: string) => TabPluginState;
  overlay?: ReactNode;
}) {
  const isVisible = visible && !tab.hidden && !tab.dock;
  const isActive = isVisible && tab.label === current?.label;
  return (
    <div
      className="tab-body"
      data-pane-index={index}
      data-tab-label={tab.label}
      inert={!isVisible}
      style={{
        borderLeft: tabBodyBorder(tab.dotColor, isActive),
        display: isVisible ? 'flex' : 'none',
        gridColumn: tab.pane === 'right' ? 2 : 1,
        gridRow: 2,
      }}
    >
      {tab.plugin && (
        <PluginBody
          plugin={tab.plugin} label={tab.label} client={client}
          dotColor={tab.dotColor} remote={tab.remote}
          agentRun={tab.agentRun}
          pendingQuestion={tab.pendingQuestion}
          pendingBatch={tab.pendingBatch}
          active={isActive} onClose={onClose} onSplit={isVisible ? onSplit : undefined}
          onDirtyHandle={onDirtyHandle}
          getPluginTabState={getPluginTabState}
        />
      )}
      {isActive && overlay}
    </div>
  );
}
