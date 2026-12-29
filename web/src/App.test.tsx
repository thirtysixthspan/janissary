import React from 'react';
import { render, screen, fireEvent, act, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { StateEvent, TabView, TaskRow } from '@shared/protocol';
import type * as PluginBodyModule from './plugins/PluginBody';
import userEvent from '@testing-library/user-event';
import type { JanusClient, LayoutListener, StateListener } from './shared/ws/ws';
import { collectNavigatorSelections } from './file-navigator/file/navigator-selection-registry';
import { AppShell } from './AppShell';
import { createPluginHost, PluginHostProvider } from './plugins/host';
import { clientPlugin, createClientPluginRegistry, type ClientPluginProperties } from './plugins/registry';
import { StatusPanels } from './shared/status-windows/StatusPanels';
import type { StatusWindowHandlers } from './shared/status-windows/useStatusWindows';

vi.mock('./plugins/PluginBody', async () => {
  const { AppPluginFixture } = await import('./test/AppPluginFixture');
  const actual = await vi.importActual<typeof PluginBodyModule>('./plugins/PluginBody');
  return {
    PluginBody: (props: Parameters<typeof actual.PluginBody>[0]) => (
      props.plugin.id === 'image' || props.plugin.id === 'dirty-fixture'
    )
      ? <actual.PluginBody {...props} />
      : <AppPluginFixture
        label={props.label} active={props.active} client={props.client} onSplit={props.onSplit}
      />,
  };
});

const sendMock = vi.fn();
const renameTabMock = vi.fn();
const unregisterStateCollectorMock = vi.fn();
const registerStateCollectorMock = vi.fn(() => unregisterStateCollectorMock);
const requestMock = vi.fn().mockResolvedValue({ newInput: '', newCursor: 0, matches: [] });
const reportLayoutMock = vi.fn();
const dirtyHandleSaveMock = vi.fn(async () => {});
const dirtyHandleFixture = {
  isDirty: () => true,
  save: dirtyHandleSaveMock,
  focus: vi.fn(),
};

function DirtyHandleFixture({ capabilities }: ClientPluginProperties<Record<string, never>>) {
  return <>
    <button onClick={() => capabilities.registerDirtyHandle?.(dirtyHandleFixture)}>Register dirty work</button>
    <button onClick={() => capabilities.registerDirtyHandle?.(null)}>Drop dirty work</button>
  </>;
}

const dirtyHandlePlugin = clientPlugin<Record<string, never>>(1, async () => ({
  default: DirtyHandleFixture,
  isPayload: (value: unknown): value is Record<string, never> => (
    typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length === 0
  ),
}));

// The fields these cases actually vary. `onState` below widens an emitted snapshot to the real
// `StateListener` signature, so a change to that signature is a type error here rather than the
// silent drift a hand-written module mock allowed.
type EmitState = (
  tabs: TabView[], activeTab: number, tabNameMaxLength: number, globalHistory: string[],
  syntaxTheme: string, theme: string, tasks: TaskRow[],
  scheduleLaunch?: StateEvent['scheduleLaunch'],
  secondaryTab?: number,
  disabledApplicationCommands?: StateEvent['disabledApplicationCommands'],
  activeTabNameMaxLength?: number,
) => void;
let stateListener: EmitState | null = null;
let layoutListener: LayoutListener | null = null;

const client = {
  connectionStatus: 'connected',
  onConnectionStatus: () => () => {},
  send: sendMock,
  request: requestMock,
  reportLayout: reportLayoutMock,
  renameTab: renameTabMock,
  registerStateCollector: registerStateCollectorMock,
  saveFile: () => Promise.resolve(undefined),
  onState(listener: StateListener) {
    stateListener = (tabs, active, maxLength, history, syntax, theme, tasks, scheduleLaunch = null, secondaryTab, disabledApplicationCommands = [], activeTabNameMaxLength = 50) => {
      listener({
        t: 'state', tabs, activeTab: active, tabNameMaxLength: maxLength,
        ...(secondaryTab !== undefined && { secondaryTab }),
        activeTabNameMaxLength, clipboardHistoryMaxEntries: 15, globalHistory: history,
        syntaxTheme: syntax, theme, tasks,
        profiles: [], projectDir: '/tmp', version: '1.2.3',
        harnessLaunch: null, scheduleLaunch, disabledApplicationCommands,
      });
    };
    return () => {};
  },
  onPtyExit: () => () => {},
  onLayout(listener: LayoutListener) { layoutListener = listener; return () => {}; },
  onToast: () => () => {},
  onToastClear: () => () => {},
  onNativeNotification: () => () => {},
  attachPty: () => () => {},
} as unknown as JanusClient;

const terminalFocusMock = vi.hoisted(() => vi.fn());

vi.mock('./shared/terminal/useXterm', () => ({
  useXterm: () => ({ focus: terminalFocusMock, selection: { view: null, holds: () => false, text: () => '', clear: () => {} } }),
}));

// jsdom doesn't include ResizeObserver — Transcript observes its content element.
vi.stubGlobal('ResizeObserver', class {
  observe() {}
  unobserve() {}
  disconnect() {}
});

function makeTab(overrides: Partial<TabView> = {}): TabView {
  return {
    label: 'janus', number: 1, dotColor: '#fff', group: 0, groupColor: '#000',
    busy: false, hasUnread: false, cwd: '/tmp', connections: [], schedule: [],
    bufferLines: [], cmdHistory: [], commandQueue: [],
  view: 'plugin', plugin: { id: 'shell', schemaVersion: 5, hostsCommandBar: true, payload: {} },
    ...overrides,
  } as TabView;
}

describe('App app theme picker', () => {
  beforeEach(() => {
    sendMock.mockClear();
    reportLayoutMock.mockClear();
    stateListener = null;
  });

  it('opens the app theme picker on "theme" and sends "theme <name>" on Enter', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab()], 0, 16, [], 'github-dark', 'dark', []); });
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'theme' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText('theme', { selector: '.picker-title' })).toBeInTheDocument();
    fireEvent.keyDown(globalThis as unknown as Window, { key: 'Enter' });
    expect(sendMock).toHaveBeenCalledWith({ method: 'command', params: { text: 'theme dark' } });
  }, 15_000);

  it('sends a disabled theme line to the server instead of opening the picker', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => {
      stateListener!([makeTab()], 0, 16, [], 'github-dark', 'dark', [], undefined, undefined, [
        { name: 'theme', aliases: [], forms: ['theme', 'theme sync'] },
      ]);
    });
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'theme' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(sendMock).toHaveBeenCalledWith({ method: 'command', params: { text: 'theme' } });
    expect(screen.queryByText('theme', { selector: '.picker-title' })).toBeNull();
  }, 15_000);

  it('reports and consumes a disabled quit line instead of dispatching it or opening the confirmation', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => {
      stateListener!([makeTab()], 0, 16, [], 'github-dark', 'dark', [], undefined, undefined, [
        { name: 'quit', aliases: [], forms: ['quit'] },
      ]);
    });
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'quit' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(sendMock).toHaveBeenCalledWith({ method: 'reportBlockedCommand', params: { text: 'quit', tab: 'janus' } });
    expect(sendMock).not.toHaveBeenCalledWith({ method: 'command', params: { text: 'quit' } });
    expect(screen.queryByText('Are you sure you want to quit?')).not.toBeInTheDocument();
  }, 15_000);
});

