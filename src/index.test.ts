import { assert, describe, it, expect, afterEach, vi } from 'vitest';
import { tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { WebSocket } from 'ws';
import { startServer, type RunningServer } from './index.js';
import { AgentRunManager } from './agent/manager.js';
import { staticFileServer } from './serve-static.js';
import { saveImageEdit } from './plugins/image/edit.js';
import { guardRequest } from './request-boundary.js';
import { fakeRequest, fakeResponse, loopbackReachable } from './http-test-fixture.js';
import type { ServerEvent } from './protocol.js';
import { messageBus } from './bus.js';
import { ControllerCore } from './controller.js';
import { TabPluginHost } from './plugins/host/index.js';
import { SystemShellManager } from './system-shell.js';
import { SystemScheduleManager } from './schedule/system/manager.js';
import { ScheduleManager } from './schedule/manager.js';
import { ResumeWatch } from './resume-watch.js';

const webDir = mkdtempSync(path.join(tmpdir(), 'janus-test-'));
writeFileSync(path.join(webDir, 'index.html'), '<!DOCTYPE html><html><body></body></html>');

let server: RunningServer | null = null;
afterEach(async () => { await server?.close(); server = null; });

const waitFor = (pred: () => boolean) => vi.waitFor(() => {
  if (!pred()) throw new Error('timeout');
}, { timeout: 2000, interval: 10 });

// Longer than the countdown that exits the process once the last client has gone.
const PAST_DISCONNECT_GRACE_MS = 2000;

// Broadcasts arrive as JSON-RPC notifications named by the event's former `t`; normalize a
// notification frame back to the event shape a case asserts on. Legacy reply frames (until the
// legacy path is deleted) still carry their `t` and pass through unchanged.
const serverEventOf = (frame: unknown): ServerEvent | undefined => {
  if (typeof frame !== 'object' || frame === null) return undefined;
  const f = frame as Record<string, unknown>;
  if (typeof f.method === 'string') {
    const params = typeof f.params === 'object' && f.params !== null && !Array.isArray(f.params)
      ? f.params
      : {};
    return { t: f.method, ...params } as ServerEvent;
  }
  if (typeof f.t === 'string') return frame as ServerEvent;
  return undefined;
};

const frameWithId = (frames: unknown[], id: number) => frames.find(
  (frame): frame is Record<string, unknown> =>
    typeof frame === 'object' && frame !== null && 'id' in frame && frame.id === id,
);

const collectFrames = (socket: WebSocket) => {
  const frames: unknown[] = [];
  socket.on('message', (d) => { frames.push(JSON.parse(d.toString())); });
  return {
    frames,
    events: () => frames.flatMap((frame) => {
      const event = serverEventOf(frame);
      return event === undefined ? [] : [event];
    }),
  };
};

// A WebSocket upgrade is the handshake and nothing else — there is no seam above it to drive without
// a socket, and a stubbed `ws` would only be asserting that the stub works. So the cases below ask
// whether a loopback port can be bound and connected to, and skip where the sandbox says no rather
// than weakening what they check. Where the round trip works they run against a real server.
const canReachLoopback = await loopbackReachable();

// The HTTP half needs no socket at all. The server mounts the static handler behind the request
// boundary, and these cases depend on that: a malformed path is answered 400 by the boundary rather
// than thrown out of the handler. So the handler is driven through the same wrapper the server
// mounts, not called bare — the wiring stays covered. The session token rides in the query string,
// which is how a file the app opened is fetched.
const TOKEN = 'test-token';
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
type OpenFilePath = (id: string) => string | undefined;
type OpenFileIsEditor = (id: string) => boolean;

// Nothing the app opened resolves to a file unless a case registers one.
function noFile(): string | undefined {
  // Intentionally empty: the absence is the answer.
}

const mount = (openFilePath: OpenFilePath = noFile, openFileIsEditor?: OpenFileIsEditor) =>
  guardRequest(staticFileServer({ webDir, token: TOKEN, openFilePath, openFileIsEditor }));

// The origin gate reads the `Host` header, which a loopback request always carries; without it every
// case below would be answered 403 before reaching the thing it is about.
const LOOPBACK_HOST = { host: '127.0.0.1:1234' };

const serve = async (
  url: string, init: { token?: string | null; openFilePath?: OpenFilePath; openFileIsEditor?: OpenFileIsEditor } = {},
) => {
  const token = init.token === undefined ? TOKEN : init.token;
  const path = token === null ? url : `${url}${url.includes('?') ? '&' : '?'}token=${token}`;
  const fake = fakeResponse();
  mount(init.openFilePath, init.openFileIsEditor)(fakeRequest({ url: path, headers: LOOPBACK_HOST }), fake.res);
  await fake.done;
  return fake.recorded;
};

// The status a request is answered with, for the cases that are about the status and nothing else.
const statusOf = async (url: string, init?: Parameters<typeof serve>[1]) => {
  const response = await serve(url, init);
  return response.status;
};

describe('the static file server', () => {
  it('refuses a request whose host is not loopback, before anything else', async () => {
    const fake = fakeResponse();
    mount()(fakeRequest({ url: '/', headers: { host: 'example.com' } }), fake.res);
    await fake.done;
    expect(fake.recorded.status).toBe(403);
  });

  it('serves security headers on every response', async () => {
    const response = await serve('/');
    const csp = response.headers['content-security-policy'] ?? '';
    expect(response.status).toBe(200);
    expect(response.headers['referrer-policy']).toBe('no-referrer');
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-src https: http:");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('serves the web UI\'s index for an unknown path, so an SPA route answers like a missing asset', async () => {
    const response = await serve('/some/client/route');
    expect(response.status).toBe(200);
    expect(response.body).toContain('<!DOCTYPE html>');
  });

  it('refuses an /open/ request with no token, and 404s an unregistered id with one', async () => {
    expect(await statusOf('/open/not-registered', { token: null })).toBe(403);
    expect(await statusOf('/open/not-registered')).toBe(404);
  });

  it('serves a registered id as the file it names', async () => {
    const clip = path.join(webDir, 'clip.mp4');
    writeFileSync(clip, 'bytes');
    const response = await serve('/open/1', { openFilePath: () => clip });
    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('video/mp4');
  });

  it('rechecks a registered editor reference at serve time, whatever its content type', async () => {
    const notes = path.join(webDir, 'editor-notes.md');
    writeFileSync(notes, '# heading');
    const editor = { openFilePath: () => notes, openFileIsEditor: () => true };
    const before = await serve('/open/7', editor);
    expect(before.status).toBe(200);
    expect(before.headers['content-type']).toBe('text/markdown; charset=utf-8');

    writeFileSync(notes, Buffer.from([0xff, 0xfe, 0xfd]));
    const after = await serve('/open/7', editor);
    expect(after.status).toBe(403);
    expect(after.body).toBe('Not a text file');
  });

  it('serves an SVG the image editor saved over as the PNG it now holds', async () => {
    const vector = path.join(webDir, 'vector.svg');
    writeFileSync(vector, '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="150"/>');
    const before = await serve('/open/1', { openFilePath: () => vector });
    expect(before.headers['content-type']).toBe('image/svg+xml');

    saveImageEdit(vector, `data:image/png;base64,${PNG_BASE64}`);

    const after = await serve('/open/1', { openFilePath: () => vector });
    expect(after.status).toBe(200);
    expect(after.headers['content-type']).toBe('image/png');
  });

  it('keeps the extension-derived type for a file that is not an image, whatever its bytes', async () => {
    const notes = path.join(webDir, 'notes.txt');
    writeFileSync(notes, Buffer.from(PNG_BASE64, 'base64'));
    const response = await serve('/open/1', { openFilePath: () => notes });
    expect(response.headers['content-type']).toBe('text/plain; charset=utf-8');
  });

  // A malformed path is the boundary's work, exercised through the same wrapper the server mounts,
  // so the wiring is covered and not just the guard on its own.
  it('answers 400 to an unparseable request path and keeps serving', async () => {
    expect(await statusOf('//')).toBe(400);
    expect(await statusOf('/')).toBe(200);
  });

  it('answers 400 to an /open/ path with a malformed percent escape and keeps serving', async () => {
    expect(await statusOf('/open/%E0%A4%A')).toBe(400);
    expect(await statusOf('/open/not-registered')).toBe(404);
  });

  // A sibling whose name shares the bundle directory's prefix used to slip through a character
  // prefix clamp. The component-aware boundary must keep every such path out of the asset route.
  it('never serves a file from a sibling directory sharing the bundle directory\'s prefix', async () => {
    const sibling = `${webDir}-sibling`;
    mkdirSync(sibling);
    const secret = 'SIBLING-SECRET-CONTENT';
    writeFileSync(path.join(sibling, 'secret.txt'), secret);

    const response = await serve(`/../${path.basename(sibling)}/secret.txt`);
    expect(response.status).toBe(200);
    expect(response.body).toContain('<!DOCTYPE html>');
    expect(response.body).not.toContain(secret);
  });

  it('cannot read a file outside the bundle directory through ../ segments', async () => {
    const outside = mkdtempSync(path.join(tmpdir(), 'janus-outside-'));
    const secret = 'OUTSIDE-SECRET-CONTENT';
    writeFileSync(path.join(outside, 'secret.txt'), secret);

    const response = await serve(`/../../../..${outside}/secret.txt`);
    expect(response.status).toBe(200);
    expect(response.body).toContain('<!DOCTYPE html>');
    expect(response.body).not.toContain(secret);
  });
});

describe.skipIf(!canReachLoopback)('startServer (WS + RPC + security)', () => {
  it('waits for shell preparation and recovery before starting the scheduler', async () => {
    const order: string[] = [];
    const gate = Promise.withResolvers<{ status: 'failed'; reason: Error }>();
    const run = vi.spyOn(TabPluginHost.prototype, 'runCommandResult');
    const ensure = vi.spyOn(SystemShellManager.prototype, 'ensure').mockImplementation(async () => {
      order.push('ensure-start');
      const result = await gate.promise;
      order.push('ensure-finished');
      return result;
    });
    const recover = vi.spyOn(SystemScheduleManager.prototype, 'load').mockImplementation(() => { order.push('recover'); });
    const start = vi.spyOn(ScheduleManager.prototype, 'start').mockImplementation(() => { order.push('start'); });
    const tick = vi.spyOn(SystemScheduleManager.prototype, 'tick');
    const starting = startServer({ webDir, projectDir: tmpdir() });

    try {
      await waitFor(() => ensure.mock.calls.length === 1);
      await Promise.resolve();
      expect(order).toEqual(['ensure-start']);
      expect(start).not.toHaveBeenCalled();
      expect(tick).not.toHaveBeenCalled();

      gate.resolve({ status: 'failed', reason: new Error('shell unavailable') });
      server = await starting;

      expect(order).toEqual(['ensure-start', 'ensure-finished', 'recover', 'start']);
      expect(server.port).toBeGreaterThan(0);
      expect(tick).not.toHaveBeenCalled();
      expect(run.mock.invocationCallOrder[0]).toBeLessThan(ensure.mock.invocationCallOrder[0] ?? Infinity);
      expect((ensure.mock.invocationCallOrder[0] ?? Infinity)).toBeLessThan(recover.mock.invocationCallOrder[0] ?? Infinity);
      expect((recover.mock.invocationCallOrder[0] ?? Infinity)).toBeLessThan(start.mock.invocationCallOrder[0] ?? Infinity);
    } finally {
      gate.resolve({ status: 'failed', reason: new Error('shell unavailable') });
      run.mockRestore();
      ensure.mockRestore();
      recover.mockRestore();
      start.mockRestore();
      tick.mockRestore();
    }
  });

  it('still reattaches remote sessions and listens when schedule loading and system-shell startup fail', async () => {
    const projectDir = mkdtempSync(path.join(tmpdir(), 'janus-invalid-schedules-'));
    const stateDir = path.join(projectDir, '.janissary');
    mkdirSync(stateDir);
    writeFileSync(path.join(stateDir, 'system-schedules.json'), '{invalid json');
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const ensure = vi.spyOn(SystemShellManager.prototype, 'ensure').mockResolvedValue({
      status: 'failed', reason: new Error('system shell unavailable'),
    });
    const reattach = vi.spyOn(ControllerCore.prototype, 'reattachSessions');
    const start = vi.spyOn(ScheduleManager.prototype, 'start');

    try {
      server = await startServer({ webDir, projectDir });

      expect(server.port).toBeGreaterThan(0);
      expect(stderr).toHaveBeenCalledWith(expect.stringContaining('System schedules could not load:'));
      expect(ensure).toHaveBeenCalledOnce();
      expect(start).toHaveBeenCalledOnce();
      expect(reattach).toHaveBeenCalledOnce();
      expect((start.mock.invocationCallOrder[0] ?? Infinity)).toBeLessThan(reattach.mock.invocationCallOrder[0] ?? Infinity);
    } finally {
      stderr.mockRestore();
      ensure.mockRestore();
      reattach.mockRestore();
      start.mockRestore();
    }
  });

  it('ensures the system shell after janus and still listens and restores sessions on failure', async () => {
    const order: string[] = [];
    const runSpy = vi.spyOn(TabPluginHost.prototype, 'runCommandResult');
    const load = vi.spyOn(SystemScheduleManager.prototype, 'load').mockImplementation(() => { order.push('load'); });
    const start = vi.spyOn(ScheduleManager.prototype, 'start').mockImplementation(() => { order.push('start'); });
    const ensure = vi.spyOn(SystemShellManager.prototype, 'ensure').mockImplementation(async () => {
      order.push('ensure');
      return { status: 'failed', reason: new Error('system zsh unavailable') };
    });
    const reattach = vi.spyOn(ControllerCore.prototype, 'reattachSessions').mockImplementation(function () {
      order.push('reattach');
    });

    try {
      server = await startServer({ webDir, projectDir: tmpdir() });

      expect(server.port).toBeGreaterThan(0);
      expect(order).toEqual(['ensure', 'load', 'start', 'reattach']);
      expect(runSpy.mock.invocationCallOrder[0]).toBeLessThan(ensure.mock.invocationCallOrder[0] ?? Infinity);
      expect((ensure.mock.invocationCallOrder[0] ?? Infinity)).toBeLessThan(reattach.mock.invocationCallOrder[0] ?? Infinity);
      expect(runSpy).toHaveBeenCalledOnce();
      expect(ensure).toHaveBeenCalledOnce();
      expect(load).toHaveBeenCalledOnce();
      expect(start).toHaveBeenCalledOnce();
      expect(reattach).toHaveBeenCalledOnce();
      expect((start.mock.invocationCallOrder[0] ?? Infinity)).toBeLessThan(reattach.mock.invocationCallOrder[0] ?? Infinity);
    } finally {
      runSpy.mockRestore();
      load.mockRestore();
      start.mockRestore();
      ensure.mockRestore();
      reattach.mockRestore();
    }
  });

  it('waits for controller cleanup before closing its listeners', async () => {
    const gate = Promise.withResolvers<void>();
    const shutdown = vi.spyOn(AgentRunManager.prototype, 'dispose').mockImplementation(() => gate.promise);
    server = await startServer({ webDir });

    try {
      let settled = false;
      const closing = server.close();
      void (async () => { await closing; settled = true; })();
      await Promise.resolve();
      expect(shutdown).toHaveBeenCalledOnce();
      expect(settled).toBe(false);

      gate.resolve();
      await closing;
      server = null;
    } finally {
      gate.resolve();
      shutdown.mockRestore();
    }
  });

  it('waits for controller cleanup when the requested port cannot bind', async () => {
    const blocker = http.createServer();
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve));
    const address = blocker.address();
    assert(address && typeof address !== 'string', 'expected a TCP listener');

    const gate = Promise.withResolvers<void>();
    const shutdown = vi.spyOn(AgentRunManager.prototype, 'dispose').mockImplementation(() => gate.promise);
    const starting = startServer({ webDir, port: address.port });

    try {
      await waitFor(() => shutdown.mock.calls.length === 1);
      let settled = false;
      void (async () => {
        try { await starting; } catch { settled = true; }
      })();
      await Promise.resolve();
      expect(settled).toBe(false);
      gate.resolve();
      await expect(starting).rejects.toThrow();
      expect(settled).toBe(true);
    } finally {
      gate.resolve();
      shutdown.mockRestore();
      await new Promise<void>((resolve) => blocker.close(() => resolve()));
    }
  });

  it('releases the background watchers and rethrows when the launch shell fails to open', async () => {
    const reason = new Error('no zsh');
    const run = vi.spyOn(TabPluginHost.prototype, 'runCommandResult').mockResolvedValue({ status: 'rejected', reason });
    const dispose = vi.spyOn(AgentRunManager.prototype, 'dispose');
    const stop = vi.spyOn(ResumeWatch.prototype, 'stop');
    const realOn = messageBus.on.bind(messageBus);
    const unsubscribes: ReturnType<typeof vi.fn>[] = [];
    const on = vi.spyOn(messageBus, 'on').mockImplementation((...args) => {
      const subscription = realOn(...args);
      if (args[0] !== 'system' || args[1] !== 'resumed') return subscription;
      const unsubscribe = vi.fn(subscription.unsubscribe);
      unsubscribes.push(unsubscribe);
      return { unsubscribe };
    });
    try {
      await expect(startServer({ webDir })).rejects.toThrow('could not open the launch shell');
      expect(dispose).toHaveBeenCalledOnce();
      expect(stop).toHaveBeenCalledOnce();
      expect(unsubscribes[0]).toHaveBeenCalledOnce();
    } finally {
      run.mockRestore();
      dispose.mockRestore();
      stop.mockRestore();
      on.mockRestore();
    }
  });

  it('releases the background watchers and the controller when the requested port cannot bind', async () => {
    const blocker = http.createServer();
    await new Promise<void>((resolve) => blocker.listen(0, '127.0.0.1', resolve));
    const address = blocker.address();
    assert(address && typeof address !== 'string', 'expected a TCP listener');
    const dispose = vi.spyOn(AgentRunManager.prototype, 'dispose');
    const stop = vi.spyOn(ResumeWatch.prototype, 'stop');
    try {
      await expect(startServer({ webDir, port: address.port })).rejects.toThrow();
      expect(dispose).toHaveBeenCalledOnce();
      expect(stop).toHaveBeenCalledOnce();
    } finally {
      dispose.mockRestore();
      stop.mockRestore();
      await new Promise<void>((resolve) => blocker.close(() => resolve()));
    }
  });

  it.each(['resume', 'wall-clock jump', 'idle'] as const)('applies the disconnect grace after %s', async (mode) => {
    server = await startServer({ webDir });
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
    await new Promise((resolve) => ws.once('open', resolve));
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      ws.close();
      await new Promise((resolve) => ws.once('close', resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      await vi.advanceTimersByTimeAsync(750);
      if (mode === 'resume') messageBus.emit('system', { type: 'resumed', sleptMs: 60_000 });
      else if (mode === 'wall-clock jump') vi.setSystemTime(Date.now() + 60_000);
      await vi.advanceTimersByTimeAsync(300);
      expect(exit).toHaveBeenCalledTimes(mode === 'idle' ? 1 : 0);
      await vi.advanceTimersByTimeAsync(1000);
      expect(exit).toHaveBeenCalledOnce();
      server = null;
    } finally { vi.useRealTimers(); exit.mockRestore(); }
  });

  it('extends the disconnect grace while a replacement page is loading', async () => {
    server = await startServer({ webDir });
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
    await new Promise((resolve) => ws.once('open', resolve));
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      ws.close();
      await new Promise((resolve) => ws.once('close', resolve));
      await new Promise<void>((resolve) => setImmediate(resolve));
      await vi.advanceTimersByTimeAsync(500);
      await new Promise<void>((resolve, reject) => {
        http.get(`http://127.0.0.1:${server.port}/`, (res) => { res.resume(); res.once('end', resolve); })
          .once('error', reject);
      });
      await vi.advanceTimersByTimeAsync(600);
      expect(exit).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(30_000);
      expect(exit).toHaveBeenCalledOnce();
      server = null;
    } finally { vi.useRealTimers(); exit.mockRestore(); }
  });

  it('does not arm shutdown when a resume has no disconnect countdown', async () => {
    server = await startServer({ webDir });
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      messageBus.emit('system', { type: 'resumed', sleptMs: 60_000 });
      await vi.advanceTimersByTimeAsync(2000);
      expect(exit).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); exit.mockRestore(); }
  });
  it('accepts a token-gated client and streams transcript state', async () => {
    server = await startServer({ webDir: tmpdir() });
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
    const { frames, events } = collectFrames(ws);
    await new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); });

    const hasVisibleJanus = (event: ServerEvent): event is Extract<ServerEvent, { t: 'state' }> => {
      if (event.t !== 'state') return false;
      return event.tabs.some((tab) => tab.label === 'janus' && !tab.hidden);
    };
    ws.send(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'init', params: {} }));
    try {
      await waitFor(() => events().some((event) => hasVisibleJanus(event)));
    } catch (error) {
      const diagnostic = events().map((event) => {
        if (event.t === 'state') {
          return {
            type: event.t,
            activeTab: event.activeTab,
            tabs: event.tabs.map(({ label, hidden, systemShell }) => ({ label, hidden, systemShell })),
          };
        }
        return { type: event.t };
      });
      throw new Error(`initial state timeout; observed ${JSON.stringify(diagnostic)}`, { cause: error });
    }
    const initial = events().find((event) => hasVisibleJanus(event));
    expect(initial).toBeDefined();
    const janusIndex = initial?.tabs.findIndex((tab) => tab.label === 'janus') ?? -1;
    expect(initial?.tabs[janusIndex]?.hidden).toBeFalsy();
    expect(initial?.activeTab).toBe(janusIndex);
    expect(initial?.tabs.find((tab) => tab.label === 'system')).toMatchObject({ hidden: true, systemShell: true });
    expect(frames).toContainEqual(expect.objectContaining({ jsonrpc: '2.0', method: 'state' }));

    ws.send(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'command', params: { text: 'help' } }));
    // `help` output is rendered as Markdown (see Controller.runApp), so it arrives as `markdown` lines.
    await waitFor(() => events().some((event) => {
      if (event.t !== 'state') return false;
      const janus = event.tabs.find((tab) => tab.label === 'janus');
      return janus?.bufferLines.some((line) => line.type === 'markdown') ?? false;
    }));
    ws.close();
  });

  it('replies to a complete request with completion results', async () => {
    server = await startServer({ webDir: tmpdir() });
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
    const { frames } = collectFrames(ws);
    await new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); });

    ws.send(JSON.stringify({
      jsonrpc: '2.0', id: 5, method: 'complete', params: { text: 'shell READ', cursor: 10 },
    }));
    await waitFor(() => frameWithId(frames, 5) !== undefined);
    expect(frameWithId(frames, 5)).toMatchObject({
      jsonrpc: '2.0', id: 5, result: { newInput: 'shell README.md ' },
    });
    ws.close();
  });

  it('answers invalid requests without making the socket unusable', async () => {
    server = await startServer({ webDir: tmpdir() });
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
    const { frames } = collectFrames(ws);
    await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject); });

    ws.send(JSON.stringify({ jsonrpc: '2.0', id: 60, method: 'unknown', params: {} }));
    ws.send(JSON.stringify({ t: 'rpc', id: 61, method: 'command', params: { text: 'help' } }));
    ws.send(JSON.stringify({ jsonrpc: '2.0', id: 62, method: 'command' }));
    ws.send(JSON.stringify({ jsonrpc: '2.0', id: 63, method: 'command', params: [] }));
    ws.send(JSON.stringify({
      jsonrpc: '2.0', id: 64, method: 'complete', params: { text: 'shell READ', cursor: 10 },
    }));

    await waitFor(() => frameWithId(frames, 64) !== undefined);
    expect(frameWithId(frames, 60)).toMatchObject({
      jsonrpc: '2.0', id: 60, error: { code: -32_601, message: 'Method not found' },
    });
    expect(frameWithId(frames, 61)).toMatchObject({
      jsonrpc: '2.0', id: 61, error: { code: -32_600, message: 'Invalid Request' },
    });
    expect(frameWithId(frames, 62)).toMatchObject({
      jsonrpc: '2.0', id: 62, error: { code: -32_602, message: 'Invalid command params' },
    });
    expect(frameWithId(frames, 63)).toMatchObject({
      jsonrpc: '2.0', id: 63, error: { code: -32_602, message: 'Invalid command params' },
    });
    expect(frameWithId(frames, 64)).toMatchObject({
      jsonrpc: '2.0', id: 64, result: { newInput: 'shell README.md ' },
    });
    ws.close();
  });

  // A recognized method whose params do not decode is answered rather than dropped: three methods
  // already got a named error from inside the dispatcher, and a deferred method's caller would
  // otherwise wait for a reply that never comes.
  it('answers a recognized method carrying malformed params with an error naming it', async () => {
    server = await startServer({ webDir: tmpdir() });
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
    const { frames } = collectFrames(ws);
    await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject); });

    ws.send(JSON.stringify({
      jsonrpc: '2.0', id: 65, method: 'reportLayout', params: { sidebarLeft: '240', sidebarRight: 300, tabAreaPct: 62 },
    }));

    await waitFor(() => frameWithId(frames, 65) !== undefined);
    expect(frameWithId(frames, 65)).toMatchObject({
      jsonrpc: '2.0', id: 65, error: { code: -32_602, message: 'Invalid reportLayout params' },
    });
    ws.close();
  });

  it('dispatches params as the client sent them, undeclared keys included', async () => {
    const open = vi.spyOn(ControllerCore.prototype, 'openConnectionRecord').mockImplementation(() => {});

    try {
      server = await startServer({ webDir: tmpdir() });
      const ws = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
      const { frames } = collectFrames(ws);
      await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject); });

      const params = { tab: 'one', recordId: 'record-1', undeclared: 'kept' };
      ws.send(JSON.stringify({ jsonrpc: '2.0', id: 66, method: 'openConnectionRecord', params }));

      await waitFor(() => frameWithId(frames, 66) !== undefined);
      expect(frameWithId(frames, 66)).toMatchObject({ jsonrpc: '2.0', id: 66, result: null });
      expect(open).toHaveBeenCalledExactlyOnceWith(params);
      ws.close();
    } finally {
      open.mockRestore();
    }
  });

  it('drops null and array frames and answers a later JSON-RPC call', async () => {
    server = await startServer({ webDir: tmpdir() });
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
    const frames: unknown[] = [];
    ws.on('message', (data) => { frames.push(JSON.parse(data.toString())); });
    await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject); });

    ws.send('null');
    ws.send('[{"jsonrpc":"2.0","method":"complete","params":{"text":"shell READ","cursor":10},"id":80}]');
    ws.send(JSON.stringify({
      jsonrpc: '2.0', method: 'complete', params: { text: 'shell READ', cursor: 10 }, id: 81,
    }));

    await waitFor(() => frames.some(
      (frame) => typeof frame === 'object' && frame !== null && 'id' in frame && frame.id === 81,
    ));
    const responses = frames.filter(
      (frame) => typeof frame === 'object' && frame !== null && 'jsonrpc' in frame,
    );
    expect(responses).toHaveLength(1);
    expect(responses[0]).toMatchObject({
      jsonrpc: '2.0', id: 81, result: { newInput: 'shell README.md ' },
    });
    ws.close();
  });

  it('answers an unencodable JSON-RPC result and keeps the socket open', async () => {
    const circular: Record<string, unknown> = {};
    circular.self = circular;
    const complete = vi.spyOn(ControllerCore.prototype, 'complete')
      .mockImplementation(() => circular as never);

    try {
      server = await startServer({ webDir: tmpdir() });
      const ws = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
      const frames: unknown[] = [];
      ws.on('message', (data) => { frames.push(JSON.parse(data.toString())); });
      await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject); });
      const frameWithId = (id: number) => frames.find(
        (frame) => typeof frame === 'object' && frame !== null && 'id' in frame && frame.id === id,
      );

      ws.send(JSON.stringify({
        jsonrpc: '2.0', method: 'complete', params: { text: 'shell READ', cursor: 10 }, id: 82,
      }));
      await waitFor(() => frameWithId(82) !== undefined);
      expect(frameWithId(82)).toMatchObject({
        jsonrpc: '2.0', id: 82, error: { code: -32_603 },
      });
      const failure = frameWithId(82) as { error: { message: string } } | undefined;
      expect(failure?.error.message).toContain('Converting circular structure to JSON');

      complete.mockRestore();
      ws.send(JSON.stringify({
        jsonrpc: '2.0', method: 'complete', params: { text: 'shell READ', cursor: 10 }, id: 83,
      }));
      await waitFor(() => frameWithId(83) !== undefined);
      expect(frameWithId(83)).toMatchObject({
        jsonrpc: '2.0', id: 83, result: { newInput: 'shell README.md ' },
      });
      ws.close();
    } finally {
      complete.mockRestore();
    }
  });

  it('does not call process.exit if the server is closed right after the last client disconnects', async () => {
    server = await startServer({ webDir: tmpdir() });
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
    await new Promise((res, rej) => { ws.on('open', res); ws.on('error', rej); });

    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    // Real time still passes on the fake clock, since closing the server waits on timers of its own.
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    try {
      ws.close();
      await new Promise((res) => ws.on('close', res));
      // The server hears the disconnect in the same turn or the next, and only then starts the countdown.
      await vi.waitFor(() => expect(vi.getTimerCount()).toBeGreaterThan(0));
      await server.close();
      server = null;
      await vi.advanceTimersByTimeAsync(PAST_DISCONNECT_GRACE_MS);
      expect(exitSpy).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); exitSpy.mockRestore(); }
  });

  it('keeps serving when a client reconnects after the last connection closes', async () => {
    server = await startServer({ webDir: tmpdir() });
    const first = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
    await new Promise((res, rej) => { first.on('open', res); first.on('error', rej); });
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    const frames: unknown[] = [];
    let second: WebSocket;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      first.close();
      await new Promise((res) => first.on('close', res));

      second = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
      second.on('message', (data) => { frames.push(JSON.parse(data.toString())); });
      await new Promise((res, rej) => { second.on('open', res); second.on('error', rej); });
      await vi.advanceTimersByTimeAsync(PAST_DISCONNECT_GRACE_MS);
      expect(exitSpy).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); exitSpy.mockRestore(); }

    second.send(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'init', params: {} }));
    await waitFor(() => frames.some((frame) => serverEventOf(frame)?.t === 'state'));
    expect(frames.map((frame) => serverEventOf(frame)?.t)).toContain('state');
    second.close();
  });

  it('serves plugin files with declaration-derived video MIME types', async () => {
    const projectDir = mkdtempSync(path.join(tmpdir(), 'janus-video-mime-'));
    writeFileSync(path.join(projectDir, 'clip.mp4'), Buffer.alloc(16));
    server = await startServer({ webDir, projectDir });
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/?token=${server.token}`);
    const { events } = collectFrames(ws);
    await new Promise((resolve, reject) => { ws.on('open', resolve); ws.on('error', reject); });

    ws.send(JSON.stringify({
      jsonrpc: '2.0', method: 'command', params: { text: 'open clip.mp4' },
    }));
    await waitFor(() => events().some((event) =>
      event.t === 'state' && event.tabs.some((tab) => tab.plugin?.id === 'video')));
    const state = events().findLast((event): event is Extract<ServerEvent, { t: 'state' }> =>
      event.t === 'state' && event.tabs.some((tab) => tab.plugin?.id === 'video'))!;
    const plugin = state.tabs.find((tab) => tab.plugin?.id === 'video')!.plugin!;
    const reference = (plugin.payload as { url: string }).url;
    const contentType = await new Promise<string | undefined>((resolve, reject) => {
      const request = http.get(
        `http://127.0.0.1:${server!.port}${reference}?token=${server!.token}`,
        (response) => { response.resume(); resolve(response.headers['content-type']); },
      );
      request.on('error', reject);
    });

    expect(contentType).toBe('video/mp4');
    ws.close();
  });

  it('rejects a connection with a bad token', async () => {
    server = await startServer({ webDir: tmpdir() });
    const ws = new WebSocket(`ws://127.0.0.1:${server.port}/?token=wrong`);
    const opened = await new Promise<boolean>((res) => {
      ws.on('open', () => res(true));
      ws.on('error', () => res(false));
      ws.on('unexpected-response', () => res(false));
    });
    expect(opened).toBe(false);
  });
});
