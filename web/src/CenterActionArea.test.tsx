import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TabView } from '@shared/protocol';
import type { JanusClient } from './shared/ws/ws';
import { CenterActionArea } from './CenterActionArea';
import { DEFAULT_SPLIT_PCT } from './layout-defaults';

function tab(label: string, pane?: 'right', tabIdentity?: string, parentIdentity?: string): TabView {
  return {
    label, pane, tabIdentity, parentIdentity, number: 1, dotColor: '#fff', group: 1, groupColor: '#fff',
    busy: false, hasUnread: false, cwd: '/tmp', connections: [], schedule: [],
    bufferLines: [], cmdHistory: [], commandQueue: [],
  };
}

function nestedTabs(): TabView[] {
  return [
    tab('root-left', undefined, 'id-root-left'),
    tab('child-left', undefined, 'id-child-left', 'id-root-left'),
    tab('shell-left', undefined, 'id-shell-left'),
    tab('root-right', 'right', 'id-root-right'),
    tab('child-right', 'right', 'id-child-right', 'id-root-right'),
    tab('shell-right', 'right', 'id-shell-right'),
  ];
}

function renderArea(tabs: TabView[], activeTab: number, secondaryTab: number | undefined) {
  const send = vi.fn();
  const closeTab = vi.fn();
  const renameTab = vi.fn();
  const client = { send, renameTab } as unknown as JanusClient;
  const rendered = render(<CenterActionArea
    entries={tabs.map((item, index) => ({ tab: item, index }))}
    tabs={tabs} activeTab={activeTab} secondaryTab={secondaryTab} client={client}
    closeTab={closeTab}
    splitPct={DEFAULT_SPLIT_PCT} setSplitPct={vi.fn()}
    onFocusCommandBar={vi.fn()} onFocusEditor={vi.fn()} windowFocused
    renderBody={(entry: { tab: TabView }, focused: boolean) => (
      <button type="button">{`${entry.tab.label}-${focused ? 'focused' : 'visible'}`}</button>
    )}
    persistentLayers={null}
  />);
  return { ...rendered, send, closeTab, renameTab };
}

function setup(secondaryTab: number | undefined = 2) {
  const tabs = [tab('left-one'), tab('left-two'), tab('right-one', 'right')];
  const send = vi.fn();
  const client = { send, renameTab: vi.fn() } as unknown as JanusClient;
  const properties = {
    entries: tabs.map((item, index) => ({ tab: item, index })),
    tabs, activeTab: 1, secondaryTab, client, closeTab: vi.fn(),
    splitPct: DEFAULT_SPLIT_PCT, setSplitPct: vi.fn(),
    onFocusCommandBar: vi.fn(), onFocusEditor: vi.fn(), windowFocused: true,
    renderBody: (entry: { tab: TabView }, focused: boolean) => (
      <button type="button">{`${entry.tab.label}-${focused ? 'focused' : 'visible'}`}</button>
    ),
    persistentLayers: null,
  };
  return { ...render(<CenterActionArea {...properties} />), properties, send };
}

function mockTabRects(container: HTMLElement): void {
  for (const [index, element] of [...container.querySelectorAll<HTMLElement>('.tab')].entries()) {
    vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
      x: index * 100, y: 0, left: index * 100, top: 0,
      right: index * 100 + 80, bottom: 30, width: 80, height: 30,
      toJSON: vi.fn(),
    });
  }
}

