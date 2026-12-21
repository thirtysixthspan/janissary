import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ENTER_DELAY_MS, typeIntoHarness } from './input.js';
import { WriteBoundary } from './write-boundary.js';

describe('typeIntoHarness', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function fakePty(): { pty: { input: ReturnType<typeof vi.fn> }; input: ReturnType<typeof vi.fn> } {
    const input = vi.fn();
    return { pty: { input }, input };
  }

  it('frames the text as a bracketed paste for a harness that classifies burst input as paste', () => {
    const { pty, input } = fakePty();
    const finished = vi.fn();
    typeIntoHarness(pty, 'p1', 'codex', 'fix the tests', finished);
    expect(input).toHaveBeenCalledWith('p1', '\u{1B}[200~fix the tests\u{1B}[201~');
    expect(input).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(50);
    expect(input).toHaveBeenCalledWith('p1', '\r');
    expect(finished).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('writes the text plain for every other harness view target', () => {
    for (const name of ['claude', 'opencode', 'ssh']) {
      const { pty, input } = fakePty();
      typeIntoHarness(pty, 'p1', name, 'fix the tests');
      expect(input).toHaveBeenCalledWith('p1', 'fix the tests');
      expect(input).not.toHaveBeenCalledWith('p1', expect.stringContaining('\u{1B}[200~'));
      vi.advanceTimersByTime(50);
      expect(input).toHaveBeenCalledWith('p1', '\r');
    }
  });

  // A PTY write can fail (the session is gone, the pipe is closed). The boundary must be freed
  // either way: a held lease blocks every later automated prompt and holds human typing forever.
  it('releases the boundary when the paste write throws', () => {
    const input = vi.fn((_id: string, data: string) => {
      if (data === 'task') throw new Error('paste failed');
    });
    const boundary = new WriteBoundary((id, data) => { input(id, data); });

    expect(() => typeIntoHarness({ input, boundary }, 'p1', 'claude', 'task')).toThrow('paste failed');

    expect(boundary.hold('p1', 'later')).toBe(false);
  });

  it('signals completion after Enter and releases the boundary before notifying the caller', () => {
    const { input } = fakePty();
    const boundary = new WriteBoundary((id, data) => { input(id, data); });
    const finished = vi.fn(() => {
      expect(input).toHaveBeenLastCalledWith('p1', '\r');
      expect(boundary.hold('p1', 'later')).toBe(false);
    });

    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'task', finished);
    expect(finished).not.toHaveBeenCalled();

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(finished).toHaveBeenCalledExactlyOnceWith(true);
  });

  it('signals completion after a failed delayed submit and releases the boundary', () => {
    const input = vi.fn((_id: string, data: string) => {
      if (data === '\r') throw new Error('submit failed');
    });
    const boundary = new WriteBoundary((id, data) => { input(id, data); });
    const finished = vi.fn();

    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'task', finished);
    expect(() => { vi.advanceTimersByTime(50); }).not.toThrow();
    expect(finished).toHaveBeenCalledExactlyOnceWith(false);

    expect(boundary.hold('p1', 'later')).toBe(false);
  });

  it('contains a failed delayed submit without a boundary', () => {
    const input = vi.fn((_id: string, data: string) => {
      if (data === '\r') throw new Error('submit failed');
    });
    const finished = vi.fn();

    typeIntoHarness({ input }, 'p1', 'claude', 'task', finished);
    expect(() => { vi.advanceTimersByTime(50); }).not.toThrow();
    expect(finished).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('signals completion after a failed paste of a waiting write', () => {
    const input = vi.fn((_id: string, data: string) => {
      if (data === 'second') throw new Error('paste failed');
    });
    const boundary = new WriteBoundary((id, data) => { input(id, data); });
    const finished = vi.fn();

    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'first');
    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'second', finished);
    expect(() => { vi.advanceTimersByTime(50); }).not.toThrow();
    expect(finished).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('reports false for both the active and waiting write when their lease generation drops', () => {
    const { input } = fakePty();
    const boundary = new WriteBoundary(input);
    const active = vi.fn();
    const waiting = vi.fn();
    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'first', active);
    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'second', waiting);
    boundary.invalidate('p1');
    expect(active).not.toHaveBeenCalled();
    expect(waiting).not.toHaveBeenCalled();

    vi.advanceTimersByTime(ENTER_DELAY_MS);
    expect(input).toHaveBeenCalledExactlyOnceWith('p1', 'first');
    expect(active).toHaveBeenCalledExactlyOnceWith(false);
    expect(waiting).toHaveBeenCalledExactlyOnceWith(false);
    expect(boundary.hold('p1', 'later')).toBe(false);
  });

  // `send` and scheduled commands pass no completion callback. A waiting write starts inside the previous
  // write's Enter timer, so its failure must be contained there rather than thrown from a timer.
  it('contains a failed paste of a waiting write without a completion callback', () => {
    const input = vi.fn((_id: string, data: string) => {
      if (data === 'second') throw new Error('paste failed');
    });
    const boundary = new WriteBoundary((id, data) => { input(id, data); });

    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'first');
    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'second');
    expect(() => { vi.advanceTimersByTime(ENTER_DELAY_MS); }).not.toThrow();

    expect(boundary.hold('p1', 'later')).toBe(false);
  });

  it('contains a held-input replay that throws inside the Enter timer', () => {
    const input = vi.fn();
    const boundary = new WriteBoundary((_id, data) => {
      if (data === 'typed') throw new Error('replay failed');
    });

    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'task');
    expect(boundary.hold('p1', 'typed')).toBe(true);
    expect(() => { vi.advanceTimersByTime(ENTER_DELAY_MS); }).not.toThrow();

    expect(input).toHaveBeenCalledWith('p1', '\r');
    expect(boundary.hold('p1', 'later')).toBe(false);
  });
});
