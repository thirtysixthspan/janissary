import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SocketSender } from '../message/rpc-handlers.js';
import type { Controller } from '../controller.js';
import type { ServerEvent } from '../protocol.js';
import {
  SAVE_CONFLICT_CODE, SAVE_CONFLICT_DATA, SAVE_CONFLICT_ERROR,
} from '../editor/save-conflict.js';
import { NotificationQueue } from '../notifications/queue.js';
import { NOTIFICATIONS_LABEL } from '../notifications/tab.js';
import { fakeNotificationsHost } from '../notifications/tab-test-fixture.js';
import { createRpcServer } from './rpc-server.js';

function makeServer(overrides: Record<string, unknown> = {}) {
  const sendEvent = vi.fn<(event: ServerEvent) => void>();
  const tabs = [
    { label: 'janus', dotColor: '#abc', log: [] as unknown[] },
    { label: 'build', dotColor: '#def', log: [] as unknown[] },
    { label: NOTIFICATIONS_LABEL, view: 'notifications', log: [] as unknown[] },
  ];
  const notifications = new NotificationQueue();
  const managers = {
    tab: {
      tabs,
      byLabel: (label: string) => tabs.find((tab) => tab.label === label),
      cur: () => tabs[0],
      append: vi.fn(),
      ...fakeNotificationsHost(tabs),
    },
    notifications,
  };
  const controller = {
    managers,
    renameTab: vi.fn(),
    complete: vi.fn(),
    openConnectionRecord: vi.fn(),
    saveFile: vi.fn(),
    stateEvent: vi.fn(),
    ptyResync: vi.fn(),
    ...overrides,
  };
  return { controller, sendEvent, server: createRpcServer(controller as unknown as Controller), managers, notifications, tabs };
}

function reported(notifications: NotificationQueue) {
  return notifications.all.map((entry) => [entry.event, entry.tabLabel, entry.message]);
}