describe('App schedule launch snapshot', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  it('opens the dialog on the project target when the managed system shell is active', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => {
      stateListener!([makeTab({ label: 'system', systemShell: true })], 0, 16, [], 'github-dark', 'dark', [], {
        targets: [], active: 'system', runscripts: ['deploy'],
      });
    });
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText(/Schedule target/)).toHaveValue('system');
    expect(screen.getByLabelText(/Runscript/)).toHaveValue('');
  }, 15_000);
});

describe('App syntax theme picker', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  it('opens the theme picker on "syntax theme" and sends "syntax theme <name>" on Enter', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab()], 0, 16, [], 'github-dark', 'dark', []); });
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'syntax theme' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText('syntax theme', { selector: '.picker-title' })).toBeInTheDocument();
    fireEvent.keyDown(globalThis as unknown as Window, { key: 'Enter' });
    expect(sendMock).toHaveBeenCalledWith({ method: 'command', params: { text: 'syntax theme github-dark' } });
  }, 15_000);

  it('sends "close" as a command when there are multiple tabs', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab(), makeTab({ label: 'other' })], 0, 16, [], 'github-dark', 'dark', []); });
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'close' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(sendMock).toHaveBeenCalledWith({ method: 'command', params: { text: 'close' } });
  }, 15_000);

  it('renders a reporting section when a monitor tab is present', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab({ view: 'monitor', monitor: { suggestions: [], name: 'assistant', persona: 'assistant', targets: '', contextBytes: 0 }, groupColor: '#0f0' })], 0, 16, [], 'github-dark', 'dark', []); });
    expect(screen.getByText('janus')).toBeTruthy();
  }, 15_000);
});

// The close button and the `close` command reach `App`'s handler by different routes: the command is
// the server's to interpret, while the button names a tab outright. The button's route was untested,
// including the guard the command line installs in front of it.
describe('App closing a tab from its button', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  it('asks the server to close the tab the button belongs to', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab(), makeTab({ label: 'other' })], 0, 16, [], 'github-dark', 'dark', []); });

    fireEvent.click(screen.getAllByTitle(/close/i)[1]!);

    expect(sendMock).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'other' } });
  }, 15_000);

  it('offers the quit confirm instead of closing the only tab', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab()], 0, 16, [], 'github-dark', 'dark', []); });

    fireEvent.click(screen.getAllByTitle(/close/i)[0]!);

    expect(sendMock).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'closeTab' }));
  }, 15_000);

  it('offers the quit confirm for the last root even with open descendants', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => {
      stateListener!([
        makeTab({ label: 'root' }),
        makeTab({ label: 'child', parentIdentity: 'root-digest' }),
        makeTab({ label: 'grandchild', parentIdentity: 'child-digest' }),
      ], 0, 16, [], 'github-dark', 'dark', []);
    });

    fireEvent.click(screen.getAllByTitle(/close/i)[0]!);

    expect(screen.getByText('Are you sure you want to quit?')).toBeInTheDocument();
    expect(sendMock).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'closeTab' }));
  }, 15_000);

  it('sends a descendant close without the quit confirm when its root is the last qualifying tab', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => {
      stateListener!([
        makeTab({ label: 'root' }),
        makeTab({ label: 'child', parentIdentity: 'root-digest' }),
        makeTab({ label: 'grandchild', parentIdentity: 'child-digest' }),
      ], 0, 16, [], 'github-dark', 'dark', []);
    });

    fireEvent.click(screen.getAllByTitle(/close/i)[1]!);

    expect(sendMock).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'child' } });
    expect(screen.queryByText('Are you sure you want to quit?')).not.toBeInTheDocument();
  }, 15_000);

  it('leaves the whole branch open when the quit confirm for its root is cancelled', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => {
      stateListener!([
        makeTab({ label: 'root' }),
        makeTab({ label: 'child', parentIdentity: 'root-digest' }),
        makeTab({ label: 'grandchild', parentIdentity: 'child-digest' }),
      ], 0, 16, [], 'github-dark', 'dark', []);
    });

    fireEvent.click(screen.getAllByTitle(/close/i)[0]!);
    expect(screen.getByText('Are you sure you want to quit?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel (n)' }));

    expect(screen.queryByText('Are you sure you want to quit?')).not.toBeInTheDocument();
    expect(sendMock).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'closeTab' }));
    expect(screen.getByText('grandchild')).toBeTruthy();
  }, 15_000);

  it('sends a system tab close directly without quit or unsaved confirmation', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    act(() => { stateListener!([makeTab({ label: 'system', systemShell: true })], 0, 16, [], 'github-dark', 'dark', []); });

    fireEvent.click(container.querySelector('.tab-close')!);

    expect(sendMock).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'system' } });
    expect(screen.queryByText('Are you sure you want to quit?')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save (y)' })).not.toBeInTheDocument();
  }, 15_000);

  it.each([{ metaKey: true }, { ctrlKey: true }])('sends a system tab close from its keyboard chord without a dialog', async (modifiers) => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab({ label: 'system', systemShell: true })], 0, 16, [], 'github-dark', 'dark', []); });

    fireEvent.keyDown(globalThis as unknown as Window, { key: 'w', ...modifiers });

    expect(sendMock).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'system' } });
    expect(screen.queryByText('Are you sure you want to quit?')).not.toBeInTheDocument();
  }, 15_000);
});

// The focused pane's split chord is built in `AppMain` and had no test, so the RPC it sends — the
// active tab's *index*, not its label — was unverified. A stale index moves whichever tab now sits
// there.
describe('App splitting the focused pane', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  it('moves the focused tab to the other pane by its index', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab(), makeTab({ label: 'other' })], 1, 16, [], 'github-dark', 'dark', []); });

    fireEvent.click(screen.getByRole('button', { name: 'Split' }));

    expect(sendMock).toHaveBeenCalledWith({ method: 'moveTabToOtherPane', params: { index: 1 } });
  }, 15_000);

  it('splits the first tab at index zero when it is the focused one', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab(), makeTab({ label: 'other' })], 0, 16, [], 'github-dark', 'dark', []); });

    fireEvent.click(screen.getByRole('button', { name: 'Split' }));

    expect(sendMock).toHaveBeenCalledWith({ method: 'moveTabToOtherPane', params: { index: 0 } });
  }, 15_000);
});

