import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, Socket, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { requestParkedCapture, answerCaptureRequest } from './detach-query.js';
import { DetachedPeer } from './detach.js';
import { encodeFrame } from '../protocol.js';
import type { ServerFrame } from '../protocol-frames.js';

let root: string;

// Darwin's sockaddr_un holds 104 bytes, and listen fails with EINVAL past that: a TMPDIR deep
// enough that the peer socket path reaches the limit cannot bind one at all, so the cases that
// bind a real socket skip there and run everywhere the path fits.
const peerSocketPathTooLong = Buffer.byteLength(path.join(tmpdir(), 'jp-XXXXXX', 'peer.sock')) >= 104;

beforeEach(() => { root = mkdtempSync(path.join(tmpdir(), 'janus-detach-query-test-')); });
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

// A hand-built unix socket server, for the two cases a real `DetachedPeer` cannot produce: a
// reply written across two separate socket writes, and a peer that accepts the connection but
// never answers at all. The `jp-` prefix keeps the socket path short: darwin's `sockaddr_un`
// holds 104 bytes, and `listen` fails with EINVAL past that, which a deep TMPDIR (a nested
// workspace or CI checkout) can reach on its own once `mkdtemp` adds its six random characters.
function fakePeer(onConnect: (write: (data: string) => void) => void): { session: string; close: () => void } {
  const socketDir = mkdtempSync(path.join(tmpdir(), 'jp-'));
  const socketPath = path.join(socketDir, 'peer.sock');
  const server: Server = createServer((socket) => onConnect((data) => socket.write(data)));
  server.listen(socketPath);
  const session = randomUUID();
  mkdirSync(path.join(root, '.janissary', 'remote'), { recursive: true });
  writeFileSync(path.join(root, '.janissary', 'remote', `${session}.json`), JSON.stringify({ pid: process.pid, socket: socketPath }));
  return { session, close: () => { server.close(); rmSync(socketDir, { recursive: true, force: true }); } };
}

describe('requestParkedCapture', () => {
  it.skipIf(peerSocketPathTooLong)('resolves with the text and timestamp from a live parked peer\'s reply', async () => {
    const peer = new DetachedPeer(root, randomUUID(), vi.fn(), vi.fn(), () => ({ text: 'screen text', capturedAt: 555 }));
    await peer.start(vi.fn());
    peer.detach();
    try {
      await expect(requestParkedCapture(root, peer.session, 'r1', 'q1')).resolves.toEqual({ text: 'screen text', capturedAt: 555 });
    } finally { peer.dispose(); }
  });

  it.skipIf(peerSocketPathTooLong)('resolves the same reply when it arrives split across two socket writes', async () => {
    const frame = encodeFrame({ type: 'capture-reply', id: 'r1', request: 'q1', text: 'split screen', capturedAt: 42 });
    const line = `${frame}\n`;
    const split = Math.floor(line.length / 2);
    const peer = fakePeer((write) => {
      write(line.slice(0, split));
      setTimeout(() => write(line.slice(split)), 5);
    });
    try {
      await expect(requestParkedCapture(root, peer.session, 'r1', 'q1')).resolves.toEqual({ text: 'split screen', capturedAt: 42 });
    } finally { peer.close(); }
  });

  it('resolves undefined without throwing when the record file does not exist', async () => {
    await expect(requestParkedCapture(root, randomUUID(), 'r1', 'q1')).resolves.toBeUndefined();
  });

  it('resolves undefined without throwing when the record file is not valid JSON', async () => {
    const session = randomUUID();
    mkdirSync(path.join(root, '.janissary', 'remote'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'remote', `${session}.json`), 'not json');
    await expect(requestParkedCapture(root, session, 'r1', 'q1')).resolves.toBeUndefined();
  });

  it('resolves undefined when the record\'s socket field is not a string', async () => {
    const session = randomUUID();
    mkdirSync(path.join(root, '.janissary', 'remote'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'remote', `${session}.json`), JSON.stringify({ pid: process.pid, socket: 42 }));
    await expect(requestParkedCapture(root, session, 'r1', 'q1')).resolves.toBeUndefined();
  });

  // `null` is valid JSON, and reading `.socket` off it used to throw inside the Promise executor.
  it('resolves undefined without throwing when the record file holds null', async () => {
    const session = randomUUID();
    mkdirSync(path.join(root, '.janissary', 'remote'), { recursive: true });
    writeFileSync(path.join(root, '.janissary', 'remote', `${session}.json`), 'null');
    await expect(requestParkedCapture(root, session, 'r1', 'q1')).resolves.toBeUndefined();
  });

  it.skipIf(peerSocketPathTooLong)('resolves undefined once the ten-second timeout fires, for a peer that never answers', async () => {
    // The socket's idle timeout runs through libuv rather than the global `setTimeout` fake timers
    // patch, so this asserts the ten seconds asked for and then shortens that socket's own timer.
    const peer = fakePeer(() => { /* accepts the connection, answers nothing */ });
    const setSocketTimeout = vi.spyOn(Socket.prototype, 'setTimeout');
    try {
      const capture = requestParkedCapture(root, peer.session, 'r1', 'q1');
      expect(setSocketTimeout).toHaveBeenCalledExactlyOnceWith(10_000, expect.any(Function));
      setSocketTimeout.mock.contexts[0].setTimeout(50);
      await expect(capture).resolves.toBeUndefined();
    } finally {
      setSocketTimeout.mockRestore();
      peer.close();
    }
  });

  it.skipIf(peerSocketPathTooLong)('resolves undefined for a reply naming a different id than the one requested', async () => {
    const peer = fakePeer((write) => {
      write(`${encodeFrame({ type: 'capture-reply', id: 'someone-else', request: 'q1', text: 'x', capturedAt: 1 })}\n`);
    });
    try {
      await expect(requestParkedCapture(root, peer.session, 'r1', 'q1')).resolves.toBeUndefined();
    } finally { peer.close(); }
  });

  it.skipIf(peerSocketPathTooLong)('resolves undefined for a reply naming a different request than the one sent', async () => {
    const peer = fakePeer((write) => {
      write(`${encodeFrame({ type: 'capture-reply', id: 'r1', request: 'other-request', text: 'x', capturedAt: 1 })}\n`);
    });
    try {
      await expect(requestParkedCapture(root, peer.session, 'r1', 'q1')).resolves.toBeUndefined();
    } finally { peer.close(); }
  });
});

