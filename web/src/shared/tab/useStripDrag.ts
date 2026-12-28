import { useCallback, useEffect, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { useLatestRef } from '../useLatestRef';
import { startDrag } from '../drag-resize';
import {
  DRAG_THRESHOLD_PX, measuredTabs, nearestSlot, previewOrder, type Point, type Rect,
} from './tab-reorder';

export type StripDragTransform = Point & { dragged: boolean };

export type StripDrag<Snapshot> = {
  from: number;
  snapshot: Snapshot;
  to: number;
  origin: Point;
  pointer: Point;
  rects: Rect[];
  cancelled: boolean;
  started: boolean;
};

export type StripDragOptions<Snapshot> = {
  stripRef: React.RefObject<HTMLElement | null>;
  selector?: string;
  snapshot: (from: number) => Snapshot | undefined;
  matches: (drag: StripDrag<Snapshot>) => boolean;
  range: (drag: StripDrag<Snapshot>) => [number, number];
  onEnd: (drag: StripDrag<Snapshot>, event: MouseEvent) => void;
  onCancel?: (drag: StripDrag<Snapshot>) => void;
};

export function useStripDrag<Snapshot>(options: StripDragOptions<Snapshot>) {
  const dragRef = useRef<StripDrag<Snapshot> | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [drag, setDrag] = useState<StripDrag<Snapshot> | null>(null);
  const optionsRef = useLatestRef(options);

  const cancel = useCallback(() => {
    const current = dragRef.current;
    if (!current?.started) return;
    current.cancelled = true;
    current.started = false;
    optionsRef.current.onCancel?.(current);
    setDrag(null);
  }, [optionsRef]);

  const onEscape = useCallback((event: KeyboardEvent): void => {
    if (event.key === 'Escape') cancel();
  }, [cancel]);

  useEffect(() => () => {
    cleanupRef.current?.();
    cleanupRef.current = null;
    dragRef.current = null;
    globalThis.removeEventListener('keydown', onEscape);
  }, [onEscape]);

  const begin = useCallback((from: number, down: ReactMouseEvent) => {
    if (down.button !== 0) return;
    const snapshot = optionsRef.current.snapshot(from);
    if (snapshot === undefined) return;
    const current: StripDrag<Snapshot> = {
      from,
      snapshot,
      to: from,
      origin: { x: down.clientX, y: down.clientY },
      pointer: { x: down.clientX, y: down.clientY },
      rects: [],
      cancelled: false,
      started: false,
    };
    dragRef.current = current;
    cleanupRef.current = startDrag((move) => {
      if (current.cancelled) return;
      const pointer = { x: move.clientX, y: move.clientY };
      const currentOptions = optionsRef.current;
      if (!current.started) {
        if (Math.hypot(pointer.x - current.origin.x, pointer.y - current.origin.y) < DRAG_THRESHOLD_PX) return;
        const strip = currentOptions.stripRef.current;
        if (!strip) return;
        current.rects = measuredTabs(strip, currentOptions.selector);
        current.started = true;
        globalThis.addEventListener('keydown', onEscape);
      }
      move.preventDefault();
      current.pointer = pointer;
      if (!currentOptions.matches(current)) return;
      const range = currentOptions.range(current);
      if (range[0] < 0 || range[1] >= current.rects.length) return;
      current.to = nearestSlot(current.rects, pointer, range);
      setDrag({ ...current });
    }, (up) => {
      globalThis.removeEventListener('keydown', onEscape);
      cleanupRef.current = null;
      dragRef.current = null;
      optionsRef.current.onEnd(current, up);
      setDrag(null);
    });
  }, [onEscape, optionsRef]);

  const transformFor = (index: number): StripDragTransform | undefined => {
    if (!drag) return undefined;
    if (!options.matches(drag)) return undefined;
    if (index === drag.from) {
      return {
        x: drag.pointer.x - drag.origin.x,
        y: drag.pointer.y - drag.origin.y,
        dragged: true,
      };
    }
    const order = previewOrder(drag.rects.length, drag.from, drag.to);
    const slot = order.indexOf(index);
    const fromRect = drag.rects[index];
    const toRect = drag.rects[slot];
    if (!fromRect || !toRect) return undefined;
    return { x: toRect.x - fromRect.x, y: toRect.y - fromRect.y, dragged: false };
  };

  return { begin, transformFor };
}
