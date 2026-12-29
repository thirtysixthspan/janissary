import { describe, expect, it, vi, beforeEach } from 'vitest';
import { captureWiring } from './wire.js';
import { buildAutoApprover } from '../auto/approve-wire.js';
import { buildAutoResumer } from '../auto/resume-wire.js';
import { busyStatusHandler } from '../busy/status.js';
import { createKeepAlive } from '../keep/alive/index.js';
import { reportKeepAliveState } from '../keep/alive/state.js';
import type { ScreenCapture } from '../screen.js';
import type { Managers } from '../../managers.js';

vi.mock('../auto/approve-wire.js', () => ({ buildAutoApprover: vi.fn() }));
vi.mock('../auto/resume-wire.js', () => ({ buildAutoResumer: vi.fn() }));
vi.mock('../busy/status.js', () => ({ busyStatusHandler: vi.fn() }));
vi.mock('../keep/alive/index.js', () => ({ createKeepAlive: vi.fn() }));
vi.mock('../keep/alive/state.js', () => ({ reportKeepAliveState: vi.fn() }));

const managers = {} as Managers;

function capture(settled?: true): ScreenCapture {
  return { text: 'screen', capturedAt: 0, ...(settled && { settled }) };
}

describe('captureWiring', () => {
  const approver = { onCapture: vi.fn(), isStuck: false };
  const resumer = { onCapture: vi.fn(), isParked: false };
  const busy = vi.fn();
  const keepAliveHandle = {
    isKeepAliveTurn: vi.fn(() => false),
    onCapture: vi.fn(),
    onCommittedBusy: vi.fn(),
    state: vi.fn(() => 'waiting' as const),
    dispose: vi.fn(),
  };
  const pty = { input: vi.fn() };
  const pendingFor = vi.fn();
  const managersWithPty = { pty, questions: { pendingFor } } as unknown as Managers;

  beforeEach(() => {
    approver.onCapture.mockReset();
    resumer.onCapture.mockReset();
    busy.mockReset();
    keepAliveHandle.onCapture.mockReset();
    keepAliveHandle.onCommittedBusy.mockReset();
    keepAliveHandle.isKeepAliveTurn.mockReset().mockReturnValue(false);
    keepAliveHandle.state.mockReset().mockReturnValue('waiting' as const);
    keepAliveHandle.dispose.mockReset();
    pendingFor.mockReset();
    // Cleared as well as reset, so a case asserting a builder was never called is reading this case
    // and not the one before it.
    vi.mocked(buildAutoApprover).mockClear().mockReturnValue(approver as never);
    vi.mocked(buildAutoResumer).mockClear().mockReturnValue(resumer as never);
    vi.mocked(busyStatusHandler).mockClear().mockReturnValue(busy);
    vi.mocked(createKeepAlive).mockClear().mockReturnValue(keepAliveHandle as never);
    vi.mocked(reportKeepAliveState).mockClear();
  });

  it('feeds an ordinary capture to the approver, then the resumer, then the busy handler', () => {
    const order: string[] = [];
    approver.onCapture.mockImplementation(() => { order.push('approver'); });
    resumer.onCapture.mockImplementation(() => { order.push('resumer'); });
    busy.mockImplementation(() => { order.push('busy'); });
    const { handler } = captureWiring(managers, 'codex', 'codex', 'pty-1', true, true);
    handler?.(capture());
    // The resumer runs before the busy handler so the handler reads its parked state as of this
    // same capture; a capture reaching them the other way round would badge a tab already parked.
    expect(order).toEqual(['approver', 'resumer', 'busy']);
  });

  it.each([true, false])('shares a fresh capture’s gate decision (%s) with busy tracking', (gate) => {
    approver.onCapture.mockReturnValue(gate);
    const { handler } = captureWiring(managers, 'claude', 'claude', 'pty-1', true, true);
    const frame = capture();

    handler?.(frame);

    expect(approver.onCapture).toHaveBeenCalledExactlyOnceWith(frame);
    expect(busy).toHaveBeenCalledExactlyOnceWith(frame, { gate, stuck: false, parked: false, usageLimit: false });
  });

  it('hands the busy handler the approver’s stuck state and the resumer’s parked state', () => {
    approver.isStuck = true;
    resumer.isParked = true;
    approver.onCapture.mockReturnValue(false);
    try {
      const { handler } = captureWiring(managers, 'codex', 'codex', 'pty-1', true, true);
      handler?.(capture());
      expect(busy).toHaveBeenCalledExactlyOnceWith(capture(), { gate: false, stuck: true, parked: true, usageLimit: true });
    } finally {
      approver.isStuck = false;
      resumer.isParked = false;
    }
  });

  it('feeds a settled re-read to the busy handler only', () => {
    const { handler } = captureWiring(managers, 'codex', 'codex', 'pty-1', true, true);
    handler?.(capture(true));
    expect(approver.onCapture).not.toHaveBeenCalled();
    expect(resumer.onCapture).not.toHaveBeenCalled();
    expect(busy).toHaveBeenCalledWith(capture(true), { gate: false, stuck: false, parked: false, usageLimit: false });
  });

  it('builds no resumer for a launch with auto-resume off, and reports none', () => {
    const { handler, autoResumer } = captureWiring(managers, 'codex', 'codex', 'pty-1', true, false);
    expect(buildAutoResumer).not.toHaveBeenCalled();
    expect(autoResumer).toBeUndefined();
    handler?.(capture());
    expect(resumer.onCapture).not.toHaveBeenCalled();
    expect(busy).toHaveBeenCalledOnce();
  });

  it('feeds the resumer with auto-approve off, so a limit is still recognized', () => {
    const { handler } = captureWiring(managers, 'codex', 'codex', 'pty-1', false, true);
    expect(buildAutoApprover).not.toHaveBeenCalled();
    expect(buildAutoResumer).toHaveBeenCalledOnce();
    handler?.(capture());
    expect(resumer.onCapture).toHaveBeenCalledOnce();
    expect(busy).toHaveBeenCalledOnce();
  });

  it('builds no keep-alive module and reports none without a setting', () => {
    const wiring = captureWiring(managers, 'codex', 'codex', 'pty-1', true, true);

    expect(createKeepAlive).not.toHaveBeenCalled();
    expect(wiring.keepAlive).toBeUndefined();
    wiring.handler?.(capture());
    expect(keepAliveHandle.onCapture).not.toHaveBeenCalled();
  });

  it('builds the keep-alive module with one options object and reports the returned handle', () => {
    const setting = { minutes: 5, limitMinutes: 20 };
    // The real module reports its initial `waiting` state through `onState` at build.
    vi.mocked(createKeepAlive).mockImplementation((options) => {
      options.onState('waiting');
      return keepAliveHandle as never;
    });

    const wiring = captureWiring(managersWithPty, 'claude', 'my-tab', 'pty-1', false, false, setting);

    expect(createKeepAlive).toHaveBeenCalledOnce();
    const call = vi.mocked(createKeepAlive).mock.calls[0];
    expect(call).toHaveLength(1);
    const options = call?.[0];
    expect(Object.keys(options ?? {})).toHaveLength(6);
    expect(Object.keys(options ?? {})).toEqual(expect.arrayContaining(
      ['harnessName', 'hasQuestion', 'onState', 'pty', 'ptyId', 'setting']));
    expect(options?.setting).toBe(setting);
    expect(options?.harnessName).toBe('claude');
    expect(options?.ptyId).toBe('pty-1');
    expect(options?.pty).toBe(pty);
    expect(options?.hasQuestion()).toBe(false);
    expect(pendingFor).toHaveBeenCalledWith('my-tab');
    pendingFor.mockReturnValue({ id: 'q1' });
    expect(options?.hasQuestion()).toBe(true);
    // The initial waiting report reaches the setter through the callback, at build.
    expect(reportKeepAliveState).toHaveBeenCalledExactlyOnceWith(managersWithPty, 'my-tab', 'waiting');
    expect(wiring.keepAlive).toBe(keepAliveHandle);
    expect(busyStatusHandler).toHaveBeenCalledWith('claude', 'my-tab', managersWithPty, 'pty-1', keepAliveHandle);
  });

  it('feeds the approver, then the resumer, then the module’s facts, then the busy handler', () => {
    const order: string[] = [];
    approver.onCapture.mockImplementation(() => { order.push('approver'); return true; });
    resumer.onCapture.mockImplementation(() => { order.push('resumer'); });
    keepAliveHandle.onCapture.mockImplementation(() => { order.push('keepAlive'); });
    busy.mockImplementation(() => { order.push('busy'); });
    resumer.isParked = true;
    try {
      const { handler } = captureWiring(managers, 'codex', 'codex', 'pty-1', true, true, { minutes: 1 });
      handler?.(capture());

      expect(order).toEqual(['approver', 'resumer', 'keepAlive', 'busy']);
      expect(keepAliveHandle.onCapture).toHaveBeenCalledExactlyOnceWith(
        { gate: true, parked: true, usageLimit: true });
      expect(busy).toHaveBeenCalledExactlyOnceWith(
        capture(), { gate: true, stuck: false, parked: true, usageLimit: true });
      expect(busyStatusHandler).toHaveBeenCalledWith('codex', 'codex', managers, 'pty-1', keepAliveHandle);
    } finally {
      resumer.isParked = false;
    }
  });

  it('feeds only the module’s facts when there is no busy handler and no other consumer', () => {
    vi.mocked(busyStatusHandler).mockReturnValue(undefined);
    const wiring = captureWiring(managersWithPty, 'mystery', 'mystery', 'pty-1', false, false, { minutes: 1 });

    expect(wiring.keepAlive).toBe(keepAliveHandle);
    expect(wiring.handler).toBeDefined();
    wiring.handler?.(capture());

    expect(keepAliveHandle.onCapture).toHaveBeenCalledExactlyOnceWith(
      { gate: false, parked: false, usageLimit: false });
    expect(busy).not.toHaveBeenCalled();
    expect(keepAliveHandle.isKeepAliveTurn).not.toHaveBeenCalled();
    expect(keepAliveHandle.onCommittedBusy).not.toHaveBeenCalled();
  });
});
