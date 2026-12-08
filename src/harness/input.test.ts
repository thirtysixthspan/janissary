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
    typeIntoHarness(pty, 'p1', 'codex', 'fix the tests');
    expect(input).toHaveBeenCalledWith('p1', '\u{1B}[200~fix the tests\u{1B}[201~');
    expect(input).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(50);
    expect(input).toHaveBeenCalledWith('p1', '\r');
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

  it('reports a failed delayed submit through onDropped and releases the boundary', () => {
    const input = vi.fn((_id: string, data: string) => {
      if (data === '\r') throw new Error('submit failed');
    });
    const boundary = new WriteBoundary((id, data) => { input(id, data); });
    const dropped = vi.fn();

    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'task', undefined, dropped);
    expect(() => { vi.advanceTimersByTime(50); }).not.toThrow();
    expect(dropped).toHaveBeenCalledOnce();

    expect(boundary.hold('p1', 'later')).toBe(false);
  });

  it('contains a failed delayed submit without a boundary', () => {
    const input = vi.fn((_id: string, data: string) => {
      if (data === '\r') throw new Error('submit failed');
    });
    const dropped = vi.fn();

    typeIntoHarness({ input }, 'p1', 'claude', 'task', undefined, dropped);
    expect(() => { vi.advanceTimersByTime(50); }).not.toThrow();
    expect(dropped).toHaveBeenCalledOnce();
  });

  it('reports a failed paste of a waiting write through onDropped', () => {
    const input = vi.fn((_id: string, data: string) => {
      if (data === 'second') throw new Error('paste failed');
    });
    const boundary = new WriteBoundary((id, data) => { input(id, data); });
    const dropped = vi.fn();

    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'first');
    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'second', undefined, dropped);
    expect(() => { vi.advanceTimersByTime(50); }).not.toThrow();
    expect(dropped).toHaveBeenCalledOnce();
  });

  // `send` and scheduled commands pass no onDropped. A waiting write starts inside the previous
  // write's Enter timer, so its failure must be contained there rather than thrown from a timer.
  it('contains a failed paste of a waiting write that has no onDropped', () => {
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
