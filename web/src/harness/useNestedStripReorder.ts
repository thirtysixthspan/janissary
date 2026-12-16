import { useCallback, useEffect, useRef, useState } from 'react';
import { useLatestRef } from '../shared/useLatestRef';
import type React from 'react';
import { startDrag } from '../shared/drag-resize';
import {
  DRAG_THRESHOLD_PX, measuredTabs, nearestSlot, orderedIdentitiesMatch, previewOrder,
  type Point, type Rect,
} from '../shared/tab/tab-reorder';
import type { NestedStripEntryView } from './nested-strip-entries';

export type NestedStripReorderIntent = (
  parentIdentity: string,
  sourceIdentity: string,
  destinationIdentity: string,
) => void;

export type NestedStripDragTransform = Point & { dragged: boolean };

type NestedDrag = {
  from: number;
  identities: (string | undefined)[];
  parentIdentity: string | undefined;
  to: number;
  origin: Point;
  pointer: Point;
  rects: Rect[];
  cancelled: boolean;
  started: boolean;
};

function identitiesOf(entries: NestedStripEntryView[]): (string | undefined)[] {
  return entries.map((entry) => entry.tabIdentity);
}

function claimedDirection(event: React.KeyboardEvent): -1 | 1 | undefined {
  if (!event.ctrlKey || event.shiftKey) return undefined;
  if (event.key === 'ArrowLeft') return -1;
  if (event.key === 'ArrowRight') return 1;
  return undefined;
}

function refocusControl(strip: HTMLElement, kind: string | undefined, label: string | undefined): void {
  if (document.activeElement !== document.body) return;
  const control = [...strip.querySelectorAll<HTMLElement>('[data-nested-kind]')].find(
    (element) => element.dataset.nestedKind === kind && element.dataset.nestedLabel === label,
  );
  control?.focus();
}

function sendReorder(
  intent: NestedStripReorderIntent | undefined,
  drag: NestedDrag,
  liveIdentities: (string | undefined)[],
): void {
  if (!intent || drag.to === drag.from) return;
  if (!orderedIdentitiesMatch(drag.identities, liveIdentities)) return;
  const source = drag.identities[drag.from];
  const destination = drag.identities[drag.to];
  if (!drag.parentIdentity || !source || !destination) return;
  intent(drag.parentIdentity, source, destination);
}

export function useNestedStripReorder(
  entries: NestedStripEntryView[],
  stripRef: React.RefObject<HTMLElement | null>,
  openSelector: string,
  onReorderSibling?: NestedStripReorderIntent,
) {
  const dragRef = useRef<NestedDrag | null>(null);
  const suppressClickRef = useRef(false);
  const [drag, setDrag] = useState<NestedDrag | null>(null);
  const entriesRef = useLatestRef(entries);
  const intentRef = useLatestRef(onReorderSibling);

  const cancel = useCallback(() => {
    const current = dragRef.current;
    if (!current?.started) return;
    current.cancelled = true;
    current.started = false;
    suppressClickRef.current = true;
    setDrag(null);
  }, []);

  const onEscape = useCallback((event: KeyboardEvent): void => {
    if (event.key === 'Escape') cancel();
  }, [cancel]);

  useEffect(() => () => {
    globalThis.removeEventListener('keydown', onEscape);
  }, [onEscape]);

  const begin = useCallback((from: number, down: React.MouseEvent) => {
    if (down.button !== 0) return;
    const live = entriesRef.current;
    if (from < 0 || from >= live.length) return;
    suppressClickRef.current = false;
    const current: NestedDrag = {
      from,
      identities: identitiesOf(live),
      parentIdentity: live[0]?.parentIdentity,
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
        current.rects = measuredTabs(strip, openSelector);
        current.started = true;
        globalThis.addEventListener('keydown', onEscape);
      }
      move.preventDefault();
      current.pointer = pointer;
      if (!orderedIdentitiesMatch(current.identities, identitiesOf(entriesRef.current))) return;
      if (current.rects.length !== current.identities.length) return;
      current.to = nearestSlot(current.rects, pointer, [0, current.identities.length - 1]);
      setDrag({ ...current });
    }, () => {
      globalThis.removeEventListener('keydown', onEscape);
      if (current.started) suppressClickRef.current = true;
      if (current.started && !current.cancelled) {
        sendReorder(intentRef.current, current, identitiesOf(entriesRef.current));
      }
      dragRef.current = null;
      setDrag(null);
    });
  }, [onEscape, openSelector, stripRef, entriesRef, intentRef]);

  const transformFor = (index: number): NestedStripDragTransform | undefined => {
    if (!drag) return undefined;
    if (!orderedIdentitiesMatch(drag.identities, identitiesOf(entries))) return undefined;
    if (index === drag.from) {
      return { x: drag.pointer.x - drag.origin.x, y: drag.pointer.y - drag.origin.y, dragged: true };
    }
    const order = previewOrder(entries.length, drag.from, drag.to);
    const slot = order.indexOf(index);
    const fromRect = drag.rects[index];
    const toRect = drag.rects[slot];
    if (!fromRect || !toRect) return undefined;
    return { x: toRect.x - fromRect.x, y: toRect.y - fromRect.y, dragged: false };
  };

  const onKeyDown = useCallback((event: React.KeyboardEvent) => {
    const direction = claimedDirection(event);
    if (direction === undefined) return;
    const target = event.target instanceof Element
      ? event.target.closest<HTMLElement>('[data-nested-kind]')
      : null;
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    const kind = target.dataset.nestedKind;
    if (kind === 'parent') return;
    const label = target.dataset.nestedLabel;
    const live = entriesRef.current;
    const index = live.findIndex((entry) => entry.label === label);
    if (index === -1) return;
    const neighbour = live[index + direction];
    const source = live[index];
    if (!neighbour || !source?.tabIdentity || !neighbour.tabIdentity || !source.parentIdentity) return;
    intentRef.current?.(source.parentIdentity, source.tabIdentity, neighbour.tabIdentity);
    if (stripRef.current) refocusControl(stripRef.current, kind, label);
  }, [stripRef, entriesRef, intentRef]);

  const consumeSuppressedClick = useCallback((detail: number): boolean => {
    const suppressed = suppressClickRef.current;
    suppressClickRef.current = false;
    return suppressed && detail !== 0;
  }, []);

  return { begin, transformFor, consumeSuppressedClick, onKeyDown };
}
