import { describe, it, expect, vi } from 'vitest';
import { SessionRouter, type SessionListener } from './sessions.js';

// `SessionRouter` is `RemoteChannel`'s routing table for everything keyed by a process id — no
// dedicated test file exists today (it is exercised indirectly through `index.test.ts`); this one
// covers the gate-event/busy-transition routing the auto-accept-while-detached plan adds, following
// the same hold-until-listener contract `output`/`shell-history`/`exit` already have.

function listener(): SessionListener & { onOutput: ReturnType<typeof vi.fn>; onExit: ReturnType<typeof vi.fn>; onGateEvent: ReturnType<typeof vi.fn>; onBusyTransition: ReturnType<typeof vi.fn>; onKeepAliveState: ReturnType<typeof vi.fn>; onResumeEvent: ReturnType<typeof vi.fn>; onResumeCancel: ReturnType<typeof vi.fn>; onChildCreated: ReturnType<typeof vi.fn>; onChildState: ReturnType<typeof vi.fn>; onChildClosed: ReturnType<typeof vi.fn> } {
  return {
    onOutput: vi.fn(), onExit: vi.fn(), onGateEvent: vi.fn(), onBusyTransition: vi.fn(), onKeepAliveState: vi.fn(), onResumeEvent: vi.fn(), onResumeCancel: vi.fn(),
    onChildCreated: vi.fn(), onChildState: vi.fn(), onChildClosed: vi.fn(),
  };
}

describe('SessionRouter — gate-event', () => {
  it('delivers live to a registered listener', () => {
    const router = new SessionRouter({});
    const l = listener();
    router.attach('r1', l);
    router.route({ type: 'gate-event', id: 'r1', message: 'Auto-approved a permission prompt', capturedAt: 1000, capture: 'text' });
    expect(l.onGateEvent).toHaveBeenCalledWith('Auto-approved a permission prompt', 1000, false, 'text');
  });

  it('is dropped for an unregistered id on an ordinary channel (not mid-attach)', () => {
    const router = new SessionRouter({});
    expect(() => router.route({ type: 'gate-event', id: 'r1', message: 'x', capturedAt: 1 })).not.toThrow();
    const l = listener();
    router.attach('r1', l);
    expect(l.onGateEvent).not.toHaveBeenCalled();
  });

  it('is held for an id whose tab is still being built, then delivered on attach, in arrival order alongside output', () => {
    const router = new SessionRouter({});
    router.openHold();
    router.route({ type: 'output', id: 'r1', data: 'before' });
    router.route({ type: 'gate-event', id: 'r1', message: 'Auto-approved a permission prompt', capturedAt: 1000, capture: 'text' });
    router.route({ type: 'output', id: 'r1', data: 'after' });
    const l = listener();
    const calls: string[] = [];
    l.onOutput.mockImplementation((data: string) => { calls.push(`output:${data}`); });
    l.onGateEvent.mockImplementation((message: string) => { calls.push(`gate:${message}`); });
    router.attach('r1', l);
    expect(calls).toEqual(['output:before', 'gate:Auto-approved a permission prompt', 'output:after']);
    expect(l.onGateEvent).toHaveBeenCalledWith('Auto-approved a permission prompt', 1000, true, 'text');
  });
});

describe('SessionRouter — shell-history', () => {
  const runs = [{ source: 'input' as const, text: 'ls' }, { source: 'output' as const, text: 'a b' }];

  it('delivers live to a registered listener', () => {
    const router = new SessionRouter({});
    const onHistory = vi.fn();
    router.attach('r1', { ...listener(), onHistory });
    router.route({ type: 'shell-history', id: 'r1', runs });
    expect(onHistory).toHaveBeenCalledWith(runs);
  });

  it('is held for an id whose tab is still being built, then delivered on attach', () => {
    const router = new SessionRouter({});
    router.openHold();
    router.route({ type: 'shell-history', id: 'r1', runs });
    const onHistory = vi.fn();
    router.attach('r1', { ...listener(), onHistory });
    expect(onHistory).toHaveBeenCalledWith(runs);
  });
});

