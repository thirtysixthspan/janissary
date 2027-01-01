import { describe, expect, it } from 'vitest';
import {
  CLIENT_METHOD_CONTRACTS, classifyJsonRpcFrame, clientParamsProblem, clientReplyMode,
  encodeServerEventNotification, isClientMessage,
} from './message.js';
import { isPluginFailedParams, isPluginIntentParams } from '../client-params/plugin.js';
import { isTerminalColors } from '../harness/terminal-colors.js';
import type { ClientMessage } from '../protocol.js';

describe('isClientMessage', () => {
  it('accepts a recognized RPC envelope with object params', () => {
    expect(isClientMessage({
      t: 'rpc',
      id: 1,
      method: 'command',
      params: { text: 'help' },
    })).toBe(true);
  });

  it.each([
    ['core-rpc', 'command', { text: 'help' }],
    ['file-navigator', 'fileNavigatorCollapseAll', { label: 'files' }],
    ['editor', 'editorSync', { url: '/open/1', content: 'x' }],
    ['monitor', 'runSuggestion', { id: 's1' }],
    ['schedule', 'closeScheduleLaunch', {}],
    ['plugin', 'pluginIntent', { tab: 'fixture', intent: 'echo', payload: {} }],
  ])('accepts a %s method, so that domain stays wired into the RpcCall union', (_domain, method, params) => {
    expect(isClientMessage({ t: 'rpc', id: 1, method, params })).toBe(true);
  });

  it.each([
    null,
    [],
    'rpc',
    { t: 'event', id: 1, method: 'command', params: {} },
    { t: 'rpc', id: '1', method: 'command', params: {} },
    { t: 'rpc', id: 1, method: 'unknown', params: {} },
    { t: 'rpc', id: 1, method: 'command' },
    { t: 'rpc', id: 1, method: 'command', params: null },
    { t: 'rpc', id: 1, method: 'command', params: [] },
    { t: 'rpc', id: 1, method: 'command', params: 'help' },
  ])('rejects an invalid envelope %#', (value) => {
    expect(isClientMessage(value)).toBe(false);
  });

  it('declares the complete result and deferred reply method sets', () => {
    const methodsByMode = Object.groupBy(
      Object.entries(CLIENT_METHOD_CONTRACTS),
      ([, mode]) => mode,
    );

    expect(methodsByMode.result?.map(([method]) => method)).toEqual([
      'complete',
      'defaultMenuSelectionAction',
      'deleteFileNavigatorItems',
      'editorPersonas',
      'fileNavigatorOpeners',
      'fileNavigatorSelectionAction',
      'moveFileNavigatorItem',
      'moveFileNavigatorItems',
      'pasteFileNavigatorItems',
      'pluginTerminalAttach',
      'redoFileNavigatorItem',
      'remoteSession',
      'renameFileNavigatorItem',
      'undoFileNavigatorItem',
    ]);
    expect(methodsByMode.deferred?.map(([method]) => method)).toEqual([
      'editorSuggest',
      'fileNavigatorOpen',
      'fileNavigatorCreateFile',
      'fileNavigatorCreateDirectory',
      'fileNavigatorSearch',
      'projectFiles',
      'pluginIntent',
    ]);
    expect(clientReplyMode('command')).toBe('ack');
    expect(clientReplyMode('openConnectionRecord')).toBe('ack');
    expect(clientReplyMode('unknown')).toBeUndefined();
  });
});

