import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SocketSender } from '../message/rpc-handlers.js';
import type { Controller } from '../controller.js';
import type { ServerEvent } from '../protocol.js';
import {
  SAVE_CONFLICT_CODE, SAVE_CONFLICT_DATA, SAVE_CONFLICT_ERROR,
} from '../editor/save-conflict.js';
import { createRpcServer } from './rpc-server.js';

function makeServer(overrides: Record<string, unknown> = {}) {
  const sendEvent = vi.fn<(event: ServerEvent) => void>();
  const controller = {
    renameTab: vi.fn(),
    complete: vi.fn(),
    openConnectionRecord: vi.fn(),
    saveFile: vi.fn(),
    stateEvent: vi.fn(),
    ptyResync: vi.fn(),
    ...overrides,
  };
  return { controller, sendEvent, server: createRpcServer(controller as unknown as Controller) };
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

  it('sends a returned handler value whole with no result check', async () => {
    const value = { newInput: 'done ', choices: ['READ'] };
    const complete = vi.fn(() => value);
    const { sendEvent, server } = makeServer({ complete });
    const response = await server.receive(
      { jsonrpc: '2.0', method: 'complete', params: { text: 'x', cursor: 1 }, id: 13 },
      { sendEvent },
    );
    expect(response).toEqual({ jsonrpc: '2.0', id: 13, result: value });
    expect(complete).toHaveBeenCalledExactlyOnceWith('x', 1);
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
      first: Promise.withResolvers<{ newInput: string }>(),
      second: Promise.withResolvers<{ newInput: string }>(),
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
    gates.first.resolve({ newInput: 'one ' });
    gates.second.resolve({ newInput: 'two ' });
    await expect(first).resolves.toEqual({ jsonrpc: '2.0', id: 15, result: { newInput: 'one ' } });
    await expect(second).resolves.toEqual({ jsonrpc: '2.0', id: 16, result: { newInput: 'two ' } });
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
});
