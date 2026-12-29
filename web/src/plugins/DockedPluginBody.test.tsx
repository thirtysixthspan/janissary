import React from 'react';
import { fireEvent, render as renderBare, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TabView } from '@shared/protocol';
import type { JanusClient } from '../shared/ws/ws';
import { Sidebar } from '../Sidebar';
import { createPluginHost, type PluginHost } from './host';
import { pluginTabHostWrapper } from './PluginTabHost.fixture';
import { clientPlugin, type ClientPluginRegistration } from './registry';
import { DockedPluginBody } from './DockedPluginBody';
import { sidebarSelectionFor } from '../sidebar-selection-coordinator';

// Each case owns its registry and its failure ledger, so a fixture plugin never has to be written
// into the production map and a disabled plugin cannot leak into the next case.
let registry: Map<string, ClientPluginRegistration>;
let host: PluginHost;

// Shadows Testing Library's `render` so every call site below gets the provider without saying so.
// The sidebar is what renders the docked body, so the wrapper is how the host reaches it.
function render(ui: React.ReactElement) {
  return renderBare(ui, {
    wrapper: pluginTabHostWrapper(host),
  });
}

const acceptsAnyPayload = (value: unknown): value is unknown => value !== undefined;

function pluginTab(label: string, id: string): TabView {
  return {
    label, number: 1, dotColor: '#5b9cff', group: 1, groupColor: '#5b9cff', busy: false,
    hasUnread: false, cwd: '/tmp', connections: [], schedule: [], bufferLines: [], cmdHistory: [],
    commandQueue: [], view: 'plugin', dock: 'left', title: label,
    plugin: { id, schemaVersion: 1, payload: { text: `${label} body` } },
  };
}

// Counts mounts per plugin id, so a test can tell a re-render from a remount — the property that
// keeps a docked video playing while another sidebar entry is showing. Also surfaces what the plugin
// was handed for the capabilities the metadata row acts on, so a case can read them as the plugin
// does rather than reaching past it into the host.
function registerCountingPlugin(id: string, mounts: () => void) {
  const Plugin = ({ payload, capabilities }: {
    payload: unknown;
    capabilities: {
      active: boolean; dock: 'left' | 'right' | null;
      recording?: string; openRecording?: () => void; recordingOff?: true;
      transcript?: string; openTranscript?: () => void;
    };
  }) => {
    React.useEffect(() => { mounts(); }, []);
    return (
      <div
        data-testid={`${id}-body`}
        data-active={String(capabilities.active)}
        data-dock={String(capabilities.dock)}
        data-recording={capabilities.recording ?? ''}
        data-can-open-recording={String(capabilities.openRecording !== undefined)}
        data-recording-off={'recordingOff' in capabilities ? String(capabilities.recordingOff) : 'absent'}
        data-transcript={capabilities.transcript ?? ''}
        data-can-open-transcript={String(capabilities.openTranscript !== undefined)}
      >
        {(payload as { text: string }).text}
      </div>
    );
  };
  registry.set(id, clientPlugin(1, async () => ({ default: Plugin, isPayload: acceptsAnyPayload })));
}