describe('CenterActionArea', () => {
  it('renders a filtered strip and selected body for each pane', () => {
    setup();
    expect([...document.querySelectorAll('.tab')].map((element) => element.textContent)).toEqual([
      expect.stringContaining('left-one'),
      expect.stringContaining('left-two'),
      expect.stringContaining('right-one'),
    ]);
    expect(screen.getByText('left-two-focused')).toBeInTheDocument();
    expect(screen.getByText('right-one-visible')).toBeInTheDocument();
  });

  it('maps a pane-local strip click to the full server index', () => {
    const { send } = setup();
    fireEvent.mouseDown(screen.getByText('left-one'));
    expect(send).toHaveBeenCalledWith({ method: 'setActiveTab', params: { index: 0 } });
  });

  it('focuses the other pane during capture before its descendant action', () => {
    const { send } = setup();
    fireEvent.pointerDown(screen.getByText('right-one-visible'));
    expect(send).toHaveBeenCalledWith({ method: 'setActiveTab', params: { index: 2 } });
  });

  it('maps a cross-pane strip drop to the dragged tab server index', () => {
    const tabs = [tab('excluded'), tab('left'), tab('right', 'right')];
    const send = vi.fn();
    const client = { send, renameTab: vi.fn() } as unknown as JanusClient;
    const entries = tabs.slice(1).map((item, offset) => ({ tab: item, index: offset + 1 }));
    const { container } = render(<CenterActionArea
      entries={entries} tabs={tabs} activeTab={1} secondaryTab={2} client={client}
      splitPct={DEFAULT_SPLIT_PCT} setSplitPct={vi.fn()}
      closeTab={vi.fn()}
      onFocusCommandBar={vi.fn()} onFocusEditor={vi.fn()} windowFocused
      renderBody={() => null} persistentLayers={null}
    />);
    mockTabRects(container);
    fireEvent.mouseDown(screen.getByText('left'), { clientX: 40 });
    fireEvent.mouseMove(document, { clientX: 140 });
    fireEvent.mouseUp(screen.getByText('right'));
    expect(send).toHaveBeenCalledWith({
      method: 'moveTabToOtherPane', params: { index: 1 },
    });
  });

  it('collapses to one strip when the secondary selection disappears', () => {
    const { rerender, properties } = setup();
    rerender(<CenterActionArea {...properties} secondaryTab={undefined} />);
    expect(document.querySelector('.center-strip-right')).toBeNull();
    expect(document.querySelector('.center-split-resize')).toBeNull();
  });

  it('renders the controlled split percent', () => {
    const { container, rerender, properties } = setup();
    const area = container.querySelector<HTMLElement>('.center-action-area')!;
    expect(area.style.getPropertyValue('--center-left-pct')).toBe(`${DEFAULT_SPLIT_PCT}%`);

    rerender(<CenterActionArea {...properties} splitPct={62} />);

    expect(area.style.getPropertyValue('--center-left-pct')).toBe('62%');
  });

  it('clamps divider dragging to the 15–85 percent band before reporting it', () => {
    const { container, properties } = setup();
    const eventTarget = globalThis as unknown as Window;
    const divider = container.querySelector<HTMLElement>('.center-split-resize')!;
    fireEvent.mouseDown(divider, { clientX: 500 });
    fireEvent.mouseMove(eventTarget, { clientX: 0 });
    expect(properties.setSplitPct).toHaveBeenCalledWith(15);
    fireEvent.mouseMove(eventTarget, { clientX: globalThis.innerWidth });
    expect(properties.setSplitPct).toHaveBeenCalledWith(85);
    fireEvent.mouseUp(eventTarget);
  });

  it('shows only root slots in both panes, labelled by the displayed descendants, while the exact selected descendant bodies render', () => {
    renderArea(nestedTabs(), 1, 4);
    expect([...document.querySelectorAll('.tab')].map((element) => element.textContent)).toEqual([
      expect.stringContaining('child-left'),
      expect.stringContaining('shell-left'),
      expect.stringContaining('child-right'),
      expect.stringContaining('shell-right'),
    ]);
    expect(document.querySelector('.center-strip-left')?.textContent).not.toContain('root-left');
    expect(document.querySelector('.center-strip-right')?.textContent).not.toContain('root-right');
    expect(screen.getByText('child-left-focused')).toBeInTheDocument();
    expect(screen.getByText('child-right-visible')).toBeInTheDocument();
    expect([...document.querySelectorAll('.tab.active')].map((element) => element.textContent)).toEqual([
      expect.stringContaining('child-left'),
      expect.stringContaining('child-right'),
    ]);
  });

  it('keeps the displayed child on a single press of its relabelled slot and opens the root on a label double-click', () => {
    const { container, send, closeTab } = renderArea(nestedTabs(), 1, 4);
    fireEvent.mouseDown(screen.getByText('child-left'));
    expect(send).toHaveBeenLastCalledWith({ method: 'setActiveTab', params: { index: 1 } });
    fireEvent.mouseDown(screen.getByText('shell-left'));
    expect(send).toHaveBeenLastCalledWith({ method: 'setActiveTab', params: { index: 2 } });

    fireEvent.doubleClick(screen.getByText('child-left'));
    expect(send).toHaveBeenLastCalledWith({ method: 'setActiveTab', params: { index: 0 } });
    expect(container.querySelector('.tab-rename-input')).toBeNull();

    const rootTab = screen.getByText('child-left').closest('.tab') as HTMLElement;
    fireEvent.click(rootTab.querySelector('.tab-close') as Element);
    expect(closeTab).toHaveBeenCalledWith(1);
    const rightRootTab = screen.getByText('child-right').closest('.tab') as HTMLElement;
    fireEvent.click(rightRootTab.querySelector('.tab-close') as Element);
    expect(closeTab).toHaveBeenCalledWith(4);
  });

  it('restores the remembered child from an inactive hierarchy slot and closes that child from its slot', () => {
    const tabs = nestedTabs();
    tabs[0] = { ...tabs[0], displayedDescendantIdentity: 'id-child-left' };
    const { container, send, closeTab } = renderArea(tabs, 2, undefined);
    expect(container.querySelector('.center-strip-left')?.textContent).toContain('child-left');
    expect(container.querySelector('.center-strip-left')?.textContent).not.toContain('root-left');

    fireEvent.mouseDown(screen.getByText('child-left'));
    expect(send).toHaveBeenCalledWith({ method: 'setActiveTab', params: { index: 1 } });

    const slot = screen.getByText('child-left').closest('.tab') as HTMLElement;
    fireEvent.click(slot.querySelector('.tab-close') as Element);
    expect(closeTab).toHaveBeenCalledWith(1);
  });

  it('selects a remembered child without starting a rename on a double-click of its inactive slot', () => {
    const tabs = nestedTabs();
    tabs[0] = { ...tabs[0], displayedDescendantIdentity: 'id-child-left' };
    const { container, send, renameTab } = renderArea(tabs, 2, undefined);
    const label = screen.getByText('child-left');
    fireEvent.mouseDown(label, { detail: 1 });
    fireEvent.doubleClick(label);
    expect(send).toHaveBeenLastCalledWith({ method: 'setActiveTab', params: { index: 1 } });
    expect(container.querySelector('.tab-rename-input')).toBeNull();
    expect(renameTab).not.toHaveBeenCalled();
  });

  it('falls back to the root when an inactive slot remembers a missing descendant', () => {
    const tabs = nestedTabs();
    tabs[0] = { ...tabs[0], displayedDescendantIdentity: 'id-missing' };
    const { container, send } = renderArea(tabs, 2, undefined);
    expect(container.querySelector('.center-strip-left')?.textContent).toContain('root-left');
    expect(container.querySelector('.center-strip-left')?.textContent).not.toContain('child-left');

    fireEvent.mouseDown(screen.getByText('root-left'));
    expect(send).toHaveBeenCalledWith({ method: 'setActiveTab', params: { index: 0 } });
  });

  it('draws the displayed child dot and group colors on its relabelled root slot, and the root colors again once the root is displayed', () => {
    const tabs = nestedTabs();
    tabs[0] = { ...tabs[0], dotColor: 'rgb(200, 0, 0)', groupColor: 'rgb(150, 0, 0)' };
    tabs[1] = { ...tabs[1], dotColor: 'rgb(0, 170, 170)', groupColor: 'rgb(0, 120, 120)' };
    tabs[2] = { ...tabs[2], dotColor: 'rgb(0, 0, 200)', groupColor: 'rgb(0, 0, 150)' };
    const slotOf = (label: string) => screen.getByText(label).closest('.tab') as HTMLElement;
    const dotOf = (label: string) => slotOf(label).querySelector('.dot') as HTMLElement;

    const { unmount } = renderArea(tabs, 1, undefined);
    expect(dotOf('child-left').style.color).toBe('rgb(0, 170, 170)');
    expect(slotOf('child-left').style.borderTopColor).toBe('rgb(0, 120, 120)');
    expect(dotOf('shell-left').style.color).toBe('rgb(0, 0, 200)');
    expect(slotOf('shell-left').style.borderTopColor).toBe('rgb(0, 0, 150)');
    unmount();

    renderArea(tabs, 0, undefined);
    expect(dotOf('root-left').style.color).toBe('rgb(200, 0, 0)');
    expect(slotOf('root-left').style.borderTopColor).toBe('rgb(150, 0, 0)');
  });

  it('closes the root itself from its slot while the root is displayed', () => {
    const { closeTab } = renderArea(nestedTabs(), 0, 4);
    const rootTab = screen.getByText('root-left').closest('.tab') as HTMLElement;
    fireEvent.click(rootTab.querySelector('.tab-close') as Element);
    expect(closeTab).toHaveBeenCalledWith(0);
  });

  it('closes an inactive slot root from its close control beside the displayed child slot', () => {
    const { closeTab } = renderArea(nestedTabs(), 1, 4);
    const shellTab = screen.getByText('shell-left').closest('.tab') as HTMLElement;
    fireEvent.click(shellTab.querySelector('.tab-close') as Element);
    expect(closeTab).toHaveBeenCalledWith(2);
  });

  it('closes the displayed grandchild from its relabelled root slot', () => {
    const tabs = [
      tab('root', undefined, 'id-root'),
      tab('child', undefined, 'id-child', 'id-root'),
      tab('grandchild', undefined, 'id-grandchild', 'id-child'),
      tab('shell', undefined, 'id-shell'),
    ];
    const { closeTab } = renderArea(tabs, 2, undefined);
    expect(screen.queryByText('root')).not.toBeInTheDocument();
    expect(screen.getByText('grandchild-focused')).toBeInTheDocument();
    const grandchildTab = screen.getByText('grandchild').closest('.tab') as HTMLElement;
    fireEvent.click(grandchildTab.querySelector('.tab-close') as Element);
    expect(closeTab).toHaveBeenCalledWith(2);
  });

  it('renames the root itself when the root is displayed', () => {
    const { container, renameTab } = renderArea(nestedTabs(), 0, 4);
    expect(screen.getByText('root-left')).toBeInTheDocument();
    fireEvent.doubleClick(screen.getByText('root-left'));
    const input = container.querySelector('.tab-rename-input') as HTMLInputElement;
    expect(input).toBeTruthy();
    fireEvent.change(input, { target: { value: 'renamed-root' } });
    fireEvent.blur(input);
    expect(renameTab).toHaveBeenCalledWith(0, 'renamed-root');
  });

  it('maps root slot reorder endpoints and a cross-pane drop through the root entries to full indices', () => {
    const { container, send } = renderArea(nestedTabs(), 1, 4);
    mockTabRects(container);
    fireEvent.mouseDown(screen.getByText('child-left'), { clientX: 40 });
    fireEvent.mouseMove(document, { clientX: 140 });
    fireEvent.mouseUp(screen.getByText('shell-left'));
    expect(send).toHaveBeenCalledWith({
      method: 'reorderTabTo', params: { from: 0, to: 2 },
    });

    fireEvent.mouseDown(screen.getByText('child-left'), { clientX: 40 });
    fireEvent.mouseMove(document, { clientX: 140 });
    fireEvent.mouseUp(screen.getByText('child-right'));
    expect(send).toHaveBeenCalledWith({
      method: 'moveTabToOtherPane', params: { index: 0 },
    });
  });

  it('highlights no slot when the displayed entry root is absent from its pane, while its body still renders', () => {
    const tabs = [
      tab('left-root', undefined, 'id-left-root'),
      tab('right-root', 'right', 'id-right-root'),
      tab('left-child', undefined, 'id-left-child', 'id-right-root'),
    ];
    const { container, closeTab } = renderArea(tabs, 2, 1);
    expect(screen.getByText('left-child-focused')).toBeInTheDocument();
    expect(container.querySelector(':scope .center-strip-left .tab.active')).toBeNull();
    expect(container.querySelector('.center-strip-left')?.textContent).toContain('left-root');
    expect(container.querySelector('.center-strip-left')?.textContent).not.toContain('left-child');
    expect(container.querySelector(':scope .center-strip-right .tab.active')?.textContent).toContain('right-root');
    const leftRootTab = screen.getByText('left-root').closest('.tab') as HTMLElement;
    fireEvent.click(leftRootTab.querySelector('.tab-close') as Element);
    expect(closeTab).toHaveBeenCalledWith(0);
  });

  it('sends no pane activation for a press inside the nested strip, while an ordinary pane press still activates its pane', () => {
    const tabs = [tab('left-one'), tab('right-one', 'right')];
    const send = vi.fn();
    const client = { send, renameTab: vi.fn() } as unknown as JanusClient;
    render(<CenterActionArea
      entries={tabs.map((item, index) => ({ tab: item, index }))}
      tabs={tabs} activeTab={0} secondaryTab={1} client={client}
      splitPct={DEFAULT_SPLIT_PCT} setSplitPct={vi.fn()}
      closeTab={vi.fn()}
      onFocusCommandBar={vi.fn()} onFocusEditor={vi.fn()} windowFocused
      renderBody={(entry: { tab: TabView }) => (entry.tab.label === 'right-one' ? (
        <>
          <div data-nested-strip><button type="button">nested destination</button></div>
          <button type="button">right-one-visible</button>
        </>
      ) : (
        <button type="button">left-one-focused</button>
      ))}
      persistentLayers={null}
    />);

    fireEvent.pointerDown(screen.getByRole('button', { name: 'nested destination' }));
    expect(send).not.toHaveBeenCalledWith({ method: 'setActiveTab', params: { index: 1 } });

    fireEvent.pointerDown(screen.getByRole('button', { name: 'right-one-visible' }));
    expect(send).toHaveBeenCalledWith({ method: 'setActiveTab', params: { index: 1 } });
  });
});
