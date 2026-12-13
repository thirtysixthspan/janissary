import { describe, expect, it, vi } from 'vitest';
import type { TabView } from '@shared/protocol';
import { allowedRange, dragMatchesStrip, measuredTabs, nearestSlot, orderedIdentitiesMatch, previewOrder, type Drag, type Rect } from './tab-reorder';

function makeTab(label: string, overrides: Partial<TabView> = {}): TabView {
  return { label, group: 0, ...overrides } as TabView;
}

function makeRect(centerX: number, centerY: number): Rect {
  return { x: centerX - 40, y: centerY - 15, centerX, centerY };
}

function makeDrag(overrides: Partial<Drag> = {}): Drag {
  return {
    from: 1,
    label: 'b',
    to: 1,
    origin: { x: 0, y: 0 },
    pointer: { x: 0, y: 0 },
    rects: [makeRect(40, 15), makeRect(140, 15), makeRect(240, 15)],
    cancelled: false,
    started: true,
    ...overrides,
  };
}

function mockRect(element: HTMLElement, left: number, top: number, width: number, height: number): void {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    x: left,
    y: top,
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
    toJSON: vi.fn(),
  });
}

describe('nearestSlot', () => {
  const rects = [makeRect(40, 15), makeRect(140, 15), makeRect(240, 15)];

  it('picks the closest center inside the allowed range', () => {
    expect(nearestSlot(rects, { x: 230, y: 15 }, [0, 2])).toBe(2);
    expect(nearestSlot(rects, { x: 55, y: 15 }, [0, 2])).toBe(0);
  });

  it('never leaves the range at its low end when the pointer is closest to a center below it', () => {
    expect(nearestSlot(rects, { x: 40, y: 15 }, [1, 2])).toBe(1);
  });

  it('never leaves the range at its high end when the pointer is closest to a center above it', () => {
    expect(nearestSlot(rects, { x: 240, y: 15 }, [0, 1])).toBe(1);
  });

  it('measures distance to the center on both axes, not the horizontal axis alone', () => {
    const staggered = [makeRect(0, 0), makeRect(100, 100)];

    expect(nearestSlot(staggered, { x: 90, y: 0 }, [0, 1])).toBe(0);
  });
});

describe('allowedRange', () => {
  it('spans the whole strip for a docked tab', () => {
    const tabs = [makeTab('a', { group: 1 }), makeTab('b', { group: 2, dock: 'left' }), makeTab('c', { group: 2 })];

    expect(allowedRange(tabs, 1)).toEqual([0, 2]);
  });

  it('spans the whole strip for a group-0 tab', () => {
    const tabs = [makeTab('a', { group: 1 }), makeTab('b', { group: 0 }), makeTab('c', { group: 1 })];

    expect(allowedRange(tabs, 1)).toEqual([0, 2]);
  });

  it('spans only the group run around a tab in the middle of its run', () => {
    const tabs = [
      makeTab('a', { group: 1 }),
      makeTab('b', { group: 2 }),
      makeTab('c', { group: 2 }),
      makeTab('d', { group: 2 }),
      makeTab('e', { group: 3 }),
    ];

    expect(allowedRange(tabs, 2)).toEqual([1, 3]);
  });

  it('stops at the start of the strip for a run that touches it', () => {
    const tabs = [makeTab('a', { group: 1 }), makeTab('b', { group: 1 }), makeTab('c', { group: 2 })];

    expect(allowedRange(tabs, 0)).toEqual([0, 1]);
  });

  it('stops at the end of the strip for a run that touches it', () => {
    const tabs = [makeTab('a', { group: 1 }), makeTab('b', { group: 2 }), makeTab('c', { group: 2 })];

    expect(allowedRange(tabs, 2)).toEqual([1, 2]);
  });

  it('spans only itself for a lone group member', () => {
    const tabs = [makeTab('a', { group: 1 }), makeTab('b', { group: 2 }), makeTab('c', { group: 3 })];

    expect(allowedRange(tabs, 1)).toEqual([1, 1]);
  });
});

