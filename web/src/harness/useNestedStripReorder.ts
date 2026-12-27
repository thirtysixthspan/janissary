import { useCallback, useRef } from 'react';
import { useLatestRef } from '../shared/useLatestRef';
import type React from 'react';
import { orderedIdentitiesMatch, type Point } from '../shared/tab/tab-reorder';
import { useStripDrag, type StripDrag } from '../shared/tab/useStripDrag';
import type { NestedStripEntryView } from './nested-strip-entries';

export type NestedStripReorderIntent = (
  parentIdentity: string,
  sourceIdentity: string,
  destinationIdentity: string,
) => void;

export type NestedStripDragTransform = Point & { dragged: boolean };

type NestedSnapshot = {
  identities: (string | undefined)[];
  parentIdentity: string | undefined;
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
  drag: StripDrag<NestedSnapshot>,
  liveIdentities: (string | undefined)[],
): void {
  if (!intent || drag.to === drag.from) return;
  if (!orderedIdentitiesMatch(drag.snapshot.identities, liveIdentities)) return;
  const source = drag.snapshot.identities[drag.from];
  const destination = drag.snapshot.identities[drag.to];
  if (!drag.snapshot.parentIdentity || !source || !destination) return;
  intent(drag.snapshot.parentIdentity, source, destination);
}

export function useNestedStripReorder(
  entries: NestedStripEntryView[],
  stripRef: React.RefObject<HTMLElement | null>,
  openSelector: string,
  onReorderSibling?: NestedStripReorderIntent,
) {
  const suppressClickRef = useRef(false);
  const entriesRef = useLatestRef(entries);
  const intentRef = useLatestRef(onReorderSibling);

  const { begin, transformFor } = useStripDrag<NestedSnapshot>({
    stripRef,
    selector: openSelector,
    snapshot: (from) => {
      const live = entriesRef.current;
      if (from < 0 || from >= live.length) return;
      suppressClickRef.current = false;
      return {
        identities: identitiesOf(live),
        parentIdentity: live[0]?.parentIdentity,
      };
    },
    matches: (drag) => orderedIdentitiesMatch(drag.snapshot.identities, identitiesOf(entriesRef.current)),
    range: (drag) => [0, drag.snapshot.identities.length - 1],
    onCancel: () => {
      suppressClickRef.current = true;
    },
    onEnd: (drag) => {
      if (drag.started) suppressClickRef.current = true;
      if (drag.started && !drag.cancelled) {
        sendReorder(intentRef.current, drag, identitiesOf(entriesRef.current));
      }
    },
  });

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
