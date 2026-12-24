import { describe, it, expect, vi } from 'vitest';
import { WriteBoundary, type WriteLease } from './write-boundary.js';

describe('WriteBoundary', () => {
  it('releases the lease when a start callback throws so a later acquire still runs', () => {
    const writes: string[] = [];
    const boundary = new WriteBoundary((_id, data) => { writes.push(data); });
    const ran: string[] = [];

    expect(() => {
      boundary.acquire('pty-1', () => {
        boundary.hold('pty-1', 'typed');
        boundary.acquire('pty-1', (next) => {
          ran.push('second');
          next.release();
        });
        throw new Error('paste failed');
      });
    }).toThrow('paste failed');

    expect(ran).toEqual(['second']);
    expect(writes).toEqual(['typed']);
    expect(boundary.hold('pty-1', 'later')).toBe(false);
  });

  it('advances the waiting queue when a replay write throws', () => {
    const boundary = new WriteBoundary((_id, data) => {
      if (data === 'typed') throw new Error('replay failed');
    });
    const ran: string[] = [];
    let lease: WriteLease | undefined;

    boundary.acquire('pty-1', (held) => { lease = held; });
    boundary.hold('pty-1', 'typed');
    boundary.acquire('pty-1', (next) => {
      ran.push('second');
      next.release();
    });

    expect(() => lease!.release()).toThrow('replay failed');
    expect(ran).toEqual(['second']);
    expect(boundary.hold('pty-1', 'later')).toBe(false);
  });

  it('reports a queued start that throws through its dropped callback instead of throwing from release', () => {
    const boundary = new WriteBoundary(() => {});
    const dropped = vi.fn();
    let lease: WriteLease | undefined;

    boundary.acquire('pty-1', (held) => { lease = held; });
    boundary.acquire('pty-1', () => { throw new Error('paste failed'); }, dropped);

    expect(() => lease!.release()).not.toThrow();
    expect(dropped).toHaveBeenCalledOnce();
    expect(boundary.hold('pty-1', 'later')).toBe(false);
  });

  it('starts a queued acquire only after the current lease releases', () => {
    const order: string[] = [];
    const boundary = new WriteBoundary(() => {});

    boundary.acquire('pty-1', (first) => {
      order.push('first:start');
      boundary.acquire('pty-1', (second) => {
        order.push('second');
        second.release();
      });
      order.push('first:end');
      first.release();
    });

    expect(order).toEqual(['first:start', 'first:end', 'second']);
  });

  it('replays held input in arrival order when the lease releases', () => {
    const writes: string[] = [];
    const boundary = new WriteBoundary((_id, data) => { writes.push(data); });
    let lease: WriteLease | undefined;

    boundary.acquire('pty-1', (held) => { lease = held; });
    expect(boundary.hold('pty-1', 'a')).toBe(true);
    expect(boundary.hold('pty-1', 'b')).toBe(true);
    expect(boundary.hold('pty-1', 'c')).toBe(true);
    expect(writes).toEqual([]);

    lease!.release();

    expect(writes).toEqual(['a', 'b', 'c']);
  });

  it('invalidate drops held input and stales the lease so its submit is suppressed', () => {
    const writes: string[] = [];
    const boundary = new WriteBoundary((_id, data) => { writes.push(data); });
    let lease: WriteLease | undefined;

    boundary.acquire('pty-1', (held) => { lease = held; });
    boundary.hold('pty-1', 'typed');
    boundary.invalidate('pty-1');

    expect(boundary.owns(lease!)).toBe(false);

    lease!.release();

    expect(writes).toEqual([]);
    expect(boundary.hold('pty-1', 'later')).toBe(false);
  });

  it('stops holding input once only a stale lease is outstanding and holds again for a fresh write', () => {
    const writes: string[] = [];
    const boundary = new WriteBoundary((_id, data) => { writes.push(data); });
    let stale: WriteLease | undefined;
    let fresh: WriteLease | undefined;

    boundary.acquire('pty-1', (held) => { stale = held; });
    boundary.invalidate('pty-1');

    expect(boundary.hold('pty-1', 'typed')).toBe(false);

    boundary.acquire('pty-1', (held) => { fresh = held; });
    stale!.release();

    expect(boundary.owns(fresh!)).toBe(true);
    expect(boundary.hold('pty-1', 'during')).toBe(true);

    fresh!.release();

    expect(writes).toEqual(['during']);
  });

  it('invalidate drops a write that was already waiting', () => {
    const ran: string[] = [];
    const boundary = new WriteBoundary(() => {});
    let lease: WriteLease | undefined;

    boundary.acquire('pty-1', (first) => {
      lease = first;
      boundary.acquire('pty-1', () => { ran.push('stale'); });
    });
    boundary.invalidate('pty-1');
    lease!.release();

    expect(ran).toEqual([]);
  });

  it('reports a waiting write dropped by invalidation and starts a live one without a report', () => {
    const started: string[] = [];
    const dropped: string[] = [];
    const boundary = new WriteBoundary(() => {});
    let lease: WriteLease | undefined;

    boundary.acquire('pty-1', (first) => { lease = first; });
    boundary.acquire('pty-1', () => { started.push('waiting'); }, () => { dropped.push('waiting'); });
    boundary.invalidate('pty-1');
    lease!.release();

    expect(started).toEqual([]);
    expect(dropped).toEqual(['waiting']);

    boundary.acquire('pty-1', (next) => {
      started.push('replacement');
      next.release();
    }, () => { dropped.push('replacement'); });

    expect(started).toEqual(['replacement']);
    expect(dropped).toEqual(['waiting']);
  });

  it('releasing the same lease twice neither replays again nor restarts the queue', () => {
    const writes: string[] = [];
    const ran: string[] = [];
    const boundary = new WriteBoundary((_id, data) => { writes.push(data); });
    let lease: WriteLease | undefined;

    boundary.acquire('pty-1', (first) => { lease = first; });
    boundary.hold('pty-1', 'typed');
    boundary.acquire('pty-1', (next) => {
      ran.push('second');
      next.release();
    });

    lease!.release();
    lease!.release();

    expect(writes).toEqual(['typed']);
    expect(ran).toEqual(['second']);
  });

  it('hasWriter is false for an unknown id and creates no entry for it', () => {
    const boundary = new WriteBoundary(() => {});

    expect(boundary.hasWriter('pty-1')).toBe(false);

    boundary.invalidate('pty-1');
    let lease: WriteLease | undefined;
    boundary.acquire('pty-1', (held) => { lease = held; });
    expect(lease!.generation).toBe(0);
    lease!.release();
    expect(boundary.hasWriter('pty-1')).toBe(false);
  });

  it('hasWriter is true while a live-generation writer holds and false after it releases', () => {
    const boundary = new WriteBoundary(() => {});
    let lease: WriteLease | undefined;

    boundary.acquire('pty-1', (held) => { lease = held; });

    expect(boundary.hasWriter('pty-1')).toBe(true);

    lease!.release();

    expect(boundary.hasWriter('pty-1')).toBe(false);
  });

  it('hasWriter is true while a live-generation writer waits behind a holder', () => {
    const boundary = new WriteBoundary(() => {});
    let first: WriteLease | undefined;
    let second: WriteLease | undefined;

    boundary.acquire('pty-1', (held) => { first = held; });
    boundary.acquire('pty-1', (held) => { second = held; });

    expect(boundary.hasWriter('pty-1')).toBe(true);

    first!.release();
    expect(second).toBeDefined();
    expect(boundary.hasWriter('pty-1')).toBe(true);

    second!.release();

    expect(boundary.hasWriter('pty-1')).toBe(false);
  });

  it('hasWriter counts held human input not at all once the holder releases', () => {
    const writes: string[] = [];
    const boundary = new WriteBoundary((_id, data) => { writes.push(data); });
    let lease: WriteLease | undefined;

    boundary.acquire('pty-1', (held) => { lease = held; });
    expect(boundary.hold('pty-1', 'typed')).toBe(true);

    lease!.release();

    expect(writes).toEqual(['typed']);
    expect(boundary.hasWriter('pty-1')).toBe(false);
  });

  it('hasWriter is false when invalidation leaves only a stale holder and a stale waiter', () => {
    const boundary = new WriteBoundary(() => {});
    const dropped = vi.fn();
    let lease: WriteLease | undefined;

    boundary.acquire('pty-1', (held) => { lease = held; });
    boundary.acquire('pty-1', () => {}, dropped);
    boundary.invalidate('pty-1');

    expect(boundary.hasWriter('pty-1')).toBe(false);
    expect(dropped).not.toHaveBeenCalled();

    lease!.release();

    expect(dropped).toHaveBeenCalledOnce();
    expect(boundary.hasWriter('pty-1')).toBe(false);
  });

  it('hasWriter is true for a fresh writer waiting behind a stale holder after invalidation', () => {
    const boundary = new WriteBoundary(() => {});
    let stale: WriteLease | undefined;
    let fresh: WriteLease | undefined;

    boundary.acquire('pty-1', (held) => { stale = held; });
    boundary.invalidate('pty-1');
    expect(boundary.hasWriter('pty-1')).toBe(false);

    boundary.acquire('pty-1', (held) => { fresh = held; });

    expect(boundary.hasWriter('pty-1')).toBe(true);

    stale!.release();
    expect(fresh).toBeDefined();
    expect(boundary.hasWriter('pty-1')).toBe(true);

    fresh!.release();

    expect(boundary.hasWriter('pty-1')).toBe(false);
  });
});
