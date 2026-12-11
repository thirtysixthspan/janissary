import type { ReactNode } from 'react';
import type { TabView } from '@shared/protocol';
import { tabBodyBorder } from './body-border';

type MountedTabBodyState = { isVisible: boolean; isActive: boolean };

export function mountedTabBodyState(tab: TabView, visible: boolean, current?: TabView): MountedTabBodyState {
  const isVisible = visible && !tab.hidden && !tab.dock;
  return { isVisible, isActive: isVisible && tab.label === current?.label };
}

export function MountedTabBody({
  tab, index, state, children, overlay,
}: {
  tab: TabView;
  index: number;
  state: MountedTabBodyState;
  children: ReactNode;
  overlay?: ReactNode;
}) {
  const { isVisible, isActive } = state;
  return (
    <div
      className="tab-body"
      data-tab-label={tab.label}
      data-pane-index={index}
      inert={!isVisible}
      style={{
        borderLeft: tabBodyBorder(tab.dotColor, isActive),
        position: 'relative',
        display: isVisible ? 'flex' : 'none',
        gridColumn: tab.pane === 'right' ? 2 : 1,
        gridRow: 2,
      }}
    >
      {children}
      {isVisible && overlay}
    </div>
  );
}
