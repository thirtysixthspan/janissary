import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { initDbDir, closeAllConnections, removeDatabaseFile, dbPath, listOpenConnections } from '../connections.js';
import { runDatabaseCommand } from './index.js';
import { CONSOLE_ROW_LIMIT } from './console-read.js';
import { DatabaseBrowser } from './browser.js';
import { DatabaseBrowserState, RESULT_LIMIT } from './browser-state.js';
import type { DatabaseGridQuery } from '../protocol.js';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

let project: string;
let minted: number;

beforeEach(() => {
  project = mkdtempSync(path.join(tmpdir(), 'janus-browser-'));
  initDbDir(project);
  minted = 0;
});

// The request id is minted by the plugin and echoed back, so nothing on this side issues one any
// more — a test that wants a fresh address takes the next of its own, standing in for the plugin.
function nextId(): string {
  minted += 1;
  return `t${minted}`;
}

afterEach(() => {
  closeAllConnections();
  rmSync(project, { recursive: true, force: true });
  vi.restoreAllMocks();
});

const SHOP = `
  CREATE TABLE orders (id INTEGER PRIMARY KEY, status TEXT);
  INSERT INTO orders (status) VALUES ('paid'), ('open');
  CREATE TABLE logs (line TEXT);
`;

// A read no longer materializes a database, so a test that wants a schema creates one first — which
// is the order a user is in, and the only one `db sqlite query` ever allowed either.
function seeded(browser: DatabaseBrowser, sql = SHOP): void {
  browser.create('shop', nextId());
  browser.run('shop', nextId(), sql, false);
}

// A path-backed database is seeded directly, the way a file that already exists on disk arrives:
// outside the name registry the browser's name branch uses.
function seededPath(name: string, sql = SHOP): string {
  const file = path.join(project, name);
  const database = new DatabaseSync(file);
  try { database.exec(sql); } finally { database.close(); }
  return file;
}

describe('DatabaseBrowserState', () => {
  it('records an answer and publishes it newest first', () => {
    const state = new DatabaseBrowserState();
    state.record({ kind: 'schema', requestId: 'q1', database: 'a', objects: [] });
    state.record({ kind: 'schema', requestId: 'q2', database: 'a', objects: [] });
    expect(state.results().map((result) => result.requestId)).toEqual(['q2', 'q1']);
  });

  it('caps the published answers and drops the oldest', () => {
    const state = new DatabaseBrowserState();
    for (let i = 0; i < RESULT_LIMIT + 5; i++) {
      state.record({ kind: 'schema', requestId: `q${i}`, database: 'a', objects: [] });
    }
    const results = state.results();
    expect(results).toHaveLength(RESULT_LIMIT);
    expect(results[0]?.requestId).toBe(`q${RESULT_LIMIT + 4}`);
    expect(results.some((result) => result.requestId === 'q0')).toBe(false);
  });

  it('publishes a failure as an error rather than as an empty success', () => {
    const state = new DatabaseBrowserState();
    state.record({ kind: 'schema', requestId: 'q1', database: 'a', objects: [], error: 'Query error: no such table' });
    expect(state.results()[0]).toMatchObject({ error: 'Query error: no such table' });
  });

  it('forgets everything it published on dispose', () => {
    const state = new DatabaseBrowserState();
    state.record({ kind: 'schema', requestId: 'q1', database: 'a', objects: [] });
    state.clear();
    expect(state.results()).toEqual([]);
  });
});