describe('App tab navigator', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  it('opens the tab navigator seeded with the query on "nav <query>" instead of sending it to the server', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab({ label: 'deploy' }), makeTab({ label: 'shell', number: 2 })], 0, 16, [], 'github-dark', 'dark', []); });
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'nav depl' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(screen.getByText('nav: depl')).toBeInTheDocument();
    expect(sendMock).not.toHaveBeenCalledWith({ method: 'command', params: { text: 'nav depl' } });
  }, 15_000);
});

describe('App closing the last tab', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  it('clicking the tab strip × on the only remaining tab opens the quit dialog instead of sending closeTab', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    act(() => { stateListener!([makeTab()], 0, 16, [], 'github-dark', 'dark', []); });
    fireEvent.click(container.querySelector('.tab-close')!);
    expect(screen.getByText('Are you sure you want to quit?')).toBeInTheDocument();
    expect(sendMock).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'closeTab' }));
  }, 15_000);

  it('Cmd+W on the only remaining tab opens the quit dialog instead of sending closeTab', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab()], 0, 16, [], 'github-dark', 'dark', []); });
    fireEvent.keyDown(globalThis as unknown as Window, { key: 'w', metaKey: true });
    expect(screen.getByText('Are you sure you want to quit?')).toBeInTheDocument();
    expect(sendMock).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'closeTab' }));
  }, 15_000);

  it('clicking the tab strip × still sends closeTab directly when another tab remains', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    act(() => { stateListener!([makeTab({ label: 'one' }), makeTab({ label: 'two' })], 0, 16, [], 'github-dark', 'dark', []); });
    fireEvent.click(container.querySelector('.tab-close')!);
    expect(sendMock).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'one' } });
    expect(screen.queryByText('Are you sure you want to quit?')).not.toBeInTheDocument();
  }, 15_000);

  it('routes typed close for a system tab to the server without opening client confirmation', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => {
      stateListener!([
        makeTab({ label: 'janus' }), makeTab({ label: 'system', title: 'review notes', systemShell: true }),
      ], 1, 16, [], 'github-dark', 'dark', []);
    });
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'close review notes' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(sendMock).toHaveBeenCalledWith({ method: 'command', params: { text: 'close review notes' } });
    expect(screen.queryByText('Are you sure you want to quit?')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save (y)' })).not.toBeInTheDocument();
  }, 15_000);
});

describe('App with no visible center selection', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  it('keeps the hidden system tab body mounted when the only user tab is docked', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    const docked = makeTab({ label: 'files', view: 'files', dock: 'left', files: { root: '/tmp', absoluteRoot: '/tmp', rows: [] } });
    const hidden = makeTab({ label: 'system', hidden: true, systemShell: true });
    act(() => { stateListener!([docked, hidden], -1, 16, [], 'github-dark', 'dark', []); });

    expect(screen.queryByText('Connecting…')).not.toBeInTheDocument();
    expect(container.querySelector(':scope .app-center .tab-body')).toHaveAttribute('inert');
    expect(container.querySelector(':scope .app-center .tab-body')).toHaveStyle({ display: 'none' });
    expect(container.querySelector(':scope .sidebar-left')).toBeInTheDocument();
  }, 15_000);
});

// The chord used to consult a hand-ORed subset of the overlays rather than the registry, so it fell
// through to closeTab for the syntax-theme picker, the app-theme picker, the tab navigator, and
// quick open — tearing down the tab underneath whichever one was on screen.
describe('App close-tab chord under an overlay', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  const openViaCommand = (text: string) => {
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: text } });
    fireEvent.keyDown(input, { key: 'Enter' });
  };

  it.each([['syntax theme'], ['theme'], ['nav']])(
    'Cmd+W sends no closeTab while the %s overlay is open',
    async (command) => {
      const { App } = await import('./App');
      render(<App client={client} />);
      act(() => { stateListener!([makeTab({ label: 'one' }), makeTab({ label: 'two' })], 0, 16, [], 'github-dark', 'dark', []); });
      openViaCommand(command);
      sendMock.mockClear();
      fireEvent.keyDown(globalThis as unknown as Window, { key: 'w', metaKey: true });
      expect(sendMock).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'closeTab' }));
    },
    15_000,
  );

  it('Cmd+W still closes the active tab when no overlay is open', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab({ label: 'one' }), makeTab({ label: 'two' })], 0, 16, [], 'github-dark', 'dark', []); });
    sendMock.mockClear();
    fireEvent.keyDown(globalThis as unknown as Window, { key: 'w', metaKey: true });
    expect(sendMock).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'one' } });
  }, 15_000);
});

describe('App per-tab command drafts', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  const twoAgents = () => [makeTab(), makeTab({ label: 'willow', number: 2 })];

  it('keeps an unexecuted command with its own tab across a switch to another tab', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!(twoAgents(), 0, 16, [], 'github-dark', 'dark', []); });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'git status' } });

    act(() => { stateListener!(twoAgents(), 1, 16, [], 'github-dark', 'dark', []); });
    expect(screen.getByRole('textbox')).toHaveValue('');

    act(() => { stateListener!(twoAgents(), 0, 16, [], 'github-dark', 'dark', []); });
    const input = screen.getByRole('textbox');
    expect(input).toHaveValue('git status');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(sendMock).toHaveBeenCalledWith({ method: 'command', params: { text: 'git status' } });
  }, 15_000);

  it('keeps an unexecuted command across a switch to a tab with no command bar', async () => {
    const { App } = await import('./App');
    const tabs = () => [makeTab(), makeTab({ label: 'willow', number: 2, view: 'harness', harness: { name: 'claude', program: 'claude', ptyId: 'pty-1', status: 'running' } })];
    render(<App client={client} />);
    act(() => { stateListener!(tabs(), 0, 16, [], 'github-dark', 'dark', []); });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'git status' } });

    act(() => { stateListener!(tabs(), 1, 16, [], 'github-dark', 'dark', []); });
    act(() => { stateListener!(tabs(), 0, 16, [], 'github-dark', 'dark', []); });
    expect(screen.getByRole('textbox')).toHaveValue('git status');
  }, 15_000);

  it('drops the draft of a tab that has closed', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!(twoAgents(), 1, 16, [], 'github-dark', 'dark', []); });
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'git status' } });

    act(() => { stateListener!([makeTab()], 0, 16, [], 'github-dark', 'dark', []); });
    act(() => { stateListener!(twoAgents(), 1, 16, [], 'github-dark', 'dark', []); });
    expect(screen.getByRole('textbox')).toHaveValue('');
  }, 15_000);
});

