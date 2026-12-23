import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NestedHarnessStrip } from './NestedHarnessStrip';
import type { NestedStripEntriesView, NestedStripEntryView } from './nested-strip-entries';

function makeEntry(overrides: Partial<NestedStripEntryView> = {}): NestedStripEntryView {
  return {
    label: 'entry', displayName: 'Entry', fullName: 'Entry', visibleName: 'Entry',
    busy: false, hasUnread: false, groupColor: '#123', dotColor: '#456',
    ...overrides,
  };
}

function renderStrip(
  entries: NestedStripEntriesView,
  onOpen = vi.fn(),
  onClose = vi.fn(),
  onReorderSibling?: (parentIdentity: string, sourceIdentity: string, destinationIdentity: string) => void,
) {
  return {
    ...render(<NestedHarnessStrip entries={entries} onOpen={onOpen} onClose={onClose} onReorderSibling={onReorderSibling} />),
    onOpen,
    onClose,
    onReorderSibling,
  };
}

function makeChild(label: string, overrides: Partial<NestedStripEntryView> = {}): NestedStripEntryView {
  return makeEntry({
    label,
    displayName: label.toUpperCase(),
    fullName: `child:${label.toUpperCase()}`,
    visibleName: label.toUpperCase(),
    tabIdentity: `id-${label}`,
    parentIdentity: 'id-a',
    ...overrides,
  });
}

function siblingEntries(labels: string[]): NestedStripEntriesView {
  return {
    parent: makeChild('a', { parentIdentity: undefined, fullName: 'parent:A' }),
    siblings: [],
    children: labels.map((label) => makeChild(label)),
  };
}

function makeSibling(label: string, overrides: Partial<NestedStripEntryView> = {}): NestedStripEntryView {
  return makeEntry({
    label,
    displayName: label.toUpperCase(),
    fullName: `sibling:${label.toUpperCase()}`,
    visibleName: label.toUpperCase(),
    tabIdentity: `id-${label}`,
    parentIdentity: 'id-a',
    ...overrides,
  });
}

function displayedTabEntries(siblingLabels: string[], childLabels: string[]): NestedStripEntriesView {
  return {
    parent: makeChild('a', { parentIdentity: undefined, fullName: 'parent:A' }),
    siblings: siblingLabels.map((label) => makeSibling(label)),
    children: childLabels.map((label) => makeChild(label, { parentIdentity: 'id-b' })),
  };
}

function mockOpenRects(
  container: HTMLElement,
  rows?: { x: number; y: number }[],
  selector = '[data-nested-child-open]',
): void {
  const buttons = [...container.querySelectorAll<HTMLElement>(selector)];
  for (const [index, button] of buttons.entries()) {
    const spot = rows?.[index] ?? { x: index * 100, y: 0 };
    vi.spyOn(button, 'getBoundingClientRect').mockReturnValue({
      x: spot.x, y: spot.y, left: spot.x, top: spot.y,
      right: spot.x + 80, bottom: spot.y + 30, width: 80, height: 30, toJSON: vi.fn(),
    });
  }
}

function dragButton(button: HTMLElement, from: { x: number; y: number }, to: { x: number; y: number }): void {
  fireEvent.mouseDown(button, { clientX: from.x, clientY: from.y });
  fireEvent.mouseMove(document, { clientX: to.x, clientY: to.y });
}

