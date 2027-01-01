import { describe, expect, it, vi } from 'vitest';
import { pluginHandlers } from './plugin.js';
import type { Controller } from '../controller.js';
import type { SocketSender } from './rpc-handlers.js';

const makeController = () => ({
  defaultMenuSelectionAction: vi.fn(() => ({ label: 'files-1', choices: [] })),
  runDefaultMenuSelectionAction: vi.fn(),
  pluginIntent: vi.fn(),
  pluginFailed: vi.fn(),
}) as unknown as Controller;

const send: SocketSender = vi.fn();

describe('pluginHandlers default-menu cases', () => {
  it('replies with the current default-menu selection', () => {
    const controller = makeController();
    const result = pluginHandlers.defaultMenuSelectionAction(controller, { selection: 'first' }, send);
    expect(controller.defaultMenuSelectionAction).toHaveBeenCalledOnce();
    expect(result).toEqual({ label: 'files-1', choices: [] });
  });

  // Running a selection is fire-and-forget: what it produces is the opened file or the chosen
  // plugin's own tab, not a reply, so the RPC acknowledges.
  it('runs the chosen action and acknowledges', () => {
    const controller = makeController();
    const result = pluginHandlers.runDefaultMenuSelectionAction(
      controller, { selection: 'first', action: 'open' }, send,
    );
    expect(controller.runDefaultMenuSelectionAction).toHaveBeenCalledExactlyOnceWith('first', 'open', undefined);
    expect(result).toBeUndefined();
  });

  it('passes the tab the selection came from to the controller', () => {
    const controller = makeController();
    pluginHandlers.runDefaultMenuSelectionAction(
      controller, { selection: 'first', action: 'open', tab: 'shell-2' }, send,
    );
    expect(controller.runDefaultMenuSelectionAction)
      .toHaveBeenCalledExactlyOnceWith('first', 'open', 'shell-2');
  });
});

describe('pluginHandlers plugin cases', () => {
  it('hands a plugin intent its tab, intent, and payload untouched', () => {
    const controller = makeController();
    const result = pluginHandlers.pluginIntent(
      controller, { tab: 'files-1', intent: 'queue', payload: { ids: [1, 2] } }, send,
    );
    expect(controller.pluginIntent).toHaveBeenCalledExactlyOnceWith('files-1', 'queue', { ids: [1, 2] });
    expect(result).toBeUndefined();
  });

  it('reports a plugin failure and acknowledges', () => {
    const controller = makeController();
    const result = pluginHandlers.pluginFailed(
      controller, { tab: 'files-1', reason: 'exports no handler' }, send,
    );
    expect(controller.pluginFailed).toHaveBeenCalledExactlyOnceWith('files-1', 'exports no handler');
    expect(result).toBeUndefined();
  });

  it('routes a plugin intent and replies with the plugin result', async () => {
    const controller = makeController();
    vi.mocked(controller.pluginIntent).mockResolvedValue({ echoed: true });
    const result = pluginHandlers.pluginIntent(
      controller, { tab: 'video', intent: 'echo', payload: { value: 1 } }, send,
    );
    expect(controller.pluginIntent).toHaveBeenCalledWith('video', 'echo', { value: 1 });
    await expect(result).resolves.toEqual({ echoed: true });
  });

  it('returns plugin intent rejections as a rejected promise', async () => {
    const controller = makeController();
    vi.mocked(controller.pluginIntent).mockRejectedValueOnce(new Error('plugin disabled'));
    const result = pluginHandlers.pluginIntent(
      controller, { tab: 'video', intent: 'echo', payload: null }, send,
    );
    await expect(result).rejects.toThrow('plugin disabled');
  });

  it('propagates a closed plugin failure report throw', () => {
    const controller = makeController();
    vi.mocked(controller.pluginFailed).mockImplementationOnce(() => {
      throw new Error('Plugin tab "closed" not found');
    });
    expect(() => pluginHandlers.pluginFailed(
      controller, { tab: 'closed', reason: 'late failure' }, send,
    )).toThrow('Plugin tab "closed" not found');
  });

  it('rejects malformed plugin intent fields without calling the controller', () => {
    const controller = makeController();
    expect(() => pluginHandlers.pluginIntent(
      controller, { tab: 2, intent: 'echo', payload: {} } as never, send,
    )).toThrow('Invalid pluginIntent params');
    expect(controller.pluginIntent).not.toHaveBeenCalled();
  });

  it('rejects malformed client plugin failure reports', () => {
    const controller = makeController();
    expect(() => pluginHandlers.pluginFailed(
      controller, { tab: 'video', reason: [] } as never, send,
    )).toThrow('Invalid pluginFailed params');
    expect(controller.pluginFailed).not.toHaveBeenCalled();
  });
});

// The params boundary validates a method's params before reaching here, so these re-checks are
// belt-and-braces. They are still load-bearing: these handlers are what keep a param the boundary
// let through from being read at a declared type it does not have.
describe('pluginHandlers re-check their params', () => {
  it.each([
    ['pluginIntent', 'Invalid pluginIntent params'],
    ['pluginFailed', 'Invalid pluginFailed params'],
  ] as const)('refuses %s carrying params the guard rejects', (method, message) => {
    const controller = makeController();
    const params = method === 'pluginIntent' ? { tab: 'files-1' } : { tab: 7, reason: 'broke' };
    const call = method === 'pluginIntent'
      ? () => pluginHandlers.pluginIntent(controller, params as never, send)
      : () => pluginHandlers.pluginFailed(controller, params as never, send);
    expect(call).toThrow(message);
    expect(controller.pluginIntent).not.toHaveBeenCalled();
    expect(controller.pluginFailed).not.toHaveBeenCalled();
  });
});
