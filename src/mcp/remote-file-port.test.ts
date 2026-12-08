import path from 'node:path';
import { readFileSync } from 'node:fs';
import {
  afterEach, describe, expect, it, vi,
} from 'vitest';
import type { Managers } from '../managers.js';
import type { ClientFrame } from '../remote/protocol-frames.js';
import type { NavigatorListener } from '../remote/channel/types.js';
import type { RemoteChannel } from '../remote/channel/index.js';
import {
  clearRemoteFileCache, initRemoteFileCache, materializeRemoteFile,
} from '../file-navigator/remote/file-cache.js';
import { ENDED_REASON } from '../file-navigator/remote/port-requests.js';
import { notify } from '../notifications/index.js';
import { saveFile } from '../editor/save.js';
import {
  remoteFileToolPort, releaseRemoteFileToolPort, releaseRemoteFileToolPortOnClose,
} from './remote-file-port.js';

vi.mock('../notifications/index.js', () => ({ notify: vi.fn() }));

const ROOT = '/remote/ws';

function fakeChannel(attached = true) {
  const sent: ClientFrame[] = [];
  const listeners = new Map<string, NavigatorListener>();
  const state = { attached };
  const channel = {
    get attached() { return state.attached; },
    attachNavigator: (id: string, listener: NavigatorListener) => { listeners.set(id, listener); },
    detachNavigator: (id: string) => { listeners.delete(id); },
    send: (frame: ClientFrame) => { sent.push(frame); },
  } as unknown as RemoteChannel;
  const reply = (session: string, request: string, result: unknown) => {
    listeners.get(session)?.onReply({ type: 'filesystem-reply', session, request, result });
  };
  const writeRequest = () => {
    const request = sent.findLast((frame) => frame.type === 'filesystem-request');
    if (request?.type !== 'filesystem-request' || request.operation !== 'write-file') {
      throw new Error('No write-file request was sent.');
    }
    return request;
  };
  return { channel, sent, listeners, state, reply, writeRequest };
}

type FakeChannel = ReturnType<typeof fakeChannel>;

function fakeManagers(channels: Record<string, FakeChannel>, openPaths = new Map<string, string>()) {
  const editorTab = { label: 'build', editor: { url: '/open/open-1' } };
  return {
    tab: {
      byLabel: (label: string) => channels[label] === undefined ? undefined : { label, remote: {} },
      tabs: [editorTab],
      cur: () => ({ label: 'janus' }),
      editorTabByUrl: () => editorTab,
      openFilePath: (id: string) => openPaths.get(id),
    },
    editorWatch: { markSaved: vi.fn(), watch: vi.fn() },
    remote: {
      entryOf: (label: string) => channels[label] === undefined ? undefined : {
        closed: false,
        workspaceDir: ROOT,
        address: { destination: 'devbox' },
        workspaceLabel: 'claude',
      },
      get: (label: string) => channels[label]?.channel,
      readyOf: (label: string) => channels[label] === undefined ? undefined : Promise.resolve(ROOT),
      workspaceOf: () => ROOT,
      projectedChildOf: vi.fn(),
    },
  } as unknown as Managers;
}

function waitForOpen(channel: FakeChannel) {
  return vi.waitFor(() => expect(channel.sent.some((frame) => frame.type === 'filesystem-open')).toBe(true));
}

afterEach(() => {
  releaseRemoteFileToolPort('build');
  releaseRemoteFileToolPort('review');
  clearRemoteFileCache();
  vi.mocked(notify).mockClear();
});

