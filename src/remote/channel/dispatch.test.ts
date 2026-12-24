import { describe, it, expect, vi } from 'vitest';
import { dispatchSessionFrame } from './dispatch.js';
import { SessionRouter } from './sessions.js';
import { CaptureRequestTracker } from './capture.js';
import type { PendingFrame } from './pending.js';

function harness(): { router: SessionRouter; captures: CaptureRequestTracker; route: ReturnType<typeof vi.spyOn>; resolve: ReturnType<typeof vi.spyOn> } {
  const router = new SessionRouter({});
  const captures = new CaptureRequestTracker();
  return { router, captures, route: vi.spyOn(router, 'route'), resolve: vi.spyOn(captures, 'resolve') };
}

const processFrames: PendingFrame[] = [
  { type: 'output', id: 'p1', data: 'hello' },
  { type: 'exit', id: 'p1', exitCode: 0 },
  { type: 'shell-history', id: 'p1', runs: [{ source: 'input', text: 'ls' }] },
  { type: 'gate-event', id: 'p1', message: 'gate', capturedAt: 1 },
  { type: 'busy-transition', id: 'p1', busy: true, unread: false },
  { type: 'keep-alive-state', id: 'p1', state: 'waiting' },
  { type: 'resume-event', id: 'p1', reset: { kind: 'in', ms: 60_000 }, capturedAt: 1 },
  { type: 'resume-cancel', id: 'p1' },
  { type: 'child-created', id: 'p1', runId: 'run-1', title: 'Child', harness: 'opencode', caller: 'build' },
  { type: 'child-state', id: 'p1', runId: 'run-1', state: 'started' },
  { type: 'child-closed', id: 'p1', runId: 'run-1', status: 'completed' },
];

describe('dispatchSessionFrame', () => {
  it.each(processFrames.map((frame) => [frame.type, frame] as const))('routes a %s frame through the session router', (_type, frame) => {
    const h = harness();
    expect(dispatchSessionFrame(frame, h.router, h.captures)).toBe(true);
    expect(h.route).toHaveBeenCalledWith(frame);
    expect(h.resolve).not.toHaveBeenCalled();
  });

  it('resolves a capture reply through the capture tracker, not the router', () => {
    const h = harness();
    const frame = { type: 'capture-reply', id: 'p1', request: '1', text: 'screen', capturedAt: 1 } as const;
    expect(dispatchSessionFrame(frame, h.router, h.captures)).toBe(true);
    expect(h.resolve).toHaveBeenCalledWith(frame);
    expect(h.route).not.toHaveBeenCalled();
  });

  it('claims nothing for a frame not addressed to a process', () => {
    const h = harness();
    expect(dispatchSessionFrame({ type: 'filesystem-event', session: 's1', path: '/tmp/a' }, h.router, h.captures)).toBe(false);
    expect(h.route).not.toHaveBeenCalled();
    expect(h.resolve).not.toHaveBeenCalled();
  });
});
