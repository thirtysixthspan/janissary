import { describe, expect, it, vi } from 'vitest';
import {
  TabPluginRejection,
  type DatabasesView,
  type TabPluginPayload,
  type TabPluginServerCapabilities,
} from '../api/index.js';
import { openDatabase, UNKNOWN_DATABASE } from './open-tab.js';
import { apply, planRequest } from './request.js';
import { remoteInstanceKey, type SqlRemoteTarget } from './tabs.js';
import type { SqlPayload } from './shared.js';
import { SqlTabs } from './tabs.js';

const REFS: DatabasesView['databases'] = [{ name: 'shop', exists: true, open: true }];
type Opened = { key: string; title: string; payload: SqlPayload };

/** A host that records opened tabs, and whose topic data holds only registry names. */
function fake(databases: DatabasesView['databases'] = REFS) {
  const tabs = new SqlTabs();
  const view: DatabasesView = { databases, results: [], lastOpened: null };
  const opened: Opened[] = [];
  const capabilities = {
    topicData: () => view,
    // Nothing answers the schema read; these cases assert the tab, not the fold.
    topicAction: vi.fn(),
    openOrFocusTab: (key: string, factory: () => TabPluginPayload) => {
      const value = factory();
      opened.push({ key, title: value.title, payload: value.payload as SqlPayload });
    },
    updateTab: vi.fn(),
    joinRemoteWorkspace: vi.fn(() => true),
    closeOwnTab: vi.fn(),
    rejectRequest: (reason: string): never => { throw new TabPluginRejection(reason); },
    reportFailure: (reason: unknown): never => { throw new Error(String(reason)); },
  } as unknown as TabPluginServerCapabilities;
  return { capabilities, opened, tabs };
}

describe('openDatabase with a path', () => {
  it('opens under sqlite:<path> with the basename as the title and the path as the payload database', () => {
    const fixture = fake();
    openDatabase('/data/shop.sqlite', fixture.capabilities, fixture.tabs);

    expect(fixture.opened).toHaveLength(1);
    expect(fixture.opened[0]?.key).toBe('sqlite:/data/shop.sqlite');
    expect(fixture.opened[0]?.title).toBe('shop');
    expect(fixture.opened[0]?.payload.database).toBe('/data/shop.sqlite');
    // The path is not inserted into the name-keyed dropdown data.
    expect(fixture.opened[0]?.payload.databases).toEqual(REFS);
  });

  it('strips one trailing .sqlite case-insensitively and leaves other extensions alone', () => {
    const upper = fake();
    openDatabase('/data/SHOP.SQLITE', upper.capabilities, upper.tabs);
    expect(upper.opened[0]?.title).toBe('SHOP');

    const db = fake();
    openDatabase('/data/shop.db', db.capabilities, db.tabs);
    expect(db.opened[0]?.title).toBe('shop.db');

    const twice = fake();
    openDatabase('/data/shop.sqlite.sqlite', twice.capabilities, twice.tabs);
    expect(twice.opened[0]?.title).toBe('shop.sqlite');
  });

  it('focuses one tab for the same path twice and keeps the payload it had', () => {
    const fixture = fake();
    const key = 'sqlite:/data/shop.sqlite';
    openDatabase('/data/shop.sqlite', fixture.capabilities, fixture.tabs);
    expect(fixture.opened).toHaveLength(1);

    const kept = { ...(fixture.opened[0]!.payload), object: 'kept' };
    fixture.tabs.write(key, kept);
    openDatabase('/data/shop.sqlite', fixture.capabilities, fixture.tabs);

    expect(fixture.opened[1]?.key).toBe(key);
    expect(fixture.opened[1]?.payload).toBe(kept);
    expect(fixture.opened[1]?.title).toBe('shop');
  });

  it('opens two tabs for different paths whose files share a basename', () => {
    const fixture = fake();
    openDatabase('/a/shop.sqlite', fixture.capabilities, fixture.tabs);
    openDatabase('/b/shop.sqlite', fixture.capabilities, fixture.tabs);

    expect(fixture.opened.map((entry) => entry.key)).toEqual([
      'sqlite:/a/shop.sqlite', 'sqlite:/b/shop.sqlite',
    ]);
    expect(fixture.opened.map((entry) => entry.title)).toEqual(['shop', 'shop']);
  });
});