describe('answerCaptureRequest', () => {
  it('emits a capture-reply carrying latestCapture(id) when processes holds the live workspace', () => {
    const emitted: ServerFrame[] = [];
    const processes = { latestCapture: vi.fn(() => ({ text: 'live screen', capturedAt: 99 })) };
    answerCaptureRequest({ session: 's1', id: 'r1', request: 'q1' }, processes, root, (frame) => { emitted.push(frame); });
    expect(processes.latestCapture).toHaveBeenCalledWith('r1');
    expect(emitted).toEqual([{ type: 'capture-reply', id: 'r1', request: 'q1', text: 'live screen', capturedAt: 99 }]);
  });

  it('emits a capture-reply with no fields when processes has nothing captured for id', () => {
    const emitted: ServerFrame[] = [];
    const processes = { latestCapture: vi.fn(() => { /* nothing captured */ }) };
    answerCaptureRequest({ session: 's1', id: 'r1', request: 'q1' }, processes, root, (frame) => { emitted.push(frame); });
    expect(emitted).toEqual([{ type: 'capture-reply', id: 'r1', request: 'q1' }]);
  });

  it.skipIf(peerSocketPathTooLong)('delegates to the parked-peer query when processes is undefined, and emits its result', async () => {
    const peer = new DetachedPeer(root, randomUUID(), vi.fn(), vi.fn(), () => ({ text: 'parked screen', capturedAt: 7 }));
    await peer.start(vi.fn());
    peer.detach();
    const emitted: ServerFrame[] = [];
    try {
      answerCaptureRequest({ session: peer.session, id: 'r1', request: 'q1' }, undefined, root, (frame) => { emitted.push(frame); });
      await vi.waitFor(() => expect(emitted).toEqual([{ type: 'capture-reply', id: 'r1', request: 'q1', text: 'parked screen', capturedAt: 7 }]));
    } finally { peer.dispose(); }
  });
});

describe('DetachedPeer.setLabel', () => {
  it.skipIf(peerSocketPathTooLong)('stamps the record with the label, keeping pid, socket and version, and capture queries still reach it', async () => {
    const peer = new DetachedPeer(root, randomUUID(), vi.fn(), vi.fn(), () => ({ text: 'labeled screen', capturedAt: 3 }));
    await peer.start(vi.fn());
    const file = path.join(root, '.janissary', 'remote', `${peer.session}.json`);
    const before = JSON.parse(readFileSync(file, 'utf8')) as { pid: number; socket: string; version: number };
    peer.setLabel('foo');
    peer.detach();
    try {
      expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ pid: before.pid, socket: before.socket, label: 'foo', version: before.version });
      await expect(requestParkedCapture(root, peer.session, 'r1', 'q1')).resolves.toEqual({ text: 'labeled screen', capturedAt: 3 });
    } finally { peer.dispose(); }
  });
});
