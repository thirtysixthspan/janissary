import React, { useState } from 'react';
import { act, render, fireEvent, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll } from 'vitest';
import type { TabView } from '@shared/protocol';
import type { JanusClient } from './shared/ws/ws';
import { Sidebar } from './Sidebar';
import { DEFAULT_SIDEBAR_WIDTH_PX } from './layout-defaults';
import { AppSettingsProvider } from './AppSettings';
import { createPluginHost } from './plugins/host';
import { pluginTabHostWrapper } from './plugins/PluginTabHost.fixture';

// A drag needs the width prop to actually move the rendered flex value, so the drag-clamp tests
// wrap Sidebar in a small controlled harness — mirroring how `App` owns the width in production.
function ControlledSidebar(props: Omit<React.ComponentProps<typeof Sidebar>, 'width' | 'onWidthChange'>) {
  const [width, setWidth] = useState(DEFAULT_SIDEBAR_WIDTH_PX);
  return <Sidebar {...props} width={width} onWidthChange={setWidth} />;
}

// jsdom doesn't include ResizeObserver — the docked notifications view's Transcript observes its content.
vi.stubGlobal('ResizeObserver', class {
  observe() {}
  unobserve() {}
  disconnect() {}
});

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

function makeTab(overrides: Partial<TabView> = {}): TabView {
  return {
    label: 'files', number: 1, dotColor: '#5b9cff', group: 1, groupColor: '#5b9cff',
    busy: false, hasUnread: false, cwd: '/tmp', connections: [], schedule: [],
    bufferLines: [], cmdHistory: [], commandQueue: [],
    ...overrides,
  } as TabView;
}