describe('NestedHarnessStrip', () => {
  it('orders the parent first, then each child open and close in order', () => {
    const entries: NestedStripEntriesView = {
      parent: makeEntry({ label: 'a', displayName: 'A', fullName: 'parent:A', visibleName: 'A' }),
      siblings: [],
      children: [
        makeEntry({ label: 'c', displayName: 'C', fullName: 'child:C', visibleName: 'C' }),
        makeEntry({ label: 'd', displayName: 'D', fullName: 'child:D', visibleName: 'D' }),
      ],
    };
    renderStrip(entries);
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      'parent:A', 'child:C', 'Close C', 'child:D', 'Close D',
    ]);
  });

  it('orders parent, siblings, then children open and close with sibling markers and no sibling close', () => {
    renderStrip({
      parent: makeEntry({ label: 'a', displayName: 'A', fullName: 'parent:A', visibleName: 'A' }),
      siblings: [makeSibling('s1'), makeSibling('s2')],
      children: [makeEntry({ label: 'c', displayName: 'C', fullName: 'child:C', visibleName: 'C' })],
    });
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      'parent:A', 'sibling:S1', 'sibling:S2', 'child:C', 'Close C',
    ]);
    const sibling = screen.getByRole('button', { name: 'sibling:S1' });
    expect(sibling).toHaveAttribute('title', 'sibling:S1');
    expect(sibling).toHaveAttribute('data-nested-kind', 'sibling');
    expect(sibling).toHaveAttribute('data-nested-sibling-open', '');
    expect(sibling).toHaveAttribute('data-nested-label', 's1');
    expect(screen.queryByRole('button', { name: 'Close S1' })).toBeNull();
    expect(screen.queryByRole('button', { name: /Close S/ })).toBeNull();
  });

  it('renders a siblings-only strip with just the sibling entries and no divider', () => {
    const { container } = renderStrip({
      siblings: [makeSibling('s1'), makeSibling('s2')],
      children: [],
    });
    expect(screen.getByRole('navigation', { name: 'Related harnesses' })).toBeInTheDocument();
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      'sibling:S1', 'sibling:S2',
    ]);
    expect(container.querySelector('.nested-divider')).toBeNull();
  });

  it('routes a sibling click by its exact label and sends no reorder intent', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    renderStrip({
      siblings: [makeSibling('routing-sib', { displayName: 'Pretty Sib', fullName: 'sibling:Pretty Sib', visibleName: 'Pretty Sib' })],
      children: [],
    }, onOpen, vi.fn(), onReorderSibling);
    fireEvent.click(screen.getByRole('button', { name: 'sibling:Pretty Sib' }));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith('routing-sib');
    expect(onReorderSibling).not.toHaveBeenCalled();
  });

  it('shows the busy dot and unread flag for a sibling entry', () => {
    renderStrip({
      siblings: [makeSibling('s1', { busy: true, hasUnread: true })],
      children: [],
    });
    const entry = screen.getByRole('button', { name: 'sibling:S1' }).closest<HTMLElement>('.nested-entry');
    expect(entry?.querySelector('.dot.busy')).not.toBeNull();
    expect(entry?.querySelector('.tab-badge')).not.toBeNull();
    expect(screen.getByRole('img', { name: 'unread' })).toBeInTheDocument();
  });

  it('places dividers only between two present runs', () => {
    const parent = makeEntry({ label: 'a', displayName: 'A', fullName: 'parent:A', visibleName: 'A' });
    const sibling = makeSibling('s1');
    const child = makeEntry({ label: 'c', displayName: 'C', fullName: 'child:C', visibleName: 'C' });
    const cases: { entries: NestedStripEntriesView; dividers: number }[] = [
      { entries: { parent, siblings: [sibling], children: [child] }, dividers: 2 },
      { entries: { parent, siblings: [sibling], children: [] }, dividers: 1 },
      { entries: { parent, siblings: [], children: [child] }, dividers: 1 },
      { entries: { siblings: [sibling], children: [child] }, dividers: 1 },
      { entries: { parent, siblings: [], children: [] }, dividers: 0 },
      { entries: { siblings: [sibling], children: [] }, dividers: 0 },
      { entries: { siblings: [], children: [child] }, dividers: 0 },
    ];
    for (const { entries, dividers } of cases) {
      const { container, unmount } = renderStrip(entries);
      const locked = [...container.querySelectorAll<HTMLElement>('.nested-divider')];
      expect(locked).toHaveLength(dividers);
      for (const divider of locked) {
        expect(divider).toHaveAttribute('aria-hidden', 'true');
        expect(divider).not.toHaveAttribute('data-nested-kind');
        expect(divider).not.toHaveAttribute('data-nested-label');
        expect(divider.classList.contains('nested-entry')).toBe(false);
        expect(divider.classList.contains('tab')).toBe(false);
      }
      unmount();
    }
  });

  it('claims Ctrl+Arrow on a sibling with no send and no reach to a window keydown listener', () => {
    const onReorderSibling = vi.fn();
    renderStrip({
      siblings: [makeSibling('s1')],
      children: [makeEntry({ label: 'c', displayName: 'C', fullName: 'child:C', visibleName: 'C', tabIdentity: 'id-c', parentIdentity: 'id-a' })],
    }, vi.fn(), vi.fn(), onReorderSibling);
    const onWindowKey = vi.fn();
    document.addEventListener('keydown', onWindowKey);
    try {
      const sibling = screen.getByRole('button', { name: 'sibling:S1' });
      sibling.focus();
      fireEvent.keyDown(sibling, { key: 'ArrowRight', ctrlKey: true });
      expect(onReorderSibling).not.toHaveBeenCalled();
      expect(onWindowKey).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', onWindowKey);
    }
  });

  it('shows only the parent for a leaf and only children for a root', () => {
    const leaf = renderStrip({
      parent: makeEntry({ label: 'b', displayName: 'B', fullName: 'parent:B', visibleName: 'B' }),
      siblings: [],
      children: [],
    });
    expect(screen.getByRole('button', { name: 'parent:B' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Close / })).toBeNull();
    leaf.unmount();

    renderStrip({
      siblings: [],
      children: [makeEntry({ label: 'b', displayName: 'B', fullName: 'child:B', visibleName: 'B' })],
    });
    expect(screen.queryByRole('button', { name: /^parent:/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'child:B' })).toBeInTheDocument();
  });

  it('renders nothing when the displayed harness has no relatives', () => {
    const { container } = renderStrip({ siblings: [], children: [] });
    expect(container.querySelector('nav')).toBeNull();
    expect(container).toBeEmptyDOMElement();
  });

  it('routes by the exact label while naming the destination by its display name', () => {
    const { onOpen } = renderStrip({
      siblings: [],
      children: [makeEntry({ label: 'routing-label', displayName: 'Pretty Title', fullName: 'child:Pretty Title', visibleName: 'Pretty Title' })],
    });
    fireEvent.click(screen.getByRole('button', { name: 'child:Pretty Title' }));
    expect(onOpen).toHaveBeenCalledWith('routing-label');
  });

  it('shows the truncated visible name with full parent, child, and close names', () => {
    const longName = 'a-very-long-display-name';
    renderStrip({
      parent: makeEntry({ label: 'p', displayName: longName, fullName: `parent:${longName}`, visibleName: 'parent:a-very-l…' }),
      siblings: [],
      children: [makeEntry({ label: 'c', displayName: longName, fullName: `child:${longName}`, visibleName: 'child:a-very-lo…' })],
    });
    const parentButton = screen.getByRole('button', { name: `parent:${longName}` });
    expect(parentButton).toHaveAttribute('title', `parent:${longName}`);
    expect(parentButton).toHaveTextContent('parent:a-very-l…');
    expect(parentButton).not.toHaveTextContent(longName);
    const childButton = screen.getByRole('button', { name: `child:${longName}` });
    expect(childButton).toHaveAttribute('title', `child:${longName}`);
    expect(childButton).toHaveTextContent('child:a-very-lo…');
    const closeButton = screen.getByRole('button', { name: `Close ${longName}` });
    expect(closeButton).toHaveAttribute('title', `Close ${longName}`);
  });

  it('marks a busy destination dot busy and shows its unread flag', () => {
    const { container } = renderStrip({
      siblings: [],
      children: [makeEntry({ label: 'c', displayName: 'C', fullName: 'child:C', visibleName: 'C', busy: true, hasUnread: true })],
    });
    expect(container.querySelector('.dot.busy')).not.toBeNull();
    expect(screen.getByRole('img', { name: 'unread' })).toBeInTheDocument();
    expect(container.querySelector('.tab-badge')).not.toBeNull();
  });

  it('activates open and close through separate native buttons without opening on close', () => {
    const { onOpen, onClose } = renderStrip({
      siblings: [],
      children: [makeEntry({ label: 'c', displayName: 'C', fullName: 'child:C', visibleName: 'C' })],
    });
    const open = screen.getByRole('button', { name: 'child:C' });
    const close = screen.getByRole('button', { name: 'Close C' });
    expect(open.tagName).toBe('BUTTON');
    expect(close.tagName).toBe('BUTTON');

    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledWith('c', false);
    expect(onOpen).not.toHaveBeenCalled();

    fireEvent.click(open);
    expect(onOpen).toHaveBeenCalledWith('c');
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('names the group Related harnesses and claims native Shift+Tab traversal', () => {
    const { container } = renderStrip({
      siblings: [],
      children: [makeEntry({ label: 'c', displayName: 'C', fullName: 'child:C', visibleName: 'C' })],
    });
    const nav = screen.getByRole('navigation', { name: 'Related harnesses' });
    expect(nav).toHaveAttribute('data-claims-shift-tab');
    expect(nav).toHaveAttribute('data-nested-strip');
    expect(container.querySelector('[data-nested-strip]')).toBe(nav);
  });

  it('reports whether the close button held focus when it was clicked', () => {
    const { onClose } = renderStrip({
      siblings: [],
      children: [makeEntry({ label: 'c', displayName: 'C', fullName: 'child:C', visibleName: 'C' })],
    });
    const close = screen.getByRole('button', { name: 'Close C' });
    close.focus();
    expect(document.activeElement).toBe(close);
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledWith('c', true);
  });

  it('colours each entry from its destination group', () => {
    renderStrip({
      parent: makeEntry({ label: 'p', displayName: 'P', fullName: 'parent:P', visibleName: 'P', groupColor: '#101010' }),
      siblings: [],
      children: [makeEntry({ label: 'c', displayName: 'C', fullName: 'child:C', visibleName: 'C', groupColor: '#202020' })],
    });
    const entries = [...document.querySelectorAll<HTMLElement>('.nested-entry')];
    expect(entries.map((entry) => entry.style.borderTopColor)).toEqual([
      'rgb(16, 16, 16)', 'rgb(32, 32, 32)',
    ]);
  });

  it('sends one sibling intent naming parent, source, and destination on a forward drag to the last sibling', () => {
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), vi.fn(), vi.fn(), onReorderSibling);
    mockOpenRects(container);
    dragButton(screen.getByRole('button', { name: 'child:B' }), { x: 40, y: 15 }, { x: 240, y: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-b', 'id-e');
  });

  it('sends one sibling intent on a backward drag to the first sibling', () => {
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), vi.fn(), vi.fn(), onReorderSibling);
    mockOpenRects(container);
    dragButton(screen.getByRole('button', { name: 'child:E' }), { x: 240, y: 15 }, { x: 40, y: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-e', 'id-b');
  });

  it('applies dragged and shifted transforms for a multirow-wrapped preview', () => {
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), vi.fn(), vi.fn(), onReorderSibling);
    mockOpenRects(container, [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 40 }]);
    dragButton(screen.getByRole('button', { name: 'child:B' }), { x: 40, y: 15 }, { x: 40, y: 55 });
    const spans = [...container.querySelectorAll<HTMLElement>('.nested-entry')].slice(1);
    expect(spans.map((span) => span.style.transform)).toEqual([
      'translate(0px, 40px)', 'translate(-100px, 0px)', 'translate(100px, -40px)',
    ]);
    fireEvent.mouseUp(document);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-b', 'id-e');
  });

  it('clamps a pointer beyond either end to the endpoint sibling', () => {
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), vi.fn(), vi.fn(), onReorderSibling);
    mockOpenRects(container);
    dragButton(screen.getByRole('button', { name: 'child:B' }), { x: 40, y: 15 }, { x: 1000, y: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).toHaveBeenLastCalledWith('id-a', 'id-b', 'id-e');

    onReorderSibling.mockClear();
    dragButton(screen.getByRole('button', { name: 'child:E' }), { x: 240, y: 15 }, { x: -500, y: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-e', 'id-b');
  });

  it('commits the previewed slot when released outside the strip', () => {
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), vi.fn(), vi.fn(), onReorderSibling);
    mockOpenRects(container);
    dragButton(screen.getByRole('button', { name: 'child:B' }), { x: 40, y: 15 }, { x: 140, y: 15 });
    fireEvent.mouseUp(document.body, { clientX: 1000, clientY: 15 });
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-b', 'id-d');
  });

  it('sends nothing on Escape mid-drag, clears the preview, and suppresses the following click', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), onOpen, vi.fn(), onReorderSibling);
    mockOpenRects(container);
    const button = screen.getByRole('button', { name: 'child:B' });
    dragButton(button, { x: 40, y: 15 }, { x: 240, y: 15 });
    const span = button.closest<HTMLElement>('.nested-entry');
    expect(span?.style.transform).not.toBe('');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(span?.style.transform).toBe('');
    fireEvent.mouseUp(document);
    fireEvent.click(button, { detail: 1 });
    expect(onReorderSibling).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('sends nothing when a same-length sibling list changes a non-source identity mid-drag', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const onClose = vi.fn();
    const view = renderStrip(siblingEntries(['b', 'd', 'e']), onOpen, onClose, onReorderSibling);
    mockOpenRects(view.container);
    const button = screen.getByRole('button', { name: 'child:B' });
    dragButton(button, { x: 40, y: 15 }, { x: 240, y: 15 });
    view.rerender(
      <NestedHarnessStrip entries={siblingEntries(['b', 'x', 'e'])} onOpen={onOpen} onClose={onClose} onReorderSibling={onReorderSibling} />,
    );
    fireEvent.mouseUp(document);
    fireEvent.click(screen.getByRole('button', { name: 'child:B' }), { detail: 1 });
    expect(onReorderSibling).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('sends nothing when the sibling list loses the source mid-drag', () => {
    const onReorderSibling = vi.fn();
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const view = renderStrip(siblingEntries(['b', 'd', 'e']), onOpen, onClose, onReorderSibling);
    mockOpenRects(view.container);
    dragButton(screen.getByRole('button', { name: 'child:B' }), { x: 40, y: 15 }, { x: 240, y: 15 });
    view.rerender(
      <NestedHarnessStrip entries={siblingEntries(['d', 'e'])} onOpen={onOpen} onClose={onClose} onReorderSibling={onReorderSibling} />,
    );
    fireEvent.mouseUp(document);
    expect(onReorderSibling).not.toHaveBeenCalled();
  });

  it('sends nothing when released back on the source slot', () => {
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), vi.fn(), vi.fn(), onReorderSibling);
    mockOpenRects(container);
    const button = screen.getByRole('button', { name: 'child:B' });
    dragButton(button, { x: 40, y: 15 }, { x: 240, y: 15 });
    fireEvent.mouseMove(document, { clientX: 40, clientY: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).not.toHaveBeenCalled();
  });

  it('opens once on a sub-threshold click and sends no reorder', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), onOpen, vi.fn(), onReorderSibling);
    mockOpenRects(container);
    const button = screen.getByRole('button', { name: 'child:B' });
    fireEvent.mouseDown(button, { clientX: 40, clientY: 15 });
    fireEvent.mouseMove(document, { clientX: 42, clientY: 15 });
    fireEvent.mouseUp(document);
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith('b');
    expect(onReorderSibling).not.toHaveBeenCalled();
  });

  it('suppresses the click-open after a committed drag released over its own open button', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), onOpen, vi.fn(), onReorderSibling);
    mockOpenRects(container);
    const button = screen.getByRole('button', { name: 'child:B' });
    dragButton(button, { x: 40, y: 15 }, { x: 240, y: 15 });
    fireEvent.mouseUp(button);
    fireEvent.click(button, { detail: 1 });
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('opens on a following detail-0 click after a committed drag released outside the source button', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), onOpen, vi.fn(), onReorderSibling);
    mockOpenRects(container);
    const button = screen.getByRole('button', { name: 'child:B' });
    dragButton(button, { x: 40, y: 15 }, { x: 140, y: 15 });
    fireEvent.mouseUp(document.body, { clientX: 1000, clientY: 15 });
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-b', 'id-d');
    fireEvent.click(button, { detail: 0 });
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith('b');
  });

  it('opens on a following detail-0 click after an Escape-cancelled drag released outside', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), onOpen, vi.fn(), onReorderSibling);
    mockOpenRects(container);
    const button = screen.getByRole('button', { name: 'child:B' });
    dragButton(button, { x: 40, y: 15 }, { x: 240, y: 15 });
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.mouseUp(document.body);
    expect(onReorderSibling).not.toHaveBeenCalled();
    fireEvent.click(button, { detail: 0 });
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith('b');
  });

  it('never starts a drag from the parent button', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), onOpen, vi.fn(), onReorderSibling);
    mockOpenRects(container);
    const parent = screen.getByRole('button', { name: 'parent:A' });
    fireEvent.mouseDown(parent, { clientX: 40, clientY: 15 });
    fireEvent.mouseMove(document, { clientX: 240, clientY: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).not.toHaveBeenCalled();
    fireEvent.click(parent);
    expect(onOpen).toHaveBeenCalledWith('a');
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('never starts a drag from a child close button and still closes on click', () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(siblingEntries(['b', 'd', 'e']), onOpen, onClose, onReorderSibling);
    mockOpenRects(container);
    const close = screen.getByRole('button', { name: 'Close B' });
    fireEvent.mouseDown(close, { clientX: 40, clientY: 15 });
    fireEvent.mouseMove(document, { clientX: 240, clientY: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledWith('b', false);
  });

  it('moves one step on Ctrl+Right from the open control and keeps focus on that button', () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const onReorderSibling = vi.fn();
    const view = renderStrip(siblingEntries(['b', 'd', 'e']), onOpen, onClose, onReorderSibling);
    const button = screen.getByRole('button', { name: 'child:B' });
    onReorderSibling.mockImplementation(() => { button.blur(); });
    button.focus();
    fireEvent.keyDown(button, { key: 'ArrowRight', ctrlKey: true });
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-b', 'id-d');
    expect(document.activeElement).toBe(button);
    view.rerender(
      <NestedHarnessStrip entries={siblingEntries(['d', 'b', 'e'])} onOpen={onOpen} onClose={onClose} onReorderSibling={onReorderSibling} />,
    );
    expect(document.activeElement).toBe(button);
  });

  it('moves one step on Ctrl+Left from the close control and keeps focus on that button', () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const onReorderSibling = vi.fn();
    const view = renderStrip(siblingEntries(['b', 'd', 'e']), onOpen, onClose, onReorderSibling);
    const close = screen.getByRole('button', { name: 'Close D' });
    close.focus();
    fireEvent.keyDown(close, { key: 'ArrowLeft', ctrlKey: true });
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-d', 'id-b');
    expect(document.activeElement).toBe(close);
    view.rerender(
      <NestedHarnessStrip entries={siblingEntries(['d', 'b', 'e'])} onOpen={onOpen} onClose={onClose} onReorderSibling={onReorderSibling} />,
    );
    expect(document.activeElement).toBe(close);
  });

  it('claims endpoint Ctrl+Arrow keys with no send and no reach to a window keydown listener', () => {
    const onReorderSibling = vi.fn();
    renderStrip(siblingEntries(['b', 'd', 'e']), vi.fn(), vi.fn(), onReorderSibling);
    const onWindowKey = vi.fn();
    document.addEventListener('keydown', onWindowKey);
    try {
      const first = screen.getByRole('button', { name: 'child:B' });
      first.focus();
      fireEvent.keyDown(first, { key: 'ArrowLeft', ctrlKey: true });
      const lastClose = screen.getByRole('button', { name: 'Close E' });
      lastClose.focus();
      fireEvent.keyDown(lastClose, { key: 'ArrowRight', ctrlKey: true });
      expect(onReorderSibling).not.toHaveBeenCalled();
      expect(onWindowKey).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', onWindowKey);
    }
  });

  it('claims Ctrl+Arrow on the parent control with no send and no reach to a window keydown listener', () => {
    const onReorderSibling = vi.fn();
    renderStrip(siblingEntries(['b', 'd', 'e']), vi.fn(), vi.fn(), onReorderSibling);
    const onWindowKey = vi.fn();
    document.addEventListener('keydown', onWindowKey);
    try {
      const parent = screen.getByRole('button', { name: 'parent:A' });
      parent.focus();
      fireEvent.keyDown(parent, { key: 'ArrowRight', ctrlKey: true });
      expect(onReorderSibling).not.toHaveBeenCalled();
      expect(onWindowKey).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', onWindowKey);
    }
  });

  it('does not claim Ctrl+Shift+Arrow in the strip', () => {
    const onReorderSibling = vi.fn();
    renderStrip(siblingEntries(['b', 'd', 'e']), vi.fn(), vi.fn(), onReorderSibling);
    const onWindowKey = vi.fn();
    document.addEventListener('keydown', onWindowKey);
    try {
      const button = screen.getByRole('button', { name: 'child:B' });
      button.focus();
      fireEvent.keyDown(button, { key: 'ArrowRight', ctrlKey: true, shiftKey: true });
      expect(onReorderSibling).not.toHaveBeenCalled();
      expect(onWindowKey).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener('keydown', onWindowKey);
    }
  });

  it('sends one sibling intent naming the shared parent on a forward sibling drag to the last sibling', () => {
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1', 'g2']), vi.fn(), vi.fn(), onReorderSibling);
    mockOpenRects(container, undefined, '[data-nested-sibling-open]');
    dragButton(screen.getByRole('button', { name: 'sibling:S1' }), { x: 40, y: 15 }, { x: 240, y: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-s1', 'id-s3');
    expect(onReorderSibling.mock.calls.flat()).not.toContain('id-b');
  });

  it('sends one sibling intent on a backward sibling drag to the first sibling', () => {
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1', 'g2']), vi.fn(), vi.fn(), onReorderSibling);
    mockOpenRects(container, undefined, '[data-nested-sibling-open]');
    dragButton(screen.getByRole('button', { name: 'sibling:S3' }), { x: 240, y: 15 }, { x: 40, y: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-s3', 'id-s1');
  });

  it('clamps a sibling drag past either end to the sibling run endpoint and sends nothing past its own end', () => {
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(displayedTabEntries(['s1', 's2', 's3'], []), vi.fn(), vi.fn(), onReorderSibling);
    mockOpenRects(container, undefined, '[data-nested-sibling-open]');
    dragButton(screen.getByRole('button', { name: 'sibling:S1' }), { x: 40, y: 15 }, { x: 1000, y: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).toHaveBeenLastCalledWith('id-a', 'id-s1', 'id-s3');

    onReorderSibling.mockClear();
    dragButton(screen.getByRole('button', { name: 'sibling:S3' }), { x: 240, y: 15 }, { x: -500, y: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-s3', 'id-s1');

    onReorderSibling.mockClear();
    dragButton(screen.getByRole('button', { name: 'sibling:S1' }), { x: 40, y: 15 }, { x: -500, y: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).not.toHaveBeenCalled();
  });

  it('sends nothing on a sibling drag released back on the source slot', () => {
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1']), vi.fn(), vi.fn(), onReorderSibling);
    mockOpenRects(container, undefined, '[data-nested-sibling-open]');
    dragButton(screen.getByRole('button', { name: 'sibling:S1' }), { x: 40, y: 15 }, { x: 240, y: 15 });
    fireEvent.mouseMove(document, { clientX: 40, clientY: 15 });
    fireEvent.mouseUp(document);
    expect(onReorderSibling).not.toHaveBeenCalled();
  });

  it('moves one step on Ctrl+Right from a sibling control and keeps focus on that button', () => {
    const onOpen = vi.fn();
    const onClose = vi.fn();
    const onReorderSibling = vi.fn();
    const view = renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1', 'g2']), onOpen, onClose, onReorderSibling);
    const button = screen.getByRole('button', { name: 'sibling:S1' });
    onReorderSibling.mockImplementation(() => { button.blur(); });
    button.focus();
    fireEvent.keyDown(button, { key: 'ArrowRight', ctrlKey: true });
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-s1', 'id-s2');
    expect(document.activeElement).toBe(button);
    view.rerender(
      <NestedHarnessStrip entries={displayedTabEntries(['s2', 's1', 's3'], ['g1', 'g2'])} onOpen={onOpen} onClose={onClose} onReorderSibling={onReorderSibling} />,
    );
    expect(document.activeElement).toBe(button);
  });

  it('moves one step on Ctrl+Left from a sibling control and keeps focus on that button', () => {
    const onReorderSibling = vi.fn();
    renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1', 'g2']), vi.fn(), vi.fn(), onReorderSibling);
    const button = screen.getByRole('button', { name: 'sibling:S2' });
    onReorderSibling.mockImplementation(() => { button.blur(); });
    button.focus();
    fireEvent.keyDown(button, { key: 'ArrowLeft', ctrlKey: true });
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-s2', 'id-s1');
    expect(document.activeElement).toBe(button);
  });

  it('claims Ctrl+Arrow at either end of the sibling run, on a child endpoint, and on the parent with no send', () => {
    const onReorderSibling = vi.fn();
    renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1', 'g2']), vi.fn(), vi.fn(), onReorderSibling);
    const onWindowKey = vi.fn();
    document.addEventListener('keydown', onWindowKey);
    try {
      const firstSibling = screen.getByRole('button', { name: 'sibling:S1' });
      firstSibling.focus();
      fireEvent.keyDown(firstSibling, { key: 'ArrowLeft', ctrlKey: true });
      const lastSibling = screen.getByRole('button', { name: 'sibling:S3' });
      lastSibling.focus();
      fireEvent.keyDown(lastSibling, { key: 'ArrowRight', ctrlKey: true });
      const firstChild = screen.getByRole('button', { name: 'child:G1' });
      firstChild.focus();
      fireEvent.keyDown(firstChild, { key: 'ArrowLeft', ctrlKey: true });
      const parent = screen.getByRole('button', { name: 'parent:A' });
      parent.focus();
      fireEvent.keyDown(parent, { key: 'ArrowRight', ctrlKey: true });
      expect(onReorderSibling).not.toHaveBeenCalled();
      expect(onWindowKey).not.toHaveBeenCalled();
    } finally {
      document.removeEventListener('keydown', onWindowKey);
    }
  });

  it('does not claim Ctrl+Shift+Arrow on a sibling', () => {
    const onReorderSibling = vi.fn();
    renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1']), vi.fn(), vi.fn(), onReorderSibling);
    const onWindowKey = vi.fn();
    document.addEventListener('keydown', onWindowKey);
    try {
      const button = screen.getByRole('button', { name: 'sibling:S1' });
      button.focus();
      fireEvent.keyDown(button, { key: 'ArrowRight', ctrlKey: true, shiftKey: true });
      expect(onReorderSibling).not.toHaveBeenCalled();
      expect(onWindowKey).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener('keydown', onWindowKey);
    }
  });

  it('keeps drags and preview transforms inside their own run when both runs are present', () => {
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1', 'g2']), vi.fn(), vi.fn(), onReorderSibling);
    mockOpenRects(container, [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }], '[data-nested-sibling-open]');
    mockOpenRects(container, [{ x: 0, y: 80 }, { x: 100, y: 80 }], '[data-nested-child-open]');
    const wrapperOf = (name: string) => screen.getByRole('button', { name }).closest<HTMLElement>('.nested-entry');

    dragButton(screen.getByRole('button', { name: 'sibling:S1' }), { x: 40, y: 15 }, { x: 240, y: 15 });
    expect(wrapperOf('sibling:S1')?.style.transform).toBe('translate(200px, 0px)');
    expect(wrapperOf('child:G1')?.style.transform).toBe('');
    expect(wrapperOf('child:G2')?.style.transform).toBe('');
    fireEvent.mouseUp(document);
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-s1', 'id-s3');

    onReorderSibling.mockClear();
    dragButton(screen.getByRole('button', { name: 'child:G1' }), { x: 40, y: 95 }, { x: 140, y: 95 });
    expect(wrapperOf('child:G1')?.style.transform).toBe('translate(100px, 0px)');
    expect(wrapperOf('sibling:S1')?.style.transform).toBe('');
    expect(wrapperOf('sibling:S2')?.style.transform).toBe('');
    expect(wrapperOf('sibling:S3')?.style.transform).toBe('');
    fireEvent.mouseUp(document);
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-b', 'id-g1', 'id-g2');
    expect(onReorderSibling.mock.calls.flat()).not.toContain('id-s1');
  });

  it('sends nothing on Escape mid-sibling-drag, clears the preview, and suppresses the following click', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1']), onOpen, vi.fn(), onReorderSibling);
    mockOpenRects(container, undefined, '[data-nested-sibling-open]');
    const button = screen.getByRole('button', { name: 'sibling:S1' });
    dragButton(button, { x: 40, y: 15 }, { x: 240, y: 15 });
    const span = button.closest<HTMLElement>('.nested-entry');
    expect(span?.style.transform).not.toBe('');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(span?.style.transform).toBe('');
    fireEvent.mouseUp(document);
    fireEvent.click(button, { detail: 1 });
    expect(onReorderSibling).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('opens a sibling once on a sub-threshold press and sends no reorder', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(displayedTabEntries(['s1', 's2'], ['g1']), onOpen, vi.fn(), onReorderSibling);
    mockOpenRects(container, undefined, '[data-nested-sibling-open]');
    const button = screen.getByRole('button', { name: 'sibling:S1' });
    fireEvent.mouseDown(button, { clientX: 40, clientY: 15 });
    fireEvent.mouseMove(document, { clientX: 42, clientY: 15 });
    fireEvent.mouseUp(document);
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith('s1');
    expect(onReorderSibling).not.toHaveBeenCalled();
  });

  it('suppresses the click-open after a committed sibling drag released over its own open button', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1']), onOpen, vi.fn(), onReorderSibling);
    mockOpenRects(container, undefined, '[data-nested-sibling-open]');
    const button = screen.getByRole('button', { name: 'sibling:S1' });
    dragButton(button, { x: 40, y: 15 }, { x: 240, y: 15 });
    fireEvent.mouseUp(button);
    fireEvent.click(button, { detail: 1 });
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('opens a sibling on a following detail-0 click after a committed sibling drag released outside', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1']), onOpen, vi.fn(), onReorderSibling);
    mockOpenRects(container, undefined, '[data-nested-sibling-open]');
    const button = screen.getByRole('button', { name: 'sibling:S1' });
    dragButton(button, { x: 40, y: 15 }, { x: 140, y: 15 });
    fireEvent.mouseUp(document.body, { clientX: 1000, clientY: 15 });
    expect(onReorderSibling).toHaveBeenCalledTimes(1);
    expect(onReorderSibling).toHaveBeenCalledWith('id-a', 'id-s1', 'id-s2');
    fireEvent.click(button, { detail: 0 });
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith('s1');
  });

  it('opens a sibling on a following detail-0 click after an Escape-cancelled sibling drag released outside', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const { container } = renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1']), onOpen, vi.fn(), onReorderSibling);
    mockOpenRects(container, undefined, '[data-nested-sibling-open]');
    const button = screen.getByRole('button', { name: 'sibling:S1' });
    dragButton(button, { x: 40, y: 15 }, { x: 240, y: 15 });
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.mouseUp(document.body);
    expect(onReorderSibling).not.toHaveBeenCalled();
    fireEvent.click(button, { detail: 0 });
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith('s1');
  });

  it('sends nothing when a same-length displayed-tab sibling list changes a non-source identity mid-drag', () => {
    const onOpen = vi.fn();
    const onReorderSibling = vi.fn();
    const onClose = vi.fn();
    const view = renderStrip(displayedTabEntries(['s1', 's2', 's3'], ['g1']), onOpen, onClose, onReorderSibling);
    mockOpenRects(view.container, undefined, '[data-nested-sibling-open]');
    dragButton(screen.getByRole('button', { name: 'sibling:S1' }), { x: 40, y: 15 }, { x: 240, y: 15 });
    view.rerender(
      <NestedHarnessStrip entries={displayedTabEntries(['s1', 'x1', 's3'], ['g1'])} onOpen={onOpen} onClose={onClose} onReorderSibling={onReorderSibling} />,
    );
    fireEvent.mouseUp(document);
    fireEvent.click(screen.getByRole('button', { name: 'sibling:S1' }), { detail: 1 });
    expect(onReorderSibling).not.toHaveBeenCalled();
    expect(onOpen).not.toHaveBeenCalled();
  });
});
