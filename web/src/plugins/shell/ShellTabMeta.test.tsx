import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RemoteTargetView } from '@shared/protocol';
import type { ShellPayload } from '@shared/plugins/shell/shared';
import type { TabPluginClientCapabilities } from '../api';
import { ShellTabMeta } from './ShellTabMeta';

const payload: ShellPayload = {
  instanceKey: 'shell-1', ptyId: 'pty1', cwd: '/repo', root: '/repo', workspace: false,
  cols: 80, rows: 24, connections: [], schedule: [], hookNonce: 'a'.repeat(32),
};
const provisioningPayload: ShellPayload = {
  instanceKey: 'shell-1', cwd: '/repo', root: '/repo', workspace: true, provisioning: true,
  connections: [], schedule: [], hookNonce: 'a'.repeat(32),
};
const remote: RemoteTargetView = { address: 'ssh://build', host: 'build.example' };

function capabilities(overrides: Partial<TabPluginClientCapabilities> = {}) {
  return {
    label: 'shell-1', active: false, openFileNavigator: vi.fn(), splitAction: null,
    ...overrides,
  } as unknown as TabPluginClientCapabilities;
}

describe('ShellTabMeta transcript button', () => {
  it('draws the Open transcript button when the host supplies the opener, and opens it on click', () => {
    const openTranscript = vi.fn();
    render(<ShellTabMeta payload={payload} capabilities={capabilities({ openTranscript })} />);

    const button = screen.getByRole('button', { name: 'Open transcript' });
    expect(button).toHaveAttribute('title', 'Open transcript');
    expect(button).toHaveClass('tab-open-transcript');
    fireEvent.click(button);
    expect(openTranscript).toHaveBeenCalledOnce();
  });

  it('draws no Open transcript button when the host supplies no opener', () => {
    render(<ShellTabMeta payload={payload} capabilities={capabilities()} />);

    expect(screen.queryByRole('button', { name: 'Open transcript' })).toBeNull();
  });

  it('draws the not-recording flag when the tab is not recording', () => {
    render(<ShellTabMeta payload={payload} capabilities={capabilities({ recordingOff: true, openRecording: vi.fn() })} />);

    const flag = screen.getByTitle('not recording');
    expect(flag.tagName).toBe('SPAN');
    expect(flag).toHaveAttribute('aria-label', 'not recording');
    expect(screen.queryByRole('button', { name: 'recording' })).toBeNull();
  });

  it('places the button after the diff button and before the connections button', () => {
    render(<ShellTabMeta payload={{ ...payload, workspace: true }} capabilities={capabilities({ openTranscript: vi.fn() })} />);

    const button = screen.getByRole('button', { name: 'Open transcript' });
    expect(button.previousElementSibling).toHaveClass('tab-open-diff');
    expect(button.nextElementSibling).toHaveClass('tab-connections');
  });
});

describe('ShellTabMeta remote controls', () => {
  it('shows the host as ordinary text and the detach control for a healthy remote shell', () => {
    const remoteCapabilities = capabilities({
      remote,
      remoteSession: { state: 'active', onAction: vi.fn(async () => true) },
    });
    const { rerender } = render(<ShellTabMeta payload={payload} capabilities={remoteCapabilities} />);

    const host = screen.getByLabelText('Remote');
    expect(host).toHaveTextContent('build.example');
    expect(host).toHaveClass('tab-cwd');
    expect(host).not.toHaveClass('tab-remote-chip');
    expect(host).toHaveAttribute('title', 'Remote: ssh://build');
    expect(host.parentElement).toHaveClass('tab-meta');
    expect(screen.getByRole('button', { name: 'Detach session on build.example' })).toBeInTheDocument();
    const flags = document.querySelector('.tab-flags');
    expect(flags?.querySelector('.connection-plug')).not.toBeNull();
    expect(flags?.querySelector('.tab-recording')).not.toBeNull();
    expect(document.querySelector('.tab-meta > .connection-plug')).toBeNull();

    rerender(<ShellTabMeta payload={payload} capabilities={capabilities()} />);
    expect(screen.queryByLabelText('Remote')).not.toBeInTheDocument();
    expect(document.querySelector('.connection-plug')).toBeNull();
    expect(screen.queryByRole('button', { name: /session on/ })).not.toBeInTheDocument();
  });

  it('shows the saved host name when the launch resolved from one, keeping the full destination as its title', () => {
    const savedRemote: RemoteTargetView = { address: 'admin@devbox:/srv/proj', host: 'devbox', hostName: 'lab' };
    render(<ShellTabMeta payload={payload} capabilities={capabilities({ remote: savedRemote })} />);

    const host = screen.getByLabelText('Remote');
    expect(host).toHaveTextContent('lab');
    expect(host).toHaveAttribute('title', 'Remote: admin@devbox:/srv/proj');
  });

  it('offers attach while reconnecting and detach while healthy', () => {
    const reconnecting = capabilities({
      remote,
      remoteSession: { state: 'reconnecting', onAction: vi.fn(async () => true) },
    });
    const { rerender } = render(<ShellTabMeta payload={payload} capabilities={reconnecting} />);
    expect(screen.getByRole('button', { name: 'Attach session on build.example' })).toBeInTheDocument();

    rerender(<ShellTabMeta payload={payload} capabilities={capabilities({
      remote,
      remoteSession: { state: 'active', onAction: vi.fn(async () => true) },
    })} />);
    expect(screen.getByRole('button', { name: 'Detach session on build.example' })).toBeInTheDocument();
  });
});