describe('Sidebar', () => {
  it('renders nothing when no tab is docked to this side', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { container } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[makeTab()]} client={client} />);
    expect(container.querySelector('.sidebar')).toBeNull();
  });

  it('renders the docked tree for the matching side', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [makeTab({ view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } })];
    const { container, getByText } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    expect(container.querySelector('.sidebar-left')).not.toBeNull();
    expect(getByText('/tmp/project')).toBeTruthy();
  });

  it('labels the sidebar body with the files tab when it is current', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [makeTab({ label: 'files', view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } })];
    const { container } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    expect(container.querySelector<HTMLElement>('.sidebar-body')?.dataset.tabLabel).toBe('files');
  });

  it('leaves the sidebar body unlabelled when a docked plugin is current', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [makeTab({
      label: 'video', view: 'plugin', dock: 'left', title: 'video',
      plugin: { id: 'fixture', schemaVersion: 1, payload: {} },
    })];
    const { container } = render(
      <Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />,
      { wrapper: pluginTabHostWrapper(createPluginHost(new Map())) },
    );
    expect(container.querySelector('.sidebar-body')?.hasAttribute('data-tab-label')).toBe(false);
  });

  it('ignores a tab docked to the other side', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [makeTab({ view: 'files', dock: 'right', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } })];
    const { container } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    expect(container.querySelector('.sidebar')).toBeNull();
  });

  it('drag clamps width to the minimum (180px) when dragged far past it', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [makeTab({ view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } })];
    const { container } = render(<ControlledSidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    const sidebar = container.querySelector('.sidebar-left') as HTMLElement;
    const button = container.querySelector('.resize-button')!;
    fireEvent.mouseDown(button, { clientX: 280 });
    fireEvent.mouseMove(document, { clientX: -1000 });
    expect(sidebar.style.flex).toBe('0 0 180px');
  });

  it('stops resizing on mouseup', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [makeTab({ view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } })];
    const { container } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    const sidebar = container.querySelector('.sidebar-left') as HTMLElement;
    const button = container.querySelector('.resize-button')!;
    fireEvent.mouseDown(button, { clientX: 280 });
    fireEvent.mouseUp(document);
    // mouseup removes listeners — subsequent moves are no-ops
    fireEvent.mouseMove(document, { clientX: 200 });
    fireEvent.mouseMove(document, { clientX: 100 });
    expect(sidebar.style.flex).toBe('0 0 300px');
  });

  it('sends closeTab when the close button is clicked', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const tabs = [makeTab({ view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } })];
    const { container } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    const btn = container.querySelector('.tab-close')!;
    fireEvent.click(btn);
    expect(send).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'files' } });
  });

  it('renders a docked notifications feed with its transcript body and a close button', () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const tabs = [makeTab({
      label: 'notifications', title: 'notifications', view: 'notifications', dock: 'right',
      bufferLines: [{ type: 'output', text: 'a notification' }],
    })];
    const { container, getByText } = render(<Sidebar dirtyPluginTabs={new Set()} side="right" tabs={tabs} client={client} />);
    expect(getByText('a notification')).toBeTruthy();
    fireEvent.click(container.querySelector('.tab-close')!);
    expect(send).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'notifications' } });
  });

  it('renders one tab-strip entry per docked tab when both are docked to the same side', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [
      makeTab({ label: 'files', view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } }),
      makeTab({ label: 'notifications', title: 'notifications', view: 'notifications', dock: 'left' }),
    ];
    const { container } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    expect(container.querySelectorAll(':scope .tabstrip .tab')).toHaveLength(2);
  });

  it('clicking the inactive switcher tab changes which content renders', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [
      makeTab({ label: 'files', view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } }),
      makeTab({
        label: 'notifications', title: 'notifications', view: 'notifications', dock: 'left',
        bufferLines: [{ type: 'output', text: 'a notification' }],
      }),
    ];
    const { getByText } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    expect(getByText('/tmp/project')).toBeTruthy();
    fireEvent.mouseDown(getByText('notifications'));
    expect(getByText('a notification')).toBeTruthy();
  });

  it('keeps the selected view visible after a sidebar reorder', () => {
    const send = vi.fn();
    const client = { send, renameTab: vi.fn() } as unknown as JanusClient;
    const files = makeTab({
      label: 'files', view: 'files', dock: 'left',
      files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] },
    });
    const notifications = makeTab({
      label: 'notifications', title: 'notifications', view: 'notifications', dock: 'left',
      bufferLines: [{ type: 'output', text: 'a notification' }],
    });
    const { container, getByText, rerender } = render(
      <Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[files, notifications]} client={client} />,
    );
    const tabElements = [...container.querySelectorAll<HTMLElement>('.tab')];
    for (const [index, tab] of tabElements.entries()) {
      vi.spyOn(tab, 'getBoundingClientRect').mockReturnValue({
        x: index * 100, y: 0, left: index * 100, top: 0,
        right: index * 100 + 80, bottom: 30, width: 80, height: 30, toJSON: vi.fn(),
      });
    }
    fireEvent.mouseDown(getByText('notifications'), { clientX: 140 });
    fireEvent.mouseMove(document, { clientX: 40 });
    fireEvent.mouseUp(document);
    expect(send).toHaveBeenCalledWith({ method: 'reorderTabTo', params: { from: 1, to: 0 } });
    rerender(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[notifications, files]} client={client} />);
    expect(getByText('a notification')).toBeTruthy();
  });

  it('reports the selected docked body and selects notifications on a reveal event', () => {
    let reveal: ((dock: 'left' | 'right') => void) | undefined;
    const client = {
      send: vi.fn(), renameTab: vi.fn(),
      onNotificationsReveal: (listener: (dock: 'left' | 'right') => void) => {
        reveal = listener;
        return () => { reveal = undefined; };
      },
    } as unknown as JanusClient;
    const visibility = vi.fn();
    const files = makeTab({
      label: 'files', view: 'files', dock: 'left',
      files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] },
    });
    const notifications = makeTab({ label: 'notifications', view: 'notifications', dock: 'left' });
    const { getByText } = render(
      <Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[files, notifications]} client={client}
        onNotificationsVisibilityChange={visibility} />,
    );
    expect(visibility).toHaveBeenLastCalledWith(false);

    fireEvent.mouseDown(getByText('notifications'));
    expect(visibility).toHaveBeenLastCalledWith(true);
    fireEvent.mouseDown(getByText('files'));
    expect(visibility).toHaveBeenLastCalledWith(false);

    act(() => reveal?.('left'));
    expect(visibility).toHaveBeenLastCalledWith(true);
  });

  it("each entry's close button closes that entry's own tab", () => {
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;
    const tabs = [
      makeTab({ label: 'files', view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } }),
      makeTab({ label: 'notifications', title: 'notifications', view: 'notifications', dock: 'left' }),
    ];
    const { container } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    const closes = container.querySelectorAll('.tab-close');
    fireEvent.click(closes[1]);
    expect(send).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'notifications' } });
    fireEvent.click(closes[0]);
    expect(send).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'files' } });
  });

  it('double-clicking the active sidebar tab opens a rename input and commits via renameTab', () => {
    const client = { send: vi.fn(), renameTab: vi.fn() } as unknown as JanusClient;
    const tabs = [
      makeTab({ label: 'files', view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } }),
      makeTab({ label: 'notifications', title: 'notifications', view: 'notifications', dock: 'left' }),
    ];
    const { getByText, container } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    fireEvent.doubleClick(getByText('files'));
    const input = container.querySelector('.tab-rename-input') as HTMLInputElement;
    expect(input).toBeTruthy();
    fireEvent.change(input, { target: { value: 'notes' } });
    fireEvent.blur(input);
    expect(client.renameTab).toHaveBeenCalledWith(0, 'notes');
  });

  it('sidebar tab labels no longer stretch to fill the strip (legacy flex label wrapper is gone)', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [
      makeTab({ label: 'files', view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } }),
      makeTab({ label: 'notifications', title: 'notifications', view: 'notifications', dock: 'left' }),
    ];
    const { container } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    expect(container.querySelector('.sidebar-tab-label')).toBeNull();
  });

  it('docking a second tab auto-switches the visible content to it', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const filesTab = makeTab({ label: 'files', view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } });
    const { rerender, getByText, queryByText } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[filesTab]} client={client} />);
    expect(getByText('/tmp/project')).toBeTruthy();

    const notificationsTab = makeTab({
      label: 'notifications', title: 'notifications', view: 'notifications', dock: 'left',
      bufferLines: [{ type: 'output', text: 'a notification' }],
    });
    rerender(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[filesTab, notificationsTab]} client={client} />);
    expect(getByText('a notification')).toBeTruthy();
    expect(queryByText('/tmp/project')).toBeNull();
  });

  it('focusView overrides which docked tab is visible, even though it docked first', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [
      makeTab({ label: 'notifications', title: 'notifications', view: 'notifications', dock: 'right', bufferLines: [{ type: 'output', text: 'a notification' }] }),
      makeTab({ label: 'files', view: 'files', dock: 'right', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } }),
    ];
    const { getByText } = render(<Sidebar dirtyPluginTabs={new Set()} side="right" tabs={tabs} client={client} focusView="notifications" />);
    expect(getByText('a notification')).toBeTruthy();
  });

  it('drag clamps width to 50% of the viewport when dragged far past it', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [makeTab({ view: 'files', dock: 'right', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } })];
    const { container } = render(<ControlledSidebar dirtyPluginTabs={new Set()} side="right" tabs={tabs} client={client} />);
    const sidebar = container.querySelector('.sidebar-right') as HTMLElement;
    const button = container.querySelector('.resize-button')!;
    fireEvent.mouseDown(button, { clientX: 280 });
    fireEvent.mouseMove(document, { clientX: -100_000 }); // dragging left widens the right sidebar
    const maxWidth = globalThis.innerWidth * 0.5;
    expect(sidebar.style.flex).toBe(`0 0 ${maxWidth}px`);
  });

  it('border divider drag also resizes the sidebar', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [makeTab({ view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } })];
    const { container } = render(<ControlledSidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    const sidebar = container.querySelector('.sidebar-left') as HTMLElement;
    const divider = container.querySelector('.sidebar-resize')!;
    fireEvent.mouseDown(divider, { clientX: 280 });
    fireEvent.mouseMove(document, { clientX: -1000 });
    expect(sidebar.style.flex).toBe('0 0 180px');
  });

  it('uses the limit published by the app settings provider for its docked strip label', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [makeTab({
      label: 'files', view: 'files', dock: 'left', title: 'abcdefghijk',
      files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] },
    })];
    render(
      <AppSettingsProvider settings={{ tabNameMaxLength: 16, activeTabNameMaxLength: 5, clipboardHistoryMaxEntries: 15 }}>
        <Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />
      </AppSettingsProvider>,
    );
    expect(screen.getByText('abcd…')).toBeTruthy();
  });

  it("the right sidebar's resize button floats to the start of the strip, ahead of the tabs", () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [makeTab({ view: 'files', dock: 'right', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } })];
    const { container } = render(<Sidebar dirtyPluginTabs={new Set()} side="right" tabs={tabs} client={client} />);
    const button = container.querySelector('.resize-button')!;
    expect(button.classList.contains('resize-align-start')).toBe(true);
    const strip = container.querySelector('.tabstrip')!;
    expect(strip.firstElementChild).toBe(button);
  });

  it("the left sidebar's resize button floats to the end of the strip, after the tabs", () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [makeTab({ view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } })];
    const { container } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    const button = container.querySelector('.resize-button')!;
    expect(button.classList.contains('resize-align-end')).toBe(true);
    const strip = container.querySelector('.tabstrip')!;
    expect(strip.lastElementChild).toBe(button);
  });
});