describe('previewOrder', () => {
  it('moves one entry forward from `from` to `to` and keeps the rest in relative order', () => {
    expect(previewOrder(4, 0, 2)).toEqual([1, 2, 0, 3]);
  });

  it('moves one entry backward from `from` to `to` and keeps the rest in relative order', () => {
    expect(previewOrder(4, 3, 1)).toEqual([0, 3, 1, 2]);
  });

  it('returns the identity order when `from` and `to` are the same', () => {
    expect(previewOrder(3, 1, 1)).toEqual([0, 1, 2]);
  });
});

describe('dragMatchesStrip', () => {
  it('matches when the live list keeps the measured length and the dragged label at `from`', () => {
    const tabs = [makeTab('a'), makeTab('b'), makeTab('c')];

    expect(dragMatchesStrip(makeDrag(), tabs)).toBe(true);
  });

  it('rejects a shorter live list', () => {
    const tabs = [makeTab('a'), makeTab('b')];

    expect(dragMatchesStrip(makeDrag(), tabs)).toBe(false);
  });

  it('rejects a longer live list', () => {
    const tabs = [makeTab('a'), makeTab('b'), makeTab('c'), makeTab('d')];

    expect(dragMatchesStrip(makeDrag(), tabs)).toBe(false);
  });

  it('rejects a list whose entry at `from` carries another label', () => {
    const tabs = [makeTab('a'), makeTab('x'), makeTab('c')];

    expect(dragMatchesStrip(makeDrag(), tabs)).toBe(false);
  });
});

describe('measuredTabs', () => {
  it('measures the direct `.tab` children in document order and ignores nested and non-tab children', () => {
    const strip = document.createElement('div');
    const first = document.createElement('div');
    first.className = 'tab';
    const nested = document.createElement('div');
    nested.className = 'tab';
    first.append(nested);
    const spacer = document.createElement('span');
    const second = document.createElement('div');
    second.className = 'tab';
    strip.append(first, spacer, second);
    mockRect(first, 100, 0, 80, 30);
    mockRect(second, 200, 0, 80, 30);

    expect(measuredTabs(strip)).toEqual([
      { x: 100, y: 0, centerX: 140, centerY: 15 },
      { x: 200, y: 0, centerX: 240, centerY: 15 },
    ]);
  });

  it('returns an empty list for a strip with no tab children', () => {
    const strip = document.createElement('div');
    strip.append(document.createElement('span'));

    expect(measuredTabs(strip)).toEqual([]);
  });

  it('measures only the entries the selector picks, excluding the parent and non-entry children', () => {
    const strip = document.createElement('nav');
    const parent = document.createElement('button');
    parent.className = 'nested-open';
    const first = document.createElement('button');
    first.dataset.nestedChildOpen = '';
    const spacer = document.createElement('span');
    const second = document.createElement('button');
    second.dataset.nestedChildOpen = '';
    const close = document.createElement('button');
    close.className = 'tab-close';
    strip.append(parent, first, spacer, second, close);
    mockRect(parent, 0, 0, 80, 30);
    mockRect(first, 100, 0, 80, 30);
    mockRect(second, 200, 0, 80, 30);
    mockRect(close, 300, 0, 20, 30);

    expect(measuredTabs(strip, '[data-nested-child-open]')).toEqual([
      { x: 100, y: 0, centerX: 140, centerY: 15 },
      { x: 200, y: 0, centerX: 240, centerY: 15 },
    ]);
  });
});

describe('orderedIdentitiesMatch', () => {
  it('matches when every position keeps its identity', () => {
    expect(orderedIdentitiesMatch(['a', 'b', 'c'], ['a', 'b', 'c'])).toBe(true);
  });

  it('rejects a list differing at a non-source position', () => {
    expect(orderedIdentitiesMatch(['a', 'b', 'c'], ['a', 'b', 'x'])).toBe(false);
    expect(orderedIdentitiesMatch(['a', 'b', 'c'], ['x', 'b', 'c'])).toBe(false);
  });

  it('rejects a list with a different length even when the shared prefix matches', () => {
    expect(orderedIdentitiesMatch(['a', 'b'], ['a', 'b', 'c'])).toBe(false);
    expect(orderedIdentitiesMatch(['a', 'b'], ['a'])).toBe(false);
  });
});
