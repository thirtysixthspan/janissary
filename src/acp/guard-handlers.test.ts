import { describe, expect, it, vi } from 'vitest';
import type { AcpLoopHandlers, AcpSession } from './types.js';
import { guardAcpHandlers, guardAcpSession, mapNativeToolResult } from './guard-handlers.js';

function spyHandlers(): AcpLoopHandlers & { startCommand: ReturnType<typeof vi.fn> } {
  return {
    startTurn: vi.fn(),
    chunk: vi.fn(),
    endTurn: vi.fn(),
    startCommand: vi.fn(),
    ranCommand: vi.fn(),
    finished: vi.fn(),
    error: vi.fn(),
  };
}

describe('guardAcpHandlers', () => {
  it('forwards startCommand and every ranCommand argument while active', () => {
    const handlers = spyHandlers();
    const guarded = guardAcpHandlers(handlers, () => true);
    guarded.startCommand?.('file read a.txt', true);
    guarded.ranCommand('db sqlite query shop SELECT 1', 'refused', false, 'disabled');
    expect(handlers.startCommand).toHaveBeenCalledWith('file read a.txt', true);
    expect(handlers.ranCommand).toHaveBeenCalledWith('db sqlite query shop SELECT 1', 'refused', false, 'disabled');
  });

  it('drops startCommand and ranCommand while inactive', () => {
    const handlers = spyHandlers();
    const guarded = guardAcpHandlers(handlers, () => false);
    guarded.startCommand?.('file read a.txt', true);
    guarded.ranCommand('file read a.txt', 'contents', true);
    expect(handlers.startCommand).not.toHaveBeenCalled();
    expect(handlers.ranCommand).not.toHaveBeenCalled();
  });

  it('does not throw when the wrapped handlers have no startCommand', () => {
    const handlers: AcpLoopHandlers = spyHandlers();
    delete handlers.startCommand;
    const guarded = guardAcpHandlers(handlers, () => true);
    expect(() => guarded.startCommand?.('file read a.txt', true)).not.toThrow();
  });
});

function sessionFixture() {
  const prompt = vi.fn<AcpSession['prompt']>();
  const onChunk = vi.fn();
  const onEnd = vi.fn();
  const onError = vi.fn();
  const session = { prompt, cancel: vi.fn(), kill: vi.fn(), shutdown: vi.fn() };
  return { session, prompt, handlers: { onChunk, onEnd, onError } };
}

describe('guardAcpSession', () => {
  it('forwards the prompt and all provider callbacks while active', () => {
    const { session, prompt, handlers } = sessionFixture();
    const guarded = guardAcpSession(session, () => true);

    guarded.prompt('prompt text', handlers);
    const [text, callbacks] = prompt.mock.calls[0];
    callbacks.onChunk('chunk text');
    callbacks.onEnd('end_turn');
    callbacks.onError('error text');

    expect(text).toBe('prompt text');
    expect(handlers.onChunk).toHaveBeenCalledExactlyOnceWith('chunk text');
    expect(handlers.onEnd).toHaveBeenCalledExactlyOnceWith('end_turn');
    expect(handlers.onError).toHaveBeenCalledExactlyOnceWith('error text');
  });

  it('drops retained provider callbacks after the attempt becomes inactive', () => {
    const { session, prompt, handlers } = sessionFixture();
    let active = true;
    const guarded = guardAcpSession(session, () => active);
    guarded.prompt('prompt text', handlers);
    const [, callbacks] = prompt.mock.calls[0];

    active = false;
    callbacks.onChunk('late chunk');
    callbacks.onEnd('end_turn');
    callbacks.onError('late error');

    expect(handlers.onChunk).not.toHaveBeenCalled();
    expect(handlers.onEnd).not.toHaveBeenCalled();
    expect(handlers.onError).not.toHaveBeenCalled();
  });

  it('does not send a prompt after the attempt becomes inactive', () => {
    const { session, prompt, handlers } = sessionFixture();
    guardAcpSession(session, () => false).prompt('prompt text', handlers);
    expect(prompt).not.toHaveBeenCalled();
  });
});

describe('mapNativeToolResult', () => {
  it('rejects an undispatched command even when it includes a string', () => {
    expect(() => mapNativeToolResult({
      dispatched: false, output: 'captured', result: 'unexpected answer',
    }, 'unknown command')).toThrow('No ACP tool matched command: unknown command');
  });

  it.each([
    ['empty core string', { coreResponse: true, result: '' }, ''],
    ['core object', { coreResponse: true, result: { receipt: true } }, 'captured'],
    ['missing result', {}, 'captured'],
    ['ordinary object', { result: { value: 1 } }, '{"value":1}'],
    ['symbol', { result: Symbol('value') }, 'Symbol(value)'],
  ])('maps a %s using the existing result priority', (_case, result, expected) => {
    expect(mapNativeToolResult({ dispatched: true, output: 'captured', ...result }, 'test command')).toBe(expected);
  });
});
