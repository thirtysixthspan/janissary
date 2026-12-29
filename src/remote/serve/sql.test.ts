import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DatabaseGridQuery, DatabaseResultView } from '../../protocol.js';
import { initMemoryDirectory, memoryStorePath } from '../../memory/directory.js';
import { withMemoryStore } from '../../memory/with-store.js';
import { spawnPty } from '../../pty.js';
import type { ServerFrame } from '../protocol-frames.js';
import { RemoteProcesses } from './processes/index.js';
import { answerSqlRequest, releaseAllSqlStores, releaseSqlStore, settleSqlRequests } from './sql.js';
import type { RemoteSqlOperation } from '../sql-frames.js';

vi.mock('../../pty.js');

const STORE = '0b9d3f5e-6a1c-4c2e-8f7a-5d2e9b1c3a47';
const NEXT_STORE = 'e17f4b6a-2c3d-4e5f-8a9b-0c1d2e3f4a5b';

const farSide = vi.hoisted(() => ({ launch: vi.fn() }));
vi.mock('./mcp.js', () => ({
  FarSideMcp: class {
    launch = farSide.launch;
    revoke = vi.fn();
    revokeAll = vi.fn();
    dispose = vi.fn();
    linkChanged = vi.fn();
  },
}));

const QUERY: DatabaseGridQuery = { object: 'records', filters: [], global: '', order: [], limit: 10, offset: 0 };

let project: string;
let frames: ServerFrame[];
let processes: RemoteProcesses;

function request(operation: RemoteSqlOperation, id = 'r1', requestId = 'q1') {
  return { type: 'sql-request' as const, session: 'session-1', id, request: requestId, database: 'memory', operation };
}

function reply(requestId = 'q1') {
  const frame = frames.findLast((entry) => entry.type === 'sql-reply' && entry.request === requestId);
  if (frame === undefined || frame.type !== 'sql-reply') throw new Error('expected a sql-reply');
  return frame;
}

function failure(requestId = 'q1'): string | undefined {
  const answer = reply(requestId);
  return 'error' in answer ? answer.error : answer.result?.error;
}

function storedContent(): unknown {
  return withMemoryStore(STORE, false, (handle) => handle.database.prepare('SELECT content FROM records WHERE id = 1').get()?.content);
}