describe('clientParamsProblem', () => {
  const message = (method: string, params: unknown) =>
    ({ t: 'rpc', id: 1, method, params } as unknown as ClientMessage);

  // The envelope check used to be the whole boundary: a known method name and an object for
  // `params` was enough, and the dispatcher then read each field at its declared type.
  it.each([
    ['a string where reportLayout declares a number', 'reportLayout', { sidebarLeft: '240', sidebarRight: 300, tabAreaPct: 62 }],
    ['a missing saveFile content', 'saveFile', { url: '/open/1' }],
    ['a null editorSync url', 'editorSync', { url: null, content: 'x' }],
    ['a string renameTab index', 'renameTab', { index: '0', title: 'one' }],
    ['a dir outside moveTab\'s union', 'moveTab', { dir: 0 }],
    ['a command params with no text', 'command', {}],
    ['a missing terminal color', 'reportTerminalColors', { id: 'pty-1', fg: '#fff' }],
    ['a non-string terminal color', 'reportTerminalColors', { id: 'pty-1', fg: 0, bg: '#17181b' }],
    ['a hybrid sibling reorderTabTo request', 'reorderTabTo', { from: 0, to: 3, parentIdentity: 'parent', sourceIdentity: 'source', destinationIdentity: 'destination' }],
  ])('names the method for %s', (_case, method, params) => {
    expect(clientParamsProblem(message(method, params))).toBe(`Invalid ${method} params`);
  });

  it.each([
    ['command', { text: 'help' }],
    ['reportLayout', { sidebarLeft: 240, sidebarRight: 300, tabAreaPct: 62.5, splitPct: 50 }],
    ['reportTerminalColors', { id: 'pty-1', fg: '#e4e5e7', bg: '#17181b' }],
    ['init', {}],
  ])('reports no problem for well-typed %s params', (method, params) => {
    expect(clientParamsProblem(message(method, params))).toBeUndefined();
  });

  // Shape is all this decoder checks; the values are held to being colors where they are used, since
  // that is where a bad one would matter and where the refusal can be answered rather than dropped.
  // Padded hex is accepted on purpose: a computed custom property comes back with its whitespace.
  it.each([
    ['a named color', 'red', false],
    ['an rgb() function', 'rgb(1, 2, 3)', false],
    ['an empty string', '', false],
    ['a leading space on a hex color', ' #fff', true],
    ['six digits', '#ffffff', true],
    ['three digits', '#fff', true],
    ['an alpha pair', '#ffffffff', true],
    ['a missing hash', 'fff', false],
  ])('accepts %s only where it is a plain color', (_case, color, accepted) => {
    expect(isTerminalColors({ fg: color, bg: '#17181b' })).toBe(accepted);
  });

  it('refuses a colors payload that is not a pair of strings', () => {
    expect(isTerminalColors(null)).toBe(false);
    expect(isTerminalColors(['#fff', '#000'])).toBe(false);
    expect(isTerminalColors({ fg: '#fff' })).toBe(false);
  });

  // The envelope and the params are separate failures with separate answers: one is dropped, the
  // other is told what was wrong with it.
  it('is asked only of envelopes that already passed the envelope check', () => {
    expect(isClientMessage({ t: 'rpc', id: 1, method: 'command', params: { text: 7 } })).toBe(true);
  });
});

describe('plugin RPC guards', () => {
  it('validates every plugin intent field and requires a payload key', () => {
    expect(isPluginIntentParams({ tab: 'fixture', intent: 'echo', payload: { value: 1 } })).toBe(true);
    expect(isPluginIntentParams({ tab: 'fixture', intent: 'echo', payload: null })).toBe(true);
    for (const value of [
      null,
      [],
      { tab: 'fixture', intent: 'echo' },
      { tab: 1, intent: 'echo', payload: {} },
      { tab: 'fixture', intent: [], payload: {} },
    ]) expect(isPluginIntentParams(value)).toBe(false);
  });

  it('validates every plugin failure field', () => {
    expect(isPluginFailedParams({ tab: 'fixture', reason: 'render failed' })).toBe(true);
    for (const value of [
      null,
      [],
      { tab: 'fixture' },
      { tab: 1, reason: 'failed' },
      { tab: 'fixture', reason: { message: 'failed' } },
    ]) expect(isPluginFailedParams(value)).toBe(false);
  });

  it('recognizes both generic plugin methods and no video-specific method', () => {
    expect(isClientMessage({
      t: 'rpc', id: 1, method: 'pluginIntent', params: { tab: 'fixture', intent: 'echo', payload: {} },
    })).toBe(true);
    expect(isClientMessage({
      t: 'rpc', id: 2, method: 'pluginFailed', params: { tab: 'fixture', reason: 'failed' },
    })).toBe(true);
    expect(isClientMessage({
      t: 'rpc', id: 3, method: 'captureVideoFrame', params: {},
    })).toBe(false);
  });
});