describe('App sidebar docking', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  it('a docked file tree tab is absent from the tab strip but rendered in its sidebar', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    act(() => {
      stateListener!(
        [
          makeTab(),
          makeTab({
            label: 'files', view: 'files', dock: 'left',
            files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] },
          }),
        ],
        0, 16, [], 'github-dark', 'dark', [],
      );
    });
    const stripLabels = [...container.querySelectorAll(':scope .app-center .tabstrip .tab')].map((el) => el.textContent);
    expect(stripLabels.some((t) => t?.includes('files'))).toBe(false);
    expect(container.querySelector('.sidebar-left')).not.toBeNull();
  }, 15_000);

  it('closing a docked tab via its sidebar header × sends closeTab with its label', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    act(() => {
      stateListener!(
        [
          makeTab(),
          makeTab({
            label: 'files', view: 'files', dock: 'left',
            files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] },
          }),
        ],
        0, 16, [], 'github-dark', 'dark', [],
      );
    });
    fireEvent.click(container.querySelector(':scope .sidebar-left .tab-close')!);
    expect(sendMock).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'files' } });
  }, 15_000);
});

describe('App docked image quit walk', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  it('keeps an edited image in the quit walk after Notifications is selected', async () => {
    const { App } = await import('./App');
    const { container } = render(
      <PluginHostProvider host={createPluginHost()}><App client={client} /></PluginHostProvider>,
    );
    const image = makeTab({
      label: 'image', title: 'photo.png', dock: 'left',
      plugin: {
        id: 'image', schemaVersion: 1,
        payload: { name: 'photo.png', path: '/tmp/photo.png', size: '400 × 300', url: '/open/image', mode: 'edit' },
      },
    });
    const notifications = makeTab({
      label: 'notifications', title: 'notifications', view: 'notifications', dock: 'left',
    });
    act(() => { stateListener!([makeTab(), image, notifications], 0, 16, [], 'github-dark', 'dark', []); });

    fireEvent.click(await screen.findByRole('button', { name: 'Rotate right' }));
    fireEvent.mouseDown(within(container.querySelector('.sidebar-left')!).getByText('notifications'));
    expect(container.querySelector<HTMLElement>('.sidebar-plugin')?.style.display).toBe('none');
    expect(within(container.querySelector('.sidebar-left')!).getByRole('img', { name: 'unsaved changes' })).toBeInTheDocument();

    const command = screen.getByRole('textbox');
    fireEvent.change(command, { target: { value: 'quit' } });
    fireEvent.keyDown(command, { key: 'Enter' });

    expect(await screen.findByText('Do you want to save changes to photo.png?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save (y)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Don't Save (n)" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel (Esc)' }));

    expect(container.querySelector('.app')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled();
    expect(within(container.querySelector('.sidebar-left')!).getByRole('img', { name: 'unsaved changes' })).toBeInTheDocument();
    expect(sendMock).not.toHaveBeenCalledWith({ method: 'command', params: { text: 'quit' } });
  }, 15_000);

  it('preserves a center image edit when it docks beside Notifications', async () => {
    const { App } = await import('./App');
    const { container } = render(
      <PluginHostProvider host={createPluginHost()}><App client={client} /></PluginHostProvider>,
    );
    const image = makeTab({
      label: 'image', title: 'photo.png',
      plugin: {
        id: 'image', schemaVersion: 1,
        payload: { name: 'photo.png', path: '/tmp/photo.png', size: '400 × 300', url: '/open/image', mode: 'edit' },
      },
    });
    const notifications = makeTab({
      label: 'notifications', title: 'notifications', view: 'notifications', dock: 'left',
    });
    act(() => { stateListener!([makeTab(), image, notifications], 1, 16, [], 'github-dark', 'dark', []); });

    fireEvent.click(await screen.findByRole('button', { name: 'Rotate right' }));
    act(() => {
      stateListener!([
        makeTab(), { ...image, dock: 'left' }, notifications,
      ], 0, 16, [], 'github-dark', 'dark', []);
    });
    fireEvent.mouseDown(within(container.querySelector('.sidebar-left')!).getByText('notifications'));
    expect(within(container.querySelector('.sidebar-left')!).getByRole('img', { name: 'unsaved changes' })).toBeInTheDocument();

    const command = screen.getByRole('textbox');
    fireEvent.change(command, { target: { value: 'quit' } });
    fireEvent.keyDown(command, { key: 'Enter' });

    expect(await screen.findByText('Do you want to save changes to photo.png?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save (y)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: "Don't Save (n)" })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel (Esc)' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel (Esc)' }));

    expect(container.querySelector('.app')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Undo' })).toBeEnabled();
    expect(within(container.querySelector('.sidebar-left')!).getByRole('img', { name: 'unsaved changes' })).toBeInTheDocument();
    expect(sendMock).not.toHaveBeenCalledWith({ method: 'command', params: { text: 'quit' } });

    act(() => { stateListener!([makeTab(), notifications], 0, 16, [], 'github-dark', 'dark', []); });
    expect(within(container.querySelector('.sidebar-left')!).queryByRole('img', { name: 'unsaved changes' })).not.toBeInTheDocument();
  }, 15_000);

  it('clears an in-flight image save after docking and quits without a save dialog', async () => {
    let resolveSave!: (response: { ok: true; value: unknown }) => void;
    // eslint-disable-next-line unicorn/prefer-promise-with-resolvers -- the web project's ES2023 library excludes Promise.withResolvers
    const saveResponse = new Promise<{ ok: true; value: unknown }>((resolve) => { resolveSave = resolve; });
    requestMock.mockReset().mockImplementation((request: { method?: string }) => (
      request.method === 'pluginIntent'
        ? saveResponse
        : Promise.resolve({ newInput: '', newCursor: 0, matches: [] })
    ));

    const { App } = await import('./App');
    const { container } = render(
      <PluginHostProvider host={createPluginHost()}><App client={client} /></PluginHostProvider>,
    );
    const image = makeTab({
      label: 'image', title: 'photo.png',
      plugin: {
        id: 'image', schemaVersion: 1,
        payload: { name: 'photo.png', path: '/tmp/photo.png', size: '400 × 300', url: '/open/image', mode: 'edit' },
      },
    });
    const notifications = makeTab({
      label: 'notifications', title: 'notifications', view: 'notifications', dock: 'left',
    });
    act(() => { stateListener!([makeTab(), image, notifications], 1, 16, [], 'github-dark', 'dark', []); });

    fireEvent.click(await screen.findByRole('button', { name: 'Rotate right' }));
    const source = container.querySelector<HTMLImageElement>('.image-edit-source')!;
    Object.defineProperties(source, {
      naturalWidth: { value: 400, configurable: true },
      naturalHeight: { value: 300, configurable: true },
    });
    act(() => { fireEvent.load(source); });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => { expect(requestMock).toHaveBeenCalledWith(expect.objectContaining({
      method: 'pluginIntent', params: expect.objectContaining({ intent: 'save-edit', tab: 'image' }),
    })); });

    act(() => {
      stateListener!([makeTab(), { ...image, dock: 'left' }, notifications], 0, 16, [], 'github-dark', 'dark', []);
    });
    const sidebar = container.querySelector<HTMLElement>('.sidebar-left')!;
    fireEvent.mouseDown(within(sidebar).getByText('notifications'));
    expect(within(sidebar).getByRole('img', { name: 'unsaved changes' })).toBeInTheDocument();

    await act(async () => { resolveSave({ ok: true, value: { name: 'photo.png' } }); });

    await waitFor(() => {
      expect(within(sidebar).queryByRole('img', { name: 'unsaved changes' })).not.toBeInTheDocument();
    });
    const command = screen.getByRole('textbox');
    fireEvent.change(command, { target: { value: 'quit' } });
    fireEvent.keyDown(command, { key: 'Enter' });

    expect(screen.getByText('Are you sure you want to quit?')).toBeInTheDocument();
    expect(screen.queryByText('Do you want to save changes to photo.png?')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Quit (y)' }));
    expect(sendMock).toHaveBeenCalledWith({ method: 'command', params: { text: 'quit' } });
    requestMock.mockReset().mockResolvedValue({ newInput: '', newCursor: 0, matches: [] });
  }, 15_000);

  it('shows and clears the unsaved marker on a docked plugin while it stays open', async () => {
    const { App } = await import('./App');
    const host = createPluginHost(createClientPluginRegistry({ 'dirty-fixture': dirtyHandlePlugin }));
    const { container } = render(<PluginHostProvider host={host}><App client={client} /></PluginHostProvider>);
    const draft = makeTab({
      label: 'draft', title: 'draft.png', dock: 'left',
      plugin: { id: 'dirty-fixture', schemaVersion: 1, payload: {} },
    });
    act(() => { stateListener!([makeTab(), draft], 0, 16, [], 'github-dark', 'dark', []); });

    const sidebar = within(container.querySelector('.sidebar-left')!);
    const tab = within(sidebar.getByText('draft.png').closest('.tab')!);
    const marker = { name: 'unsaved changes' };
    expect(tab.queryByRole('img', marker)).not.toBeInTheDocument();

    fireEvent.click(await sidebar.findByRole('button', { name: 'Register dirty work' }));
    expect(tab.getByRole('img', marker)).toBeInTheDocument();
    expect(screen.getAllByRole('img', marker)).toHaveLength(1);

    fireEvent.click(sidebar.getByRole('button', { name: 'Drop dirty work' }));
    expect(sidebar.getByText('draft.png')).toBeInTheDocument();
    expect(screen.queryByRole('img', marker)).not.toBeInTheDocument();
  }, 15_000);

  it('drops an explicitly unregistered dirty handle while its tab remains open', async () => {
    dirtyHandleSaveMock.mockClear();
    const { App } = await import('./App');
    const host = createPluginHost(createClientPluginRegistry({ 'dirty-fixture': dirtyHandlePlugin }));
    render(<PluginHostProvider host={host}><App client={client} /></PluginHostProvider>);
    const dirtyTab = makeTab({
      label: 'dirty-fixture',
      title: 'draft.png',
      plugin: { id: 'dirty-fixture', schemaVersion: 1, payload: {} },
    });
    act(() => { stateListener!([makeTab(), dirtyTab], 1, 16, [], 'github-dark', 'dark', []); });

    fireEvent.click(await screen.findByRole('button', { name: 'Register dirty work' }));
    expect(screen.getByRole('img', { name: 'unsaved changes' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Drop dirty work' }));

    expect(screen.queryByRole('img', { name: 'unsaved changes' })).not.toBeInTheDocument();
    act(() => { stateListener!([makeTab(), dirtyTab], 0, 16, [], 'github-dark', 'dark', []); });
    const command = screen.getByRole('textbox');
    fireEvent.change(command, { target: { value: 'quit' } });
    fireEvent.keyDown(command, { key: 'Enter' });

    expect(await screen.findByText('Are you sure you want to quit?')).toBeInTheDocument();
    expect(screen.queryByText('Do you want to save changes to draft.png?')).not.toBeInTheDocument();
    expect(dirtyHandleSaveMock).not.toHaveBeenCalled();
  }, 15_000);
});

describe('App layout WS event', () => {
  beforeEach(() => {
    sendMock.mockClear();
    reportLayoutMock.mockClear();
    stateListener = null;
    layoutListener = null;
  });

  it('updates the rendered sidebar width on a layout event', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    act(() => {
      stateListener!(
        [makeTab(), makeTab({ label: 'files', view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } })],
        0, 16, [], 'github-dark', 'dark', [],
      );
    });
    act(() => { layoutListener!({ sidebarLeft: 320 }); });
    const sidebar = container.querySelector('.sidebar-left') as HTMLElement;
    expect(sidebar.style.flex).toBe('0 0 320px');
  }, 15_000);

  it('a partial layout event leaves the other sidebar width unchanged', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    act(() => {
      stateListener!(
        [
          makeTab(),
          makeTab({ label: 'files', view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } }),
          makeTab({ label: 'notifications', title: 'notifications', view: 'notifications', dock: 'right' }),
        ],
        0, 16, [], 'github-dark', 'dark', [],
      );
    });
    act(() => { layoutListener!({ tabAreaPct: 75 }); });
    const leftSidebar = container.querySelector('.sidebar-left') as HTMLElement;
    const rightSidebar = container.querySelector('.sidebar-right') as HTMLElement;
    expect(leftSidebar.style.flex).toBe('0 0 300px');
    expect(rightSidebar.style.flex).toBe('0 0 300px');
  }, 15_000);

  it('updates the divider of a split view without changing sidebar widths', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    const tabs = [
      makeTab({ label: 'left' }),
      makeTab({ label: 'right' }),
      makeTab({ label: 'files', view: 'files', dock: 'left', files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] } }),
    ];
    act(() => { stateListener!(tabs, 0, 16, [], 'github-dark', 'dark', [], null, 1); });
    const area = container.querySelector<HTMLElement>('.center-action-area');
    const sidebar = container.querySelector<HTMLElement>('.sidebar-left');
    expect(area?.style.getPropertyValue('--center-left-pct')).toBe('50%');
    expect(sidebar?.style.flex).toBe('0 0 300px');

    act(() => { layoutListener!({ splitPct: 62 }); });

    expect(area?.style.getPropertyValue('--center-left-pct')).toBe('62%');
    expect(sidebar?.style.flex).toBe('0 0 300px');
  }, 15_000);
});

describe('App display limits from the state snapshot', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  it('shortens centre strip labels with the active and inactive limits the server sent', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    act(() => {
      stateListener!(
        [
          makeTab({ label: 'active', title: 'abcdefghij' }),
          makeTab({ label: 'inactive', title: 'abcdefghij', number: 2 }),
        ],
        0, 5, [], 'github-dark', 'dark', [], undefined, undefined, undefined, 4,
      );
    });
    const strip = container.querySelector<HTMLElement>('.center-strip-left')!;
    expect(within(strip).getByText('abc…')).toBeTruthy();
    expect(within(strip).getByText('abcd…')).toBeTruthy();
  }, 15_000);
});

