import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NestedHarnessStrip } from './NestedHarnessStrip';
import type { NestedStripEntriesView, NestedStripEntryView } from './nested-strip-entries';

function makeEntry(overrides: Partial<NestedStripEntryView> = {}): NestedStripEntryView {
  return {
    label: 'entry', displayName: 'Entry', visibleName: 'Entry',
    busy: false, hasUnread: false, groupColor: '#123', dotColor: '#456',
    ...overrides,
  };
}

function renderStrip(entries: NestedStripEntriesView, onOpen = vi.fn(), onClose = vi.fn()) {
  return {
    ...render(<NestedHarnessStrip entries={entries} onOpen={onOpen} onClose={onClose} />),
    onOpen,
    onClose,
  };
}

describe('NestedHarnessStrip', () => {
  it('orders the parent first, then each child open and close in order', () => {
    const entries: NestedStripEntriesView = {
      parent: makeEntry({ label: 'a', displayName: 'A', visibleName: 'A' }),
      children: [
        makeEntry({ label: 'c', displayName: 'C', visibleName: 'C' }),
        makeEntry({ label: 'd', displayName: 'D', visibleName: 'D' }),
      ],
    };
    renderStrip(entries);
    expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual([
      'Parent: A', 'C', 'Close C', 'D', 'Close D',
    ]);
  });

  it('shows only the parent for a leaf and only children for a root', () => {
    const leaf = renderStrip({
      parent: makeEntry({ label: 'b', displayName: 'B', visibleName: 'B' }),
      children: [],
    });
    expect(screen.getByRole('button', { name: 'Parent: B' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Close / })).toBeNull();
    leaf.unmount();

    renderStrip({
      children: [makeEntry({ label: 'b', displayName: 'B', visibleName: 'B' })],
    });
    expect(screen.queryByRole('button', { name: /^Parent:/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'B' })).toBeInTheDocument();
  });

  it('renders nothing when the displayed harness has no relatives', () => {
    const { container } = renderStrip({ children: [] });
    expect(container.querySelector('nav')).toBeNull();
    expect(container).toBeEmptyDOMElement();
  });

  it('routes by the exact label while naming the destination by its display name', () => {
    const { onOpen } = renderStrip({
      children: [makeEntry({ label: 'routing-label', displayName: 'Pretty Title', visibleName: 'Pretty Title' })],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Pretty Title' }));
    expect(onOpen).toHaveBeenCalledWith('routing-label');
  });

  it('shows the truncated visible name with full parent, child, and close names', () => {
    const longName = 'a-very-long-display-name';
    renderStrip({
      parent: makeEntry({ label: 'p', displayName: longName, visibleName: 'a-very-long…' }),
      children: [makeEntry({ label: 'c', displayName: longName, visibleName: 'a-very-long…' })],
    });
    const parentButton = screen.getByRole('button', { name: `Parent: ${longName}` });
    expect(parentButton).toHaveAttribute('title', `Parent: ${longName}`);
    expect(parentButton).toHaveTextContent('a-very-long…');
    expect(parentButton).not.toHaveTextContent(longName);
    const childButton = screen.getByRole('button', { name: longName });
    expect(childButton).toHaveAttribute('title', longName);
    const closeButton = screen.getByRole('button', { name: `Close ${longName}` });
    expect(closeButton).toHaveAttribute('title', `Close ${longName}`);
  });

  it('marks a busy destination dot busy and shows its unread flag', () => {
    const { container } = renderStrip({
      children: [makeEntry({ label: 'c', displayName: 'C', visibleName: 'C', busy: true, hasUnread: true })],
    });
    expect(container.querySelector('.dot.busy')).not.toBeNull();
    expect(screen.getByRole('img', { name: 'unread' })).toBeInTheDocument();
    expect(container.querySelector('.tab-badge')).not.toBeNull();
  });

  it('activates open and close through separate native buttons without opening on close', () => {
    const { onOpen, onClose } = renderStrip({
      children: [makeEntry({ label: 'c', displayName: 'C', visibleName: 'C' })],
    });
    const open = screen.getByRole('button', { name: 'C' });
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
      children: [makeEntry({ label: 'c', displayName: 'C', visibleName: 'C' })],
    });
    const nav = screen.getByRole('navigation', { name: 'Related harnesses' });
    expect(nav).toHaveAttribute('data-claims-shift-tab');
    expect(nav).toHaveAttribute('data-nested-strip');
    expect(container.querySelector('[data-nested-strip]')).toBe(nav);
  });

  it('reports whether the close button held focus when it was clicked', () => {
    const { onClose } = renderStrip({
      children: [makeEntry({ label: 'c', displayName: 'C', visibleName: 'C' })],
    });
    const close = screen.getByRole('button', { name: 'Close C' });
    close.focus();
    expect(document.activeElement).toBe(close);
    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledWith('c', true);
  });

  it('colours each entry from its destination group', () => {
    renderStrip({
      parent: makeEntry({ label: 'p', displayName: 'P', visibleName: 'P', groupColor: '#101010' }),
      children: [makeEntry({ label: 'c', displayName: 'C', visibleName: 'C', groupColor: '#202020' })],
    });
    const entries = [...document.querySelectorAll<HTMLElement>('.nested-entry')];
    expect(entries.map((entry) => entry.style.borderTopColor)).toEqual([
      'rgb(16, 16, 16)', 'rgb(32, 32, 32)',
    ]);
  });
});
