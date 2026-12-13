import type { TabView } from '@shared/protocol';

export const DRAG_THRESHOLD_PX = 5;

export type Point = { x: number; y: number };
export type Rect = Point & { centerX: number; centerY: number };
export type Drag = {
  from: number;
  // The dragged tab's identity, so the drag can tell whether `from` still means the same tab. The
  // index alone cannot: the list is server-driven and replaced whole.
  label: string;
  to: number;
  origin: Point;
  pointer: Point;
  rects: Rect[];
  cancelled: boolean;
  started: boolean;
};

export function measuredTabs(strip: Element, selector = ':scope > .tab'): Rect[] {
  return [...strip.querySelectorAll<HTMLElement>(selector)].map((element) => {
    const rect = element.getBoundingClientRect();
    return {
      x: rect.left,
      y: rect.top,
      centerX: rect.left + rect.width / 2,
      centerY: rect.top + rect.height / 2,
    };
  });
}

export function allowedRange(tabs: TabView[], from: number): [number, number] {
  const tab = tabs[from];
  if (tab.dock || tab.group === 0) return [0, tabs.length - 1];
  let first = from;
  let last = from;
  while (tabs[first - 1]?.group === tab.group) first--;
  while (tabs[last + 1]?.group === tab.group) last++;
  return [first, last];
}

export function nearestSlot(rects: Rect[], pointer: Point, range: [number, number]): number {
  let nearest = range[0];
  let distance = Infinity;
  for (let index = range[0]; index <= range[1]; index++) {
    const rect = rects[index];
    const nextDistance = Math.hypot(pointer.x - rect.centerX, pointer.y - rect.centerY);
    if (nextDistance < distance) {
      nearest = index;
      distance = nextDistance;
    }
  }
  return nearest;
}

// Whether the strip this drag measured is still the strip on screen. The rectangles are captured
// once, at the threshold crossing, while the tab list is server-driven and replaced whole — a tab
// arriving or leaving mid-gesture (an agent opening one, a schedule firing, a monitor's reporting
// tab) leaves the two describing different strips. Indexing the frozen rectangles with a slot
// derived from the live list then reads past their end, and with no error boundary above the strip
// that render throw blanks the window.
export function dragMatchesStrip(drag: Drag, tabs: TabView[]): boolean {
  return tabs.length === drag.rects.length && tabs[drag.from]?.label === drag.label;
}

export function orderedIdentitiesMatch(
  expected: readonly (string | undefined)[],
  actual: readonly (string | undefined)[],
): boolean {
  return expected.length === actual.length && expected.every((identity, index) => identity === actual[index]);
}

export function previewOrder(size: number, from: number, to: number): number[] {
  const order = Array.from({ length: size }, (_, index) => index);
  const [moved] = order.splice(from, 1);
  order.splice(to, 0, moved);
  return order;
}