describe('App tab rename', () => {
  beforeEach(() => {
    sendMock.mockClear();
    renameTabMock.mockClear();
    stateListener = null;
  });

  it('renames a tab via double-click', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([makeTab()], 0, 16, [], 'github-dark', 'dark', []); });
    await userEvent.dblClick(screen.getByText('janus'));
    const input = screen.getByDisplayValue('janus');
    await act(async () => { fireEvent.change(input, { target: { value: 'my project' } }); });
    await act(async () => { fireEvent.keyDown(input, { key: 'Enter' }); });
    expect(renameTabMock).toHaveBeenCalledWith(0, 'my project');
  }, 15_000);
});

describe('App reporting section callbacks', () => {
  beforeEach(() => {
    sendMock.mockClear();
    stateListener = null;
  });

  const monitorTab = makeTab({
    view: 'monitor',
    monitor: {
      suggestions: [{
        id: 's1',
        text: 'Check build output',
        command: 'npm run build',
        timestamp: Date.now(),
        persona: 'assistant',
        about: 'agent2',
      }],
      name: 'assistant',
      persona: 'assistant',
      targets: 'agent2',
      contextBytes: 0,
    },
    groupColor: '#0f0',
  });

  it('calls runSuggestion when clicking a suggestion command', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([monitorTab], 0, 16, [], 'github-dark', 'dark', []); });
    await userEvent.click(screen.getByRole('button', { name: 'npm run build' }));
    expect(sendMock).toHaveBeenCalledWith({ method: 'runSuggestion', params: { id: 's1' } });
  }, 15_000);

  it('calls rateSuggestion when clicking thumbs up', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([monitorTab], 0, 16, [], 'github-dark', 'dark', []); });
    await userEvent.click(screen.getByRole('button', { name: 'Helpful' }));
    expect(sendMock).toHaveBeenCalledWith({ method: 'rateSuggestion', params: { id: 's1', up: true } });
  }, 15_000);

  it('calls rateSuggestion when clicking thumbs down', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([monitorTab], 0, 16, [], 'github-dark', 'dark', []); });
    await userEvent.click(screen.getByRole('button', { name: 'Not helpful' }));
    expect(sendMock).toHaveBeenCalledWith({ method: 'rateSuggestion', params: { id: 's1', up: false } });
  }, 15_000);

  it('calls resetMonitorContext when clicking the reset button', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([monitorTab], 0, 16, [], 'github-dark', 'dark', []); });
    await userEvent.click(screen.getByTitle('Reset context'));
    expect(sendMock).toHaveBeenCalledWith({ method: 'resetMonitorContext', params: { name: 'janus' } });
  }, 15_000);

  it('calls monitorContextSnapshot when clicking the snapshot button', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    act(() => { stateListener!([monitorTab], 0, 16, [], 'github-dark', 'dark', []); });
    await userEvent.click(screen.getByTitle('Open context snapshot'));
    expect(sendMock).toHaveBeenCalledWith({ method: 'monitorContextSnapshot', params: { name: 'janus' } });
  }, 15_000);
});

