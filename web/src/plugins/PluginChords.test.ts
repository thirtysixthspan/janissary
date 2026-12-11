import { describe, expect, it, vi } from 'vitest';
import { createPluginChordRegistry } from './PluginChords';

describe('plugin chord registry', () => {
  it('leaves a successor claim in place when a previous owner releases', () => {
    const chords = createPluginChordRegistry();
    const first = vi.fn();
    const second = vi.fn();
    const releaseFirst = chords.register('shell', 'shell', 'ctrl+r', first);
    const releaseSecond = chords.register('shell', 'shell', 'ctrl+r', second);

    releaseFirst();

    expect(chords.run('ctrl+r', 'shell')).toBe(true);
    expect(second).toHaveBeenCalledExactlyOnceWith('ctrl+r');
    expect(first).not.toHaveBeenCalled();

    releaseSecond();

    expect(chords.run('ctrl+r', 'shell')).toBe(false);
    expect(second).toHaveBeenCalledOnce();
  });

  it('answers a tab label containing a space only to that exact label', () => {
    const chords = createPluginChordRegistry();
    const handler = vi.fn();
    chords.register('shell', 'my shell', 'ctrl+r', handler);

    expect(chords.run('ctrl+r', 'shell')).toBe(false);
    expect(handler).not.toHaveBeenCalled();

    expect(chords.run('ctrl+r', 'my shell')).toBe(true);
    expect(handler).toHaveBeenCalledExactlyOnceWith('ctrl+r');
  });

  it('keeps apart triples whose space-joined spellings coincide', () => {
    const chords = createPluginChordRegistry();
    const first = vi.fn();
    const second = vi.fn();
    chords.register('a b', 'c', 'ctrl+r', first);
    chords.register('a', 'b c', 'ctrl+r', second);

    expect(chords.run('ctrl+r', 'c')).toBe(true);
    expect(first).toHaveBeenCalledExactlyOnceWith('ctrl+r');
    expect(second).not.toHaveBeenCalled();

    expect(chords.run('ctrl+r', 'b c')).toBe(true);
    expect(second).toHaveBeenCalledExactlyOnceWith('ctrl+r');
    expect(first).toHaveBeenCalledOnce();
  });

  it('keeps a chord with the application when no claim matches the focused tab', () => {
    const chords = createPluginChordRegistry();
    const handler = vi.fn();
    chords.register('shell', 'shell', 'ctrl+r', handler);

    expect(chords.run('ctrl+r')).toBe(false);
    expect(chords.run('ctrl+r', undefined)).toBe(false);
    expect(chords.run('ctrl+g', 'shell')).toBe(false);
    expect(chords.run('ctrl+r', 'other')).toBe(false);
    expect(handler).not.toHaveBeenCalled();
  });

  it('keeps claims by different plugins for one tab label and chord apart', () => {
    const chords = createPluginChordRegistry();
    const shell = vi.fn();
    const pdf = vi.fn();
    const releaseShell = chords.register('shell', 'shared', 'ctrl+r', shell);
    chords.register('pdf', 'shared', 'ctrl+r', pdf);

    releaseShell();

    expect(chords.run('ctrl+r', 'shared')).toBe(true);
    expect(pdf).toHaveBeenCalledExactlyOnceWith('ctrl+r');
    expect(shell).not.toHaveBeenCalled();
  });
});
