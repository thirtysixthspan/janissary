import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatestRef } from './shared/useLatestRef';
import type React from 'react';
import type { TabView } from '@shared/protocol';
import { startDrag } from './shared/drag-resize';
import { allowedRange, DRAG_THRESHOLD_PX, dragMatchesStrip, measuredTabs, nearestSlot, previewOrder, type Drag, type Point } from './shared/tab/tab-reorder';

export type TabDragTransform = Point & { dragged: boolean };

export type CrossStripDrop = {
  zone: string;
  onDrop: (from: number) => void;
};

function isOtherStripInZone(event: MouseEvent, source: HTMLElement, zone: string): boolean {
  if (!(event.target instanceof Element)) return false;
  const target = event.target.closest<HTMLElement>('[data-tab-drop-zone]');
  return target !== null && target !== source && target.dataset.tabDropZone === zone;
}

export function useTabReorder(
  tabs: TabView[],
  onReorder?: (from: number, to: number) => void,
  crossStripDrop?: CrossStripDrop,
) {
  const stripRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  // The drag callbacks outlive the render that created them, and reconciling against the list as it
  // stood at `mousedown` would miss exactly the change this is here to catch.
  const tabsRef = useLatestRef(tabs);
  const callbackRef = useLatestRef(onReorder);
  const crossStripDropRef = useLatestRef(crossStripDrop);

  const cancel = useCallback(() => {
    const current = dragRef.current;
    if (!current?.started) return;
    current.cancelled = true;
    current.started = false;
    setDrag(null);
  }, []);

  const onKeyDown = useCallback((event: KeyboardEvent): void => {
    if (event.key === 'Escape') cancel();
  }, [cancel]);

  useEffect(() => () => {
    globalThis.removeEventListener('keydown', onKeyDown);
  }, [onKeyDown]);

  const begin = useCallback((from: number, down: React.MouseEvent) => {
    const label = tabsRef.current[from]?.label;
    if (!callbackRef.current || down.button !== 0 || label === undefined) return;
    const current: Drag = {
      from,
      label,
      to: from,
      origin: { x: down.clientX, y: down.clientY },
      pointer: { x: down.clientX, y: down.clientY },
      rects: [],
      cancelled: false,
      started: false,
    };
    dragRef.current = current;
    startDrag((move) => {
      if (current.cancelled) return;
      const pointer = { x: move.clientX, y: move.clientY };
      if (!current.started) {
        if (Math.hypot(pointer.x - current.origin.x, pointer.y - current.origin.y) < DRAG_THRESHOLD_PX) return;
        const strip = stripRef.current;
        if (!strip) return;
        current.rects = measuredTabs(strip);
        current.started = true;
        globalThis.addEventListener('keydown', onKeyDown);
      }
      move.preventDefault();
      current.pointer = pointer;
      // Once the strip has changed underneath it the drag is finished; the preview has already
      // unwound, and only the release still has to know not to act on it.
      if (!dragMatchesStrip(current, tabsRef.current)) return;
      current.to = nearestSlot(current.rects, pointer, allowedRange(tabsRef.current, current.from));
      setDrag({ ...current });
    }, (up) => {
      globalThis.removeEventListener('keydown', onKeyDown);
      if (current.started && !current.cancelled && dragMatchesStrip(current, tabsRef.current)) {
        const crossDrop = crossStripDropRef.current;
        const strip = stripRef.current;
        if (crossDrop && strip && isOtherStripInZone(up, strip, crossDrop.zone)) {
          crossDrop.onDrop(current.from);
        } else if (current.to !== current.from) {
          callbackRef.current?.(current.from, current.to);
        }
      }
      dragRef.current = null;
      setDrag(null);
    });
  }, [onKeyDown, callbackRef, crossStripDropRef, tabsRef]);

  const transformFor = (index: number): TabDragTransform | undefined => {
    if (!drag) return undefined;
    if (!dragMatchesStrip(drag, tabs)) return undefined;
    if (index === drag.from) {
      return {
        x: drag.pointer.x - drag.origin.x,
        y: drag.pointer.y - drag.origin.y,
        dragged: true,
      };
    }
    const order = previewOrder(tabs.length, drag.from, drag.to);
    const slot = order.indexOf(index);
    return {
      x: drag.rects[slot].x - drag.rects[index].x,
      y: drag.rects[slot].y - drag.rects[index].y,
      dragged: false,
    };
  };

  return { stripRef, begin, transformFor };
}