describe('App client state collectors', () => {
  beforeEach(() => {
    registerStateCollectorMock.mockClear();
    unregisterStateCollectorMock.mockClear();
    stateListener = null;
  });

  it('registers the file-navigator selection collector on the client', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    expect(registerStateCollectorMock).toHaveBeenCalledWith(
      'fileNavigatorSelections', collectNavigatorSelections,
    );
  }, 15_000);

  it('unregisters the collector when the app unmounts', async () => {
    const { App } = await import('./App');
    const { unmount } = render(<App client={client} />);
    unmount();
    expect(unregisterStateCollectorMock).toHaveBeenCalledOnce();
  }, 15_000);
});

describe('App protocol client injection', () => {
  it('opens no WebSocket of its own, using the injected client instead', async () => {
    const socketConstructor = vi.fn();
    // Restored by re-stubbing rather than with vi.unstubAllGlobals(), which is all-or-nothing and
    // would take the module-level ResizeObserver stub above down with it.
    const realWebSocket = globalThis.WebSocket;
    vi.stubGlobal('WebSocket', socketConstructor);
    const { App } = await import('./App');

    try {
      render(<App client={client} />);
      expect(socketConstructor).not.toHaveBeenCalled();
    } finally {
      vi.stubGlobal('WebSocket', realWebSocket);
    }
  }, 15_000);
});

it('positions toasts below the connection indicator and both multi-row status panels', async () => {
  let toastListener: ((event: { from: string; message: string; color?: string }) => void) | undefined;
  const shellClient = {
    ...client,
    connectionStatus: 'reconnecting',
    onToast: (listener: typeof toastListener) => { toastListener = listener; return () => {}; },
  } as unknown as JanusClient;
  const handlers: StatusWindowHandlers = {
    visible: true, opacity: 1,
    onButtonEnter: vi.fn(), onButtonLeave: vi.fn(), onButtonClick: vi.fn(),
    onWindowEnter: vi.fn(), onWindowLeave: vi.fn(),
  };
  const tab = makeTab({
    connections: [
      { kind: 'shell', text: 'shell one' }, { kind: 'terminal', text: 'terminal two' },
    ],
    schedule: [
      { id: 'one', spec: 'every 1m', next: 'in 1m', recurring: true },
      { id: 'two', spec: 'every 2m', next: 'in 2m', recurring: true },
      { id: 'three', spec: 'every 3m', next: 'in 3m', recurring: true },
    ],
  });
  const rect = (bottom: number) => ({
    x: 0, y: 0, left: 0, top: 0, right: 0, bottom, width: 0, height: bottom, toJSON: () => ({}),
  }) as DOMRect;
  function MockStatusBounds() {
    React.useLayoutEffect(() => {
      const indicator = document.querySelector<HTMLElement>('.connection-status');
      if (indicator) indicator.getBoundingClientRect = () => rect(35);
      const panels = document.querySelectorAll<HTMLElement>('.status-panels .panel');
      for (const panel of panels) {
        const bottom = panel.querySelector('.panel-title')?.textContent === 'connections' ? 195 : 286;
        panel.getBoundingClientRect = () => rect(bottom);
      }
    }, []);
    return null;
  }
  const { container } = render(
    <AppShell dirtyPluginTabs={new Set()} tabs={[]} client={shellClient} notificationsVisible={false}>
      <div className="main">
        <StatusPanels
          connections={tab.connections}
          schedule={tab.schedule}
          connectionsWindow={handlers}
          scheduleWindow={handlers}
        />
      </div>
      <MockStatusBounds />
    </AppShell>,
  );
  act(() => toastListener?.({ from: 'janus', message: 'deploy finished' }));
  await waitFor(() => expect(container.querySelector('.toast-stack')?.getAttribute('style')).toContain('294px'));
  expect(container.querySelectorAll(':scope .status-panels .panel')).toHaveLength(2);
  expect(container.querySelectorAll(':scope .status-panels .panel-row')).toHaveLength(5);
});

