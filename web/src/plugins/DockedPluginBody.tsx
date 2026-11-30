import { useState, type ReactNode } from 'react';
import type { TabView } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';
import type { TabDirtyHandle, TabPluginState } from './api';
import { DockCycleHeader } from '../shared/DockCycleHeader';
import { PluginBody } from './PluginBody';
import { DockedActionsContext } from './PluginActionsHeader';

// One plugin tab docked into a sidebar. The host owns the frame here exactly as it does in the
// centre: the dock-cycle control and a slot for plugin actions sit above the plugin's body, since a
// plugin may not render or import host chrome, and the body itself stays mounted while another entry in the
// same sidebar is showing — hiding it any other way would throw away the view state (a video's
// position, a document's scroll offset) that a persistent mount exists to keep.
export function DockedPluginBody({
  tab,
  index,
  visible,
  client,
  onClose,
  overlay,
  onDirtyHandle,
  getPluginTabState,
}: {
  tab: TabView;
  index: number;
  visible: boolean;
  client: JanusClient;
  onClose: (reason?: { terminalExited: string }) => void;
  overlay?: ReactNode;
  onDirtyHandle?: (handle: TabDirtyHandle | null) => void;
  getPluginTabState?: (label: string) => TabPluginState;
}) {
  const [actionsTarget, setActionsTarget] = useState<HTMLSpanElement | null>(null);
  if (!tab.plugin) return null;
  const isVisible = visible && !tab.hidden;
  return (
    <div className="sidebar-plugin" data-tab-label={tab.label} inert={!isVisible} style={{ display: isVisible ? 'flex' : 'none' }}>
      <DockCycleHeader dock={tab.dock} onCycle={(next) => client.send({ method: 'setDock', params: { index, dock: next } })} classPrefix="sidebar-plugin">
        <span className="sidebar-plugin-actions" ref={setActionsTarget} />
      </DockCycleHeader>
      <DockedActionsContext.Provider value={actionsTarget}>
        <PluginBody
          plugin={tab.plugin} label={tab.label} client={client} active={isVisible} dock={tab.dock ?? null}
          onClose={onClose} remote={tab.remote}
          onDirtyHandle={onDirtyHandle}
          getPluginTabState={getPluginTabState}
          agentRun={tab.agentRun}
          pendingQuestion={tab.pendingQuestion}
          pendingBatch={tab.pendingBatch}
        />
      </DockedActionsContext.Provider>
      {isVisible && overlay}
    </div>
  );
}
