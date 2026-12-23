import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ServePayload } from '@shared/plugins/serve/shared';
import type { PluginTerminal, TabPluginClientCapabilities } from '../api';
import { useServeTerminal } from './useServeTerminal';

// A terminal whose finished rows are whatever has been written, split on newlines; the row after the
// last newline is the one the cursor sits on.
type FakeTerminal = { text: string; options: Record<string, unknown>; disposed: boolean };
const terminals: FakeTerminal[] = [];

vi.mock('@xterm/xterm', () => ({
  Terminal: class {
    text = '';
    disposed = false;
    options: Record<string, unknown>;
    constructor(options: Record<string, unknown>) {
      this.options = options;
      terminals.push(this);
    }
    loadAddon() {}
    open() {}
    dispose() { this.disposed = true; }
    write(data: string, callback?: () => void) { this.text += data; callback?.(); }
    get buffer() {
      const rows = this.text.split('\n');
      return { active: {
        baseY: 0,
        cursorY: rows.length - 1,
        getLine: (row: number) => ({ isWrapped: false, translateToString: () => rows[row] ?? '' }),
      } };
    }
    parser = { registerOscHandler: () => ({ dispose() {} }) };
    get cols() { return 100; }
    get rows() { return 30; }
  },
}));

vi.mock('@xterm/addon-fit', () => ({
  FitAddon: class { fit() {} activate() {} dispose() {} },
}));

vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });

const PAYLOAD: ServePayload = {
  instanceKey: 'serve-1', ptyId: 'pty1', cols: 80, rows: 24, directory: '/repo/site',
  displayDirectory: '$root/site', workspace: false, urlHost: 'localhost',
};

function setup(options: { payload?: ServePayload; intent?: (name: string) => Promise<unknown> } = {}) {
  let onData: (data: string) => void = () => {};
  let onExit: () => void = () => {};
  const handle: PluginTerminal = {
    write: vi.fn(), resize: vi.fn(), detach: vi.fn(),
    onExit: (handler) => { onExit = handler; },
  };
  const intent = vi.fn(options.intent ?? (async (name: string) => (
    name === 'terminal-status' ? { ptyId: 'pty1', running: true } : {}
  )));
  const capabilities = {
    intent,
    close: vi.fn(),
    attachTerminal: vi.fn(async (_ptyId: string, receive: (data: string) => void) => { onData = receive; return handle; }),
  } as unknown as TabPluginClientCapabilities;
  const containerRef = { current: document.createElement('div') };
  const rendered = renderHook(() => { useServeTerminal({ payload: options.payload ?? PAYLOAD, capabilities, containerRef }); });
  return {
    rendered, capabilities, intent, handle,
    write: (data: string) => { onData(data); },
    exit: () => { onExit(); },
  };
}

beforeEach(() => { terminals.length = 0; });

describe('useServeTerminal', () => {
  it('builds a read-only terminal and attaches to the server\'s terminal', async () => {
    const { capabilities } = setup();
    await waitFor(() => { expect(capabilities.attachTerminal).toHaveBeenCalledWith('pty1', expect.any(Function)); });
    expect(terminals[0]?.options.disableStdin).toBe(true);
  });

  it('sends one port intent once the startup line, written in two chunks, is finished', async () => {
    const { capabilities, intent, write } = setup();
    await waitFor(() => { expect(capabilities.attachTerminal).toHaveBeenCalledWith('pty1', expect.any(Function)); });
    write('Serving HTTP on 0.0.0.0 po');
    expect(intent).not.toHaveBeenCalledWith('port', expect.anything());
    write('rt 51234 (http://0.0.0.0:51234/) ...\r\n');
    write('127.0.0.1 - - "GET / HTTP/1.1" 200 -\r\n');
    expect(intent.mock.calls.filter(([name]) => name === 'port')).toEqual([['port', { port: 51_234 }]]);
  });

  it('sends no port intent when the payload already has one', async () => {
    const { capabilities, intent, write } = setup({ payload: { ...PAYLOAD, port: 8080 } });
    await waitFor(() => { expect(capabilities.attachTerminal).toHaveBeenCalledWith('pty1', expect.any(Function)); });
    write('Serving HTTP on 0.0.0.0 port 8080 (http://0.0.0.0:8080/) ...\r\n');
    expect(intent).not.toHaveBeenCalledWith('port', expect.anything());
  });

  it('reports the stop, then closes with terminalExited when the server exits', async () => {
    const { capabilities, intent, exit } = setup();
    await waitFor(() => { expect(capabilities.attachTerminal).toHaveBeenCalledWith('pty1', expect.any(Function)); });
    exit();
    expect(intent).toHaveBeenCalledWith('stopped', null);
    await waitFor(() => { expect(capabilities.close).toHaveBeenCalledWith({ terminalExited: 'pty1' }); });
  });

  it('still closes the tab when the stop report fails', async () => {
    const { capabilities, exit } = setup({
      intent: async (name) => {
        if (name === 'stopped') throw new Error('gone');
        return { ptyId: 'pty1', running: true };
      },
    });
    await waitFor(() => { expect(capabilities.attachTerminal).toHaveBeenCalledWith('pty1', expect.any(Function)); });
    exit();
    await waitFor(() => { expect(capabilities.close).toHaveBeenCalledWith({ terminalExited: 'pty1' }); });
  });

  it('closes on mount when the server is no longer running', async () => {
    const { capabilities, intent } = setup({ intent: async () => ({ ptyId: 'pty1', running: false }) });
    expect(intent).toHaveBeenCalledWith('terminal-status', { ptyId: 'pty1' });
    await waitFor(() => { expect(capabilities.close).toHaveBeenCalledWith({ terminalExited: 'pty1' }); });
  });

  it('detaches and disposes the terminal on unmount without reporting a stop', async () => {
    const { capabilities, rendered, handle, intent } = setup();
    await waitFor(() => { expect(capabilities.attachTerminal).toHaveBeenCalledWith('pty1', expect.any(Function)); });
    await waitFor(() => { expect(handle.resize).toHaveBeenCalledWith(100, 30); });
    rendered.unmount();
    expect(handle.detach).toHaveBeenCalledOnce();
    expect(terminals[0]?.disposed).toBe(true);
    expect(intent).not.toHaveBeenCalledWith('stopped', null);
  });
});
