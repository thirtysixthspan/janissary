import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { typeIntoHarness } from './input.js';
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

  it('releases the boundary when the delayed submit throws', () => {
    const input = vi.fn((_id: string, data: string) => {
      if (data === '\r') throw new Error('submit failed');
    });
    const boundary = new WriteBoundary((id, data) => { input(id, data); });

    typeIntoHarness({ input, boundary }, 'p1', 'claude', 'task');
    expect(() => { vi.advanceTimersByTime(50); }).toThrow('submit failed');

    expect(boundary.hold('p1', 'later')).toBe(false);
  });
});
