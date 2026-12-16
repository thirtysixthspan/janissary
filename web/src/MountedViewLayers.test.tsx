import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render as renderBare, waitFor } from '@testing-library/react';
import React from 'react';
import type { TabView } from '@shared/protocol';
import type { HarnessTabHandle } from './shared/tab/handles';
import type { DirtyTabHandle } from './shared/tab/handles';
import { MountedViewLayers } from './MountedViewLayers';
import { createPluginHost, PluginHostProvider } from './plugins/host';
import { PickerOverlays } from './pickers/PickerOverlays';
import { buildOverlayOpenState, type OverlayOpenSources } from './pickers/overlay-registry';
import { buildPickerOverlayView } from './pickers/picker/overlay-view';
import { pickerStateFixture } from './pickers/picker/state-test-fixture';

let harnessMountCounts: Record<string, number> = {};
vi.mock('./harness/HarnessTab', () => {
  const { forwardRef, useEffect, useImperativeHandle, useState, createElement } = React;
  return {
    HarnessTab: forwardRef(({ harness, hasParent }: { harness?: { ptyId: string }; hasParent?: boolean }, ref) => {
      const ptyId = harness?.ptyId ?? 'unknown';
      const [marker] = useState(() => `${ptyId}-scrollback`);
      useImperativeHandle(ref, () => ({ focus: () => {} }), []);
      useEffect(() => { harnessMountCounts[ptyId] = (harnessMountCounts[ptyId] ?? 0) + 1; }, [ptyId]);
      return createElement('div', { 'data-testid': 'harness', 'data-pty-id': ptyId, 'data-marker': marker, 'data-has-parent': String(hasParent ?? false) });
    }),
  };
});

// EditorTab fetches file content asynchronously on mount; mocking it avoids act(...) warnings
// from state updates landing after these layout-focused tests have already asserted. The mount
// effect also increments a shared counter so tests can assert the component was (or wasn't)
// torn down and recreated across a re-render.
let editorMountCount = 0;
vi.mock('./editor/EditorTab', () => {
  const { forwardRef, useImperativeHandle, useEffect, createElement } = React;
  return {
    EditorTab: forwardRef(({ visible, overlayOpen }: { visible?: boolean; overlayOpen?: boolean }, ref) => {
      useImperativeHandle(ref, () => ({ isDirty: () => false, save: async () => {}, focus: () => {} }), []);
      useEffect(() => { editorMountCount += 1; }, []);
      return createElement('div', { 'data-testid': 'editor', 'data-visible': String(visible), 'data-overlay-open': String(overlayOpen) });
    }),
  };
});

// The generic plugin layer owns persistence. This fake lazy registration lets the layout tests pin
// both deferred loading and stable mounting without importing the production video chunk.
let pluginLoadCount = 0;
let pluginMountCount = 0;
let pluginLiveSubscriptions = 0;
const pluginWakeSubscribers = new Set<() => void>();
vi.mock('./plugins/registry', () => {
  const { lazy, useEffect, useState, createElement } = React;
  const Component = lazy(async () => {
    pluginLoadCount += 1;
    const FixturePlugin = (
      { onMounted, capabilities }: { onMounted(): void; capabilities: { close(): void; active: boolean; splitAction: React.ReactNode } },
    ) => {
      const [wakeCount, setWakeCount] = useState(0);
      useEffect(() => {
        pluginMountCount += 1;
        const receive = () => setWakeCount((count) => count + 1);
        pluginWakeSubscribers.add(receive);
        pluginLiveSubscriptions += 1;
        return () => { pluginWakeSubscribers.delete(receive); pluginLiveSubscriptions -= 1; };
      }, []);
      useEffect(onMounted, [onMounted]);
      return createElement('button', {
        type: 'button', 'data-testid': 'plugin', 'data-active': String(capabilities.active),
        'data-split': String(capabilities.splitAction !== null), 'data-wakes': String(wakeCount),
        onClick: () => capabilities.close(),
      });
    };
    return {
      default: FixturePlugin,
    };
  });
  return {
    clientPluginRegistry: new Map([
      ['video', { schemaVersion: 1, Component }],
      ['shell', { schemaVersion: 2, Component }],
    ]),
  };
});

