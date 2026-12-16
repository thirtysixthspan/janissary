import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { JanusClient } from '../shared/ws/ws';
import { createPluginClientCapabilities, ModelSearchInput, nextListSelection, spliceIntoTextarea } from './api';
import * as clientApi from './api';
import { nextListSelection as sharedNextListSelection } from '../shared/list-selection';
import { spliceIntoTextarea as sharedSpliceIntoTextarea } from '../shared/command-bar/textarea-splice';
import { ModelSearchInput as sharedModelSearchInput } from '../shared/model-search/ModelSearchInput';
import { useLatestRef as sharedUseLatestRef } from '../shared/useLatestRef';
import { createPluginHost, type PluginHost } from './host';

function makeClient(request?: () => Promise<unknown>) {
  const send = vi.fn();
  const value = {
    send,
    request: vi.fn(request ?? (async () => ({ ok: true, value: { done: true } }))),
  } as unknown as JanusClient;
  return { client: value, send };
}

// A fresh host per case is what the failure ledger's scope now is: the two deduplication cases below
// share one within their own case, which is exactly the thing they assert.
let host: PluginHost;
beforeEach(() => { host = createPluginHost(); });

describe('createPluginClientCapabilities', () => {
  it('sends the tab-scoped RPC the diff button names', () => {
    const { client, send } = makeClient();
    const capabilities = createPluginClientCapabilities({ host, pluginId: 'shell', label: 'shell-1', client, active: true, dock: null, onClose: vi.fn() });
    capabilities.openDiffHere?.();
    expect(send).toHaveBeenCalledWith({ method: 'openDiffFor', params: { label: 'shell-1' } });
  });

  it('omits the removed v2 client surfaces from the v3 API', () => {
    const { client } = makeClient();
    const capabilities = createPluginClientCapabilities({ host, pluginId: 'shell', label: 'shell-1', client, active: true, dock: null, onClose: vi.fn() });
    expect(capabilities).not.toHaveProperty('launchShellHere');
    expect(clientApi).not.toHaveProperty('useAcpResponse');
  });

  it('opens the New schedule dialog by sending the bare schedule command', () => {
    const { client, send } = makeClient();
    const capabilities = createPluginClientCapabilities({ host, pluginId: 'schedules', label: 'schedules', client, active: true, dock: null, onClose: vi.fn() });
    capabilities.openScheduleLaunch?.();
    expect(send).toHaveBeenCalledWith({ method: 'command', params: { text: 'schedule' } });
  });

  it('opens the calling plugin tab\'s ACP transcript', () => {
    const { client, send } = makeClient();
    const capabilities = createPluginClientCapabilities({ host, pluginId: 'launcher', label: 'launcher-2', client, active: true, dock: 'right', onClose: vi.fn() });
    capabilities.openAcpTranscript?.();
    expect(send).toHaveBeenCalledWith({
      method: 'openAcpTranscript',
      params: { acpRef: { scope: 'tab', label: 'launcher-2', role: 'ask' } },
    });
  });

  it('opens a popup row\'s connection through the tab-bound RPC', () => {
    const { client, send } = makeClient();
    const capabilities = createPluginClientCapabilities({ host, pluginId: 'shell', label: 'shell-1', client, active: true, dock: null, onClose: vi.fn() });

    capabilities.openConnection?.({ text: 'Agent: task.md', kind: 'acp', recordId: 'record-1' });
    capabilities.openConnection?.({ text: 'acp:tell:opencode', kind: 'acp', acpRef: { scope: 'tab', label: 'shell-1', role: 'tell' } });

    expect(send).toHaveBeenNthCalledWith(1, {
      method: 'openConnectionRecord', params: { tab: 'shell-1', recordId: 'record-1' },
    });
    expect(send).toHaveBeenNthCalledWith(2, {
      method: 'openConnectionRecord', params: { tab: 'shell-1', acpRef: { scope: 'tab', label: 'shell-1', role: 'tell' } },
    });
  });

  it('authorizes a terminal attachment against the owning tab before listening', async () => {
    const { client, send } = makeClient(async () => ({ ok: true, value: true }));
    const attachPty = vi.fn(() => vi.fn());
    Object.assign(client, { attachPty, onPtyExit: vi.fn(() => vi.fn()) });
    const capabilities = createPluginClientCapabilities({ host, pluginId: 'shell', label: 'shell-1', client, active: true, dock: null, onClose: vi.fn() });
    const onData = vi.fn();
    const terminal = await capabilities.attachTerminal?.('pty1', onData);
    terminal?.write('echo hello');
    terminal?.resize(120, 40);
    expect(client.request).toHaveBeenCalledWith({
      method: 'pluginTerminalAttach', params: { id: 'pty1', tab: 'shell-1' },
    });
    expect(attachPty).toHaveBeenCalledWith('pty1', onData);
    expect(send).toHaveBeenNthCalledWith(1, { method: 'ptyInput', params: { id: 'pty1', data: 'echo hello', tab: 'shell-1' } });
    expect(send).toHaveBeenNthCalledWith(2, { method: 'ptyResize', params: { id: 'pty1', cols: 120, rows: 40, tab: 'shell-1' } });
  });

  it('refuses to attach to a terminal owned by another tab', async () => {
    const { client } = makeClient(async () => ({ ok: true, value: false }));
    const attachPty = vi.fn();
    Object.assign(client, { attachPty });
    const capabilities = createPluginClientCapabilities({ host, pluginId: 'shell', label: 'shell-1', client, active: true, dock: null, onClose: vi.fn() });
    await expect(capabilities.attachTerminal?.('pty2', vi.fn())).rejects.toThrow('terminal does not belong');
    expect(attachPty).not.toHaveBeenCalled();
  });

  it('builds an authenticated resource URL from the session token', () => {
    history.replaceState(null, '', '/?token=s3cr3t%2Ftoken');
    const { client } = makeClient();
    const capabilities = createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: true, dock: null, onClose: vi.fn() });
    expect(capabilities.resourceUrl('/open/abc')).toBe('/open/abc?token=s3cr3t%2Ftoken');
  });

  it('sends an empty token when the page has none, rather than omitting the parameter', () => {
    history.replaceState(null, '', '/');
    const { client } = makeClient();
    expect(createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: true, dock: null, onClose: vi.fn() }).resourceUrl('/open/abc'))
      .toBe('/open/abc?token=');
  });

  it('binds every intent to its own tab label and returns the result', async () => {
    const { client } = makeClient(async () => ({ ok: true, value: { name: 'clip.shot-1.png' } }));
    const capabilities = createPluginClientCapabilities({ host, pluginId: 'video', label: 'video-2', client, active: true, dock: null, onClose: vi.fn() });

    await expect(capabilities.intent('capture-frame', { dataUrl: 'data:image/png;base64,AA==' }))
      .resolves.toEqual({ name: 'clip.shot-1.png' });
    expect(client.request).toHaveBeenCalledWith({
      method: 'pluginIntent',
      params: {
        tab: 'video-2', intent: 'capture-frame', payload: { dataUrl: 'data:image/png;base64,AA==' },
      },
    });
  });

  it('rejects when the server answers an intent with no result', async () => {
    const { client } = makeClient(async () => ({ ok: false }));
    await expect(createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: true, dock: null, onClose: vi.fn() }).intent('capture-frame', {}))
      .rejects.toThrow('Plugin intent "capture-frame" failed');
  });

  it('preserves the server error when an intent is refused', async () => {
    const { client } = makeClient(async () => ({ ok: false, error: 'Plugin tab "bug-repro" not found' }));
    await expect(createPluginClientCapabilities({ host, pluginId: 'shell', label: 'bug-repro', client, active: true, dock: null, onClose: vi.fn() }).intent('cwd', '/remote/work'))
      .rejects.toThrow('Plugin tab "bug-repro" not found');
  });

  it('reports a failure against its own tab label', () => {
    const { client, send } = makeClient();
    createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: true, dock: null, onClose: vi.fn() }).reportFailure('chunk rejected');
    expect(send).toHaveBeenCalledWith({
      method: 'pluginFailed', params: { tab: 'video', reason: 'chunk rejected' },
    });
  });

  // The plugin is disabled for the session on the first report and the server closes its tabs, so a
  // second report — from another of its tabs, or from a component still finishing its own work —
  // would race that teardown rather than tell the server anything it does not already know.
  it('sends only the first report for a plugin, across every tab it owns', () => {
    const { client, send } = makeClient();
    createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: true, dock: null, onClose: vi.fn() }).reportFailure('render exploded');
    createPluginClientCapabilities({ host, pluginId: 'video', label: 'video-2', client, active: true, dock: null, onClose: vi.fn() }).reportFailure('render exploded too');
    expect(send).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledWith({
      method: 'pluginFailed', params: { tab: 'video', reason: 'render exploded' },
    });
  });

  it('keeps one plugin\'s failure from silencing another\'s', () => {
    const { client, send } = makeClient();
    createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: true, dock: null, onClose: vi.fn() }).reportFailure('render exploded');
    createPluginClientCapabilities({ host, pluginId: 'other', label: 'other', client, active: true, dock: null, onClose: vi.fn() }).reportFailure('chunk rejected');
    expect(send).toHaveBeenCalledTimes(2);
  });

  // A plugin tab stays mounted while hidden, so the host — not the plugin's own DOM — is what says
  // whether the tab is the visible one.
  it('reports the host\'s answer for whether this tab is active', () => {
    const { client } = makeClient();
    expect(createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: true, dock: null, onClose: vi.fn() }).active).toBe(true);
    expect(createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: false, dock: null, onClose: vi.fn() }).active).toBe(false);
  });

  // Placement is host-owned too: a plugin laying itself out for a narrow sidebar reads it here
  // rather than measuring the frame the host renders around it.
  it('reports which sidebar the tab is docked into, and null in the centre', () => {
    const { client } = makeClient();
    expect(createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: true, dock: null, onClose: vi.fn() }).dock).toBeNull();
    expect(createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: true, dock: 'left', onClose: vi.fn() }).dock).toBe('left');
    expect(createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: true, dock: 'right', onClose: vi.fn() }).dock).toBe('right');
  });

  // Close is a callback rather than a rendered control, because a plugin body hosting a cross-origin
  // surface has to answer for the browser-level close the host's own shortcut never sees.
  it('closes this tab through the host callback it was built with', () => {
    const { client } = makeClient();
    const close = vi.fn();
    createPluginClientCapabilities({ host, pluginId: 'page', label: 'page', client, active: true, dock: null, onClose: close }).close();
    expect(close).toHaveBeenCalledOnce();
  });

  // A plugin rendering markdown of its own opens a clicked link the way the transcript does, so the
  // same link goes to the same place wherever it was rendered.
  it('opens a web link and edits a file and line link, as the transcript does', () => {
    const { client, send } = makeClient();
    const capabilities = createPluginClientCapabilities({ host, pluginId: 'shell', label: 'shell-1', client, active: true, dock: null, onClose: vi.fn() });
    capabilities.openLink?.('https://example.com/docs');
    capabilities.openLink?.('src/foo.ts:42');
    expect(send).toHaveBeenNthCalledWith(1, { method: 'command', params: { text: 'open https://example.com/docs' } });
    expect(send).toHaveBeenNthCalledWith(2, { method: 'command', params: { text: 'edit src/foo.ts:42' } });
  });

  it('opens nothing for a link the application does not open', () => {
    const { client, send } = makeClient();
    createPluginClientCapabilities({ host, pluginId: 'shell', label: 'shell-1', client, active: true, dock: null, onClose: vi.fn() }).openLink?.('#section');
    expect(send).not.toHaveBeenCalled();
  });

  it('offers no split action when the host did not supply one', () => {
    const { client } = makeClient();
    expect(createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: true, dock: null, onClose: vi.fn() }).splitAction).toBeNull();
  });

  // The host builds the control; this module only carries it. Passing a plain sentinel rather than
  // an element is the point — the contract is exercised here without React in the room at all.
  it('carries the host\'s split action through untouched', () => {
    const { client } = makeClient();
    const action = 'a control the host rendered';
    expect(createPluginClientCapabilities({ host, pluginId: 'video', label: 'video', client, active: true, dock: null, onClose: vi.fn(), splitAction: action }).splitAction)
      .toBe(action);
  });

  it('supplies the transcript path and opens it by this tab\'s label', () => {
    const { client, send } = makeClient();
    const capabilities = createPluginClientCapabilities({
      host, pluginId: 'shell', label: 'shell-1', client, active: true, dock: null, onClose: vi.fn(),
      transcript: '/repo/.janissary/transcripts/shell-1.txt',
    });
    expect(capabilities.transcript).toBe('/repo/.janissary/transcripts/shell-1.txt');
    capabilities.openTranscript?.();
    expect(send).toHaveBeenCalledWith({ method: 'openTranscriptFileFor', params: { label: 'shell-1' } });
  });

  it('supplies neither the transcript nor its opener when there is no transcript path', () => {
    const { client } = makeClient();
    const capabilities = createPluginClientCapabilities({
      host, pluginId: 'shell', label: 'shell-1', client, active: true, dock: null, onClose: vi.fn(),
    });
    expect(capabilities.transcript).toBeUndefined();
    expect(capabilities.openTranscript).toBeUndefined();
  });
});

// Every plugin record list reaches its Arrow/Home/End rule through this surface, so it must be the
// one shared rule rather than a copy that could drift from it.
describe('nextListSelection', () => {
  it('publishes the shared list-selection rule itself', () => {
    expect(nextListSelection).toBe(sharedNextListSelection);
    expect(nextListSelection(3, 2, 'ArrowDown')).toBe(2);
  });
});

describe('ModelSearchInput', () => {
  it('publishes the shared model-search input itself', () => {
    expect(ModelSearchInput).toBe(sharedModelSearchInput);
  });
});

describe('useLatestRef', () => {
  it('publishes the shared latest-value hook itself', () => {
    expect(clientApi.useLatestRef).toBe(sharedUseLatestRef);
  });
});

describe('spliceIntoTextarea', () => {
  it('publishes the shared command-bar caret insertion itself', () => {
    expect(spliceIntoTextarea).toBe(sharedSpliceIntoTextarea);
  });
});