it('keeps a toast while files cover the docked feed and clears it when notifications is selected', async () => {
  let toastListener: ((event: { from: string; message: string; color?: string }) => void) | undefined;
  const shellClient = {
    ...client,
    onToast: (listener: typeof toastListener) => { toastListener = listener; return () => {}; },
  } as unknown as JanusClient;
  const files = makeTab({
    label: 'files', view: 'files', dock: 'left',
    files: { root: '/tmp/project', absoluteRoot: '/tmp/project', rows: [] },
  });
  const notifications = makeTab({ label: 'notifications', view: 'notifications', dock: 'left' });
  render(
    <AppShell dirtyPluginTabs={new Set()} tabs={[files, notifications]} client={shellClient} notificationsVisible={false}>
      <div />
    </AppShell>,
  );
  act(() => toastListener?.({ from: 'janus', message: 'visible from files' }));
  expect(screen.getByText('visible from files')).toBeInTheDocument();

  fireEvent.mouseDown(screen.getByText('notifications'));

  await waitFor(() => expect(screen.queryByRole('button', { name: /visible from files/ })).toBeNull());
});
it.each(['agent', 'harness', 'ssh', 'editor', 'files'])('shows reconnection in the shell around a %s view', (view) => {
  const disconnected = { ...client, connectionStatus: 'reconnecting' } as unknown as JanusClient;
  render(<AppShell dirtyPluginTabs={new Set()} tabs={[]} client={disconnected} notificationsVisible={false}><div>{view} view</div></AppShell>);
  expect(screen.getByRole('status').textContent).toBe('Reconnecting…');
  expect(screen.getByText(`${view} view`)).toBeInTheDocument();
});

