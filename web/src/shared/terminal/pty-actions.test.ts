import { describe, expect, it, vi } from 'vitest';
import { ptyActions } from './pty-actions';
import type { ConnectionPhase } from '../ws/reconnect-policy';

describe('ptyActions', () => {
  it('delegates attachment and detachment', () => {
    const detach = vi.fn();
    const attachPty = vi.fn(() => detach);
    const actions = ptyActions({ send: vi.fn(), attachPty });
    const onData = vi.fn();
    expect(actions.attach('p1', onData)).toBe(detach);
    expect(attachPty).toHaveBeenCalledWith('p1', onData);
  });

  it('maps terminal actions to their protocol calls', () => {
    const send = vi.fn();
    const actions = ptyActions({ send, attachPty: vi.fn(() => () => {}) });
    actions.input('p1', 'hello');
    actions.resize('p1', 80, 24);
    actions.resync('p1');
    actions.reportColors('p1', '#fff', '#000');
    actions.kill('p1');
    expect(send.mock.calls).toEqual([
      [{ method: 'ptyInput', params: { id: 'p1', data: 'hello' } }],
      [{ method: 'ptyResize', params: { id: 'p1', cols: 80, rows: 24 } }],
      [{ method: 'ptyResync', params: { id: 'p1' } }],
      [{ method: 'reportTerminalColors', params: { id: 'p1', fg: '#fff', bg: '#000' } }],
      [{ method: 'ptyKill', params: { id: 'p1' } }],
    ]);
  });

  it('reports only the connected phase as a reconnect, and unsubscribes', () => {
    let report: ((phase: ConnectionPhase) => void) | undefined;
    const unsubscribe = vi.fn();
    const actions = ptyActions({
      send: vi.fn(),
      attachPty: vi.fn(() => () => {}),
      onConnectionStatus: (listener) => { report = listener; return unsubscribe; },
    });
    const listener = vi.fn();
    const stop = actions.onReconnect(listener);
    report?.('reconnecting');
    expect(listener).not.toHaveBeenCalled();
    report?.('connected');
    expect(listener).toHaveBeenCalledOnce();
    stop();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('has nothing to report when the transport carries no connection status', () => {
    const actions = ptyActions({ send: vi.fn(), attachPty: vi.fn(() => () => {}) });
    const listener = vi.fn();
    actions.onReconnect(listener)();
    expect(listener).not.toHaveBeenCalled();
  });
});
