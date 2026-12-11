import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PendingRequests } from './pending-requests.js';

describe('PendingRequests', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('resolves and rejects the request each settlement names', async () => {
    const pending = new PendingRequests<string>();
    const first = pending.open('a', undefined);
    const second = pending.open('b', undefined);
    expect(pending.settle('b', 'second')).toBe(true);
    expect(pending.fail('a', new Error('refused'))).toBe(true);
    await expect(first).rejects.toThrow('refused');
    await expect(second).resolves.toBe('second');
  });

  it('settles a request once, so a late answer and an unknown id are no-ops', async () => {
    const pending = new PendingRequests<string>();
    const request = pending.open('a', undefined);
    pending.settle('a', 'first');
    expect(pending.settle('a', 'late')).toBe(false);
    expect(pending.fail('a', new Error('late'))).toBe(false);
    expect(pending.settle('never-opened', 'x')).toBe(false);
    await expect(request).resolves.toBe('first');
  });

  it('calls the timeout handler once the deadline passes, and not for a request settled first', async () => {
    const pending = new PendingRequests<string>();
    const onTimeout = vi.fn((id: string) => { pending.fail(id, new Error('timed out')); });
    const slow = pending.open('slow', undefined, { deadlineMs: 1000, onTimeout });
    const quick = pending.open('quick', undefined, { deadlineMs: 1000, onTimeout });
    pending.settle('quick', 'done');
    const outcome = expect(slow).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(1000);
    await outcome;
    await expect(quick).resolves.toBe('done');
    expect(onTimeout).toHaveBeenCalledTimes(1);
    expect(onTimeout).toHaveBeenCalledWith('slow', undefined);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('unrefs its deadline timer so a waiting request never holds the process open', () => {
    const unref = vi.fn();
    const timer = { unref } as unknown as ReturnType<typeof setTimeout>;
    const setTimeoutSpy = vi.spyOn(globalThis, 'setTimeout').mockReturnValue(timer);
    void new PendingRequests<string>().open('a', undefined, { deadlineMs: 1000, onTimeout: () => {} });
    expect(unref).toHaveBeenCalledOnce();
    setTimeoutSpy.mockRestore();
  });

  it('settles every waiting request with its own outcome and leaves none behind', async () => {
    const pending = new PendingRequests<string>();
    const kept = pending.open('keep', undefined, { deadlineMs: 1000, onTimeout: () => {} });
    const refused = pending.open('refuse', undefined, { deadlineMs: 1000, onTimeout: () => {} });
    pending.settleAll((id) => (id === 'keep' ? { value: 'closed' } : { reason: new Error('gone') }));
    await expect(kept).resolves.toBe('closed');
    await expect(refused).rejects.toThrow('gone');
    expect(pending.settle('keep', 'again')).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('hands the stored metadata to the timeout handler and to meta() until settlement', async () => {
    const pending = new PendingRequests<string, { tag: string }>();
    const meta = { tag: 'slow' };
    const onTimeout = vi.fn((id: string, carried: { tag: string }) => { pending.settle(id, carried.tag); });
    const request = pending.open('a', meta, { deadlineMs: 1000, onTimeout });
    expect(pending.meta('a')).toBe(meta);
    expect(pending.meta('never-opened')).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1000);
    await expect(request).resolves.toBe('slow');
    expect(onTimeout).toHaveBeenCalledWith('a', meta);
    expect(pending.meta('a')).toBeUndefined();
  });

  it('hands the stored metadata to each settleAll outcome', async () => {
    const pending = new PendingRequests<string, string>();
    const first = pending.open('a', 'alpha');
    const second = pending.open('b', 'beta');
    pending.settleAll((_id, meta) => ({ value: meta }));
    await expect(first).resolves.toBe('alpha');
    await expect(second).resolves.toBe('beta');
  });

  it('rearms a waiting request so its deadline restarts from the rearm', async () => {
    const pending = new PendingRequests<string>();
    const onTimeout = vi.fn((id: string) => { pending.fail(id, new Error('timed out')); });
    const request = pending.open('a', undefined, { deadlineMs: 1000, onTimeout });
    await vi.advanceTimersByTimeAsync(999);
    expect(pending.rearm('a')).toBe(true);
    expect(pending.rearm('never-opened')).toBe(false);
    await vi.advanceTimersByTimeAsync(999);
    expect(onTimeout).not.toHaveBeenCalled();
    const outcome = expect(request).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(1);
    await outcome;
    expect(onTimeout).toHaveBeenCalledOnce();
    expect(pending.rearm('a')).toBe(false);
    const noDeadline = pending.open('b', undefined);
    expect(pending.rearm('b')).toBe(false);
    pending.settle('b', 'done');
    await expect(noDeadline).resolves.toBe('done');
  });

  it('snapshots the waiting ids and metadata, excluding settled requests', async () => {
    const pending = new PendingRequests<string, string>();
    const first = pending.open('a', 'alpha');
    const second = pending.open('b', 'beta');
    expect(pending.snapshot()).toEqual([['a', 'alpha'], ['b', 'beta']]);
    pending.settle('a', 'done');
    expect(pending.snapshot()).toEqual([['b', 'beta']]);
    pending.settleAll(() => ({ value: 'closed' }));
    await expect(first).resolves.toBe('done');
    await expect(second).resolves.toBe('closed');
    expect(pending.snapshot()).toEqual([]);
  });
});
