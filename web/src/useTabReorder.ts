import { useRef } from 'react';
import { useLatestRef } from './shared/useLatestRef';
import type { TabView } from '@shared/protocol';
import { allowedRange, dragMatchesStrip, type Drag, type Point } from './shared/tab/tab-reorder';
import { useStripDrag, type StripDrag } from './shared/tab/useStripDrag';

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

function toTabDrag(drag: StripDrag<string>): Drag {
  const { snapshot, ...rest } = drag;
  return { ...rest, label: snapshot };
}

export function useTabReorder(
  tabs: TabView[],
  onReorder?: (from: number, to: number) => void,
  crossStripDrop?: CrossStripDrop,
) {
  const stripRef = useRef<HTMLDivElement>(null);
  // The drag callbacks outlive the render that created them, and reconciling against the list as it
  // stood at `mousedown` would miss exactly the change this is here to catch.
  const tabsRef = useLatestRef(tabs);
  const callbackRef = useLatestRef(onReorder);
  const crossStripDropRef = useLatestRef(crossStripDrop);

  const { begin, transformFor } = useStripDrag<string>({
    stripRef,
    snapshot: (from) => {
      if (!callbackRef.current) return;
      return tabsRef.current[from]?.label;
    },
    matches: (drag) => dragMatchesStrip(toTabDrag(drag), tabsRef.current),
    range: (drag) => allowedRange(tabsRef.current, drag.from),
    onEnd: (drag, up) => {
      if (!drag.started || drag.cancelled) return;
      if (!dragMatchesStrip(toTabDrag(drag), tabsRef.current)) return;
      const crossDrop = crossStripDropRef.current;
      const strip = stripRef.current;
      if (crossDrop && strip && isOtherStripInZone(up, strip, crossDrop.zone)) {
        crossDrop.onDrop(drag.from);
      } else if (drag.to !== drag.from) {
        callbackRef.current?.(drag.from, drag.to);
      }
    },
  });

  return { stripRef, begin, transformFor };
}
