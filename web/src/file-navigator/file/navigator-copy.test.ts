import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { stubSystemClipboard } from '../../shared/clipboard.test.fixture';
import { copyFilePaths, copySelectionToClipboards } from './navigator-copy';
import { clearClipboard, getClipboardSnapshot, setClipboard } from './navigator-clipboard';

let writeText: ReturnType<typeof stubSystemClipboard>;

beforeEach(() => {
  writeText = stubSystemClipboard();
});

afterEach(() => {
  clearClipboard();
});

describe('copySelectionToClipboards', () => {
  it('arms the file clipboard with the absolute paths in copy mode', () => {
    copySelectionToClipboards('/work', ['a.ts', 'src/b.ts']);
    expect(getClipboardSnapshot()).toEqual({ mode: 'copy', paths: ['/work/a.ts', '/work/src/b.ts'] });
  });

  it('writes the same rows to the system clipboard as newline-separated tree-relative paths', () => {
    copySelectionToClipboards('/work', ['a.ts', 'src/b.ts']);
    expect(writeText).toHaveBeenCalledWith('a.ts\nsrc/b.ts');
  });

  it('writes host-qualified absolute paths for a remote tree', () => {
    copySelectionToClipboards('/remote/ws', ['a.ts'], 'devbox');
    expect(getClipboardSnapshot()).toEqual({
      mode: 'copy', paths: ['/remote/ws/a.ts'], host: 'devbox',
    });
    expect(writeText).toHaveBeenCalledWith('devbox:/remote/ws/a.ts');
  });

  it('touches neither clipboard when nothing is selected', () => {
    setClipboard('cut', ['/work/kept.ts']);
    copySelectionToClipboards('/work', []);
    expect(getClipboardSnapshot()).toEqual({ mode: 'cut', paths: ['/work/kept.ts'] });
    expect(writeText).not.toHaveBeenCalled();
  });
});

describe('copyFilePaths', () => {
  it('writes navigator-relative paths, newline-separated', () => {
    copyFilePaths('/work', ['a.ts', 'src/b.ts']);
    expect(writeText).toHaveBeenCalledWith('a.ts\nsrc/b.ts');
  });

  it('qualifies each path with its host for a remote tree', () => {
    copyFilePaths('/remote/ws', ['a.ts', 'src/b.ts'], 'devbox');
    expect(writeText).toHaveBeenCalledWith('devbox:/remote/ws/a.ts\ndevbox:/remote/ws/src/b.ts');
  });

  it('touches no clipboard state for an empty list', () => {
    setClipboard('cut', ['/work/kept.ts']);
    copyFilePaths('/work', []);
    expect(getClipboardSnapshot()).toEqual({ mode: 'cut', paths: ['/work/kept.ts'] });
    expect(writeText).not.toHaveBeenCalled();
  });
});