describe('DatabaseBrowser', () => {
  it('answers a schema read with every object, tables first', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    const requestId = nextId();
    browser.schema('shop', requestId);
    const answer = browser.view().results.find((result) => result.requestId === requestId);
    expect(answer?.kind).toBe('schema');
    if (answer?.kind !== 'schema') return;
    expect(answer.objects.map((object) => `${object.kind}:${object.name}`)).toEqual(['table:logs', 'table:orders']);
    expect(answer.objects[1]?.writable).toBe(true);
    expect(answer.objects[0]?.writable).toBe(false);
    browser.dispose();
  }, 30_000);

  it('creates a database that does not exist and answers with its empty object list', () => {
    const browser = new DatabaseBrowser();
    const requestId = nextId();
    browser.create('fresh', requestId);
    const answer = browser.view().results.find((result) => result.requestId === requestId);
    expect(answer).toEqual({ kind: 'schema', requestId, database: 'fresh', objects: [] });
    expect(browser.view().databases.map((ref) => `${ref.name}:${ref.exists}`)).toContain('fresh:true');
    browser.dispose();
  });

  // A file that is not a database opens without complaint; the first read is what throws. Letting that
  // escape took the whole `sql` plugin down, so each read records it as an answer about the file.
  describe('a database file that is not a database', () => {
    const corrupt = (name: string): void => {
      mkdirSync(path.dirname(dbPath(name)), { recursive: true });
      writeFileSync(dbPath(name), 'this is not an SQLite database, only text long enough to be read as a header');
    };
    const answerTo = (browser: DatabaseBrowser, requestId: string) =>
      browser.view().results.find((result) => result.requestId === requestId);

    it('answers a schema read with the error, rather than throwing', () => {
      const browser = new DatabaseBrowser();
      corrupt('broken');
      const requestId = nextId();
      expect(() => { browser.schema('broken', requestId); }).not.toThrow();
      expect(answerTo(browser, requestId)).toMatchObject({ kind: 'schema', objects: [], error: expect.stringMatching(/not a database/i) as string });
    });

    it('answers a create of it with the error, rather than throwing', () => {
      const browser = new DatabaseBrowser();
      corrupt('broken');
      const requestId = nextId();
      expect(() => { browser.create('broken', requestId); }).not.toThrow();
      expect(answerTo(browser, requestId)).toMatchObject({ kind: 'schema', error: expect.stringMatching(/not a database/i) as string });
    });

    it('answers a grid query and an export with the error, rather than throwing', () => {
      const browser = new DatabaseBrowser();
      corrupt('broken');
      const query: DatabaseGridQuery = { object: 'orders', filters: [], global: '', order: [], limit: 10, offset: 0 };
      const queried = nextId();
      const exported = nextId();
      expect(() => { browser.query('broken', queried, query); }).not.toThrow();
      expect(() => { browser.exportObject('broken', exported, query, 'csv'); }).not.toThrow();
      expect(answerTo(browser, queried)).toMatchObject({ kind: 'query', error: expect.stringMatching(/not a database/i) as string });
      expect(answerTo(browser, exported)).toMatchObject({ kind: 'export', error: expect.stringMatching(/not a database/i) as string });
    });
  });

  it('answers a grid query with a page, its totals, and a key per row', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    const requestId = nextId();
    browser.query('shop', requestId, { object: 'orders', filters: [], order: [], limit: 10, offset: 0 });
    const answer = browser.view().results.find((result) => result.requestId === requestId);
    if (answer?.kind !== 'query') throw new Error('expected a query answer');
    expect(answer.grid.columns).toEqual(['id', 'status']);
    expect(answer.grid.total).toBe(2);
    expect(answer.grid.rows.map((row) => row.cells[1].text)).toEqual(['paid', 'open']);
    expect(answer.grid.rows[0]?.key).not.toBe('');
    expect(answer.grid.keyless).toBeFalsy();
    browser.dispose();
  });

  it('applies a filter and reports both totals', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    const first = nextId();
    browser.query('shop', first, { object: 'orders', filters: [], order: [], limit: 10, offset: 0 });
    const second = nextId();
    browser.query('shop', second, { object: 'orders', filters: [{ column: 'status', op: 'eq', value: 'paid' }], order: [], limit: 10, offset: 0 });
    const answer = browser.view().results.find((result) => result.requestId === second);
    if (answer?.kind !== 'query') throw new Error('expected a query answer');
    expect(answer.grid.total).toBe(1);
    expect(answer.grid.unfilteredTotal).toBe(2);
    browser.dispose();
  });

  it('counts an object whole the first time a filtered query asks about it', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    // Jumping into a table the tab has never shown issues a filtered query as that table's first,
    // and the cache would otherwise keep that filtered count as the object's size for good.
    const requestId = nextId();
    browser.query('shop', requestId, { object: 'orders', filters: [{ column: 'status', op: 'eq', value: 'paid' }], order: [], limit: 10, offset: 0 });
    const first = browser.view().results.find((result) => result.requestId === requestId);
    if (first?.kind !== 'query') throw new Error('expected a query answer');
    expect(first.grid.total).toBe(1);
    expect(first.grid.unfilteredTotal).toBe(2);
    const second = nextId();
    browser.query('shop', second, { object: 'orders', filters: [{ column: 'status', op: 'eq', value: 'open' }], order: [], limit: 10, offset: 0 });
    const answer = browser.view().results.find((result) => result.requestId === second);
    if (answer?.kind !== 'query') throw new Error('expected a query answer');
    expect(answer.grid.unfilteredTotal).toBe(2);
    browser.dispose();
  });

  it('counts an object whole the first time an all-column term asks about it', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    // The term narrows a query the same way a per-column filter does, and it survives a switch of
    // object — so it is the shape a first query for an unvisited table arrives in, and without the
    // count the one matching row would be cached as the table's size for the rest of the session.
    const requestId = nextId();
    browser.query('shop', requestId, { object: 'orders', filters: [], global: 'paid', order: [], limit: 10, offset: 0 });
    const first = browser.view().results.find((result) => result.requestId === requestId);
    if (first?.kind !== 'query') throw new Error('expected a query answer');
    expect(first.grid.total).toBe(1);
    expect(first.grid.unfilteredTotal).toBe(2);
    const second = nextId();
    browser.query('shop', second, { object: 'orders', filters: [], order: [], limit: 10, offset: 0 });
    const answer = browser.view().results.find((result) => result.requestId === second);
    if (answer?.kind !== 'query') throw new Error('expected a query answer');
    expect(answer.grid.total).toBe(2);
    expect(answer.grid.unfilteredTotal).toBe(2);
    browser.dispose();
  });

  it('reports an object at its new size after a write, not the size it was read at', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    const before = nextId();
    browser.query('shop', before, { object: 'orders', filters: [], order: [], limit: 10, offset: 0 });
    const first = browser.view().results.find((result) => result.requestId === before);
    if (first?.kind !== 'query') throw new Error('expected a query answer');
    expect(first.grid.unfilteredTotal).toBe(2);

    const writeId = nextId();
    browser.insertRow('shop', writeId, 'orders', [{ column: 'id', value: null }, { column: 'status', value: 'new' }]);
    const after = nextId();
    browser.query('shop', after, { object: 'orders', filters: [], order: [], limit: 10, offset: 0 });
    const answer = browser.view().results.find((result) => result.requestId === after);
    if (answer?.kind !== 'query') throw new Error('expected a query answer');
    // A count the write outlived reports a filtered total larger than the one it is divided against.
    expect(answer.grid.total).toBe(3);
    expect(answer.grid.unfilteredTotal).toBe(3);
    browser.dispose();
  });

  it('reports a filtered object at its new size after a console statement', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    const first = nextId();
    browser.query('shop', first, { object: 'orders', filters: [{ column: 'status', op: 'eq', value: 'paid' }], order: [], limit: 10, offset: 0 });
    const counted = browser.view().results.find((result) => result.requestId === first);
    if (counted?.kind !== 'query') throw new Error('expected a query answer');
    expect(counted.grid.unfilteredTotal).toBe(2);

    // A statement may be a DROP or an ALTER, and nothing here is told what it touched.
    browser.run('shop', nextId(), 'INSERT INTO orders (status) VALUES (\'paid\')', false);
    const after = nextId();
    browser.query('shop', after, { object: 'orders', filters: [{ column: 'status', op: 'eq', value: 'paid' }], order: [], limit: 10, offset: 0 });
    const answer = browser.view().results.find((result) => result.requestId === after);
    if (answer?.kind !== 'query') throw new Error('expected a query answer');
    expect(answer.grid.total).toBe(2);
    expect(answer.grid.unfilteredTotal).toBe(3);
    browser.dispose();
  });

  it('forgets a remembered count when the schema is re-read', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    const first = nextId();
    browser.query('shop', first, { object: 'orders', filters: [{ column: 'status', op: 'eq', value: 'paid' }], order: [], limit: 10, offset: 0 });
    const counted = browser.view().results.find((result) => result.requestId === first);
    if (counted?.kind !== 'query') throw new Error('expected a query answer');
    expect(counted.grid.unfilteredTotal).toBe(2);

    // What Refresh issues, after a change made from outside this surface.
    browser.schema('shop', nextId());
    const after = nextId();
    browser.query('shop', after, { object: 'orders', filters: [{ column: 'status', op: 'eq', value: 'paid' }], order: [], limit: 10, offset: 0 });
    const answer = browser.view().results.find((result) => result.requestId === after);
    if (answer?.kind !== 'query') throw new Error('expected a query answer');
    expect(answer.grid.unfilteredTotal).toBe(2);
    browser.dispose();
  });

  it('records a query for an object the database does not have as an error, not an empty page', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    const requestId = nextId();
    browser.query('shop', requestId, { object: 'nope', filters: [], order: [], limit: 10, offset: 0 });
    const answer = browser.view().results.find((result) => result.requestId === requestId);
    if (answer?.kind !== 'query') throw new Error('expected a query answer');
    expect(answer.error).toBe('"nope" is not in "shop".');
    expect(answer.grid.rows).toEqual([]);
    browser.dispose();
  });

  it('routes a read statement to the grid and a write statement through exec', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    const read = nextId();
    browser.run('shop', read, 'SELECT status FROM orders', true);
    const write = nextId();
    browser.run('shop', write, "UPDATE orders SET status = 'x'; UPDATE orders SET status = 'y';", false);
    const results = browser.view().results;
    const readAnswer = results.find((result) => result.requestId === read);
    const writeAnswer = results.find((result) => result.requestId === write);
    expect(readAnswer?.kind).toBe('query');
    expect(writeAnswer).toMatchObject({ kind: 'write', changed: 0 });
    expect(new DatabaseSync(path.join(project, '.janissary', 'db', 'sqlite', 'shop.sqlite'), { readOnly: true })
      .prepare('SELECT DISTINCT status FROM orders').all()).toEqual([{ status: 'y' }]);
    browser.dispose();
  });

  // `.all()` on a statement the user typed materialised every matching row before the ceiling was
  // applied to the array it produced, so one `SELECT * FROM large` cost a whole table in memory.
  // The bound is on what crosses into the server, which is what the iterator makes true.
  it('brings at most the console limit across, and says the result was longer', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, `CREATE TABLE many (id INTEGER PRIMARY KEY);
      INSERT INTO many (id) WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM n WHERE i < ${CONSOLE_ROW_LIMIT * 2})
        SELECT i FROM n;`);
    const read = nextId();
    browser.run('shop', read, 'SELECT id FROM many', true);
    const answer = browser.view().results.find((result) => result.requestId === read);
    if (answer?.kind !== 'query') throw new Error('expected a query answer');
    expect(answer.grid.rows).toHaveLength(CONSOLE_ROW_LIMIT);
    expect(answer.grid.total).toBe(CONSOLE_ROW_LIMIT);
    expect(answer.grid.truncated).toBe(true);
    expect(answer.grid.keyless).toBe(true);
    expect(answer.error).toBeUndefined();
    browser.dispose();
  });

  it('reports a read that fits as its own size, not as the ceiling', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    const read = nextId();
    browser.run('shop', read, 'SELECT status FROM orders', true);
    const answer = browser.view().results.find((result) => result.requestId === read);
    if (answer?.kind !== 'query') throw new Error('expected a query answer');
    expect(answer.grid.rows).toHaveLength(2);
    expect(answer.grid.total).toBe(2);
    expect(answer.grid.truncated).toBeFalsy();
    browser.dispose();
  });

  it('updates, inserts, and deletes through a row key, and reports the change', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    const queryId = nextId();
    browser.query('shop', queryId, { object: 'orders', filters: [], order: [], limit: 10, offset: 0 });
    const page = browser.view().results.find((result) => result.requestId === queryId);
    if (page?.kind !== 'query') throw new Error('expected a query answer');
    const first = page.grid.rows[0]?.key ?? '';

    const updateId = nextId();
    browser.updateCell('shop', updateId, first, 'status', 'shipped');
    expect(browser.view().results.find((result) => result.requestId === updateId))
      .toMatchObject({ kind: 'write', changed: 1 });

    const insertId = nextId();
    browser.insertRow('shop', insertId, 'orders', [{ column: 'id', value: null }, { column: 'status', value: 'new' }]);
    expect(browser.view().results.find((result) => result.requestId === insertId))
      .toMatchObject({ kind: 'write', changed: 1 });

    const deleteId = nextId();
    browser.deleteRow('shop', deleteId, first);
    expect(browser.view().results.find((result) => result.requestId === deleteId))
      .toMatchObject({ kind: 'write', changed: 1 });
    browser.dispose();
  });

  it('refuses a write to a table with no primary key, and says why', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, SHOP);
    const requestId = nextId();
    browser.insertRow('shop', requestId, 'logs', [{ column: 'line', value: 'x' }]);
    expect(browser.view().results.find((result) => result.requestId === requestId))
      .toMatchObject({ error: 'This table has no primary key, so its rows cannot be addressed.' });
    browser.dispose();
  });

  // A constraint the database itself enforces arrives as a throw out of `DatabaseSync`. Letting it
  // escape the browser reached the plugin host, which reported it as a plugin failure and closed
  // every `sql` tab in the session — so a user who left one required column alone lost the plugin.
  // A refusal is an answer the tab already knows how to draw, and it has to arrive as one.
  it('records a refused insert as a write carrying the database message, rather than throwing', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, 'CREATE TABLE notes (id INTEGER PRIMARY KEY, body TEXT, required TEXT NOT NULL);');
    const requestId = nextId();
    expect(() => browser.insertRow('shop', requestId, 'notes', [
      { column: 'id', value: null }, { column: 'body', value: 'b2' },
    ])).not.toThrow();
    expect(browser.view().results.find((result) => result.requestId === requestId))
      .toMatchObject({ kind: 'write', changed: 0, sql: '', error: 'NOT NULL constraint failed: notes.required' });
    browser.dispose();
  });

  it('records a refused cell edit the same way, and leaves the rows it refused to change alone', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, `CREATE TABLE codes (id INTEGER PRIMARY KEY, code TEXT UNIQUE);
      INSERT INTO codes (code) VALUES ('a'), ('b');`);
    const queryId = nextId();
    browser.query('shop', queryId, { object: 'codes', filters: [], order: [], limit: 10, offset: 0 });
    const page = browser.view().results.find((result) => result.requestId === queryId);
    if (page?.kind !== 'query') throw new Error('expected a query answer');
    const first = page.grid.rows[0]?.key ?? '';
    const requestId = nextId();
    expect(() => browser.updateCell('shop', requestId, first, 'code', 'b')).not.toThrow();
    expect(browser.view().results.find((result) => result.requestId === requestId))
      .toMatchObject({ kind: 'write', error: 'UNIQUE constraint failed: codes.code' });
    const after = nextId();
    browser.query('shop', after, { object: 'codes', filters: [], order: [], limit: 10, offset: 0 });
    const reread = browser.view().results.find((result) => result.requestId === after);
    if (reread?.kind !== 'query') throw new Error('expected a query answer');
    expect(reread.grid.rows.map((row) => row.cells[1].text)).toEqual(['a', 'b']);
    browser.dispose();
  });

  it('records a refused row delete the same way, so a trigger that aborts does not disable the plugin', () => {
    const browser = new DatabaseBrowser();
    seeded(browser, `${SHOP}
      CREATE TRIGGER keep_orders BEFORE DELETE ON orders
        BEGIN SELECT RAISE(ABORT, 'orders is not deletable'); END;`);
    const queryId = nextId();
    browser.query('shop', queryId, { object: 'orders', filters: [], order: [], limit: 10, offset: 0 });
    const page = browser.view().results.find((result) => result.requestId === queryId);
    if (page?.kind !== 'query') throw new Error('expected a query answer');
    const requestId = nextId();
    expect(() => browser.deleteRow('shop', requestId, page.grid.rows[0]?.key ?? '')).not.toThrow();
    expect(browser.view().results.find((result) => result.requestId === requestId))
      .toMatchObject({ kind: 'write', error: 'orders is not deletable' });
    browser.dispose();
  });

  it('lists the databases on disk with whether each exists and is open', () => {
    const browser = new DatabaseBrowser();
    browser.create('alpha', nextId());
    browser.create('beta', nextId());
    expect(browser.view().databases).toEqual([
      { name: 'alpha', exists: true, open: true },
      { name: 'beta', exists: true, open: true },
    ]);
    browser.dispose();
  });

  // The list is sorted because a user picks from it; the shortcut opens the one the user was last
  // in, which is a different question and cannot be read off a sorted list.
  it('names the database most recently reached, whichever way the list is sorted', () => {
    const browser = new DatabaseBrowser();
    browser.create('alpha', nextId());
    browser.create('beta', nextId());
    expect(browser.view().databases.map((entry) => entry.name)).toEqual(['alpha', 'beta']);
    expect(browser.view().lastOpened).toBe('beta');
    browser.create('alpha', nextId());
    expect(browser.view().lastOpened).toBe('beta');
    browser.dispose();
  });

  it('names nothing as last reached when no database is open', () => {
    const browser = new DatabaseBrowser();
    expect(browser.view().lastOpened).toBeNull();
    browser.dispose();
  });

  it('refuses a read for a database that was deleted, and does not bring the file back', () => {
    const browser = new DatabaseBrowser();
    seeded(browser);
    const requestId = nextId();
    browser.schema('shop', requestId);
    runDatabaseCommand('db sqlite delete shop');
    const after = nextId();
    browser.schema('shop', after);
    expect(browser.view().results.find((result) => result.requestId === after))
      .toMatchObject({ error: 'Database "shop" does not exist. Create it to start.' });
    expect(existsSync(path.join(project, '.janissary', 'db', 'sqlite', 'shop.sqlite'))).toBe(false);
    browser.dispose();
  });

  it('refuses a grid query for a deleted database rather than answering from a fresh empty one', () => {
    const browser = new DatabaseBrowser();
    seeded(browser);
    runDatabaseCommand('db sqlite delete shop');
    const requestId = nextId();
    browser.query('shop', requestId, { object: 'orders', filters: [], order: [], limit: 10, offset: 0 });
    const answer = browser.view().results.find((result) => result.requestId === requestId);
    if (answer?.kind !== 'query') throw new Error('expected a query answer');
    expect(answer.error).toContain('does not exist');
    expect(answer.grid.rows).toEqual([]);
    browser.dispose();
  });

  it('reads a database that has no file but an open connection, so a delete racing an open still works', () => {
    const browser = new DatabaseBrowser();
    seeded(browser);
    removeDatabaseFile('shop');
    const requestId = nextId();
    browser.schema('shop', requestId);
    expect(browser.view().results.find((result) => result.requestId === requestId)).not.toMatchObject({ error: expect.anything() });
    browser.dispose();
  });

  // A write reached the registry through its own accessor, so it opened a connection the guard had
  // never checked — and opening is what creates. A click in a tab the user left open after deleting
  // the database put an empty file back under the name they had just freed.
  it('refuses a cell edit and a row delete for a deleted database, and does not bring the file back', () => {
    const browser = new DatabaseBrowser();
    seeded(browser);
    const queryId = nextId();
    browser.query('shop', queryId, { object: 'orders', filters: [], order: [], limit: 10, offset: 0 });
    const page = browser.view().results.find((result) => result.requestId === queryId);
    if (page?.kind !== 'query') throw new Error('expected a query answer');
    const first = page.grid.rows[0]?.key ?? '';
    runDatabaseCommand('db sqlite delete shop');

    for (const write of [
      (id: string) => browser.updateCell('shop', id, first, 'status', 'x'),
      (id: string) => browser.deleteRow('shop', id, first),
    ]) {
      const requestId = nextId();
      write(requestId);
      expect(browser.view().results.find((result) => result.requestId === requestId))
        .toMatchObject({ error: 'Database "shop" does not exist. Create it to start.' });
    }
    expect(existsSync(path.join(project, '.janissary', 'db', 'sqlite', 'shop.sqlite'))).toBe(false);
    browser.dispose();
  });

  it('writes to the database the caller opened, never to one a row key names', () => {
    const browser = new DatabaseBrowser();
    seeded(browser);
    browser.create('other', nextId());
    browser.run('other', nextId(), 'CREATE TABLE orders (id INTEGER PRIMARY KEY, status TEXT);', false);
    const queryId = nextId();
    browser.query('other', queryId, { object: 'orders', filters: [], order: [], limit: 10, offset: 0 });
    const page = browser.view().results.find((result) => result.requestId === queryId);
    if (page?.kind !== 'query') throw new Error('expected a query answer');
    const foreign = page.grid.rows[0]?.key ?? '';

    const requestId = nextId();
    browser.updateCell('shop', requestId, foreign, 'status', 'x');
    const answer = browser.view().results.find((result) => result.requestId === requestId);
    expect(answer).toMatchObject({ kind: 'write', error: 'That row is no longer loaded. Refresh and try again.' });
    if (answer?.kind !== 'write') throw new Error('expected a write answer');
    expect(answer.changed).toBe(0);
    browser.dispose();
  });

  describe('a database named by an absolute path', () => {
    it('reads the same objects and grid as the name-backed case', () => {
      const browser = new DatabaseBrowser();
      const file = seededPath('warehouse.sqlite');
      seeded(browser);

      const namedSchemaId = nextId();
      browser.schema('shop', namedSchemaId);
      const namedQueryId = nextId();
      browser.query('shop', namedQueryId, { object: 'orders', filters: [], order: [], limit: 10, offset: 0 });

      const pathSchemaId = nextId();
      browser.schema(file, pathSchemaId);
      const pathQueryId = nextId();
      browser.query(file, pathQueryId, { object: 'orders', filters: [], order: [], limit: 10, offset: 0 });

      const namedSchema = browser.view().results.find((result) => result.requestId === namedSchemaId);
      if (namedSchema?.kind !== 'schema') throw new Error('expected a named schema answer');
      const pathSchema = browser.view().results.find((result) => result.requestId === pathSchemaId);
      if (pathSchema?.kind !== 'schema') throw new Error('expected a path schema answer');
      const namedQuery = browser.view().results.find((result) => result.requestId === namedQueryId);
      if (namedQuery?.kind !== 'query') throw new Error('expected a named query answer');
      const pathQuery = browser.view().results.find((result) => result.requestId === pathQueryId);
      if (pathQuery?.kind !== 'query') throw new Error('expected a path query answer');
      expect(pathSchema.objects).toEqual(namedSchema.objects);
      expect(pathQuery.grid.columns).toEqual(namedQuery.grid.columns);
      expect(pathQuery.grid.total).toBe(namedQuery.grid.total);
      expect(pathQuery.grid.rows.map((row) => row.cells[1].text)).toEqual(['paid', 'open']);
      browser.dispose();
    });

    it('reuses the same handle for a second read of the path', () => {
      const browser = new DatabaseBrowser();
      const file = seededPath('warehouse.sqlite');
      const prepare = vi.spyOn(DatabaseSync.prototype, 'prepare');

      browser.schema(file, nextId());
      const first = prepare.mock.contexts.at(-1);
      browser.schema(file, nextId());
      const second = prepare.mock.contexts.at(-1);

      expect(first).toBeDefined();
      expect(second).toBe(first);
      browser.dispose();
    });

    it('closes the path handle on dispose', () => {
      const browser = new DatabaseBrowser();
      const file = seededPath('warehouse.sqlite');
      const prepare = vi.spyOn(DatabaseSync.prototype, 'prepare');

      browser.schema(file, nextId());
      const handle = prepare.mock.contexts.at(-1) as DatabaseSync;
      const close = vi.spyOn(handle, 'close');

      browser.dispose();

      expect(close).toHaveBeenCalledTimes(1);
    });

    it('keeps the path out of the registry-backed database lists', () => {
      const browser = new DatabaseBrowser();
      const file = seededPath('warehouse.sqlite');
      browser.schema(file, nextId());

      expect(browser.view().databases).toEqual([]);
      expect(browser.view().lastOpened).toBeNull();
      expect(listOpenConnections()).toEqual([]);
      browser.dispose();
    });
  });
});