describe('createRpcServer', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('refuses a known method carrying a bad field without dispatching it', async () => {
    const { controller, sendEvent, server } = makeServer();
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: { index: '0', title: 'one' }, id: 1 },
      { sendEvent },
    );
    expect(response).toEqual({
      jsonrpc: '2.0', id: 1, error: { code: -32_602, message: 'Invalid renameTab params' },
    });
    expect(controller.renameTab).toHaveBeenCalledTimes(0);
  });

  it('refuses a known method with missing params without dispatching it', async () => {
    const { controller, sendEvent, server } = makeServer();
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', id: 2 },
      { sendEvent },
    );
    expect(response).toEqual({
      jsonrpc: '2.0', id: 2, error: { code: -32_602, message: 'Invalid renameTab params' },
    });
    expect(controller.renameTab).toHaveBeenCalledTimes(0);
  });

  it('refuses a known method with array params without dispatching it', async () => {
    const { controller, sendEvent, server } = makeServer();
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: [1, 2], id: 3 },
      { sendEvent },
    );
    expect(response).toEqual({
      jsonrpc: '2.0', id: 3, error: { code: -32_602, message: 'Invalid renameTab params' },
    });
    expect(controller.renameTab).toHaveBeenCalledTimes(0);
  });

  it.each(['notAMethod', 'hasOwnProperty'])('answers %s with method not found', async (method) => {
    const { sendEvent, server } = makeServer();
    const response = await server.receive(
      { jsonrpc: '2.0', method, params: {}, id: 4 },
      { sendEvent },
    );
    expect(response).toEqual({
      jsonrpc: '2.0', id: 4, error: { code: -32_601, message: 'Method not found' },
    });
    expect(sendEvent).toHaveBeenCalledTimes(0);
  });

  it('answers a thrown handler error with internal error and no warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const complete = vi.fn(() => { throw new Error('complete exploded'); });
    const { sendEvent, server } = makeServer({ complete });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 }, id: 6 },
      { sendEvent },
    );
    expect(response).toEqual({
      jsonrpc: '2.0', id: 6, error: { code: -32_603, message: 'complete exploded' },
    });
    expect(warn.mock.calls).toEqual([]);
    expect(complete).toHaveBeenCalledExactlyOnceWith('x', 0);
  });

  it('answers a rejected handler promise with internal error and no warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const complete = vi.fn(() => Promise.reject(new Error('complete rejected')));
    const { sendEvent, server } = makeServer({ complete });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 }, id: 7 },
      { sendEvent },
    );
    expect(response).toEqual({
      jsonrpc: '2.0', id: 7, error: { code: -32_603, message: 'complete rejected' },
    });
    expect(warn.mock.calls).toEqual([]);
    expect(complete).toHaveBeenCalledExactlyOnceWith('x', 0);
  });

  it('answers a thrown non-error with internal error and no warning', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const complete = vi.fn(() => { throw 'plain failure'; });
    const { sendEvent, server } = makeServer({ complete });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 }, id: 8 },
      { sendEvent },
    );
    expect(response).toEqual({
      jsonrpc: '2.0', id: 8, error: { code: -32_603, message: 'plain failure' },
    });
    expect(warn.mock.calls).toEqual([]);
    expect(complete).toHaveBeenCalledExactlyOnceWith('x', 0);
  });

  it('answers a save thrown with the conflict text with code 1001', async () => {
    const saveFile = vi.fn(() => { throw new Error(SAVE_CONFLICT_ERROR); });
    const { sendEvent, server } = makeServer({ saveFile });
    const response = await server.receive(
      {
        jsonrpc: '2.0', method: 'saveFile',
        params: { url: '/open/1', content: 'x', expectedHash: 'abc' }, id: 9,
      },
      { sendEvent },
    );
    expect(SAVE_CONFLICT_CODE).toBe(1001);
    expect(SAVE_CONFLICT_DATA).toEqual({ kind: 'save-conflict' });
    expect(response).toEqual({
      jsonrpc: '2.0',
      id: 9,
      error: { code: 1001, message: SAVE_CONFLICT_ERROR, data: { kind: 'save-conflict' } },
    });
    expect(saveFile).toHaveBeenCalledExactlyOnceWith('/open/1', 'x', 'abc');
  });

  it('answers a save rejected with the plain conflict text with code 1001', async () => {
    const saveFile = vi.fn(() => Promise.reject(SAVE_CONFLICT_ERROR));
    const { sendEvent, server } = makeServer({ saveFile });
    const response = await server.receive(
      {
        jsonrpc: '2.0', method: 'saveFile',
        params: { url: '/open/1', content: 'x', expectedHash: 'abc' }, id: 10,
      },
      { sendEvent },
    );
    expect(response).toEqual({
      jsonrpc: '2.0',
      id: 10,
      error: { code: 1001, message: SAVE_CONFLICT_ERROR, data: { kind: 'save-conflict' } },
    });
    expect(saveFile).toHaveBeenCalledExactlyOnceWith('/open/1', 'x', 'abc');
  });

  it('answers any other save failure with internal error', async () => {
    const saveFile = vi.fn(() => { throw new Error('disk full'); });
    const { sendEvent, server } = makeServer({ saveFile });
    const response = await server.receive(
      {
        jsonrpc: '2.0', method: 'saveFile',
        params: { url: '/open/1', content: 'x', expectedHash: 'abc' }, id: 11,
      },
      { sendEvent },
    );
    expect(response).toEqual({
      jsonrpc: '2.0', id: 11, error: { code: -32_603, message: 'disk full' },
    });
    expect(saveFile).toHaveBeenCalledExactlyOnceWith('/open/1', 'x', 'abc');
  });

  it('answers an undefined handler result as null', async () => {
    const { controller, sendEvent, server } = makeServer();
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: { index: 0, title: 'one' }, id: 12 },
      { sendEvent },
    );
    expect(response).toEqual({ jsonrpc: '2.0', id: 12, result: null });
    expect(controller.renameTab).toHaveBeenCalledExactlyOnceWith(0, 'one');
  });

  it('sends an accepted object result carrying an undeclared key whole', async () => {
    const value = { newInput: 'done ', newCursor: 5, matches: ['README.md'], choices: ['READ'] };
    const complete = vi.fn(() => value);
    const { sendEvent, server } = makeServer({ complete });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 1 }, id: 13 },
      { sendEvent },
    );
    expect(response).toEqual({ jsonrpc: '2.0', id: 13, result: value });
    expect(response?.result).toBe(value);
    expect(complete).toHaveBeenCalledExactlyOnceWith('x', 1);
  });

  it('refuses a boolean-result method returning a non-boolean without sending it', async () => {
    const remoteSession = vi.fn(() => 'yes');
    const { sendEvent, server } = makeServer({ remoteSession });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'remoteSession', params: { action: 'detach', label: 'claude' }, id: 93 },
      { sendEvent },
    );
    expect(response).toEqual({
      jsonrpc: '2.0', id: 93, error: { code: -32_603, message: 'Invalid remoteSession result' },
    });
    expect(remoteSession).toHaveBeenCalledExactlyOnceWith('detach', 'claude');
  });

  it('answers null for a method with no result schema even when its handler returns a value', async () => {
    const renameTab = vi.fn(() => 'ignored');
    const { sendEvent, server } = makeServer({ renameTab });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: { index: 0, title: 'one' }, id: 94 },
      { sendEvent },
    );
    expect(response).toEqual({ jsonrpc: '2.0', id: 94, result: null });
    expect(renameTab).toHaveBeenCalledExactlyOnceWith(0, 'one');
  });

  it('answers pluginIntent with whatever its handler returns', async () => {
    const pluginIntent = vi.fn(() => ({ echoed: 'frame-3' }));
    const { sendEvent, server } = makeServer({ pluginIntent });
    const response = await server.receive(
      {
        jsonrpc: '2.0', method: 'pluginIntent',
        params: { tab: 'video', intent: 'capture-frame', payload: { at: 3 } }, id: 95,
      },
      { sendEvent },
    );
    expect(response).toEqual({ jsonrpc: '2.0', id: 95, result: { echoed: 'frame-3' } });
    expect(pluginIntent).toHaveBeenCalledExactlyOnceWith('video', 'capture-frame', { at: 3 });
  });

  it('answers pluginIntent with null when its handler returns nothing', async () => {
    const pluginIntent = vi.fn();
    const { sendEvent, server } = makeServer({ pluginIntent });
    const response = await server.receive(
      {
        jsonrpc: '2.0', method: 'pluginIntent',
        params: { tab: 'video', intent: 'capture-frame', payload: null }, id: 96,
      },
      { sendEvent },
    );
    expect(response).toEqual({ jsonrpc: '2.0', id: 96, result: null });
    expect(pluginIntent).toHaveBeenCalledExactlyOnceWith('video', 'capture-frame', null);
  });

  it.each([
    {
      method: 'moveFileNavigatorItem',
      params: { label: 'files', fromRelPath: 'a.txt', toRelPath: 'dest' },
      result: { conflictPaths: ['a.txt'] },
    },
    {
      method: 'pasteFileNavigatorItems',
      params: { label: 'files', sources: ['/a.txt'], destinationPath: 'dest', mode: 'copy' },
      result: { conflictPaths: ['a.txt'] },
    },
    {
      method: 'renameFileNavigatorItem',
      params: { label: 'files', relPath: 'a.txt', newName: 'b.txt' },
      result: { conflict: true },
    },
    {
      method: 'undoFileNavigatorItem',
      params: { label: 'files' },
      result: {},
    },
    {
      method: 'redoFileNavigatorItem',
      params: { label: 'files' },
      result: { conflict: { fromRelPath: 'a.txt', toRelPath: 'dest/a.txt' } },
    },
  ])('accepts the $method conflict or empty result form', async ({ method, params, result }) => {
    const handler = vi.fn(() => result);
    const { sendEvent, server } = makeServer({ [method]: handler });
    const response = await server.receive(
      { jsonrpc: '2.0', method, params, id: 97 },
      { sendEvent },
    );
    expect(response).toEqual({ jsonrpc: '2.0', id: 97, result });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('dispatches the params object as sent with undeclared keys included', async () => {
    const { controller, sendEvent, server } = makeServer();
    const params = { tab: 'one', recordId: 'record-1', undeclared: 'kept' };
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'openConnectionRecord', params, id: 14 },
      { sendEvent },
    );
    expect(controller.openConnectionRecord).toHaveBeenCalledExactlyOnceWith(params);
    expect(controller.openConnectionRecord.mock.calls[0]?.[0]).toBe(params);
    expect(response).toEqual({ jsonrpc: '2.0', id: 14, result: null });
  });

  it('raises nothing for a notification whose result would be refused', async () => {
    const deleteFileNavigatorItems = vi.fn(() => 'not a batch result');
    const { sendEvent, server, notifications } = makeServer({ deleteFileNavigatorItems });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'deleteFileNavigatorItems', params: { label: 'files', paths: ['a.txt'] } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(deleteFileNavigatorItems).toHaveBeenCalledExactlyOnceWith('files', ['a.txt']);
    expect(reported(notifications)).toEqual([]);
  });

  it('never replies to a successful notification call', async () => {
    const { controller, sendEvent, server } = makeServer();
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: { index: 0, title: 'one' } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(controller.renameTab).toHaveBeenCalledExactlyOnceWith(0, 'one');
  });

  it('never replies to a notification whose handler fails', async () => {
    const complete = vi.fn(() => { throw new Error('notification failed'); });
    const { sendEvent, server } = makeServer({ complete });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(complete).toHaveBeenCalledExactlyOnceWith('x', 0);
  });

  it('never replies to a notification whose params are refused', async () => {
    const { controller, sendEvent, server } = makeServer();
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: { index: '0', title: 'one' } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(controller.renameTab).toHaveBeenCalledTimes(0);
  });

  it('hands two calls in one turn to handlers in arrival order', async () => {
    const order: string[] = [];
    const gates = {
      first: Promise.withResolvers<{ newInput: string; newCursor: number; matches: string[] }>(),
      second: Promise.withResolvers<{ newInput: string; newCursor: number; matches: string[] }>(),
    };
    const complete = vi.fn((text: string) => {
      order.push(text);
      return gates[text as keyof typeof gates].promise;
    });
    const { sendEvent, server } = makeServer({ complete });
    const first = Promise.resolve(server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'first', cursor: 0 }, id: 15 },
      { sendEvent },
    ));
    const second = Promise.resolve(server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'second', cursor: 0 }, id: 16 },
      { sendEvent },
    ));
    expect(order).toEqual(['first', 'second']);
    expect(complete).toHaveBeenCalledTimes(2);
    gates.first.resolve({ newInput: 'one ', newCursor: 4, matches: [] });
    gates.second.resolve({ newInput: 'two ', newCursor: 4, matches: [] });
    await expect(first).resolves.toEqual({
      jsonrpc: '2.0', id: 15, result: { newInput: 'one ', newCursor: 4, matches: [] },
    });
    await expect(second).resolves.toEqual({
      jsonrpc: '2.0', id: 16, result: { newInput: 'two ', newCursor: 4, matches: [] },
    });
  });

  it('sends the init state event through the call sendEvent', async () => {
    const event = { t: 'pty', id: 'pty-1', data: 'hello' } as const;
    const stateEvent = vi.fn(() => event);
    const { sendEvent, server } = makeServer({ stateEvent });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'init', params: {}, id: 20 },
      { sendEvent },
    );
    expect(stateEvent).toHaveBeenCalledTimes(1);
    expect(sendEvent).toHaveBeenCalledExactlyOnceWith(event);
    expect(response).toEqual({ jsonrpc: '2.0', id: 20, result: null });
  });

  it('delivers a ptyResync snapshot after settling through the same sendEvent', async () => {
    const snapshot = { t: 'pty', id: 'pty-1', data: 'snapshot' } as const;
    let capturedSend: SocketSender | undefined;
    const ptyResync = vi.fn((_id: string, send: SocketSender) => { capturedSend = send; });
    const { sendEvent, server } = makeServer({ ptyResync });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'ptyResync', params: { id: 'pty-1' }, id: 21 },
      { sendEvent },
    );
    expect(response).toEqual({ jsonrpc: '2.0', id: 21, result: null });
    expect(ptyResync).toHaveBeenCalledTimes(1);
    expect(sendEvent).toHaveBeenCalledTimes(0);
    capturedSend?.(snapshot);
    expect(sendEvent).toHaveBeenCalledExactlyOnceWith(snapshot);
  });

  it('reports a notification whose params are refused without calling its handler', async () => {
    const { controller, sendEvent, server, notifications } = makeServer();
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: { index: '0', title: 'one' } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(controller.renameTab).toHaveBeenCalledTimes(0);
    expect(reported(notifications)).toEqual([
      ['client-call-failed', 'janus', 'Could not complete renameTab: Invalid renameTab params'],
    ]);
  });

  it('reports a notification whose handler throws', async () => {
    const complete = vi.fn(() => { throw new Error('complete exploded'); });
    const { sendEvent, server, notifications } = makeServer({ complete });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(reported(notifications)).toEqual([
      ['client-call-failed', 'janus', 'Could not complete complete: complete exploded'],
    ]);
  });

  it('reports a notification whose handler rejects', async () => {
    const complete = vi.fn(() => Promise.reject(new Error('complete rejected')));
    const { sendEvent, server, notifications } = makeServer({ complete });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(reported(notifications)).toEqual([
      ['client-call-failed', 'janus', 'Could not complete complete: complete rejected'],
    ]);
  });

  it('shows only the first line of a multi-line handler error', async () => {
    const renameTab = vi.fn(() => { throw new Error('first line\nsecond line'); });
    const { sendEvent, server, notifications } = makeServer({ renameTab });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: { index: 0, title: 'one' } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(reported(notifications)).toEqual([
      ['client-call-failed', 'janus', 'Could not complete renameTab: first line'],
    ]);
  });

  it('reports a thrown non-error through its text', async () => {
    const complete = vi.fn(() => { throw 'plain failure'; });
    const { sendEvent, server, notifications } = makeServer({ complete });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(reported(notifications)).toEqual([
      ['client-call-failed', 'janus', 'Could not complete complete: plain failure'],
    ]);
  });

  it.each([
    { name: 'the open tab named by tab', params: { index: '0', title: 'one', tab: 'build', label: 'janus' }, expected: 'build' },
    { name: 'the open tab named by label when tab is absent', params: { index: '0', title: 'one', label: 'build' }, expected: 'build' },
    { name: 'the open tab named by label when tab is non-string', params: { index: '0', title: 'one', tab: 42, label: 'build' }, expected: 'build' },
    { name: 'the open tab named by label when tab is closed', params: { index: '0', title: 'one', tab: 'gone', label: 'build' }, expected: 'build' },
    { name: 'the open tab named by label when tab is the notifications tab', params: { index: '0', title: 'one', tab: 'notifications', label: 'build' }, expected: 'build' },
    { name: 'janus when both names are closed', params: { index: '0', title: 'one', tab: 'gone', label: 'also-gone' }, expected: 'janus' },
    { name: 'janus when both names are the notifications tab', params: { index: '0', title: 'one', tab: 'notifications', label: 'notifications' }, expected: 'janus' },
    { name: 'janus for string params', params: 'build', expected: 'janus' },
    { name: 'janus for null params', params: null, expected: 'janus' },
    { name: 'janus for array params', params: [1, 2], expected: 'janus' },
  ])('credits a refused-params notification to $expected: $name', async ({ params, expected }) => {
    const { sendEvent, server, notifications } = makeServer();
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(reported(notifications)).toEqual([
      ['client-call-failed', expected, 'Could not complete renameTab: Invalid renameTab params'],
    ]);
  });

  it('credits janus for a refused-params notification even when no janus tab is open', async () => {
    const { sendEvent, server, notifications, tabs } = makeServer();
    tabs.splice(tabs.findIndex((tab) => tab.label === 'janus'), 1);
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: { index: '0', title: 'one', tab: 'gone', label: 'also-gone' } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(reported(notifications)).toEqual([
      ['client-call-failed', 'janus', 'Could not complete renameTab: Invalid renameTab params'],
    ]);
  });

  it.each([
    { name: 'the open tab named by tab', fields: { tab: 'build', label: 'janus' }, expected: 'build' },
    { name: 'the open tab named by label when tab is closed', fields: { tab: 'gone', label: 'build' }, expected: 'build' },
    { name: 'janus when both names are the notifications tab', fields: { tab: 'notifications', label: 'notifications' }, expected: 'janus' },
  ])('credits a handler-failure notification to $expected: $name', async ({ fields, expected }) => {
    const complete = vi.fn(() => { throw new Error('boom'); });
    const { sendEvent, server, notifications } = makeServer({ complete });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0, ...fields } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(reported(notifications)).toEqual([
      ['client-call-failed', expected, 'Could not complete complete: boom'],
    ]);
  });

  it('suppresses a later failure of the same method whatever tab it would credit', async () => {
    const complete = vi.fn(() => { throw new Error('boom'); });
    const { sendEvent, server, notifications } = makeServer({ complete });
    await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0, tab: 'build' } },
      { sendEvent },
    );
    const second = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'y', cursor: 0, tab: 'janus' } },
      { sendEvent },
    );
    expect(second).toBeNull();
    expect(complete).toHaveBeenCalledTimes(2);
    expect(reported(notifications)).toEqual([
      ['client-call-failed', 'build', 'Could not complete complete: boom'],
    ]);
  });

  it('still reports a failure of a different method after a failure', async () => {
    const complete = vi.fn(() => { throw new Error('complete boom'); });
    const renameTab = vi.fn(() => { throw new Error('rename boom'); });
    const { sendEvent, server, notifications } = makeServer({ complete, renameTab });
    await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: { index: 0, title: 'one' } },
      { sendEvent },
    );
    expect(reported(notifications)).toEqual([
      ['client-call-failed', 'janus', 'Could not complete complete: complete boom'],
      ['client-call-failed', 'janus', 'Could not complete renameTab: rename boom'],
    ]);
  });

  it('reports a method failure again after one of its notifications succeeds', async () => {
    let failure = 'first boom';
    const complete = vi.fn(() => {
      if (failure) throw new Error(failure);
    });
    const { sendEvent, server, notifications } = makeServer({ complete });
    await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    failure = '';
    const success = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    expect(success).toBeNull();
    expect(reported(notifications)).toHaveLength(1);
    failure = 'second boom';
    await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    expect(reported(notifications)).toEqual([
      ['client-call-failed', 'janus', 'Could not complete complete: first boom'],
      ['client-call-failed', 'janus', 'Could not complete complete: second boom'],
    ]);
  });

  it("does not let another method's success clear a method's suppression", async () => {
    let failure = 'first boom';
    const complete = vi.fn(() => { throw new Error(failure); });
    const { sendEvent, server, notifications } = makeServer({ complete });
    await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    const other = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: { index: 0, title: 'one' } },
      { sendEvent },
    );
    expect(other).toBeNull();
    failure = 'second boom';
    await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    expect(reported(notifications)).toEqual([
      ['client-call-failed', 'janus', 'Could not complete complete: first boom'],
    ]);
  });

  it('request failures raise nothing and do not suppress the next notification failure', async () => {
    const complete = vi.fn(() => { throw new Error('boom'); });
    const { sendEvent, server, notifications } = makeServer({ complete });
    const refused = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: { index: '0', title: 'one' }, id: 90 },
      { sendEvent },
    );
    expect(refused).toEqual({
      jsonrpc: '2.0', id: 90, error: { code: -32_602, message: 'Invalid renameTab params' },
    });
    const failed = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 }, id: 91 },
      { sendEvent },
    );
    expect(failed).toEqual({
      jsonrpc: '2.0', id: 91, error: { code: -32_603, message: 'boom' },
    });
    expect(reported(notifications)).toEqual([]);
    await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    expect(reported(notifications)).toEqual([
      ['client-call-failed', 'janus', 'Could not complete complete: boom'],
    ]);
  });

  it('a request success does not clear an earlier notification report', async () => {
    let failing = true;
    let failure = 'first boom';
    const complete = vi.fn(() => {
      if (failing) throw new Error(failure);
      return { newInput: 'x ', newCursor: 2, matches: [] };
    });
    const { sendEvent, server, notifications } = makeServer({ complete });
    await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    failing = false;
    const request = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 }, id: 92 },
      { sendEvent },
    );
    expect(request).toEqual({
      jsonrpc: '2.0', id: 92, result: { newInput: 'x ', newCursor: 2, matches: [] },
    });
    failing = true;
    failure = 'second boom';
    await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 0 } },
      { sendEvent },
    );
    expect(reported(notifications)).toEqual([
      ['client-call-failed', 'janus', 'Could not complete complete: first boom'],
    ]);
  });

  it('raises nothing for an unknown-method notification', async () => {
    const { sendEvent, server, notifications } = makeServer();
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'notAMethod', params: { tab: 'build' } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(reported(notifications)).toEqual([]);
  });

  it('raises nothing for a notification whose handler returns quietly', async () => {
    const { controller, sendEvent, server, notifications } = makeServer();
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'renameTab', params: { index: 0, title: 'one', tab: 'build' } },
      { sendEvent },
    );
    expect(response).toBeNull();
    expect(controller.renameTab).toHaveBeenCalledExactlyOnceWith(0, 'one');
    expect(reported(notifications)).toEqual([]);
  });
});
