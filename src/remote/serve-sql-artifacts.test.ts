import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CAPTURE_REPLY_TIMEOUT_MS } from './channel/capture.js';
import type { ServerFrame } from './protocol-frames.js';
import {
  ackSqlArtifact, cancelSqlArtifacts, emitSqlResult, SQL_ARTIFACT_TIMEOUT_MS, startSqlArtifact,
} from './serve-sql-artifacts.js';
import { SQL_ARTIFACT_CHUNK_BYTES, type RemoteSqlArtifactRequestFrame } from './sql-frames.js';

let dir = '';
afterEach(() => {
  cancelSqlArtifacts();
  vi.useRealTimers();
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = '';
});

function fixture(name: string, contents: string) {
  dir = mkdtempSync(path.join(tmpdir(), 'janus-sql-artifact-test-'));
  const file = path.join(dir, name);
  writeFileSync(file, contents);
  const frames: ServerFrame[] = [];
  const emit = (frame: ServerFrame): void => { frames.push(frame); };
  return { file, frames, emit };
}

const chunks = (frames: ServerFrame[]) => frames.filter((frame) => frame.type === 'sql-artifact-chunk');

describe('far-side SQL artifact serving', () => {
  it('shares the near-side capture deadline', () => {
    expect(SQL_ARTIFACT_TIMEOUT_MS).toBe(CAPTURE_REPLY_TIMEOUT_MS);
  });

  it('withholds the peer path and keeps a console file marker', () => {
    const { file, frames, emit } = fixture('orders.csv', 'id,title\r\n1,hello\r\n');
    emitSqlResult('r1', {
      kind: 'export', requestId: 'q1', database: 'memory',
      path: file, name: 'orders.csv', size: '18 B', rows: 1,
    }, emit);
    expect(frames[0]).toMatchObject({
      type: 'sql-reply', id: 'r1', request: 'q1',
      result: { kind: 'export', path: '', name: 'orders.csv', rows: 1 },
    });
    expect(JSON.stringify(frames)).not.toContain(file);
  });

  it('sends bounded ordered chunks only after each acknowledgement', async () => {
    const contents = 'x'.repeat(SQL_ARTIFACT_CHUNK_BYTES + 32);
    const { file, frames, emit } = fixture('orders.csv', contents);
    emitSqlResult('r1', {
      kind: 'export', requestId: 'q1', database: 'memory',
      path: file, name: 'orders.csv', size: '64 kB', rows: 1,
    }, emit);
    void startSqlArtifact({
      type: 'sql-artifact-request', session: 'session-1', id: 'r1',
      request: 'q1', kind: 'csv', name: 'orders.csv',
    }, emit);

    await vi.waitFor(() => expect(chunks(frames)).toHaveLength(1));
    expect(chunks(frames)[0]).toMatchObject({ index: 0, total: 2, length: SQL_ARTIFACT_CHUNK_BYTES, final: false });
    expect(chunks(frames)).toHaveLength(1);

    ackSqlArtifact({ type: 'sql-artifact-ack', session: 'session-1', id: 'r1', request: 'q1', index: 0 });
    await vi.waitFor(() => expect(chunks(frames)).toHaveLength(2));
    expect(chunks(frames)[1]).toMatchObject({ index: 1, total: 2, length: 32, final: true });
    const received = chunks(frames).map((frame) => Buffer.from(frame.bytes, 'base64').toString('utf8')).join('');
    expect(received).toBe(contents);

    ackSqlArtifact({ type: 'sql-artifact-ack', session: 'session-1', id: 'r1', request: 'q1', index: 1 });
  });

  it('refuses an artifact request whose kind does not match the stored answer', async () => {
    const { file, frames, emit } = fixture('result.txt', 'rows');
    emitSqlResult('r1', {
      kind: 'query', requestId: 'q2', database: 'memory',
      grid: { sql: 'SELECT 1', parameters: [], columns: [], rows: [], total: 0, unfilteredTotal: 0, offset: 0, limit: 100, order: [] },
      report: { text: 'Query returned 1 row.', file },
    }, emit);
    expect(frames[0]).toMatchObject({
      type: 'sql-reply', result: { kind: 'query', report: { text: 'Query returned 1 row.', file: '' } },
    });
    void startSqlArtifact({
      type: 'sql-artifact-request', session: 'session-1', id: 'r1',
      request: 'q2', kind: 'csv', name: 'result.txt',
    }, emit);
    await vi.waitFor(() => expect(chunks(frames)).toHaveLength(0));
  });

  it('expires an unacknowledged transfer and leaves nothing to restart', async () => {
    vi.useFakeTimers();
    const contents = 'x'.repeat(SQL_ARTIFACT_CHUNK_BYTES + 1);
    const { file, frames, emit } = fixture('orders.csv', contents);
    emitSqlResult('r1', {
      kind: 'export', requestId: 'q1', database: 'memory',
      path: file, name: 'orders.csv', size: '64 kB', rows: 1,
    }, emit);
    const request: RemoteSqlArtifactRequestFrame = {
      type: 'sql-artifact-request', session: 'session-1', id: 'r1',
      request: 'q1', kind: 'csv', name: 'orders.csv',
    };
    const started = startSqlArtifact(request, emit);

    await vi.waitFor(() => expect(chunks(frames)).toHaveLength(1));
    await vi.advanceTimersByTimeAsync(SQL_ARTIFACT_TIMEOUT_MS);
    await started;
    expect(chunks(frames)).toHaveLength(1);

    await startSqlArtifact(request, emit);
    expect(chunks(frames)).toHaveLength(1);
  });

  it('stops offering a cached artifact after fifteen seconds without a request', async () => {
    vi.useFakeTimers();
    const { file, frames, emit } = fixture('orders.csv', 'payload');
    emitSqlResult('r1', {
      kind: 'export', requestId: 'q1', database: 'memory',
      path: file, name: 'orders.csv', size: '7 B', rows: 1,
    }, emit);

    await vi.advanceTimersByTimeAsync(SQL_ARTIFACT_TIMEOUT_MS);
    await startSqlArtifact({
      type: 'sql-artifact-request', session: 'session-1', id: 'r1',
      request: 'q1', kind: 'csv', name: 'orders.csv',
    }, emit);
    expect(chunks(frames)).toHaveLength(0);
  });

  it('restarts the inactivity window on every accepted acknowledgement', async () => {
    vi.useFakeTimers();
    const contents = 'x'.repeat(SQL_ARTIFACT_CHUNK_BYTES * 2 + 32);
    const { file, frames, emit } = fixture('orders.csv', contents);
    emitSqlResult('r1', {
      kind: 'export', requestId: 'q1', database: 'memory',
      path: file, name: 'orders.csv', size: '128 kB', rows: 1,
    }, emit);
    const started = startSqlArtifact({
      type: 'sql-artifact-request', session: 'session-1', id: 'r1',
      request: 'q1', kind: 'csv', name: 'orders.csv',
    }, emit);

    await vi.waitFor(() => expect(chunks(frames)).toHaveLength(1));
    await vi.advanceTimersByTimeAsync(14_000);
    ackSqlArtifact({ type: 'sql-artifact-ack', session: 'session-1', id: 'r1', request: 'q1', index: 0 });
    await vi.waitFor(() => expect(chunks(frames)).toHaveLength(2));
    await vi.advanceTimersByTimeAsync(14_000);
    ackSqlArtifact({ type: 'sql-artifact-ack', session: 'session-1', id: 'r1', request: 'q1', index: 1 });
    await vi.waitFor(() => expect(chunks(frames)).toHaveLength(3));
    ackSqlArtifact({ type: 'sql-artifact-ack', session: 'session-1', id: 'r1', request: 'q1', index: 2 });
    await started;
    expect(chunks(frames).map((frame) => frame.index)).toEqual([0, 1, 2]);
  });

  it('cancels a cached artifact for one process and leaves the other process its own', async () => {
    const { file, frames, emit } = fixture('orders.csv', 'payload');
    const result = {
      kind: 'export', requestId: 'q1', database: 'memory',
      path: file, name: 'orders.csv', size: '7 B', rows: 1,
    } as const;
    emitSqlResult('r1', result, emit);
    emitSqlResult('r2', result, emit);

    cancelSqlArtifacts('r1');
    await startSqlArtifact({
      type: 'sql-artifact-request', session: 'session-1', id: 'r1',
      request: 'q1', kind: 'csv', name: 'orders.csv',
    }, emit);
    expect(chunks(frames)).toHaveLength(0);

    const other = startSqlArtifact({
      type: 'sql-artifact-request', session: 'session-1', id: 'r2',
      request: 'q1', kind: 'csv', name: 'orders.csv',
    }, emit);
    await vi.waitFor(() => expect(chunks(frames)).toHaveLength(1));
    ackSqlArtifact({ type: 'sql-artifact-ack', session: 'session-1', id: 'r2', request: 'q1', index: 0 });
    await other;
  });
});