describe('SessionRouter — resume-event', () => {
  const reset = { kind: 'at', time: { hour: 13, minute: 20 } } as const;

  it('delivers live to a registered listener', () => {
    const router = new SessionRouter({});
    const l = listener();
    router.attach('r1', l);
    router.route({ type: 'resume-event', id: 'r1', reset, capturedAt: 1000, capture: 'text' });
    expect(l.onResumeEvent).toHaveBeenCalledWith(reset, 1000, false, 'text');
  });

  it('is held for an id whose tab is still being built, then delivered on attach as a replay', () => {
    const router = new SessionRouter({});
    router.openHold();
    router.route({ type: 'resume-event', id: 'r1', reset, capturedAt: 1000 });
    const l = listener();
    router.attach('r1', l);
    expect(l.onResumeEvent).toHaveBeenCalledWith(reset, 1000, true, undefined);
  });

  it('is dropped for an unregistered id on an ordinary channel, and after the hold closes', () => {
    const router = new SessionRouter({});
    router.route({ type: 'resume-event', id: 'r1', reset, capturedAt: 1000 });
    const open = listener();
    router.attach('r1', open);
    expect(open.onResumeEvent).not.toHaveBeenCalled();
    const holding = new SessionRouter({});
    holding.openHold();
    holding.route({ type: 'resume-event', id: 'r1', reset, capturedAt: 1000 });
    holding.discardUnclaimed();
    const late = listener();
    holding.attach('r1', late);
    expect(late.onResumeEvent).not.toHaveBeenCalled();
  });
});

describe('SessionRouter — resume-cancel', () => {
  const reset = { kind: 'at', time: { hour: 13, minute: 20 } } as const;

  it('delivers live to a registered listener', () => {
    const router = new SessionRouter({});
    const l = listener();
    router.attach('r1', l);
    router.route({ type: 'resume-cancel', id: 'r1' });
    expect(l.onResumeCancel).toHaveBeenCalledTimes(1);
  });

  it('is held during an attach and replayed after the resume-event it follows', () => {
    const router = new SessionRouter({});
    router.openHold();
    router.route({ type: 'resume-event', id: 'r1', reset, capturedAt: 1000 });
    router.route({ type: 'resume-cancel', id: 'r1' });
    const l = listener();
    const calls: string[] = [];
    l.onResumeEvent.mockImplementation(() => { calls.push('event'); });
    l.onResumeCancel.mockImplementation(() => { calls.push('cancel'); });
    router.attach('r1', l);
    expect(calls).toEqual(['event', 'cancel']);
  });

  it('is dropped for an unregistered id on an ordinary channel, and after the hold closes', () => {
    const router = new SessionRouter({});
    router.route({ type: 'resume-cancel', id: 'r1' });
    const open = listener();
    router.attach('r1', open);
    expect(open.onResumeCancel).not.toHaveBeenCalled();
    const holding = new SessionRouter({});
    holding.openHold();
    holding.route({ type: 'resume-cancel', id: 'r1' });
    holding.discardUnclaimed();
    const late = listener();
    holding.attach('r1', late);
    expect(late.onResumeCancel).not.toHaveBeenCalled();
  });
});

