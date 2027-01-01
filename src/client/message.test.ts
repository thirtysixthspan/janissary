import { describe, expect, it } from 'vitest';
import { classifyJsonRpcFrame, encodeServerEventNotification } from './message.js';
import { isPluginFailedParams, isPluginIntentParams } from '../client-params/plugin.js';
import { isTerminalColors } from '../harness/terminal-colors.js';

// Shape is all this guard checks; the values are held to being colors where they are used, since
// that is where a bad one would matter and where the refusal can be answered rather than dropped.
// Padded hex is accepted on purpose: a computed custom property comes back with its whitespace.
describe('terminal color shapes', () => {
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