// The host is built over the mocked registry above, and shadowing Testing Library's `render` is what
// puts it above every layer these cases mount without touching a single call site.
const pluginHost = createPluginHost();

function render(ui: React.ReactElement) {
  return renderBare(ui, {
    wrapper: ({ children }) => <PluginHostProvider host={pluginHost}>{children}</PluginHostProvider>,
  });
}

function makeEditorTab(label: string, url: string): TabView {
  return {
    label, view: 'editor' as const, dotColor: '#0f0', groupColor: '#ccc',
    editor: { url, name: 'test.ts' },
    connections: [], schedule: [], bufferLines: [], cmdHistory: [],
  } as unknown as TabView;
}

function makeHarnessTab(label: string, ptyId: string): TabView {
  return {
    label, view: 'harness' as const, dotColor: '#f00', groupColor: '#ccc',
    harness: { ptyId, name: 'shell' },
    connections: [], schedule: [], bufferLines: [], cmdHistory: [],
    activePty: undefined,
  } as unknown as TabView;
}

function makePluginTab(label: string, url: string, id = 'video', hostsCommandBar = id === 'shell'): TabView {
  return {
    label, view: 'plugin' as const, dotColor: '#ff0', groupColor: '#ccc',
    plugin: {
      id, schemaVersion: id === 'shell' ? 2 : 1,
      payload: { name: 'clip.mp4', path: '/a/clip.mp4', size: '1 MB', url, player: 'QuickTime Player' },
      ...(hostsCommandBar && { hostsCommandBar: true }),
    },
    connections: [], schedule: [], bufferLines: [], cmdHistory: [],
  } as unknown as TabView;
}

// The production overlay stack with only the named overlays open.
function overlayStack(open: Partial<OverlayOpenSources>) {
  const overlays = buildOverlayOpenState({
    themePickerOpen: false, appThemePickerOpen: false, quickOpenOpen: false, navOpen: false,
    pickerOpen: false, queueOpen: false, taskPickerOpen: false, profilePickerOpen: false, ...open,
  });
  return React.createElement(PickerOverlays, { ...buildPickerOverlayView(pickerStateFixture()), overlays });
}

function makeHarnessHandles() {
  const ref = React.createRef<Map<string, HarnessTabHandle>>();
  (ref as { current: Map<string, HarnessTabHandle> | null }).current = new Map();
  return ref as React.RefObject<Map<string, HarnessTabHandle>>;
}

function makeEditorHandles() {
  const ref = React.createRef<Map<string, DirtyTabHandle>>();
  (ref as { current: Map<string, DirtyTabHandle> | null }).current = new Map();
  return ref as React.RefObject<Map<string, DirtyTabHandle>>;
}