describe('SessionRouter — busy-transition', () => {
  it('delivers live to a registered listener', () => {
    const router = new SessionRouter({});
    const l = listener();
    router.attach('r1', l);
    router.route({ type: 'busy-transition', id: 'r1', busy: true, unread: false });
    expect(l.onBusyTransition).toHaveBeenCalledWith(true, false, undefined, undefined);
  });

  it('passes the keepUnread marker as the fourth argument', () => {
    const router = new SessionRouter({});
    const l = listener();
    router.attach('r1', l);
    router.route({ type: 'busy-transition', id: 'r1', busy: true, unread: false, keepUnread: true });
    expect(l.onBusyTransition).toHaveBeenCalledWith(true, false, undefined, true);
  });

  it('is held for an id whose tab is still being built, then delivered on attach', () => {
    const router = new SessionRouter({});
    router.openHold();
    router.route({ type: 'busy-transition', id: 'r1', busy: false, unread: true });
    const l = listener();
    router.attach('r1', l);
    expect(l.onBusyTransition).toHaveBeenCalledWith(false, true, undefined, undefined);
  });

  it('is dropped for an unregistered id on an ordinary channel (not mid-attach)', () => {
    const router = new SessionRouter({});
    router.route({ type: 'busy-transition', id: 'r1', busy: true, unread: false });
    const l = listener();
    router.attach('r1', l);
    expect(l.onBusyTransition).not.toHaveBeenCalled();
  });

  it('is dropped once discardUnclaimed closes the hold window', () => {
    const router = new SessionRouter({});
    router.openHold();
    router.route({ type: 'busy-transition', id: 'r1', busy: true, unread: false });
    router.discardUnclaimed();
    const l = listener();
    router.attach('r1', l);
    expect(l.onBusyTransition).not.toHaveBeenCalled();
  });
});

describe('SessionRouter — keep-alive-state', () => {
  it('delivers live to a registered listener', () => {
    const router = new SessionRouter({});
    const l = listener();
    router.attach('r1', l);
    router.route({ type: 'keep-alive-state', id: 'r1', state: 'active' });
    expect(l.onKeepAliveState).toHaveBeenCalledWith('active');
  });

  it('is held for an id whose tab is still being built, then delivered on attach', () => {
    const router = new SessionRouter({});
    router.openHold();
    router.route({ type: 'keep-alive-state', id: 'r1', state: 'paused' });
    const l = listener();
    router.attach('r1', l);
    expect(l.onKeepAliveState).toHaveBeenCalledWith('paused');
  });

  it('is dropped for an unregistered id on an ordinary channel (not mid-attach)', () => {
    const router = new SessionRouter({});
    router.route({ type: 'keep-alive-state', id: 'r1', state: 'active' });
    const l = listener();
    router.attach('r1', l);
    expect(l.onKeepAliveState).not.toHaveBeenCalled();
  });

  it('is dropped once discardUnclaimed closes the hold window', () => {
    const router = new SessionRouter({});
    router.openHold();
    router.route({ type: 'keep-alive-state', id: 'r1', state: 'active' });
    router.discardUnclaimed();
    const l = listener();
    router.attach('r1', l);
    expect(l.onKeepAliveState).not.toHaveBeenCalled();
  });
});

