import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RemoteTargetView } from '@shared/protocol';
import type { ServePayload } from '@shared/plugins/serve/shared';
import type * as Api from '../api';
import { tryCopyText, type TabPluginClientCapabilities } from '../api';
import { ServeTab } from './ServeTab';
import { ServeTabMeta } from './ServeTabMeta';

vi.mock('../api', async (importOriginal) => ({
  ...await importOriginal<typeof Api>(),
  tryCopyText: vi.fn(),
}));

vi.mock('@xterm/xterm', () => ({
  Terminal: class {
    options: Record<string, unknown>;
    constructor(options: Record<string, unknown>) { this.options = options; }
    loadAddon() {}
    open() {}
    dispose() {}
    write() {}
    buffer = { active: { baseY: 0, cursorY: 0, getLine: () => {} } };
    parser = { registerOscHandler: () => ({ dispose() {} }) };
    cols = 80;
    rows = 24;
  },
}));
vi.mock('@xterm/addon-fit', () => ({ FitAddon: class { fit() {} activate() {} dispose() {} } }));
vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });

const PAYLOAD: ServePayload = {
  instanceKey: 'serve-1', ptyId: 'pty1', cols: 80, rows: 24, directory: '/repo/.janissary/workspace/alpha/site',
  displayDirectory: '$workspace/alpha/site', workspace: true, urlHost: 'localhost',
};
const KNOWN: ServePayload = { ...PAYLOAD, port: 8080 };
const remote: RemoteTargetView = { address: 'ssh://devbox', host: 'devbox' };

function capabilities(overrides: Partial<TabPluginClientCapabilities> = {}) {
  return {
    label: 'serve', active: true, dock: null, splitAction: null,
    intent: vi.fn(async () => ({})), close: vi.fn(),
    ...overrides,
  } as unknown as TabPluginClientCapabilities;
}

beforeEach(() => { vi.mocked(tryCopyText).mockReset(); });
afterEach(() => { vi.useRealTimers(); });

describe('ServeTabMeta', () => {
  it('shows the remote host, the URL and the served directory, in that order', () => {
    const { container } = render(<ServeTabMeta payload={{ ...KNOWN, urlHost: 'devbox' }} capabilities={capabilities({ remote })} />);
    const texts = [...container.querySelectorAll('.tab-cwd')].map((element) => element.textContent);
    expect(texts).toEqual(['devbox', 'http://devbox:8080', '$workspace/alpha/site']);
  });

  it('omits the URL and its three buttons until the port is known', () => {
    render(<ServeTabMeta payload={PAYLOAD} capabilities={capabilities()} />);
    expect(screen.queryByText(/^http:/)).toBeNull();
    for (const name of ['Open in page tab', 'Open in browser', 'Copy URL']) {
      expect(screen.queryByRole('button', { name })).toBeNull();
    }
    expect(screen.getByText('$workspace/alpha/site')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Workspaced' })).toBeInTheDocument();
  });

  it('sends the page and external intents from their buttons', () => {
    const caps = capabilities();
    render(<ServeTabMeta payload={KNOWN} capabilities={caps} />);
    fireEvent.click(screen.getByRole('button', { name: 'Open in page tab' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open in browser' }));
    expect(caps.intent).toHaveBeenCalledWith('page', null);
    expect(caps.intent).toHaveBeenCalledWith('external', null);
    expect(screen.getByRole('button', { name: 'Open in browser' })).toHaveAttribute('title', 'Open in browser');
  });

  it('copies the URL and reads Copied URL for a moment', async () => {
    vi.mocked(tryCopyText).mockResolvedValue(true);
    vi.useFakeTimers();
    render(<ServeTabMeta payload={KNOWN} capabilities={capabilities()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy URL' }));
    await act(async () => { await Promise.resolve(); });
    expect(tryCopyText).toHaveBeenCalledWith('http://localhost:8080');
    expect(screen.getByRole('button', { name: 'Copied URL' })).toHaveAttribute('title', 'Copied URL');
    act(() => { vi.advanceTimersByTime(1500); });
    expect(screen.getByRole('button', { name: 'Copy URL' })).toBeInTheDocument();
  });

  it('changes nothing when the copy fails', async () => {
    vi.mocked(tryCopyText).mockResolvedValue(false);
    render(<ServeTabMeta payload={KNOWN} capabilities={capabilities()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy URL' }));
    await waitFor(() => { expect(tryCopyText).toHaveBeenCalledWith('http://localhost:8080'); });
    expect(screen.queryByRole('button', { name: 'Copied URL' })).toBeNull();
  });

  it('draws the recording flag and the Open transcript button as the shell row does', () => {
    const openTranscript = vi.fn();
    render(<ServeTabMeta payload={KNOWN} capabilities={capabilities({ recordingOff: true, openTranscript })} />);
    expect(screen.getByTitle('not recording')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open transcript' }));
    expect(openTranscript).toHaveBeenCalledOnce();
  });
});

describe('ServeTab', () => {
  it('renders the row over a terminal body with no command bar and no text entry', () => {
    const { container } = render(<ServeTab payload={KNOWN} capabilities={capabilities()} />);
    expect(container.querySelector('.serve-body')).not.toBeNull();
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});
