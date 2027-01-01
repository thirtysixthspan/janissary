import React, { useCallback, useRef } from 'react';
import { TabStrip } from './TabStrip';
import { ResizeButton } from './ResizeButton';
import { beginResizeDrag } from './shared/drag-resize';
import type { TabEntry } from './tab-entries';
import { currentEntryForPane, entriesInPane, selectedIndexForPane, slotsInPane } from './center-panes';
import type { BaseCenterActionAreaProps } from './CenterActionAreaProps';
import { DEFAULT_SPLIT_PCT } from './layout-defaults';
import { useAppSettingsContext } from './AppSettings';

const MIN_PCT = 15;
const MAX_PCT = 85;

type Properties = BaseCenterActionAreaProps & {
  renderBody: (entry: TabEntry, focused: boolean) => React.ReactNode;
  persistentLayers: React.ReactNode;
};

export function CenterActionArea({
  entries, tabs, activeTab, secondaryTab, client, closeTab,
  onFocusCommandBar, onFocusEditor, windowFocused, dirtyTabs,
  splitPct = DEFAULT_SPLIT_PCT, setSplitPct, renderBody, persistentLayers,
}: Properties) {
  const { tabNameMaxLength, activeTabNameMaxLength } = useAppSettingsContext();
  const areaRef = useRef<HTMLDivElement>(null);
  const split = secondaryTab !== undefined;
  const onResize = useCallback((_down: React.MouseEvent, move: MouseEvent) => {
    const bounds = areaRef.current?.getBoundingClientRect();
    const width = bounds && bounds.width > 0 ? bounds.width : globalThis.innerWidth;
    const left = bounds?.width ? bounds.left : 0;
    const pct = ((move.clientX - left) / width) * 100;
    setSplitPct(Math.min(MAX_PCT, Math.max(MIN_PCT, pct)));
  }, [setSplitPct]);

  const renderPane = (pane: 'left' | 'right') => {
    const visibleEntries = entriesInPane(entries, pane);
    const current = currentEntryForPane(
      visibleEntries,
      selectedIndexForPane(tabs, activeTab, secondaryTab, pane),
    );
    if (!current) return null;
    const slots = slotsInPane(entries, pane, current);
    const localActive = slots.findIndex((slot) => slot.active);
    const activeRoot = slots[localActive]?.root;
    const slotTargetIndex = (slotIndex: number): number => slots[slotIndex].displayed.index;
    return (
      <>
        <TabStrip
          className={`center-strip center-strip-${pane}`}
          tabs={slots.map((slot) => slot.view)}
          activeTab={localActive}
          onSelect={(index) => client.send({
            method: 'setActiveTab',
            params: { index: slotTargetIndex(index) },
          })}
          onOpenParent={activeRoot !== undefined && activeRoot !== current ? () => client.send({
            method: 'setActiveTab',
            params: { index: activeRoot.index },
          }) : undefined}
          onClose={(index) => closeTab(slotTargetIndex(index))}
          onRename={(index, title) => client.renameTab(slotTargetIndex(index), title)}
          onReorder={(from, to) => client.send({
            method: 'reorderTabTo',
            params: { from: slots[from].root.index, to: slots[to].root.index },
          })}
          crossStripDrop={split ? {
            zone: 'center-action',
            onDrop: (from) => client.send({
              method: 'moveTabToOtherPane', params: { index: slots[from].root.index },
            }),
          } : undefined}
          tabNameMaxLength={tabNameMaxLength}
          activeTabNameMaxLength={activeTabNameMaxLength}
          onFocusCommandBar={onFocusCommandBar}
          onFocusEditor={onFocusEditor}
          windowFocused={windowFocused}
          dirtyTabs={dirtyTabs}
          endControl={pane === 'left' && split
            ? <ResizeButton direction="horizontal" label="Resize split panes" onResize={onResize} />
            : undefined}
        />
        <div
          className={`center-pane-body center-pane-body-${pane}`}
          data-pane-index={current.index}
        >
          {renderBody(current, current.index === activeTab)}
        </div>
      </>
    );
  };

  return (
    <div
      ref={areaRef}
      className={`center-action-area${split ? ' center-action-split' : ''}`}
      style={{ '--center-left-pct': `${split ? splitPct : 100}%` } as React.CSSProperties}
      onPointerDownCapture={(event) => {
        if ((event.target as Element).closest('[data-nested-strip]')) return;
        const element = (event.target as Element).closest<HTMLElement>('[data-pane-index]');
        const index = Number(element?.dataset.paneIndex);
        if (Number.isSafeInteger(index) && index !== activeTab) {
          client.send({ method: 'setActiveTab', params: { index } });
        }
      }}
    >
      {renderPane('left')}
      {split && renderPane('right')}
      {persistentLayers}
      {split && (
        <div
          className="center-split-resize"
          onMouseDown={(down) => beginResizeDrag(down, onResize)}
        />
      )}
    </div>
  );
}
