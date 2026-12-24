import { describe, expect, it } from 'vitest';
import { BoundedFrameQueue, PendingFrames, PENDING_BUFFER_BUDGET_BYTES } from './pending.js';
import { encodeFrame } from '../protocol.js';
import type { ServerFrame } from '../protocol-frames.js';

const created = { type: 'child-created', id: 'child1', runId: 'run-1', title: 'Delegated child', harness: 'opencode', caller: 'build' } as const;
const started = { type: 'child-state', id: 'child1', runId: 'run-1', state: 'started' } as const;
const closed = { type: 'child-closed', id: 'child1', runId: 'run-1', status: 'completed' } as const;

describe('PendingFrames', () => {
  it('claims a held keep-alive-state frame by its process id in arrival order', () => {
    const pending = new PendingFrames();
    pending.hold({ type: 'output', id: 'r1', data: 'first' });
    pending.hold({ type: 'keep-alive-state', id: 'r1', state: 'waiting' });
    pending.hold({ type: 'keep-alive-state', id: 'r2', state: 'active' });
    pending.hold({ type: 'keep-alive-state', id: 'r1', state: 'paused' });

    expect(pending.claim('r1')).toEqual([
      { type: 'output', id: 'r1', data: 'first' },
      { type: 'keep-alive-state', id: 'r1', state: 'waiting' },
      { type: 'keep-alive-state', id: 'r1', state: 'paused' },
    ]);
    expect(pending.claim('r2')).toEqual([{ type: 'keep-alive-state', id: 'r2', state: 'active' }]);
  });

  it('claims child frames in arrival order and leaves the rest for their process', () => {
    const pending = new PendingFrames();
    pending.hold(created);
    pending.hold({ type: 'output', id: 'r1', data: 'first' });
    pending.hold(started);
    pending.hold({ type: 'output', id: 'r1', data: 'second' });
    pending.hold(closed);

    expect(pending.claimChildren()).toEqual([created, started, closed]);
    expect(pending.claimChildren()).toEqual([]);
    const outputs = pending.claim('r1').flatMap((frame) => (frame.type === 'output' ? [frame.data] : []));
    expect(outputs).toEqual(['first', 'second']);
  });

  it('frees the claimed bytes so the buffer budget describes only what is still held', () => {
    const pending = new PendingFrames();
    const first = { type: 'output', id: 'r1', data: 'a'.repeat(400_000) } as const;
    const firstBytes = encodeFrame(first).length;
    // Output data travels base64-encoded, so wire length grows by 4 for every 3 raw bytes. Fill the
    // budget to one byte under the limit once the child frame's bytes are released.
    const target = PENDING_BUFFER_BUDGET_BYTES - 1 - firstBytes - encodeFrame({ type: 'output', id: 'r2', data: '' }).length;
    const second = { type: 'output', id: 'r2', data: 'b'.repeat(3 * Math.floor(target / 4)) } as const;
    pending.hold(first);
    pending.hold(created);
    pending.claimChildren();
    pending.hold(second);

    expect(pending.overflowed()).toBe(false);
    expect(pending.claim('r1')).toEqual([first]);
    expect(pending.claim('r2')).toEqual([second]);
  });
});

const transcript = (text: string): ServerFrame => ({ type: 'transcript', blocks: [text] });

describe('BoundedFrameQueue', () => {
  it('evicts the oldest whole frames past the budget and reports the drop once', () => {
    const queue = new BoundedFrameQueue<ServerFrame>();
    const first = transcript('a'.repeat(600_000));
    const second = transcript('b'.repeat(600_000));
    for (const frame of [first, second]) queue.push(frame);

    expect(queue.drain()).toEqual([second]);
    expect(queue.overflowed()).toBe(true);
    expect(queue.overflowed()).toBe(false);
  });

  it('frees a taken frame\'s bytes so a later push within the budget evicts nothing', () => {
    const queue = new BoundedFrameQueue<ServerFrame>();
    const first = { type: 'output', id: 'r1', data: 'a'.repeat(600_000) } as const;
    const second = { type: 'output', id: 'r2', data: 'b'.repeat(600_000) } as const;
    queue.push(first);
    expect(queue.takeWhere((frame) => frame.type === 'output' && frame.id === 'r1')).toEqual([first]);

    queue.push(second);

    expect(queue.drain()).toEqual([second]);
    expect(queue.overflowed()).toBe(false);
  });

  it('drains in arrival order, empties the queue, and clear resets the drop latch', () => {
    const queue = new BoundedFrameQueue<ServerFrame>();
    const first = transcript('first');
    const second = transcript('second');
    for (const frame of [first, second]) queue.push(frame);

    expect(queue.drain()).toEqual([first, second]);
    expect(queue.drain()).toEqual([]);

    for (const frame of [transcript('a'.repeat(600_000)), transcript('b'.repeat(600_000))]) queue.push(frame);
    queue.clear();
    queue.push(first);

    expect(queue.overflowed()).toBe(false);
    expect(queue.drain()).toEqual([first]);
  });
});
