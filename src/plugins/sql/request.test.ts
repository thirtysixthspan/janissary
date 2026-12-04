import { describe, expect, it, vi } from 'vitest';
import { apply, planRequest } from './request.js';
import { intentsFor } from './intents.js';
import { remoteInstanceKey, SqlTabs } from './tabs.js';
import type { SqlPayload } from './shared.js';
import type { TabPluginServerCapabilities } from '../api.js';

function payload(over: Partial<SqlPayload> = {}): SqlPayload {
  return {
    database: 'shop',
    databases: [{ name: 'shop', exists: true, open: true }],
    objects: [{ name: 'orders', kind: 'table', columns: [], writable: true }],
    object: 'orders',
    filters: [],
    hidden: [],
    global: '',
    order: [],
    limit: 50,
    offset: 0,
    pageSizes: [50],
    grid: null,
    exports: [],
    error: null,
    pending: null,
    ...over,
  };
}

function capabilities() {
  return {
    updateTab: vi.fn(),
    topicAction: vi.fn(),
  } as unknown as TabPluginServerCapabilities;
}

// Not every change waits on an answer: widening the object list, hiding a column, and changing the
// page size are all local. Those arms must record the payload and redraw without putting a request
// in front of the host that nothing will ever answer.
describe('apply without a pending request', () => {
  it('records the payload in the mirror and redraws, sending nothing', () => {
    const caps = capabilities();
    const tabs = new SqlTabs();

    apply('sqlite:shop', { payload: payload({ hidden: ['total'] }) }, caps, tabs);

    expect(tabs.read('sqlite:shop')?.hidden).toEqual(['total']);
    expect(caps.topicAction).not.toHaveBeenCalled();
  });

  it('hands the tab updater the payload it just recorded, not the one it already held', () => {
    const caps = capabilities();
    const tabs = new SqlTabs();
    apply('sqlite:shop', { payload: payload() }, caps, tabs);

    apply('sqlite:shop', { payload: payload({ limit: 100, pageSizes: [50, 100] }) }, caps, tabs);

    const updater = vi.mocked(caps.updateTab).mock.calls[1]?.[1];
    expect(updater?.(tabs.read('sqlite:shop') as never)).toEqual({ payload: expect.objectContaining({ limit: 100 }) });
  });

  it('overwrites the mirror rather than merging into what was there', () => {
    const caps = capabilities();
    const tabs = new SqlTabs();
    apply('sqlite:shop', { payload: payload({ hidden: ['total'] }) }, caps, tabs);

    apply('sqlite:shop', { payload: payload() }, caps, tabs);

    expect(tabs.read('sqlite:shop')?.hidden).toEqual([]);
  });

  // A pending request is the other arm of the same function, and the ordering it guarantees is the
  // reason the two cannot be merged: the mirror has to hold the request before it goes out.
  it('records the pending request in the mirror before sending it', () => {
    const caps = capabilities();
    const tabs = new SqlTabs();
    const request = planRequest('query', payload());

    apply('sqlite:shop', { payload: payload(), request }, caps, tabs);

    expect(tabs.read('sqlite:shop')?.pending).toEqual(request.pending);
    expect(caps.topicAction).toHaveBeenCalledWith(request.action);
  });
});

describe('apply with two remote tabs naming one store', () => {
  const store = 'shared';
  const first = remoteInstanceKey('session-1', 'pty-1', store);
  const second = remoteInstanceKey('session-1', 'pty-2', store);
  const firstTarget = { session: 'session-1', process: 'pty-1', store };
  const secondTarget = { session: 'session-1', process: 'pty-2', store };

  function remoteCaps() {
    const caps = capabilities();
    const tabs = new SqlTabs();
    tabs.rememberRemote(first, firstTarget);
    tabs.rememberRemote(second, secondTarget);
    return { caps, tabs };
  }

  it('keeps each tab\'s payload, pending id and remote target through interleaved reads', () => {
    const { caps, tabs } = remoteCaps();
    const firstPayload = payload({ database: store, object: 'first' });
    const secondPayload = payload({ database: store, object: 'second' });
    const firstRequest = planRequest('query', firstPayload);
    const secondRequest = planRequest('query', secondPayload);

    apply(first, { payload: firstPayload, request: firstRequest }, caps, tabs);
    apply(second, { payload: secondPayload, request: secondRequest }, caps, tabs);

    expect(tabs.read(first)).toEqual({ ...firstPayload, pending: firstRequest.pending });
    expect(tabs.read(second)).toEqual({ ...secondPayload, pending: secondRequest.pending });
    expect(caps.updateTab).toHaveBeenNthCalledWith(1, first, expect.any(Function));
    expect(caps.updateTab).toHaveBeenNthCalledWith(2, second, expect.any(Function));
    expect(caps.topicAction).toHaveBeenNthCalledWith(1, expect.objectContaining({
      action: 'query', database: store,
      remote: { session: 'session-1', process: 'pty-1', request: firstRequest.pending.id },
    }));
    expect(caps.topicAction).toHaveBeenNthCalledWith(2, expect.objectContaining({
      action: 'query', database: store,
      remote: { session: 'session-1', process: 'pty-2', request: secondRequest.pending.id },
    }));
  });

  it('drops only the closing key and still targets the surviving tab after the prune', () => {
    const { caps, tabs } = remoteCaps();
    const firstPayload = payload({ database: store });
    const firstRequest = planRequest('query', firstPayload);
    apply(first, { payload: firstPayload, request: firstRequest }, caps, tabs);
    apply(second, { payload: payload({ database: store }), request: planRequest('query', payload({ database: store })) }, caps, tabs);

    tabs.prune([first]);

    expect(tabs.read(first)?.pending).toEqual(firstRequest.pending);
    expect(tabs.remoteFor(first)).toEqual(firstTarget);
    expect(tabs.read(second)).toBeUndefined();
    expect(tabs.remoteFor(second)).toBeUndefined();

    const followUp = planRequest('query', payload({ database: store, object: 'after' }));
    apply(first, { payload: payload({ database: store, object: 'after' }), request: followUp }, caps, tabs);
    expect(caps.topicAction).toHaveBeenLastCalledWith(expect.objectContaining({
      action: 'query', database: store,
      remote: { session: 'session-1', process: 'pty-1', request: followUp.pending.id },
    }));
  });

  it('routes an intent by the answering tab\'s key, not by the store name in its payload', () => {
    const caps = {
      updateTab: vi.fn(),
      topicAction: vi.fn(),
      originTab: () => ({ label: 'sql-2', cwd: '/repo', root: '/repo', instanceKey: second }),
    } as unknown as TabPluginServerCapabilities;
    const tabs = new SqlTabs();

    intentsFor(tabs)(
      { tab: 'sql-2', intent: 'set-page', payload: { offset: 50 }, tabPayload: payload({ database: store }) },
      caps,
    );

    expect(caps.updateTab).toHaveBeenCalledWith(second, expect.any(Function));
    expect(tabs.read(second)?.offset).toBe(50);
    expect(tabs.read(remoteInstanceKey('session-1', 'pty-1', store))).toBeUndefined();
  });
});