describe('SessionRouter — delegated child frames', () => {
  const created = { type: 'child-created', id: 'child1', runId: 'run-1', title: 'Delegated child', harness: 'opencode', caller: 'build' } as const;
  const started = { type: 'child-state', id: 'child1', runId: 'run-1', state: 'started' } as const;
  const blocked = { type: 'child-state', id: 'child1', runId: 'run-1', state: 'blocked' } as const;
  const resumed = { type: 'child-state', id: 'child1', runId: 'run-1', state: 'resumed' } as const;
  const closed = { type: 'child-closed', id: 'child1', runId: 'run-1', status: 'completed' } as const;

  it('delivers a child-created frame to the listener for its process', () => {
    const router = new SessionRouter({});
    const l = listener();
    router.attach('child1', l);
    router.route(created);
    expect(l.onChildCreated).toHaveBeenCalledWith(created);
  });

  it('delivers lifecycle edges in order for one run', () => {
    const router = new SessionRouter({});
    const l = listener();
    const edges: string[] = [];
    l.onChildState.mockImplementation((frame: { state: string }) => { edges.push(frame.state); });
    router.attach('child1', l);
    router.route(started);
    router.route(blocked);
    router.route(resumed);
    expect(edges).toEqual(['started', 'blocked', 'resumed']);
  });

  it('delivers a child-closed frame with its terminal status exactly once', () => {
    const router = new SessionRouter({});
    const l = listener();
    router.attach('child1', l);
    router.route(closed);
    expect(l.onChildClosed).toHaveBeenCalledTimes(1);
    expect(l.onChildClosed).toHaveBeenCalledWith(closed);
  });

  it('holds child frames during an attach and delivers them after the tab registers', () => {
    const router = new SessionRouter({});
    router.openHold();
    router.route(created);
    router.route(started);
    router.route(closed);
    const l = listener();
    const calls: string[] = [];
    l.onChildCreated.mockImplementation(() => { calls.push('created'); });
    l.onChildState.mockImplementation((frame: { state: string }) => { calls.push(frame.state); });
    l.onChildClosed.mockImplementation(() => { calls.push('closed'); });
    router.attach('child1', l);
    expect(calls).toEqual(['created', 'started', 'closed']);
    expect(l.onChildClosed).toHaveBeenCalledTimes(1);
  });

  it('hands held child frames to the projection when the hold is discarded, in arrival order', () => {
    const onChildFrame = vi.fn();
    const router = new SessionRouter({ onChildFrame });
    router.openHold();
    router.route(created);
    router.route({ type: 'output', id: 'child1', data: 'dropped' });
    router.route(closed);
    router.discardUnclaimed();
    expect(onChildFrame.mock.calls.map(([frame]) => frame.type)).toEqual(['child-created', 'child-closed']);
    expect(onChildFrame).toHaveBeenNthCalledWith(1, created);
    expect(onChildFrame).toHaveBeenNthCalledWith(2, closed);
  });

  it('sends no claimed child frame to the projection at settlement', () => {
    const onChildFrame = vi.fn();
    const router = new SessionRouter({ onChildFrame });
    router.openHold();
    router.route(created);
    const l = listener();
    router.attach('child1', l);
    router.discardUnclaimed();
    expect(l.onChildCreated).toHaveBeenCalledWith(created);
    expect(onChildFrame).not.toHaveBeenCalled();
  });

  it('drops a child frame for an unknown process outside an attach without a crash', () => {
    const router = new SessionRouter({});
    expect(() => {
      router.route(created);
      router.route(started);
      router.route(closed);
    }).not.toThrow();
    const l = listener();
    router.attach('child1', l);
    expect(l.onChildCreated).not.toHaveBeenCalled();
    expect(l.onChildState).not.toHaveBeenCalled();
    expect(l.onChildClosed).not.toHaveBeenCalled();
  });
});

describe('SessionRouter — shell process exit', () => {
  it('reports the shell exit without classifying it as a harness', () => {
    const onSessionExit = vi.fn();
    const router = new SessionRouter({ onSessionExit });
    router.record({
      type: 'spawn', id: 'shell1', program: 'zsh', command: 'zsh', mode: 'pty', cols: 80, rows: 24,
      shell: { nonce: 'a'.repeat(32) },
    });

    router.route({ type: 'exit', id: 'shell1', exitCode: 0 });

    expect(onSessionExit).toHaveBeenCalledWith('shell1', undefined, false);
  });

  it('keeps a harness exit classified as a harness', () => {
    const onSessionExit = vi.fn();
    const router = new SessionRouter({ onSessionExit });
    router.record({
      type: 'spawn', id: 'harness1', program: 'claude', command: 'claude', mode: 'pty', cols: 80, rows: 24,
      harness: 'claude',
    });

    router.route({ type: 'exit', id: 'harness1', exitCode: 0 });

    expect(onSessionExit).toHaveBeenCalledWith('harness1', undefined, true);
  });
});

describe('SessionRouter — restored MCP harness', () => {
  it('retires eligibility when the recorded harness exits before adoption', () => {
    const router = new SessionRouter({}, 'restored');
    router.openHold();
    expect(router.hasMcpHarness()).toBe(true);

    router.route({ type: 'exit', id: 'restored', exitCode: 0 });

    expect(router.hasMcpHarness()).toBe(false);
  });
});
