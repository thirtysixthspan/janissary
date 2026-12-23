import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemoteChannel } from './index.js';
import type { ChannelTransport } from './types.js';
import { RemoteSqlRequests } from './sql-requests.js';
import { SqlArtifactStaging } from './sql-artifact-staging.js';
import { encodeFrame, encodeHandshake } from '../protocol.js';
import { SQL_ARTIFACT_CHUNK_BYTES, SQL_ARTIFACT_MAX_BYTES } from '../sql-frames.js';
import type { RemoteSqlArtifactChunkFrame, SqlClientFrames } from '../sql-frames.js';

const OPERATION = { action: 'schema' } as const;
const EXPORT = {
  action: 'export', query: { object: 'orders', filters: [], order: [], global: '', limit: 100, offset: 0 }, format: 'csv',
} as const;
const TARGET = { session: 'session-1', process: 'r1' };
const EXPORT_RESULT = {
  kind: 'export', requestId: 'q1', database: 'store', path: '', name: 'orders.csv', size: '8 B', rows: 2,
} as const;

function sendFixture() {
  const frames: SqlClientFrames[] = [];
  const send = (frame: SqlClientFrames): void => { frames.push(frame); };
  return { frames, send };
}

function chunk(index: number, total: number, text: string, final = index === total - 1): RemoteSqlArtifactChunkFrame {
  return {
    type: 'sql-artifact-chunk', id: 'r1', request: 'q1', index, total,
    length: Buffer.byteLength(text), bytes: Buffer.from(text).toString('base64'), final,
  };
}

async function completeTransfer(tracker: RemoteSqlRequests, process: string, request: string): Promise<string> {
  const { send } = sendFixture();
  const pending = tracker.request({ session: 'session-1', process, request }, 'store', EXPORT, send);
  tracker.resolve({ type: 'sql-reply', id: process, request, result: { ...EXPORT_RESULT, requestId: request } });
  const text = 'payload';
  tracker.acceptChunk({
    type: 'sql-artifact-chunk', id: process, request, index: 0, total: 1,
    length: Buffer.byteLength(text), bytes: Buffer.from(text).toString('base64'), final: true,
  });
  const reply = await pending;
  return (reply.result as { path: string }).path;
}