describe('MountedViewLayers', () => {
  it('renders editor tabs', () => {
    const tabs = [makeEditorTab('etab', '/test.ts')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    expect(container.querySelector('.tab-body')).toBeTruthy();
  });

  it('hides editor tab when not current', () => {
    const tabs = [makeEditorTab('etab', '/test.ts')];
    const other = makeEditorTab('other', '/other.ts');
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: other, client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    const el = container.querySelector('.tab-body') as HTMLElement;
    expect(el.style.display).toBe('none');
  });

  it('renders editor tab as flex when current', () => {
    const tabs = [makeEditorTab('etab', '/test.ts')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    const el = container.querySelector('.tab-body') as HTMLElement;
    expect(el.style.display).toBe('flex');
  });

  // The editor tab restores its scroll offset when its body comes back on screen, so what it is
  // told has to match the `display` its wrapper gets — not which tab happens to be focused, which
  // in a split leaves one visible body unfocused.
  it('tells the editor tab its body is on screen even when another pane holds the focus', () => {
    const tabs = [makeEditorTab('etab', '/test.ts'), makeEditorTab('other', '/other.ts')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[1], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles, visibleLabels: ['etab', 'other'],
      }),
    );
    const unfocused = container.querySelector('.tab-body') as HTMLElement;
    expect(unfocused.style.display).toBe('flex');
    expect(unfocused.querySelector<HTMLElement>('[data-testid="editor"]')?.dataset.visible).toBe('true');
  });

  it('tells the editor tab its body is hidden when it is left out of the visible set', () => {
    const tabs = [makeEditorTab('etab', '/test.ts'), makeEditorTab('other', '/other.ts')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[1], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles, visibleLabels: ['other'],
      }),
    );
    const hidden = container.querySelector('.tab-body') as HTMLElement;
    expect(hidden.style.display).toBe('none');
    expect(hidden).toHaveAttribute('inert');
    expect(hidden.querySelector<HTMLElement>('[data-testid="editor"]')?.dataset.visible).toBe('false');
  });

  it('does not remount the editor tab when only its url/name/path change (rename)', () => {
    editorMountCount = 0;
    const tab = makeEditorTab('etab', '/open/1');
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { rerender } = render(
      React.createElement(MountedViewLayers, {
        tabs: [tab], current: tab, client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    expect(editorMountCount).toBe(1);

    const renamed: TabView = {
      ...tab,
      editor: { ...tab.editor!, url: '/open/2', name: 'renamed.ts' },
    };
    rerender(
      React.createElement(MountedViewLayers, {
        tabs: [renamed], current: renamed, client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    expect(editorMountCount).toBe(1);
  });

  it('filters out tabs without editor payload', () => {
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs: [{ label: 'a', view: 'editor', dotColor: '#0f0', groupColor: '#ccc' }] as TabView[],
        current: { label: 'a' } as TabView,
        client: { send: vi.fn() } as never,
        closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    expect(container.querySelector('.tab-body')).toBeNull();
  });

  it('renders harness tabs', () => {
    const tabs = [makeHarnessTab('htab', 'pty1')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    expect(container.querySelector('.tab-body')).toBeTruthy();
  });

  it('hides harness tab when not current', () => {
    const tabs = [makeHarnessTab('htab', 'pty1')];
    const other = makeHarnessTab('other', 'pty2');
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: other, client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    const el = container.querySelector('.tab-body') as HTMLElement;
    expect(el.style.display).toBe('none');
  });

  it('renders harness tab as flex when current', () => {
    const tabs = [makeHarnessTab('htab', 'pty1')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    const el = container.querySelector('.tab-body') as HTMLElement;
    expect(el.style.display).toBe('flex');
  });

  it('keeps each harness terminal mounted exactly once with its marker intact when switching parent to child and back', () => {
    harnessMountCounts = {};
    const parent = { ...makeHarnessTab('parent', 'pty-parent'), tabIdentity: 'id-parent' } as TabView;
    const child = {
      ...makeHarnessTab('child', 'pty-child'), tabIdentity: 'id-child', parentIdentity: 'id-parent',
    } as TabView;
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const props = (current: TabView) => ({
      tabs: [parent, child], current, client: { send: vi.fn() } as never, closeTab: vi.fn(),
      harnessHandles, tabHandles,
    });
    const { container, rerender } = render(React.createElement(MountedViewLayers, props(parent)));
    const harnessElements = () => [...container.querySelectorAll<HTMLElement>('[data-testid="harness"]')];
    const tabBodies = () => [...container.querySelectorAll<HTMLElement>('.tab-body')];
    const markers = () => harnessElements().map((element) => element.dataset.marker);

    expect(harnessMountCounts).toEqual({ 'pty-parent': 1, 'pty-child': 1 });
    expect(harnessElements().map((element) => element.dataset.ptyId)).toEqual(['pty-parent', 'pty-child']);
    expect(markers()).toEqual(['pty-parent-scrollback', 'pty-child-scrollback']);
    expect(tabBodies().map((body) => body.style.display)).toEqual(['flex', 'none']);
    expect(tabBodies()[1]).toHaveAttribute('inert');

    rerender(React.createElement(MountedViewLayers, props(child)));
    expect(harnessMountCounts).toEqual({ 'pty-parent': 1, 'pty-child': 1 });
    expect(markers()).toEqual(['pty-parent-scrollback', 'pty-child-scrollback']);
    expect(tabBodies().map((body) => body.style.display)).toEqual(['none', 'flex']);
    expect(tabBodies()[0]).toHaveAttribute('inert');
    expect(tabBodies()[1]).not.toHaveAttribute('inert');

    rerender(React.createElement(MountedViewLayers, props(parent)));
    expect(harnessMountCounts).toEqual({ 'pty-parent': 1, 'pty-child': 1 });
    expect(markers()).toEqual(['pty-parent-scrollback', 'pty-child-scrollback']);
    expect(tabBodies().map((body) => body.style.display)).toEqual(['flex', 'none']);
    expect(tabBodies()[1]).toHaveAttribute('inert');
  });

  it('hands hasParent to a harness tab carrying a parent identity and not to its parent', () => {
    const parent = { ...makeHarnessTab('parent', 'pty-parent'), tabIdentity: 'id-parent' } as TabView;
    const child = {
      ...makeHarnessTab('child', 'pty-child'), tabIdentity: 'id-child', parentIdentity: 'id-parent',
    } as TabView;
    const { container } = render(React.createElement(MountedViewLayers, {
      tabs: [parent, child], current: parent, client: { send: vi.fn() } as never, closeTab: vi.fn(),
      harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
    }));
    const harnessElements = [...container.querySelectorAll<HTMLElement>('[data-testid="harness"]')];
    const byPtyId = new Map(harnessElements.map((element) => [element.dataset.ptyId, element.dataset.hasParent]));
    expect(byPtyId.get('pty-parent')).toBe('false');
    expect(byPtyId.get('pty-child')).toBe('true');
  });

  it('draws the displayed child body left border in the child dot color, not the parent one', () => {
    const parent = { ...makeHarnessTab('parent', 'pty-parent'), tabIdentity: 'id-parent', dotColor: 'rgb(200, 0, 0)' } as TabView;
    const child = {
      ...makeHarnessTab('child', 'pty-child'), tabIdentity: 'id-child', parentIdentity: 'id-parent', dotColor: 'rgb(0, 170, 170)',
    } as TabView;
    const { container } = render(React.createElement(MountedViewLayers, {
      tabs: [parent, child], current: child, client: { send: vi.fn() } as never, closeTab: vi.fn(),
      harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
    }));
    const childBody = container.querySelector<HTMLElement>('.tab-body[data-tab-label="child"]');
    expect(childBody?.style.display).toBe('flex');
    expect(childBody?.style.borderLeft).toBe('4px solid rgb(0, 170, 170)');
  });

  it('filters out tabs without harness payload', () => {
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs: [{ label: 'a', view: 'harness', dotColor: '#f00', groupColor: '#ccc' }] as TabView[],
        current: { label: 'a' } as TabView,
        client: { send: vi.fn() } as never,
        closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    expect(container.querySelector('.tab-body')).toBeNull();
  });

  it('renders the task picker inside the current harness tab when taskPickerOpen is true', () => {
    const tabs = [makeHarnessTab('htab', 'pty1')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
        taskPickerOpen: true, taskRows: [], taskPickerIndex: 0, onPickTask: vi.fn(), onToggleTaskDir: vi.fn(),
      }),
    );
    expect(container.querySelector(':scope .tab-body .picker')).toBeTruthy();
  });

  it('does not render the task picker in a harness tab that is not current', () => {
    const tabs = [makeHarnessTab('htab', 'pty1')];
    const other = makeHarnessTab('other', 'pty2');
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: other, client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
        taskPickerOpen: true, taskRows: [], taskPickerIndex: 0, onPickTask: vi.fn(), onToggleTaskDir: vi.fn(),
      }),
    );
    expect(container.querySelector('.picker')).toBeNull();
  });

  it('does not render the task picker when taskPickerOpen is false', () => {
    const tabs = [makeHarnessTab('htab', 'pty1')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    expect(container.querySelector('.picker')).toBeNull();
  });

  it('renders the tab navigator inside the current harness tab when navOpen is true', () => {
    const tabs = [makeHarnessTab('htab', 'pty1')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
        navOpen: true, navQuery: '', navIndex: 0, onPickTab: vi.fn(),
      }),
    );
    expect(container.querySelector(':scope .tab-body .tab-nav-picker')).toBeTruthy();
  });

  it('does not render the tab navigator in a harness tab that is not current', () => {
    const tabs = [makeHarnessTab('htab', 'pty1')];
    const other = makeHarnessTab('other', 'pty2');
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: other, client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
        navOpen: true, navQuery: '', navIndex: 0, onPickTab: vi.fn(),
      }),
    );
    expect(container.querySelector('.tab-nav-picker')).toBeNull();
  });

  it('does not render the tab navigator when navOpen is false', () => {
    const tabs = [makeHarnessTab('htab', 'pty1')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    expect(container.querySelector('.tab-nav-picker')).toBeNull();
  });

  it('renders the tab navigator inside the current plugin tab', () => {
    const tabs = [makePluginTab('plugin', '/current.mp4'), makePluginTab('other', '/other.mp4')];
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
        navOpen: true, navQuery: '', navIndex: 0, onPickTab: vi.fn(),
      }),
    );
    const bodies = [...container.querySelectorAll('.tab-body')];

    expect(bodies[0].querySelector('.tab-nav-picker')).toBeTruthy();
    expect(bodies[1].querySelector('.tab-nav-picker')).toBeNull();
  });

  it('does not render the tab navigator in an inactive plugin tab', () => {
    const tabs = [makePluginTab('plugin', '/current.mp4'), makePluginTab('other', '/other.mp4')];
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[1], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
        navOpen: true, navQuery: '', navIndex: 0, onPickTab: vi.fn(),
      }),
    );
    const bodies = [...container.querySelectorAll('.tab-body')];

    expect(bodies[0].querySelector('.tab-nav-picker')).toBeNull();
    expect(bodies[1].querySelector('.tab-nav-picker')).toBeTruthy();
  });

  it('does not render the tab navigator in a plugin tab when it is closed', () => {
    const tabs = [makePluginTab('plugin', '/current.mp4')];
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
      }),
    );

    expect(container.querySelector('.tab-nav-picker')).toBeNull();
  });

  // A shell draws the same overlay stack the app shell builds, so the navigator it already holds is
  // the only one over the tab.
  it('renders exactly one tab navigator over the current shell plugin tab', () => {
    const tabs = [makePluginTab('shell', '/current.mp4', 'shell')];
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
        navOpen: true, navQuery: '', navIndex: 0, onPickTab: vi.fn(),
        pickerOverlays: overlayStack({ navOpen: true }),
      }),
    );

    expect(container.querySelectorAll('.tab-nav-picker')).toHaveLength(1);
  });

  it('renders the app theme picker from the overlay stack over only the current shell plugin tab', () => {
    const tabs = [makePluginTab('shell', '/current.mp4', 'shell'), makePluginTab('other', '/other.mp4')];
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
        pickerOverlays: overlayStack({ appThemePickerOpen: true }),
      }),
    );
    const bodies = [...container.querySelectorAll('.tab-body')];

    expect(bodies[0].querySelector('.theme-swatch')).toBeTruthy();
    expect(bodies[1].querySelector('.theme-swatch')).toBeNull();
  });

  // The harness-only contributed overlay never reaches a shell: the stack is its one route there.
  it('draws a contributed overlay over a shell once, from the overlay stack', () => {
    const tabs = [makePluginTab('shell', '/current.mp4', 'shell')];
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
        pickerOverlays: React.createElement('div', { className: 'clipboard-history' }),
        contributedOverlay: React.createElement('div', { className: 'clipboard-history' }),
      }),
    );

    expect(container.querySelectorAll('.clipboard-history')).toHaveLength(1);
  });

  it('renders the shared queue popup over only the current shell plugin tab', () => {
    const tabs = [makePluginTab('shell', '/current.mp4', 'shell'), makePluginTab('other', '/other.mp4')];
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
        pickerOverlays: React.createElement('div', { className: 'queue-overlay' }),
      }),
    );
    const bodies = [...container.querySelectorAll('.tab-body')];

    expect(bodies[0].querySelector('.queue-overlay')).toBeTruthy();
    expect(bodies[1].querySelector('.queue-overlay')).toBeNull();
  });

  // The shared pickers follow the declaration carried on the tab's view, not the plugin's id.
  it('renders the shared popups over a declared command-bar plugin of any id, and not over an undeclared shell id', () => {
    const renderLayers = (tab: TabView) => render(
      React.createElement(MountedViewLayers, {
        tabs: [tab], current: tab, client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
        pickerOverlays: React.createElement('div', { className: 'queue-overlay' }),
      }),
    ).container;

    expect(renderLayers(makePluginTab('term', '/a.mp4', 'terminal', true)).querySelector('.queue-overlay')).toBeTruthy();
    expect(renderLayers(makePluginTab('shell', '/a.mp4', 'shell', false)).querySelector('.queue-overlay')).toBeNull();
  });

  it('does not render a contributed overlay inside another plugin tab', () => {
    const tabs = [makePluginTab('plugin', '/current.mp4')];
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
        contributedOverlay: React.createElement('div', { className: 'clipboard-history' }),
      }),
    );

    expect(container.querySelector('.clipboard-history')).toBeNull();
  });

  // A key the editor buffer does not bind reaches the window handler, so any overlay can open while
  // an editor tab is current; it has to be drawn there, and only over the tab on screen.
  it('renders the overlay stack inside the current editor tab and tells every editor it is open', () => {
    const tabs = [makeEditorTab('etab', '/test.ts'), makeEditorTab('other', '/other.ts')];
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
        pickerOverlays: React.createElement('div', { className: 'picker' }), overlayOpen: true,
      }),
    );
    const bodies = [...container.querySelectorAll<HTMLElement>('.tab-body')];
    expect(bodies.map((body) => body.querySelectorAll('.picker').length)).toEqual([1, 0]);
    expect(bodies[0].style.position).toBe('relative');
    const editors = [...container.querySelectorAll<HTMLElement>('[data-testid="editor"]')];
    expect(editors.map((editor) => editor.dataset.overlayOpen)).toEqual(['true', 'true']);
  });

  it('keeps a sourced picker inside the visible editor in the unfocused right pane', () => {
    const focused = makeEditorTab('focused', '/focused.ts');
    const source: TabView = { ...makeEditorTab('source', '/source.ts'), pane: 'right' };
    const { container } = render(
      <MountedViewLayers
        tabs={[focused, source]} current={focused} client={{ send: vi.fn() } as never} closeTab={vi.fn()}
        harnessHandles={makeHarnessHandles()} tabHandles={makeEditorHandles()}
        visibleLabels={[focused.label, source.label]} pickerSourceTab={source.label} overlayOpen
        pickerOverlays={<div className="picker" />}
      />,
    );

    const frame = container.querySelector<HTMLElement>('[data-tab-label="source"]');
    expect(frame).toHaveAttribute('data-pane-index', '1');
    expect(frame).not.toHaveAttribute('inert');
    expect(frame?.style.gridColumn).toBe('2');
    expect(frame?.style.borderLeft).toBe('4px solid var(--muted)');
    expect(frame?.querySelector('.picker')).toBeTruthy();
    expect(container.querySelector(':scope [data-tab-label="focused"] .picker')).toBeNull();
  });

  it('does not load a plugin chunk when no plugin tab exists', () => {
    pluginLoadCount = 0;
    const tabs = [makeEditorTab('etab', '/test.ts')];
    render(React.createElement(MountedViewLayers, {
      tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
      harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
    }));
    expect(pluginLoadCount).toBe(0);
  });

  it('renders plugin tabs through the lazy generic layer', async () => {
    const tabs = [makePluginTab('vtab', '/open/1')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    expect(container.querySelector('.tab-body')).toBeTruthy();
    await waitFor(() => { expect(container.querySelector('[data-testid="plugin"]')).toBeTruthy(); });
  });

  // A docked plugin tab is rendered by the sidebar instead; rendering it here too would mount the
  // plugin twice and leave a stray body in the centre.
  it('leaves a docked plugin tab to the sidebar', () => {
    const docked = { ...makePluginTab('vtab', '/open/1'), dock: 'left' as const };
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs: [docked], current: docked, client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
      }),
    );
    expect(container.querySelector('.tab-body')).toBeNull();
  });

  it('hides a plugin tab when it is not visible', () => {
    const tabs = [makePluginTab('vtab', '/open/1')];
    const other = makePluginTab('other', '/open/2');
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: other, client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    const el = container.querySelector('.tab-body') as HTMLElement;
    expect(el.style.display).toBe('none');
  });

  it('places a current plugin tab as a visible layer', () => {
    const tabs = [makePluginTab('vtab', '/open/1')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[0], client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    const el = container.querySelector('.tab-body') as HTMLElement;
    expect(el.style.display).toBe('flex');
  });

  it('places a split plugin tab in the right grid column', () => {
    const tab = { ...makePluginTab('vtab', '/open/1'), pane: 'right' as const };
    const { container } = render(React.createElement(MountedViewLayers, {
      tabs: [tab], current: tab, client: { send: vi.fn() } as never, closeTab: vi.fn(),
      harnessHandles: makeHarnessHandles(), tabHandles: makeEditorHandles(),
    }));
    expect(container.querySelector<HTMLElement>('.tab-body')?.style.gridColumn).toBe('2');
  });

  it('filters out plugin views without an envelope', () => {
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs: [{ label: 'a', view: 'plugin', dotColor: '#ff0', groupColor: '#ccc' }] as unknown as TabView[],
        current: { label: 'a' } as TabView,
        client: { send: vi.fn() } as never,
        closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    expect(container.querySelector('.tab-body')).toBeNull();
  });

  it('keeps one plugin component mounted through focus changes', async () => {
    pluginMountCount = 0;
    const tab = makePluginTab('vtab', '/open/1');
    const other = makeEditorTab('etab', '/test.ts');
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const props = (current: TabView) => ({
      tabs: [tab, other], current, client: { send: vi.fn() } as never, closeTab: vi.fn(),
      harnessHandles, tabHandles,
    });
    const { rerender } = render(React.createElement(MountedViewLayers, props(tab)));
    await waitFor(() => { expect(pluginMountCount).toBe(1); });

    rerender(React.createElement(MountedViewLayers, props(other)));
    rerender(React.createElement(MountedViewLayers, props(tab)));

    expect(pluginMountCount).toBe(1);
  });

  it('retains a hidden system plugin consumer across repeated hide and focus at unchanged placement', async () => {
    pluginMountCount = 0;
    pluginLiveSubscriptions = 0;
    pluginWakeSubscribers.clear();
    const hidden = { ...makePluginTab('system', '/open/system'), hidden: true as const, systemShell: true as const };
    const other = makeEditorTab('notes', '/notes.ts');
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const props = (system: TabView, current: TabView) => ({
      tabs: [system, other], current, client: { send: vi.fn() } as never, closeTab: vi.fn(),
      harnessHandles, tabHandles, onSplit: vi.fn(), navOpen: true, navQuery: '', navIndex: 0, onPickTab: vi.fn(),
    });
    const { container, rerender } = render(React.createElement(MountedViewLayers, props(hidden, other)));
    await waitFor(() => { expect(container.querySelector('[data-testid="plugin"]')).toBeTruthy(); });
    const body = container.querySelector<HTMLElement>('[data-testid="plugin"]')!;
    expect(body).toHaveAttribute('data-active', 'false');
    expect(body).toHaveAttribute('data-split', 'false');
    expect(body).toHaveAttribute('data-wakes', '0');
    expect(container.querySelector('.tab-nav-picker')).toBeNull();
    expect(body.closest('.tab-body')).toHaveAttribute('inert');
    expect(pluginMountCount).toBe(1);
    expect(pluginLiveSubscriptions).toBe(1);

    act(() => { for (const wake of pluginWakeSubscribers) wake(); });
    expect(body).toHaveAttribute('data-wakes', '1');
    const revealed = { ...hidden, hidden: undefined };
    rerender(React.createElement(MountedViewLayers, props(revealed, revealed)));
    expect(body).toHaveAttribute('data-active', 'true');
    expect(body).toHaveAttribute('data-split', 'true');
    rerender(React.createElement(MountedViewLayers, props({ ...revealed, hidden: true }, other)));
    expect(body).toHaveAttribute('data-active', 'false');
    expect(body.closest('.tab-body')).toHaveAttribute('inert');
    act(() => { for (const wake of pluginWakeSubscribers) wake(); });
    expect(body).toHaveAttribute('data-wakes', '2');
    rerender(React.createElement(MountedViewLayers, props(revealed, revealed)));
    expect(body).toHaveAttribute('data-active', 'true');
    expect(pluginMountCount).toBe(1);
    expect(pluginLiveSubscriptions).toBe(1);
  });

  it('does not remount a plugin when only its payload changes', async () => {
    pluginMountCount = 0;
    const tab = makePluginTab('vtab', '/open/1');
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { rerender } = render(
      React.createElement(MountedViewLayers, {
        tabs: [tab], current: tab, client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    await waitFor(() => { expect(pluginMountCount).toBe(1); });

    const refreshed: TabView = {
      ...tab,
      plugin: {
        ...tab.plugin!,
        payload: { ...(tab.plugin!.payload as Record<string, unknown>), url: '/open/2' },
      },
    };
    rerender(
      React.createElement(MountedViewLayers, {
        tabs: [refreshed], current: refreshed, client: { send: vi.fn() } as never, closeTab: vi.fn(),
        harnessHandles, tabHandles,
      }),
    );
    expect(pluginMountCount).toBe(1);
  });

  it('wires a plugin\'s close capability through with the tab\'s real index in the full tabs array', async () => {
    const closeTab = vi.fn();
    const tabs = [makeHarnessTab('htab', 'pty1'), makePluginTab('vtab', '/open/1')];
    const harnessHandles = makeHarnessHandles();
    const tabHandles = makeEditorHandles();
    const { container } = render(
      React.createElement(MountedViewLayers, {
        tabs, current: tabs[1], client: { send: vi.fn() } as never, closeTab,
        harnessHandles, tabHandles,
      }),
    );
    await waitFor(() => { expect(container.querySelector('[data-testid="plugin"]')).toBeTruthy(); });
    fireEvent.click(container.querySelector('[data-testid="plugin"]') as Element);
    expect(closeTab).toHaveBeenCalledWith(1, undefined);
  });
});