beforeEach(() => {
  registry = new Map();
  host = createPluginHost(registry);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a plugin tab docked into a sidebar', () => {
  it('renders the plugin body in the sidebar', async () => {
    registerCountingPlugin('fixture', () => {});
    const client = { send: vi.fn() } as unknown as JanusClient;

    render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[pluginTab('fixture', 'fixture')]} client={client} />);

    await waitFor(() => { expect(screen.getByTestId('fixture-body')).toBeInTheDocument(); });
    expect(screen.getByTestId('fixture-body')).toHaveTextContent('fixture body');
  });

  it('shows the application picker over the docked plugin that opened it', async () => {
    registerCountingPlugin('shell', () => {});
    const client = { send: vi.fn() } as unknown as JanusClient;

    render(
      <Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[pluginTab('shell-left', 'shell')]} client={client}
        pickerSourceTab="shell-left" pickerOverlays={<div data-testid="app-picker">Theme choices</div>} />,
    );

    await waitFor(() => { expect(screen.getByTestId('shell-body')).toBeInTheDocument(); });
    expect(screen.getByTestId('app-picker').closest('.sidebar-plugin')).toHaveAttribute('data-tab-label', 'shell-left');
  });

  it('keeps every docked plugin mounted, showing only the selected one', async () => {
    const first = vi.fn();
    const second = vi.fn();
    registerCountingPlugin('first', first);
    registerCountingPlugin('second', second);
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [pluginTab('first', 'first'), pluginTab('second', 'second')];

    const { container } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    await waitFor(() => { expect(screen.getByTestId('second-body')).toBeInTheDocument(); });

    // Both bodies exist; the sidebar hides the one that is not selected rather than unmounting it.
    const frames = [...container.querySelectorAll<HTMLElement>('.sidebar-plugin')];
    expect(frames).toHaveLength(2);
    expect(frames.filter((frame) => frame.style.display === 'none')).toHaveLength(1);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
  });

  it('switches which docked plugin shows without remounting either', async () => {
    const first = vi.fn();
    const second = vi.fn();
    registerCountingPlugin('first', first);
    registerCountingPlugin('second', second);
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [pluginTab('first', 'first'), pluginTab('second', 'second')];
    const { container } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);
    await waitFor(() => { expect(screen.getByTestId('first-body')).toBeInTheDocument(); });

    fireEvent.mouseDown(container.querySelectorAll('.tab')[1]);

    await waitFor(() => {
      expect(screen.getByTestId('second-body').closest('.sidebar-plugin')).toHaveStyle({ display: 'flex' });
    });
    expect(screen.getByTestId('first-body').closest('.sidebar-plugin')).toHaveStyle({ display: 'none' });
    expect(container.querySelectorAll('.sidebar-plugin')).toHaveLength(2);
    expect(first).toHaveBeenCalledOnce();
    expect(second).toHaveBeenCalledOnce();
  });

  it('tells only the visible plugin that it is active', async () => {
    registerCountingPlugin('first', () => {});
    registerCountingPlugin('second', () => {});
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tabs = [pluginTab('first', 'first'), pluginTab('second', 'second')];

    render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={tabs} client={client} />);

    await waitFor(() => { expect(screen.getByTestId('second-body')).toBeInTheDocument(); });
    expect(screen.getByTestId('first-body')).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('second-body')).toHaveAttribute('data-active', 'false');
  });

  it('retains a hidden docked system plugin without exposing it to sidebar selection', async () => {
    const mounts = vi.fn();
    registerCountingPlugin('fixture', mounts);
    const client = { send: vi.fn() } as unknown as JanusClient;
    const coordinator = sidebarSelectionFor(client);
    const hidden = { ...pluginTab('system', 'fixture'), hidden: true as const, systemShell: true as const };
    const { container, rerender } = render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[hidden]} client={client} />);

    await waitFor(() => { expect(screen.getByTestId('fixture-body')).toBeInTheDocument(); });
    expect(screen.getByTestId('fixture-body')).toHaveAttribute('data-active', 'false');
    expect(screen.getByTestId('fixture-body').closest('.sidebar-plugin')).toHaveAttribute('inert');
    expect(container.querySelector(':scope .sidebar-left')).toHaveStyle({ display: 'none' });
    expect(container.querySelectorAll(':scope .tabstrip .tab')).toHaveLength(0);
    expect(coordinator.isSelected('system')).toBe(false);
    expect(coordinator.select('system')).toBe(false);
    expect(mounts).toHaveBeenCalledOnce();

    const revealed = { ...hidden, hidden: undefined };
    rerender(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[revealed]} client={client} />);
    expect(screen.getByTestId('fixture-body')).toHaveAttribute('data-active', 'true');
    expect(coordinator.isSelected('system')).toBe(true);
    rerender(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[{ ...revealed, hidden: true }]} client={client} />);
    expect(screen.getByTestId('fixture-body')).toHaveAttribute('data-active', 'false');
    expect(container.querySelector(':scope .sidebar-left')).toHaveStyle({ display: 'none' });
    expect(mounts).toHaveBeenCalledOnce();
  });

  // Placement is host-owned: a plugin that lays itself out for a narrow sidebar reads the side here
  // rather than measuring the frame the host renders around it.
  it('tells a docked plugin which sidebar it is in', async () => {
    registerCountingPlugin('fixture', () => {});
    const client = { send: vi.fn() } as unknown as JanusClient;

    render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[pluginTab('fixture', 'fixture')]} client={client} />);

    await waitFor(() => { expect(screen.getByTestId('fixture-body')).toBeInTheDocument(); });
    expect(screen.getByTestId('fixture-body')).toHaveAttribute('data-dock', 'left');
  });

  it('offers the host dock-cycle control above the plugin body', async () => {
    registerCountingPlugin('fixture', () => {});
    const send = vi.fn();
    const client = { send } as unknown as JanusClient;

    render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[pluginTab('fixture', 'fixture')]} client={client} />);
    await waitFor(() => { expect(screen.getByTestId('fixture-body')).toBeInTheDocument(); });
    fireEvent.click(screen.getByRole('button', { name: /move to right sidebar/i }));

    expect(send).toHaveBeenCalledWith({ method: 'setDock', params: { index: 0, dock: 'right' } });
  });

  // A tab can name a view whose payload has not arrived yet, or whose activation failed and left the
  // envelope out. Rendering a frame with no plugin in it would show an empty sidebar slot with a
  // dock-cycle header and nothing under it.
  it('renders nothing for a plugin view carrying no envelope', () => {
    const client = { send: vi.fn() } as unknown as JanusClient;
    const { plugin, ...withoutEnvelope } = pluginTab('fixture', 'fixture');
    expect(plugin).toBeDefined();

    const { container } = render(
      <DockedPluginBody
        tab={withoutEnvelope as TabView} index={0} visible client={client} onClose={vi.fn()}
      />,
    );

    expect(container.innerHTML).toBe('');
  });

  // The sidebar path reaches the same envelope the centre strip does, so a docked shell tab's
  // recording flag has to open the recording too. Reading the field off the envelope rather than
  // having each surface pass it is what stops the two from drifting apart.
  it('hands a docked plugin the recording its envelope carries', async () => {
    registerCountingPlugin('fixture', () => {});
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tab = pluginTab('devbox', 'fixture');
    tab.plugin!.recording = '/tmp/.janissary/recordings/devbox-2026.cast';

    render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[tab]} client={client} />);

    await waitFor(() => { expect(screen.getByTestId('fixture-body')).toBeInTheDocument(); });
    const body = screen.getByTestId('fixture-body');
    expect(body).toHaveAttribute('data-recording', '/tmp/.janissary/recordings/devbox-2026.cast');
    expect(body).toHaveAttribute('data-can-open-recording', 'true');
  });

  // A shell tab opened under logEnabled false draws "not recording" only if the fact survives every
  // hop from the envelope to the plugin, so this reads it where the plugin does.
  it('hands a docked plugin recordingOff when its envelope carries it', async () => {
    registerCountingPlugin('fixture', () => {});
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tab = pluginTab('devbox', 'fixture');
    tab.plugin!.recordingOff = true;

    render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[tab]} client={client} />);

    await waitFor(() => { expect(screen.getByTestId('fixture-body')).toBeInTheDocument(); });
    const body = screen.getByTestId('fixture-body');
    expect(body).toHaveAttribute('data-recording-off', 'true');
    expect(body).toHaveAttribute('data-can-open-recording', 'false');
  });

  it('omits recordingOff when its envelope does not', async () => {
    registerCountingPlugin('fixture', () => {});
    const client = { send: vi.fn() } as unknown as JanusClient;

    render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[pluginTab('fixture', 'fixture')]} client={client} />);

    await waitFor(() => { expect(screen.getByTestId('fixture-body')).toBeInTheDocument(); });
    expect(screen.getByTestId('fixture-body')).toHaveAttribute('data-recording-off', 'absent');
  });

  // The same envelope read is what lets a docked shell's Open transcript button open its transcript.
  it('hands a docked plugin the transcript its envelope carries', async () => {
    registerCountingPlugin('fixture', () => {});
    const client = { send: vi.fn() } as unknown as JanusClient;
    const tab = pluginTab('devbox', 'fixture');
    tab.plugin!.transcript = '/tmp/.janissary/transcripts/devbox-2026.txt';

    render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[tab]} client={client} />);

    await waitFor(() => { expect(screen.getByTestId('fixture-body')).toBeInTheDocument(); });
    const body = screen.getByTestId('fixture-body');
    expect(body).toHaveAttribute('data-transcript', '/tmp/.janissary/transcripts/devbox-2026.txt');
    expect(body).toHaveAttribute('data-can-open-transcript', 'true');
  });

  it('hands a docked plugin neither when its envelope carries no recording', async () => {
    registerCountingPlugin('fixture', () => {});
    const client = { send: vi.fn() } as unknown as JanusClient;

    render(<Sidebar dirtyPluginTabs={new Set()} side="left" tabs={[pluginTab('fixture', 'fixture')]} client={client} />);

    await waitFor(() => { expect(screen.getByTestId('fixture-body')).toBeInTheDocument(); });
    const body = screen.getByTestId('fixture-body');
    expect(body).toHaveAttribute('data-recording', '');
    expect(body).toHaveAttribute('data-can-open-recording', 'false');
    expect(body).toHaveAttribute('data-transcript', '');
    expect(body).toHaveAttribute('data-can-open-transcript', 'false');
  });
});
