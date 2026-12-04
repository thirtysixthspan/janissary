import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemoteChannel } from './index.js';
import type { ChannelTransport } from './types.js';
import { RemoteSqlRequests } from './sql-requests.js';
import { encodeFrame, encodeHandshake } from '../protocol.js';
import type { RemoteSqlRequestFrame } from '../sql-frames.js';

const OPERATION = { action: 'schema' } as const;
const TARGET = { session: 'session-1', process: 'r1' };

function sendFixture() {
  const frames: RemoteSqlRequestFrame[] = [];
  const send = (frame: RemoteSqlRequestFrame): void => { frames.push(frame); };
  return { frames, send };
}

function channelFixture(session?: string) {
  const kill = vi.fn();
  const written: string[] = [];
  const transport: ChannelTransport = { id: 'pty1', write: (data) => { written.push(data); }, kill };
  const channel = new RemoteChannel(transport, {
    onTerminalData: () => {},
    onAttached: () => {},
    onFrame: () => {},
    onError: () => {},
    onClose: () => {},
  });
  channel.receive(`${encodeHandshake(session)}\n`);
  return { channel, written, kill };
}

afterEach(() => { vi.useRealTimers(); });

describe('RemoteSqlRequests', () => {
  it('echoes the caller\'s correlation id and settles the matching reply once', async () => {
    const tracker = new RemoteSqlRequests();
    const { frames, send } = sendFixture();
    const first = tracker.request({ ...TARGET, request: 'q1' }, 'store', OPERATION, send);
    const second = tracker.request({ ...TARGET, request: 'q2' }, 'store', OPERATION, send);

    expect(frames.map((frame) => frame.request)).toEqual(['q1', 'q2']);
    expect(frames[0]).toMatchObject({ type: 'sql-request', id: 'r1', session: 'session-1', database: 'store' });
    expect(tracker.resolve({ type: 'sql-reply', id: 'r1', request: 'q2' })).toBe(true);
    expect(tracker.resolve({ type: 'sql-reply', id: 'r1', request: 'q2', error: 'late' })).toBe(false);
    await expect(second).resolves.toEqual({});
    expect(tracker.resolve({ type: 'sql-reply', id: 'r1', request: 'q1', error: 'refused' })).toBe(true);
    await expect(first).resolves.toEqual({ error: 'refused' });
  });

  it('leaves a lost write result uncertain instead of replaying it', async () => {
    const tracker = new RemoteSqlRequests();
    const { frames, send } = sendFixture();
    const write = tracker.request({ ...TARGET, request: 'q1' }, 'store', { action: 'run', sql: 'UPDATE t', returnsRows: false }, send);

    tracker.settleAll();
    expect(tracker.resolve({ type: 'sql-reply', id: 'r1', request: 'q1', error: 'write result lost' })).toBe(false);
    await expect(write).resolves.toEqual({ error: 'Remote connection lost.' });
    expect(frames).toHaveLength(1);
  });

  it('mints a request id when the caller does not supply one', () => {
    const tracker = new RemoteSqlRequests();
    const { frames, send } = sendFixture();
    void tracker.request(TARGET, 'store', OPERATION, send);

    expect(frames[0]?.request).toMatch(/^[0-9a-f-]{36}$/u);
  });

  it('discards a reply that arrives after settlement and settles all on loss', async () => {
    const tracker = new RemoteSqlRequests();
    const { send } = sendFixture();
    const pending = tracker.request({ ...TARGET, request: 'q1' }, 'store', OPERATION, send);

    tracker.settleAll();
    expect(tracker.resolve({ type: 'sql-reply', id: 'r1', request: 'q1' })).toBe(false);
    await expect(pending).resolves.toEqual({ error: 'Remote connection lost.' });
  });
});

describe('RemoteChannel SQL settlement', () => {
  it.each(['close', 'disconnect', 'finish', 'closed'] as const)('settles a waiting SQL request on %s', async (terminal) => {
    const { channel } = channelFixture();
    const pending = channel.requestSql(TARGET, 'store', OPERATION);

    channel[terminal]();

    await expect(pending).resolves.toEqual({ error: expect.any(String) });
  });

  it('settles a waiting SQL request when the transport drops a session', async () => {
    const session = '00000000-0000-4000-8000-000000000001';
    const { channel } = channelFixture(session);
    channel.receive(`${encodeFrame({ type: 'attach-result', accepted: true })}\n`);
    const pending = channel.requestSql(TARGET, 'store', OPERATION);

    channel.closed();

    await expect(pending).resolves.toEqual({ error: 'Remote connection lost.' });
  });

  it('routes a sql-reply to the waiting request and writes the sql-request frame', async () => {
    const { channel, written } = channelFixture();
    const pending = channel.requestSql({ ...TARGET, request: 'q1' }, 'store', OPERATION);
    expect(JSON.parse(written[0] ?? '')).toMatchObject({ type: 'sql-request', id: 'r1', request: 'q1' });

    channel.receive(`${encodeFrame({ type: 'sql-reply', id: 'r1', request: 'q1', error: 'refused' })}\n`);
    await expect(pending).resolves.toEqual({ error: 'refused' });
  });
});
