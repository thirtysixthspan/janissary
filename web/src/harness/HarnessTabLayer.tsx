import React from 'react';
import type { TabView } from '@shared/protocol';
import type { HarnessTabView } from '../shared/tab/view-guards';
import type { JanusClient } from '../shared/ws/ws';
import { HarnessTab } from './HarnessTab';
import type { HarnessTabHandle } from '../shared/tab/handles';
import { StatusPanels } from '../shared/status-windows/StatusPanels';
import { useStatusWindows } from '../shared/status-windows/useStatusWindows';
import { MountedTabBody, mountedTabBodyState } from '../shared/tab/MountedTabBody';
import { statusButton } from '../shared/status-windows/status-button';
import { openConnectionRow } from './harness-tab-intents';
import { NestedHarnessStrip } from './NestedHarnessStrip';
import type { NestedStripEntriesView } from './nested-strip-entries';

type Properties = {
  // Narrowed by the caller's guard, so the harness payload is read without asserting: a harness tab
  // caught without one is never rendered rather than throwing here.
  t: HarnessTabView;
  current?: TabView;
  client: JanusClient;
  harnessHandles: React.RefObject<Map<string, HarnessTabHandle>>;
  visible: boolean;
  index: number;
  onSplit?: () => void;
  nestedEntries?: NestedStripEntriesView;
  onOpenNested?: (label: string) => void;
  onCloseNested?: (label: string, hadFocus: boolean) => void;
  taskPickerOpen?: boolean;
  navOpen?: boolean;
  pickerOverlays?: React.ReactNode;
};

// One harness tab's body (terminal + meta bar) plus its status panels and picker overlays.
// Split out of `MountedViewLayers` so `useStatusWindows` can be instantiated once per harness
// tab rather than inside that component's per-tab `.map`, which would violate the rules of hooks.
// All harness tabs stay mounted (hidden via `display: none`) so `t.label === current.label` is
// this tab's own "just became active" signal, gating auto-show even though it never unmounts.
export function HarnessTabLayer({
  t, current, client, harnessHandles, visible, index, onSplit,
  nestedEntries, onOpenNested, onCloseNested,
  taskPickerOpen, navOpen, pickerOverlays,
}: Properties) {
  const state = mountedTabBodyState(t, visible, current);
  const { isVisible, isActive } = state;
  const scheduleOnly = t.harness.name !== 'ssh';
  const statusWindows = useStatusWindows(current?.label ?? '', {
    active: isActive,
    connectionsHaveContent: !scheduleOnly && t.connections.length > 0,
    scheduleHasContent: t.schedule.length > 0,
  });
  return (
    <MountedTabBody tab={t} index={index} state={state} overlay={isActive && pickerOverlays}>
      <HarnessTab harness={t.harness} client={client} cwd={t.cwd} cwdDisplay={t.cwdDisplay} workspaceDir={t.workspaceDir} flags={t.flags} remote={t.remote} label={t.label} hasParent={t.parentIdentity !== undefined}
        active={isActive}
        taskPickerOpen={!!taskPickerOpen && isActive}
        navOpen={!!navOpen && isActive}
        connectionsButton={scheduleOnly ? undefined : statusButton(t.connections.length > 0, statusWindows.connections)}
        scheduleButton={statusButton(t.schedule.length > 0, statusWindows.schedule)}
        onSplit={isVisible ? onSplit : undefined}
        nestedStrip={isVisible && nestedEntries && onOpenNested && onCloseNested ? (
          <NestedHarnessStrip
            entries={nestedEntries}
            onOpen={onOpenNested}
            onClose={onCloseNested}
            onReorderSibling={(parentIdentity, sourceIdentity, destinationIdentity) => {
              client.send({
                method: 'reorderTabTo',
                params: { parentIdentity, sourceIdentity, destinationIdentity },
              });
            }}
          />
        ) : undefined}
        ref={(h) => { if (h) harnessHandles.current.set(t.harness.ptyId, h); else harnessHandles.current.delete(t.harness.ptyId); }} />
      <StatusPanels
        connections={t.connections}
        schedule={t.schedule}
        scheduleOnly={scheduleOnly}
        connectionsWindow={statusWindows.connections}
        scheduleWindow={statusWindows.schedule}
        interactive={!scheduleOnly}
        onOpenRow={(row) => { openConnectionRow(client, t.label, row); }}
      />
    </MountedTabBody>
  );
}