function channelFixture(session?: string) {
  const kill = vi.fn();
  const written: string[] = [];
  const transport: ChannelTransport = { id: 'pty1', write: (data) => { written.push(data); }, kill };
  const channel: RemoteChannel = new RemoteChannel(transport, {
    onTerminalData: () => {},
    onAttached: () => {},
    onFrame: () => {},
    onError: () => {},
    onClose: () => {},
    onSqlFrame: (frame) => {
      if (frame.type === 'sql-artifact-chunk') channel.requests.sqlArtifactChunk(frame);
    },
  });
  channel.receive(`${encodeHandshake(session)}\n`);
  return { channel, written, kill };
}

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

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

  it('expires a first reply after fifteen seconds and never replays the request', async () => {
    vi.useFakeTimers();
    const tracker = new RemoteSqlRequests();
    const { frames, send } = sendFixture();
    const pending = tracker.request({ ...TARGET, request: 'q1' }, 'store', OPERATION, send);

    vi.advanceTimersByTime(15_000);
    await expect(pending).resolves.toEqual({ error: 'Remote SQL request timed out.' });
    expect(frames).toHaveLength(1);
    expect(tracker.resolve({ type: 'sql-reply', id: 'r1', request: 'q1' })).toBe(false);
    expect(frames).toHaveLength(1);
  });

  it('restarts the deadline on each accepted chunk and delivers the staged path', async () => {
    vi.useFakeTimers();
    const tracker = new RemoteSqlRequests();
    const { frames, send } = sendFixture();
    const pending = tracker.request({ ...TARGET, request: 'q1' }, 'store', EXPORT, send);

    expect(tracker.resolve({ type: 'sql-reply', id: 'r1', request: 'q1', result: EXPORT_RESULT })).toBe(true);
    expect(frames[1]).toMatchObject({ type: 'sql-artifact-request', kind: 'csv', name: 'orders.csv' });
    vi.advanceTimersByTime(14_000);
    expect(tracker.acceptChunk(chunk(0, 2, 'first,'))).toBe(true);
    expect(frames[2]).toMatchObject({ type: 'sql-artifact-ack', index: 0 });
    vi.advanceTimersByTime(14_000);
    expect(tracker.acceptChunk(chunk(1, 2, 'second'))).toBe(true);

    const reply = await pending;
    expect(reply.result).toMatchObject({ name: 'orders.csv', rows: 2, size: '8 B' });
    const result = reply.result as { path: string };
    expect(result.path).toContain('janus-sql-artifact-');
    expect(existsSync(result.path)).toBe(true);
    expect(readFileSync(result.path, 'utf8')).toBe('first,second');
    rmSync(path.dirname(result.path), { recursive: true, force: true });
  });

  it('reports a stalled transfer once, discards its bytes, and ignores a late chunk', async () => {
    vi.useFakeTimers();
    const tracker = new RemoteSqlRequests();
    const { send } = sendFixture();
    const pending = tracker.request({ ...TARGET, request: 'q1' }, 'store', EXPORT, send);
    tracker.resolve({ type: 'sql-reply', id: 'r1', request: 'q1', result: EXPORT_RESULT });
    const discard = vi.spyOn(SqlArtifactStaging.prototype, 'discard');
    expect(tracker.acceptChunk(chunk(0, 2, 'first,'))).toBe(true);
    expect(discard).not.toHaveBeenCalled();

    vi.advanceTimersByTime(15_000);
    await expect(pending).resolves.toEqual({ error: 'Remote SQL request timed out.' });
    expect(discard).toHaveBeenCalledOnce();
    expect(tracker.acceptChunk(chunk(1, 2, 'late'))).toBe(false);
  });

  it('substitutes the staged path into a console report when its chunks complete', async () => {
    vi.useFakeTimers();
    const tracker = new RemoteSqlRequests();
    const { send } = sendFixture();
    const pending = tracker.request({ ...TARGET, request: 'q1' }, 'store', OPERATION, send);
    tracker.resolve({
      type: 'sql-reply', id: 'r1', request: 'q1',
      result: {
        kind: 'query', requestId: 'q1', database: 'store',
        grid: { sql: 'SELECT 1', parameters: [], columns: [], rows: [], total: 0, unfilteredTotal: 0, offset: 0, limit: 100, order: [] },
        report: { text: 'Query returned 1 row.', file: '' },
      },
    });

    expect(tracker.acceptChunk(chunk(0, 1, 'id\ttitle\n1\thello\n'))).toBe(true);
    const reply = await pending;
    const result = reply.result as { report: { file: string } };
    expect(result.report.file).toContain('janus-sql-artifact-');
    expect(readFileSync(result.report.file, 'utf8')).toBe('id\ttitle\n1\thello\n');
    rmSync(path.dirname(result.report.file), { recursive: true, force: true });
  });

  it('settles once and leaves no staged file on a duplicate or out-of-order chunk', async () => {
    const tracker = new RemoteSqlRequests();
    const { send } = sendFixture();
    const pending = tracker.request({ ...TARGET, request: 'q1' }, 'store', EXPORT, send);
    tracker.resolve({ type: 'sql-reply', id: 'r1', request: 'q1', result: EXPORT_RESULT });
    const discard = vi.spyOn(SqlArtifactStaging.prototype, 'discard');

    expect(tracker.acceptChunk(chunk(1, 2, 'second'))).toBe(false);
    await expect(pending).resolves.toEqual({ error: 'Remote SQL artifact transfer failed.' });
    expect(discard).toHaveBeenCalledWith();
    expect(tracker.acceptChunk(chunk(0, 2, 'first,'))).toBe(false);

    const next = new RemoteSqlRequests();
    const other = next.request({ ...TARGET, request: 'q1' }, 'store', EXPORT, sendFixture().send);
    next.resolve({ type: 'sql-reply', id: 'r1', request: 'q1', result: EXPORT_RESULT });
    expect(next.acceptChunk(chunk(0, 2, 'first,'))).toBe(true);
    expect(next.acceptChunk(chunk(0, 2, 'first,'))).toBe(false);
    await expect(other).resolves.toEqual({ error: 'Remote SQL artifact transfer failed.' });
  });

  it('settles a staged artifact once when the channel is lost', async () => {
    const tracker = new RemoteSqlRequests();
    const { send } = sendFixture();
    const pending = tracker.request({ ...TARGET, request: 'q1' }, 'store', EXPORT, send);
    tracker.resolve({ type: 'sql-reply', id: 'r1', request: 'q1', result: EXPORT_RESULT });
    const discard = vi.spyOn(SqlArtifactStaging.prototype, 'discard');

    tracker.settleAll();
    await expect(pending).resolves.toEqual({ error: 'Remote connection lost.' });
    expect(discard).toHaveBeenCalledOnce();
    expect(tracker.acceptChunk(chunk(0, 1, 'late'))).toBe(false);
  });

  it('discards staged work for one process without issuing a new request', async () => {
    const tracker = new RemoteSqlRequests();
    const { frames, send } = sendFixture();
    const pending = tracker.request({ ...TARGET, request: 'q1' }, 'store', EXPORT, send);
    tracker.resolve({ type: 'sql-reply', id: 'r1', request: 'q1', result: EXPORT_RESULT });
    const discard = vi.spyOn(SqlArtifactStaging.prototype, 'discard');

    tracker.discard('r1');
    await expect(pending).resolves.toEqual({ error: 'Remote connection lost.' });
    expect(discard).toHaveBeenCalledOnce();
    expect(frames.filter((frame) => frame.type === 'sql-request')).toHaveLength(1);
  });

  it('retains completed artifacts per process and discards only the named one', async () => {
    const tracker = new RemoteSqlRequests();
    const first = await completeTransfer(tracker, 'r1', 'q1');
    const second = await completeTransfer(tracker, 'r2', 'q2');
    expect(existsSync(first)).toBe(true);
    expect(existsSync(second)).toBe(true);

    tracker.discardArtifacts('r1');

    expect(existsSync(first)).toBe(false);
    expect(existsSync(second)).toBe(true);
    rmSync(path.dirname(second), { recursive: true, force: true });
  });

  it('discards every retained artifact when the channel settles', async () => {
    const tracker = new RemoteSqlRequests();
    const staged = await completeTransfer(tracker, 'r1', 'q1');
    expect(existsSync(staged)).toBe(true);

    tracker.settleAll();

    expect(existsSync(staged)).toBe(false);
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

  it('refuses an oversized artifact without killing the channel or disturbing another request', async () => {
    const { channel, written, kill } = channelFixture();
    const oversized = channel.requestSql({ ...TARGET, request: 'q1' }, 'store', EXPORT);
    const other = channel.requestSql({ ...TARGET, request: 'q2' }, 'store', OPERATION);
    channel.receive(`${encodeFrame({ type: 'sql-reply', id: 'r1', request: 'q1', result: { ...EXPORT_RESULT, requestId: 'q1' } })}\n`);
    const total = Math.ceil(SQL_ARTIFACT_MAX_BYTES / SQL_ARTIFACT_CHUNK_BYTES) + 1;
    channel.receive(`${encodeFrame({
      type: 'sql-artifact-chunk', id: 'r1', request: 'q1', index: 0, total, length: 0, bytes: '', final: false,
    })}\n`);

    await expect(oversized).resolves.toEqual({ error: 'Remote SQL artifact transfer failed.' });
    expect(kill).not.toHaveBeenCalled();
    expect(channel.attached).toBe(true);
    expect(written.some((line) => line.includes('"type":"sql-artifact-ack"'))).toBe(false);

    channel.receive(`${encodeFrame({ type: 'sql-reply', id: 'r1', request: 'q2', error: 'refused' })}\n`);
    await expect(other).resolves.toEqual({ error: 'refused' });
    expect(kill).not.toHaveBeenCalled();
  });
});