beforeEach(async () => {
  project = mkdtempSync(path.join(tmpdir(), 'serve-sql-'));
  initMemoryDirectory(project);
  withMemoryStore(STORE, true, (handle) => {
    handle.database.prepare(`INSERT INTO records (title, content, refs, refs_text, identifiers, created, updated)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run('note', 'handlers live in src/mcp', '[]', 'handlers live in src/mcp', '[]', 'today', 'today');
  });
  farSide.launch.mockResolvedValue({ url: 'http://127.0.0.1:1/mcp', token: 'token', memory: STORE });
  vi.mocked(spawnPty).mockReturnValue({
    id: 'pty1', program: 'opencode', write: vi.fn(), resize: vi.fn(), kill: vi.fn(),
  });
  frames = [];
  processes = new RemoteProcesses((frame) => { frames.push(frame); }, project, 'build');
  await processes.spawn({
    type: 'spawn', id: 'r1', program: 'opencode', command: 'opencode', mode: 'pty',
    harness: 'opencode', mcp: true, memory: true, cols: 80, rows: 24,
  });
});

afterEach(() => {
  releaseSqlStore('r1');
  rmSync(project, { recursive: true, force: true });
});

describe('far-side SQL against a memory store', () => {
  it('publishes readiness from the launch record, not from the client', () => {
    expect(frames).toContainEqual({ type: 'store-ready', id: 'r1', store: STORE });
    expect(processes.storeFor('r1')).toBe(STORE);
  });

  it('reads the schema and a grid from the store on the far host', () => {
    answerSqlRequest(request({ action: 'schema' }), processes, (frame) => { frames.push(frame); });
    const schema = reply('q1').result as Extract<DatabaseResultView, { kind: 'schema' }>;
    expect(schema.objects.map((object) => object.name)).toContain('records');

    answerSqlRequest(request({ action: 'query', query: QUERY }, 'r1', 'q2'), processes, (frame) => { frames.push(frame); });
    const grid = reply('q2').result as Extract<DatabaseResultView, { kind: 'query' }>;
    const content = grid.grid.columns.indexOf('content');
    expect(grid.grid.rows[0]?.cells[content]?.text).toBe('handlers live in src/mcp');
  });

  it('writes a grid edit and an allowed console statement to that store', () => {
    answerSqlRequest(request({ action: 'query', query: QUERY }), processes, (frame) => { frames.push(frame); });
    const grid = reply().result as Extract<DatabaseResultView, { kind: 'query' }>;
    const key = grid.grid.rows[0]?.key;
    expect(key).toBeDefined();

    answerSqlRequest(request({ action: 'updateCell', row: key ?? '', column: 'content', value: 'edited in the grid' }, 'r1', 'q2'), processes, (frame) => { frames.push(frame); });
    expect(failure('q2')).toBeUndefined();
    expect(storedContent()).toBe('edited in the grid');

    answerSqlRequest(request({ action: 'run', sql: "UPDATE records SET content = 'written in the console' WHERE id = 1", returnsRows: false }, 'r1', 'q3'), processes, (frame) => { frames.push(frame); });
    expect(failure('q3')).toBeUndefined();
    expect(storedContent()).toBe('written in the console');
  });

  it('refuses an unrelated, exited, or memory-less process before opening a store', () => {
    answerSqlRequest(request({ action: 'schema' }, 'other'), processes, (frame) => { frames.push(frame); });
    expect(failure()).toMatch(/No live memory store/u);

    const withoutMemory = new RemoteProcesses(vi.fn(), project, 'build');
    withoutMemory.spawn({
      type: 'spawn', id: 'plain', program: 'opencode', command: 'opencode', mode: 'pty',
      harness: 'opencode', cols: 80, rows: 24,
    });
    answerSqlRequest(request({ action: 'schema' }, 'plain'), withoutMemory, (frame) => { frames.push(frame); });
    expect(failure()).toMatch(/No live memory store/u);
  });

  it('refuses a store whose file disappeared and withdraws its readiness', () => {
    const storeFile = memoryStorePath(STORE);
    rmSync(storeFile);
    answerSqlRequest(request({ action: 'schema' }), processes, (frame) => { frames.push(frame); });

    expect(failure()).toBe(`No memory store "${STORE}".`);
    expect(reply().result).toBeUndefined();
    expect(existsSync(storeFile)).toBe(false);
    expect(processes.storeFor('r1')).toBeUndefined();
    expect(processes.states()[0]?.store).toBeUndefined();
    expect(frames.at(-1)).toEqual({ type: 'session-state-result', processes: processes.states() });
  });

  it('refuses a console statement that attaches another database before that file exists', () => {
    const second = path.join(project, 'second.sqlite');
    answerSqlRequest(request({
      action: 'run',
      sql: `ATTACH DATABASE '${second}' AS other; CREATE TABLE other.t (id INTEGER);`,
      returnsRows: false,
    }), processes, (frame) => { frames.push(frame); });

    expect(failure()).toBeDefined();
    expect(existsSync(second)).toBe(false);
  });

  it('refuses extension loading through the console', () => {
    answerSqlRequest(request({ action: 'run', sql: "SELECT load_extension('/tmp/anything')", returnsRows: false }), processes, (frame) => { frames.push(frame); });
    expect(failure()).toBeDefined();
  });

  it('releases the handle on exit and opens a fresh store when the process id is reused', async () => {
    withMemoryStore(NEXT_STORE, true, (handle) => {
      handle.database.prepare(`INSERT INTO records (title, content, refs, refs_text, identifiers, created, updated)
        VALUES (?, ?, ?, ?, ?, ?, ?)`).run('second', 'from the second harness', '[]', 'from the second harness', '[]', 'today', 'today');
    });
    const close = vi.spyOn(DatabaseSync.prototype, 'close');
    try {
      answerSqlRequest(request({ action: 'query', query: QUERY }), processes, (frame) => { frames.push(frame); });
      expect(failure()).toBeUndefined();
      close.mockClear();

      const onExit = vi.mocked(spawnPty).mock.calls[0]?.[3] as { onExit: (id: string, code: number) => void };
      onExit.onExit('pty1', 0);
      expect(close).toHaveBeenCalledTimes(1);
      expect(processes.states()).toEqual([]);

      answerSqlRequest(request({ action: 'schema' }, 'r1', 'q2'), processes, (frame) => { frames.push(frame); });
      expect(failure('q2')).toMatch(/No live memory store/u);
      expect(close).toHaveBeenCalledTimes(1);

      farSide.launch.mockResolvedValue({ url: 'http://127.0.0.1:1/mcp', token: 'token', memory: NEXT_STORE });
      await processes.spawn({
        type: 'spawn', id: 'r1', program: 'opencode', command: 'opencode', mode: 'pty',
        harness: 'opencode', mcp: true, memory: true, cols: 80, rows: 24,
      });
      answerSqlRequest(request({ action: 'query', query: QUERY }, 'r1', 'q3'), processes, (frame) => { frames.push(frame); });
      expect(failure('q3')).toBeUndefined();
      const grid = reply('q3').result as Extract<DatabaseResultView, { kind: 'query' }>;
      const content = grid.grid.columns.indexOf('content');
      expect(grid.grid.rows[0]?.cells[content]?.text).toBe('from the second harness');
      expect(close).toHaveBeenCalledTimes(1);
    } finally { close.mockRestore(); }
  });

  it('settles an answering request before releasing its store', async () => {
    const close = vi.spyOn(DatabaseSync.prototype, 'close');
    try {
      let settling: Promise<void> | undefined;
      answerSqlRequest(request({ action: 'schema' }), processes, (frame) => {
        frames.push(frame);
        settling ??= settleSqlRequests();
      });
      expect(settling).toBeDefined();
      expect(close).not.toHaveBeenCalled();

      await settling;
      releaseAllSqlStores();
      expect(close).toHaveBeenCalledTimes(1);
    } finally { close.mockRestore(); }
  });
});