describe('ShellTabMeta connections rows', () => {
  it('opens a record row through the tab-bound capability without adding a snapshot button', () => {
    const openConnection = vi.fn();
    const row = { text: 'Agent: task.md', kind: 'acp' as const, recordId: 'record-1' };
    render(<ShellTabMeta
      payload={{ ...payload, connections: [row] }}
      capabilities={capabilities({ active: true, openConnection })}
    />);

    const element = document.querySelector('.panel-row')!;
    fireEvent.click(element);

    expect(openConnection).toHaveBeenCalledWith(row);
    expect(document.querySelector('.panel-row-transcript')).toBeNull();
  });

  it('opens a supported row from the keyboard as well as the pointer', () => {
    const openConnection = vi.fn();
    const row = { text: 'acp:ask:opencode', kind: 'acp' as const, acpRef: { scope: 'tab' as const, label: 'shell-1', role: 'ask' as const } };
    render(<ShellTabMeta
      payload={{ ...payload, connections: [row] }}
      capabilities={capabilities({ active: true, openConnection })}
    />);

    const element = document.querySelector('.panel-row')!;
    fireEvent.keyDown(element, { key: 'Enter' });
    fireEvent.keyDown(element, { key: ' ' });

    expect(openConnection).toHaveBeenNthCalledWith(1, row);
    expect(openConnection).toHaveBeenNthCalledWith(2, row);
  });

  it('shows a monitor row as a plain row that opens nothing', () => {
    const openConnection = vi.fn();
    const row = { text: 'monitor:activity', kind: 'acp' as const, acpRef: { scope: 'monitor' as const, name: 'activity' } };
    render(<ShellTabMeta
      payload={{ ...payload, connections: [row] }}
      capabilities={capabilities({ active: true, openConnection })}
    />);

    const element = document.querySelector('.panel-row')!;
    fireEvent.click(element);
    fireEvent.keyDown(element, { key: 'Enter' });

    expect(element).toHaveTextContent('monitor:activity');
    expect(element).not.toHaveAttribute('role');
    expect(openConnection).not.toHaveBeenCalled();
    expect(document.querySelector('.panel-row-transcript')).toBeNull();
  });
});

describe('ShellTabMeta diff button', () => {
  it('offers the diff of this workspace and sends it through the capability', () => {
    const openDiffHere = vi.fn();
    const workspaced = { ...payload, workspace: true };
    render(<ShellTabMeta payload={workspaced} capabilities={capabilities({ openDiffHere })} />);
    const button = screen.getByRole('button', { name: 'Show diff in the workspace' });
    expect(button).toHaveAttribute('title', 'Show diff in the workspace');
    button.click();
    expect(openDiffHere).toHaveBeenCalledTimes(1);
  });

  it('offers no diff button for a shell with no workspace', () => {
    render(<ShellTabMeta payload={payload} capabilities={capabilities()} />);
    expect(screen.queryByRole('button', { name: 'Show diff in the workspace' })).not.toBeInTheDocument();
  });

  // A remote workspace's changes live on the far side, and the button reads them through the tab's
  // own channel rather than through a git on this machine.
  it('offers the diff of a remote workspace too', () => {
    const openDiffHere = vi.fn();
    render(<ShellTabMeta payload={{ ...payload, workspace: true, host: 'build.example' }} capabilities={capabilities({ openDiffHere })} />);
    const button = screen.getByRole('button', { name: 'Show diff in the workspace' });
    expect(button).toBeInTheDocument();
    button.click();
    expect(openDiffHere).toHaveBeenCalledTimes(1);
  });

  it('leaves the diff button inert while the workspace is still landing', () => {
    render(<ShellTabMeta payload={provisioningPayload} capabilities={capabilities()} />);
    const button = screen.getByRole('button', { name: 'Show diff in the workspace' });
    expect(button).toBeDisabled();
  });
});

describe('ShellTabMeta connections button', () => {
  const row = { text: 'Agent: task.md', kind: 'acp' as const, recordId: 'record-1' };

  function renderWithConnection(openConnections: () => void) {
    return render(<ShellTabMeta
      payload={{ ...payload, connections: [row] }}
      capabilities={capabilities({ active: true, openConnection: vi.fn(), openConnections })}
    />);
  }

  it('opens the connections tab on a double click of the connections button', () => {
    const openConnections = vi.fn();
    const { container } = renderWithConnection(openConnections);

    fireEvent.doubleClick(container.querySelector('.tab-connections')!);

    expect(openConnections).toHaveBeenCalledTimes(1);
  });

  it('keeps a single click as the popup toggle and does not open the connections tab', () => {
    vi.useFakeTimers();
    try {
      const openConnections = vi.fn();
      const { container } = renderWithConnection(openConnections);
      const button = container.querySelector('.tab-connections')!;

      act(() => { vi.advanceTimersByTime(5400); });
      expect(container.querySelector('.panel-row')).toBeNull();

      fireEvent.click(button);
      expect(container.querySelector('.panel-row')).not.toBeNull();
      expect(openConnections).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