describe('classifyJsonRpcFrame', () => {
  const parsedErrorResponse = (raw: string) => {
    const classification = classifyJsonRpcFrame(raw);
    if (classification.kind !== 'error') throw new Error(`expected an error classification for ${raw}`);
    return JSON.parse(classification.response) as unknown;
  };

  it.each([
    ['an array frame', '[{"jsonrpc":"2.0","method":"command","params":{},"id":1}]'],
    ['a null frame', 'null'],
    ['a number frame', '42'],
    ['a string frame', '"command"'],
    ['malformed JSON', '{"jsonrpc":"2.0",'],
  ])('drops %s with no payload', (_label, raw) => {
    expect(classifyJsonRpcFrame(raw)).toEqual({ kind: 'dropped' });
  });

  it.each([
    ['a wrong jsonrpc version with a numeric id', '{"jsonrpc":"1.0","method":"command","params":{},"id":7}', 7],
    ['a missing jsonrpc version with a string id', '{"method":"command","params":{},"id":"req-1"}', 'req-1'],
    ['a missing method with a usable id', '{"jsonrpc":"2.0","params":{},"id":8}', 8],
    ['a non-string method with a usable id', '{"jsonrpc":"2.0","method":42,"params":{},"id":"req-2"}', 'req-2'],
    ['a result member with a usable id', '{"jsonrpc":"2.0","method":"command","result":{"ok":true},"id":9}', 9],
    ['an error member with a usable id', '{"jsonrpc":"2.0","method":"command","error":{"code":-32000,"message":"boom"},"id":10}', 10],
    ['a wrong version with a zero id', '{"jsonrpc":"1.0","method":"command","params":{},"id":0}', 0],
  ])('answers %s with -32600 naming its id', (_label, raw, id) => {
    expect(parsedErrorResponse(raw)).toEqual({
      jsonrpc: '2.0',
      id,
      error: { code: -32_600, message: 'Invalid Request' },
    });
  });

  it.each([
    ['a wrong version and no id', '{"jsonrpc":"1.0","method":"command","params":{}}'],
    ['a missing method and no id', '{"jsonrpc":"2.0","params":{}}'],
    ['a wrong version with a null id', '{"jsonrpc":"1.0","method":"command","params":{},"id":null}'],
    ['a result member with a null id', '{"jsonrpc":"2.0","method":"command","result":{},"id":null}'],
    ['a wrong version with an object id', '{"jsonrpc":"1.0","method":"command","params":{},"id":{"value":1}}'],
    ['a wrong version with an array id', '{"jsonrpc":"1.0","method":"command","params":{},"id":[1]}'],
    ['a wrong version with a boolean id', '{"jsonrpc":"1.0","method":"command","params":{},"id":true}'],
    ['a wrong version with a non-finite id', '{"jsonrpc":"1.0","method":"command","params":{},"id":1e999}'],
    ['an otherwise valid frame with a null id', '{"jsonrpc":"2.0","method":"command","params":{},"id":null}'],
    ['an otherwise valid frame with an object id', '{"jsonrpc":"2.0","method":"command","params":{},"id":{}}'],
    ['an otherwise valid frame with an array id', '{"jsonrpc":"2.0","method":"command","params":{},"id":[]}'],
    ['an otherwise valid frame with a boolean id', '{"jsonrpc":"2.0","method":"command","params":{},"id":false}'],
    ['an otherwise valid frame with a non-finite id', '{"jsonrpc":"2.0","method":"command","params":{},"id":1e999}'],
  ])('drops %s with no payload', (_label, raw) => {
    expect(classifyJsonRpcFrame(raw)).toEqual({ kind: 'dropped' });
  });

  it.each([
    [
      'a numeric id request',
      '{"jsonrpc":"2.0","method":"command","params":{"text":"help"},"id":1}',
      { jsonrpc: '2.0', method: 'command', params: { text: 'help' }, id: 1 },
    ],
    [
      'a string id request',
      '{"jsonrpc":"2.0","method":"command","params":{"text":"help"},"id":"req-3"}',
      { jsonrpc: '2.0', method: 'command', params: { text: 'help' }, id: 'req-3' },
    ],
    [
      'a notification with no id',
      '{"jsonrpc":"2.0","method":"command","params":{"text":"help"}}',
      { jsonrpc: '2.0', method: 'command', params: { text: 'help' } },
    ],
    [
      'a request with missing params',
      '{"jsonrpc":"2.0","method":"command","id":2}',
      { jsonrpc: '2.0', method: 'command', id: 2 },
    ],
    [
      'a request with array params',
      '{"jsonrpc":"2.0","method":"command","params":[1,2],"id":3}',
      { jsonrpc: '2.0', method: 'command', params: [1, 2], id: 3 },
    ],
    [
      'a request with a zero id',
      '{"jsonrpc":"2.0","method":"command","params":{},"id":0}',
      { jsonrpc: '2.0', method: 'command', params: {}, id: 0 },
    ],
    [
      'a request with an empty string id',
      '{"jsonrpc":"2.0","method":"command","params":{},"id":""}',
      { jsonrpc: '2.0', method: 'command', params: {}, id: '' },
    ],
  ])('classifies %s as a call unchanged', (_label, raw, request) => {
    expect(classifyJsonRpcFrame(raw)).toEqual({ kind: 'call', request });
  });
});

describe('encodeServerEventNotification', () => {
  it('encodes a pty event without mutating it', () => {
    const event = { t: 'pty', id: 'pty-1', data: 'hello' } as const;
    expect(JSON.parse(encodeServerEventNotification(event)) as unknown).toEqual({
      jsonrpc: '2.0',
      method: 'pty',
      params: { id: 'pty-1', data: 'hello' },
    });
    expect(event).toEqual({ t: 'pty', id: 'pty-1', data: 'hello' });
  });

  it.each([
    ['bye', { t: 'bye' }],
    ['toast-clear', { t: 'toast-clear' }],
  ] as const)('encodes %s with empty object params', (method, event) => {
    expect(JSON.parse(encodeServerEventNotification(event)) as unknown).toEqual({
      jsonrpc: '2.0',
      method,
      params: {},
    });
  });
});