describe('remote MCP file-tool port release', () => {
  it('drops the map entry and detaches the navigator listener when a harness channel ended', async () => {
    const build = fakeChannel();
    const managers = fakeManagers({ build });
    const first = remoteFileToolPort(managers, 'build');
    expect(first).toBeDefined();
    expect(build.listeners.has('mcp-build')).toBe(true);
    await waitForOpen(build);

    build.state.attached = false;
    first?.port.onClose();
    releaseRemoteFileToolPortOnClose('build');

    expect(build.listeners.has('mcp-build')).toBe(false);
    const replacement = remoteFileToolPort(managers, 'build');
    await waitForOpen(build);
    expect(replacement).toBeDefined();
    expect(replacement).not.toBe(first);
  });

  it('keeps a still-attached shared channel port able to write back after the harness closes', async () => {
    const build = fakeChannel();
    const managers = fakeManagers({ build });
    const tool = remoteFileToolPort(managers, 'build');
    await waitForOpen(build);

    releaseRemoteFileToolPortOnClose('build');

    expect(build.listeners.has('mcp-build')).toBe(true);
    const write = tool?.port.writeFile(ROOT, 'notes.txt', Buffer.from('x'));
    await vi.waitFor(() => expect(build.sent.some((frame) => frame.type === 'filesystem-request')).toBe(true));
    const request = build.writeRequest();
    build.reply('mcp-build', request.request, { ok: true });
    await expect(write).resolves.toEqual({ ok: true });
  });

  it('reuses the original port and listener when the harness label is reattached on a shared channel', async () => {
    initRemoteFileCache(path.join(process.cwd(), 'temp'));
    const build = fakeChannel();
    const managers = fakeManagers({ build });
    const tool = remoteFileToolPort(managers, 'build');
    expect(tool).toBeDefined();
    await waitForOpen(build);
    const file = materializeRemoteFile(
      { destination: 'devbox', workspaceRoot: ROOT, workspaceLabel: 'claude' },
      'notes.txt',
      Buffer.from('remote'),
      {
        filesystem: tool!.port, root: ROOT, relPath: 'notes.txt', label: 'build',
        authorizedRoot: ROOT, sourceId: 'build',
      },
    );
    managers.tab.openFilePath = (id: string) => id === 'open-1' ? file : undefined;

    releaseRemoteFileToolPortOnClose('build');

    const reattached = remoteFileToolPort(managers, 'build');
    expect(reattached).toBe(tool);
    expect(build.listeners.size).toBe(1);
    expect(build.listeners.has('mcp-build')).toBe(true);

    const save = saveFile(managers, '/open/open-1', 'changed');
    await vi.waitFor(() => expect(build.sent.some((frame) => frame.type === 'filesystem-request')).toBe(true));
    const request = build.writeRequest();
    build.reply('mcp-build', request.request, { ok: true });
    await expect(save).resolves.toBeUndefined();
    expect(readFileSync(file, 'utf8')).toBe('changed');
  });

  it('ignores a close for a label with no port', () => {
    expect(() => releaseRemoteFileToolPortOnClose('unknown')).not.toThrow();
  });

  it('keeps the ended-connection save refusal and cached copy for an editor on the released port', async () => {
    initRemoteFileCache(path.join(process.cwd(), 'temp'));
    const build = fakeChannel();
    const managers = fakeManagers({ build });
    const tool = remoteFileToolPort(managers, 'build');
    expect(tool).toBeDefined();
    await waitForOpen(build);
    const file = materializeRemoteFile(
      { destination: 'devbox', workspaceRoot: ROOT, workspaceLabel: 'claude' },
      'notes.txt',
      Buffer.from('remote'),
      {
        filesystem: tool!.port, root: ROOT, relPath: 'notes.txt', label: 'build',
        authorizedRoot: ROOT, sourceId: 'build',
      },
    );
    managers.tab.openFilePath = (id: string) => id === 'open-1' ? file : undefined;
    tool!.port.onClose();
    releaseRemoteFileToolPortOnClose('build');

    await expect(saveFile(managers, '/open/open-1', 'changed')).rejects.toThrow(ENDED_REASON);
    expect(vi.mocked(notify)).toHaveBeenCalledWith(
      managers, 'file-operation', 'build', expect.stringContaining(ENDED_REASON),
    );
    expect(readFileSync(file, 'utf8')).toBe('remote');
  });

  it('leaves an unrelated harness port usable when another harness closes', async () => {
    const build = fakeChannel();
    const review = fakeChannel();
    const channels = { build, review };
    const managers = fakeManagers(channels);
    const closed = remoteFileToolPort(managers, 'build');
    const survivor = remoteFileToolPort(managers, 'review');
    await waitForOpen(review);
    await waitForOpen(build);

    build.state.attached = false;
    closed?.port.onClose();
    releaseRemoteFileToolPortOnClose('build');

    expect(survivor).toBeDefined();
    expect(review.listeners.has('mcp-review')).toBe(true);
    const write = survivor?.port.writeFile(ROOT, 'notes.txt', Buffer.from('x'));
    await vi.waitFor(() => expect(review.sent.some((frame) => frame.type === 'filesystem-request')).toBe(true));
    const request = review.writeRequest();
    review.reply('mcp-review', request.request, { ok: true });
    await expect(write).resolves.toEqual({ ok: true });
  });

  it('still disposes a stale port when the channel is replaced', async () => {
    const old = fakeChannel();
    const next = fakeChannel();
    const channels = { build: old };
    const managers = fakeManagers(channels);
    const first = remoteFileToolPort(managers, 'build');
    expect(first).toBeDefined();
    await waitForOpen(old);

    channels.build = next;
    const second = remoteFileToolPort(managers, 'build');
    await waitForOpen(next);

    expect(second).not.toBe(first);
    expect(old.listeners.has('mcp-build')).toBe(false);
    expect(next.listeners.has('mcp-build')).toBe(true);
  });
});