describe('openDatabase for a remote memory store', () => {
  const target: SqlRemoteTarget = { session: 'session-1', process: 'remote-pty', store: 'store-1' };

  it('keys the tab by session and process and titles it with the bare store id', () => {
    const fixture = fake();
    openDatabase(target.store, fixture.capabilities, fixture.tabs, target, 'harness');

    expect(fixture.opened[0]?.key).toBe('sqlite:remote:session-1:remote-pty:store-1');
    expect(fixture.opened[0]?.title).toBe('store-1');
    expect(fixture.opened[0]?.payload.database).toBe('store-1');
  });

  it('sends a bound remote target with the schema request', () => {
    const fixture = fake();
    openDatabase(target.store, fixture.capabilities, fixture.tabs, target, 'harness');

    expect(fixture.capabilities.topicAction).toHaveBeenCalledWith(expect.objectContaining({
      topic: 'databases', action: 'schema', database: 'store-1',
      remote: { session: 'session-1', process: 'remote-pty', request: expect.any(String) },
    }));
  });

  it('focuses one tab and keeps its payload for the same session and process', () => {
    const fixture = fake();
    openDatabase(target.store, fixture.capabilities, fixture.tabs, target, 'harness');
    const key = fixture.opened[0]!.key;
    const kept = { ...fixture.opened.at(-1)!.payload, object: 'kept' };
    fixture.tabs.write(key, kept);

    openDatabase(target.store, fixture.capabilities, fixture.tabs, target, 'harness');

    expect(fixture.opened.at(-1)?.key).toBe(key);
    expect(fixture.opened.at(-1)?.payload).toBe(kept);
  });

  it('keeps two different processes on one host in separate tabs', () => {
    const fixture = fake();
    openDatabase(target.store, fixture.capabilities, fixture.tabs, target, 'harness');
    openDatabase(target.store, fixture.capabilities, fixture.tabs, { ...target, process: 'remote-pty-2' }, 'harness');

    expect([...new Set(fixture.opened.map((entry) => entry.key))]).toEqual([
      'sqlite:remote:session-1:remote-pty:store-1',
      'sqlite:remote:session-1:remote-pty-2:store-1',
    ]);
  });

  it('opens no local path for a remote store', () => {
    const fixture = fake();
    openDatabase(target.store, fixture.capabilities, fixture.tabs, target, 'harness');
    expect(fixture.opened[0]?.payload.databasePath).toBeUndefined();
  });

  it('keeps interleaved reads from two processes naming one store on their own tabs', () => {
    const fixture = fake();
    const first: SqlRemoteTarget = { session: 'session-1', process: 'remote-1', store: 'shared' };
    const second: SqlRemoteTarget = { session: 'session-1', process: 'remote-2', store: 'shared' };
    openDatabase('shared', fixture.capabilities, fixture.tabs, first, 'harness');
    openDatabase('shared', fixture.capabilities, fixture.tabs, second, 'harness');
    const firstKey = remoteInstanceKey(first.session, first.process, first.store);
    const secondKey = remoteInstanceKey(second.session, second.process, second.store);

    const firstPayload = { ...fixture.tabs.read(firstKey)!, object: 'first' };
    const secondPayload = { ...fixture.tabs.read(secondKey)!, object: 'second' };
    const firstRequest = planRequest('query', firstPayload);
    const secondRequest = planRequest('query', secondPayload);
    apply(firstKey, { payload: firstPayload, request: firstRequest }, fixture.capabilities, fixture.tabs);
    apply(secondKey, { payload: secondPayload, request: secondRequest }, fixture.capabilities, fixture.tabs);

    expect(fixture.tabs.read(firstKey)?.object).toBe('first');
    expect(fixture.tabs.read(secondKey)?.object).toBe('second');
    expect(fixture.tabs.read(firstKey)?.pending?.id).toBe(firstRequest.pending.id);
    expect(fixture.tabs.read(secondKey)?.pending?.id).toBe(secondRequest.pending.id);
    expect(fixture.capabilities.topicAction).toHaveBeenCalledWith(expect.objectContaining({
      action: 'query', database: 'shared',
      remote: { session: first.session, process: first.process, request: firstRequest.pending.id },
    }));
    expect(fixture.capabilities.topicAction).toHaveBeenCalledWith(expect.objectContaining({
      action: 'query', database: 'shared',
      remote: { session: second.session, process: second.process, request: secondRequest.pending.id },
    }));
  });

  it('releases only the closed tab and leaves the other tab\'s target intact', () => {
    const fixture = fake();
    const first: SqlRemoteTarget = { session: 'session-1', process: 'remote-1', store: 'shared' };
    const second: SqlRemoteTarget = { session: 'session-1', process: 'remote-2', store: 'shared' };
    openDatabase('shared', fixture.capabilities, fixture.tabs, first, 'harness');
    openDatabase('shared', fixture.capabilities, fixture.tabs, second, 'harness');
    const firstKey = remoteInstanceKey(first.session, first.process, first.store);
    const secondKey = remoteInstanceKey(second.session, second.process, second.store);
    const firstPayload = { ...fixture.tabs.read(firstKey)!, object: 'first' };
    const firstRequest = planRequest('query', firstPayload);
    apply(firstKey, { payload: firstPayload, request: firstRequest }, fixture.capabilities, fixture.tabs);

    fixture.tabs.rememberPath(firstKey, 'first.csv', '/tmp/first.csv');
    fixture.tabs.rememberPath(secondKey, 'second.csv', '/tmp/second.csv');

    // The host reports the second tab closed; only its key is forgotten.
    fixture.tabs.forget(secondKey);

    expect(fixture.tabs.read(firstKey)?.pending?.id).toBe(firstRequest.pending.id);
    expect(fixture.tabs.remoteFor(firstKey)).toEqual(first);
    expect(fixture.tabs.pathFor(firstKey, 'first.csv')).toBe('/tmp/first.csv');
    expect(fixture.tabs.read(secondKey)).toBeUndefined();
    expect(fixture.tabs.remoteFor(secondKey)).toBeUndefined();
    expect(fixture.tabs.pathFor(secondKey, 'second.csv')).toBeUndefined();

    openDatabase('shared', fixture.capabilities, fixture.tabs, second, 'harness');
    expect(fixture.capabilities.topicAction).toHaveBeenLastCalledWith(expect.objectContaining({
      action: 'schema', database: 'shared',
      remote: { session: second.session, process: second.process, request: expect.any(String) },
    }));
  });
});

describe('openDatabase with a name', () => {
  it('refuses a name the registry lacks and opens no tab', () => {
    const fixture = fake([]);
    expect(() => openDatabase('fresh', fixture.capabilities, fixture.tabs))
      .toThrow(new TabPluginRejection(UNKNOWN_DATABASE('fresh')));
    expect(fixture.opened).toEqual([]);
  });

  it('keeps the name as the title for a database in the registry', () => {
    const fixture = fake();
    openDatabase('shop', fixture.capabilities, fixture.tabs);

    expect(fixture.opened[0]?.key).toBe('sqlite:shop');
    expect(fixture.opened[0]?.title).toBe('shop');
  });
});
