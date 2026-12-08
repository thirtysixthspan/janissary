import { describe, expect, it } from 'vitest';
import { PendingFrames } from './pending.js';
import { encodeFrame } from '../protocol.js';
import { PENDING_BUFFER_BUDGET_BYTES } from '../serve-detach.js';

const created = { type: 'child-created', id: 'child1', runId: 'run-1', title: 'Delegated child', harness: 'opencode', caller: 'build' } as const;
const started = { type: 'child-state', id: 'child1', runId: 'run-1', state: 'started' } as const;
const closed = { type: 'child-closed', id: 'child1', runId: 'run-1', status: 'completed' } as const;

describe('PendingFrames', () => {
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