describe('App nested harness strip', () => {
  beforeEach(() => {
    sendMock.mockClear();
    terminalFocusMock.mockClear();
    stateListener = null;
  });

  function makeHarnessTab(overrides: Partial<TabView> = {}): TabView {
    const label = overrides.label ?? 'harness';
    return makeTab({
      view: 'harness',
      harness: { name: 'claude', program: 'claude', ptyId: `pty-${label}`, status: 'running' },
      ...overrides,
    });
  }

  function emit(tabs: TabView[], active: number, secondary?: number, tabNameMaxLength = 16): void {
    act(() => { stateListener!(tabs, active, tabNameMaxLength, [], 'github-dark', 'dark', [], null, secondary); });
  }

  const rootA = () => makeHarnessTab({ label: 'root-a', tabIdentity: 'id-a' });
  const childB = () => makeHarnessTab({ label: 'child-b', tabIdentity: 'id-b', parentIdentity: 'id-a' });

  it('shows the strip in each split pane body and opens from the secondary pane without a pane activation', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    const rightRoot = makeHarnessTab({ label: 'root-d', tabIdentity: 'id-d', pane: 'right' });
    const rightChild = makeHarnessTab({
      label: 'child-e', tabIdentity: 'id-e', parentIdentity: 'id-d', pane: 'right',
    });
    emit([rootA(), childB(), rightRoot, rightChild], 1, 3);

    const primaryBody = container.querySelector<HTMLElement>('[data-tab-label="child-b"]')!;
    const secondaryBody = container.querySelector<HTMLElement>('[data-tab-label="child-e"]')!;
    expect(within(primaryBody).getByRole('button', { name: 'parent:root-a' })).toBeInTheDocument();
    expect(within(secondaryBody).getByRole('button', { name: 'parent:root-d' })).toBeInTheDocument();
    expect(within(primaryBody).queryByRole('button', { name: 'parent:root-d' })).toBeNull();

    sendMock.mockClear();
    fireEvent.click(within(secondaryBody).getByRole('button', { name: 'parent:root-d' }));
    expect(sendMock).toHaveBeenCalledWith({ method: 'focusTab', params: { label: 'root-d' } });
    expect(sendMock).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'setActiveTab' }));
    expect(primaryBody.style.display).toBe('flex');
  }, 15_000);

  it('opens a provisioning child before its PTY starts', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    const provisioning = makeHarnessTab({
      label: 'provisioning-child', tabIdentity: 'id-p', parentIdentity: 'id-a',
      harness: { name: 'claude', program: 'claude', ptyId: '', status: 'provisioning' },
    });
    emit([rootA(), provisioning], 0);

    const open = screen.getByRole('button', { name: 'child:provisioning-child' });
    expect(open).toBeEnabled();
    sendMock.mockClear();
    fireEvent.click(open);
    expect(sendMock).toHaveBeenCalledWith({ method: 'focusTab', params: { label: 'provisioning-child' } });
  }, 15_000);

  it('adds a background child entry without changing the displayed harness or focus, truncating its visible name', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    const tabs = [rootA()];
    emit(tabs, 0);
    terminalFocusMock.mockClear();
    const focusBefore = document.activeElement;

    const titledChild = makeHarnessTab({
      label: 'child-b', tabIdentity: 'id-b', parentIdentity: 'id-a', title: 'a-very-long-child-name',
    });
    emit([rootA(), titledChild], 0);

    const open = screen.getByRole('button', { name: 'child:a-very-long-child-name' });
    expect(open).toHaveTextContent('child:a-very-lo…');
    expect(open).not.toHaveTextContent('a-very-long-child-name');
    expect(terminalFocusMock).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(focusBefore);
    expect(container.querySelector<HTMLElement>('[data-tab-label="root-a"]')!.style.display).toBe('flex');
    expect(container.querySelector<HTMLElement>('[data-tab-label="child-b"]')!.style.display).toBe('none');
  }, 15_000);

  it('cuts the prefix itself when the limit is shorter than the prefix', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    const grandchild = makeHarnessTab({ label: 'child-c', tabIdentity: 'id-c', parentIdentity: 'id-b' });
    emit([rootA(), childB(), grandchild], 1, undefined, 5);

    const parent = screen.getByRole('button', { name: 'parent:root-a' });
    expect(parent).toHaveTextContent('pare…');
    expect(parent).toHaveAttribute('title', 'parent:root-a');
    const child = screen.getByRole('button', { name: 'child:child-c' });
    expect(child).toHaveTextContent('chil…');
    expect(child).toHaveAttribute('title', 'child:child-c');
  }, 15_000);

  it('shows a sibling of the displayed child truncated and opens it in the same pane by its exact label', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    const sibling = makeHarnessTab({ label: 'claude-0123456789ab', tabIdentity: 'id-sib', parentIdentity: 'id-a' });
    const tabs = [rootA(), childB(), sibling];
    emit(tabs, 1);

    const open = screen.getByRole('button', { name: 'sibling:claude-0123456789ab' });
    expect(open).toHaveTextContent('sibling:claude-…');
    expect(open).not.toHaveTextContent('0123456789ab');
    expect(open).toHaveAttribute('title', 'sibling:claude-0123456789ab');
    expect(screen.getByRole('button', { name: 'parent:root-a' })).toBeInTheDocument();

    sendMock.mockClear();
    fireEvent.click(open);
    expect(sendMock).toHaveBeenCalledWith({ method: 'focusTab', params: { label: 'claude-0123456789ab' } });

    terminalFocusMock.mockClear();
    emit(tabs, 2);
    expect(terminalFocusMock).toHaveBeenCalledOnce();
    expect(container.querySelector<HTMLElement>('[data-tab-label="claude-0123456789ab"]')!.style.display).toBe('flex');
    expect(container.querySelector<HTMLElement>('[data-tab-label="child-b"]')!.style.display).toBe('none');
  }, 15_000);

  it('switches in the same pane to the destination terminal on strip open', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    const tabs = [rootA(), childB()];
    emit(tabs, 0);
    sendMock.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'child:child-b' }));
    expect(sendMock).toHaveBeenCalledWith({ method: 'focusTab', params: { label: 'child-b' } });

    terminalFocusMock.mockClear();
    emit(tabs, 1);
    expect(terminalFocusMock).toHaveBeenCalledOnce();
    expect(container.querySelector<HTMLElement>('[data-tab-label="child-b"]')!.style.display).toBe('flex');
  }, 15_000);

  it('switches to the pending question instead of the terminal when the destination has one', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    const child = makeHarnessTab({
      label: 'child-b', tabIdentity: 'id-b', parentIdentity: 'id-a',
      pendingQuestion: { id: 'q1', tab: 'child-b', kind: 'approve', question: 'Proceed?', options: ['Yes'] },
    });
    const tabs = [rootA(), child];
    emit(tabs, 0);
    fireEvent.click(screen.getByRole('button', { name: 'child:child-b' }));

    terminalFocusMock.mockClear();
    emit(tabs, 1);
    expect(terminalFocusMock).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
  }, 15_000);

  it('returns focus to the displayed terminal after a focused child close is removed', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    emit([rootA(), childB()], 0);

    const close = screen.getByRole('button', { name: 'Close child-b' });
    close.focus();
    expect(document.activeElement).toBe(close);
    sendMock.mockClear();
    fireEvent.click(close);
    expect(sendMock).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'child-b' } });

    terminalFocusMock.mockClear();
    emit([rootA()], 0);
    expect(terminalFocusMock).toHaveBeenCalledOnce();
  }, 15_000);

  it('does not steal focus after an unfocused child close is removed', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    emit([rootA(), childB()], 0);

    fireEvent.click(screen.getByRole('button', { name: 'Close child-b' }));
    expect(sendMock).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'child-b' } });

    terminalFocusMock.mockClear();
    emit([rootA()], 0);
    expect(terminalFocusMock).not.toHaveBeenCalled();
  }, 15_000);

  it('returns focus to the pending question Cancel after a focused child close', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    const pendingRoot = makeHarnessTab({
      label: 'root-a', tabIdentity: 'id-a',
      pendingQuestion: { id: 'q-a', tab: 'root-a', kind: 'approve', question: 'Proceed?', options: ['Yes'] },
    });
    emit([pendingRoot, childB()], 0);

    const close = screen.getByRole('button', { name: 'Close child-b' });
    close.focus();
    fireEvent.click(close);

    terminalFocusMock.mockClear();
    emit([pendingRoot], 0);
    expect(terminalFocusMock).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
  }, 15_000);

  it('returns focus to the pending pick question Cancel after a focused child close', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    const pendingRoot = makeHarnessTab({
      label: 'root-a', tabIdentity: 'id-a',
      pendingQuestion: {
        id: 'q-a', tab: 'root-a', kind: 'pick', question: 'Which sections?',
        choices: [{ label: 'Intro' }, { label: 'Conclusion' }],
      },
    });
    emit([pendingRoot, childB()], 0);

    const close = screen.getByRole('button', { name: 'Close child-b' });
    close.focus();
    fireEvent.click(close);

    terminalFocusMock.mockClear();
    emit([pendingRoot], 0);
    expect(terminalFocusMock).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Cancel' }));
  }, 15_000);

  it('returns focus to the secondary terminal after a focused child close on a split-pane tab with a pending question', async () => {
    const { App } = await import('./App');
    const { container } = render(<App client={client} />);
    const current = makeHarnessTab({
      label: 'root-a', tabIdentity: 'id-a',
      pendingQuestion: {
        id: 'q-a', tab: 'root-a', kind: 'pick', question: 'Which sections?',
        choices: [{ label: 'Intro' }, { label: 'Conclusion' }],
      },
    });
    const secondary = makeHarnessTab({
      label: 'root-d', tabIdentity: 'id-d', pane: 'right',
      pendingQuestion: {
        id: 'q-d', tab: 'root-d', kind: 'pick', question: 'Which sections?',
        choices: [{ label: 'Intro' }, { label: 'Conclusion' }],
      },
    });
    const secondaryChild = makeHarnessTab({
      label: 'child-e', tabIdentity: 'id-e', parentIdentity: 'id-d', pane: 'right',
    });
    emit([current, secondary, secondaryChild], 0, 1);

    const secondaryBody = container.querySelector<HTMLElement>('[data-tab-label="root-d"]')!;
    const close = within(secondaryBody).getByRole('button', { name: 'Close child-e' });
    close.focus();
    expect(document.activeElement).toBe(close);
    sendMock.mockClear();
    fireEvent.click(close);
    expect(sendMock).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'child-e' } });

    terminalFocusMock.mockClear();
    emit([current, secondary], 0, 1);
    expect(terminalFocusMock).toHaveBeenCalledOnce();
    expect(document.activeElement).not.toBe(screen.getByRole('button', { name: 'Cancel' }));
  }, 15_000);

  it('keeps the main-strip root close and Cmd+W on their existing paths', async () => {
    const { App } = await import('./App');
    render(<App client={client} />);
    const other = makeTab({ label: 'other-root' });
    emit([rootA(), childB(), other], 0);

    sendMock.mockClear();
    fireEvent.click(screen.getAllByTitle('Close tab')[0]!);
    expect(sendMock).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'root-a' } });

    sendMock.mockClear();
    fireEvent.keyDown(globalThis as unknown as Window, { key: 'w', metaKey: true });
    expect(sendMock).toHaveBeenCalledWith({ method: 'closeTab', params: { label: 'root-a' } });
  }, 15_000);
});
