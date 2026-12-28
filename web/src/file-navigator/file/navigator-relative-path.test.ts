import { describe, expect, it } from 'vitest';
import {
  joinDropFileNames, joinNavigatorPaths, remoteNavigatorPath,
} from './navigator-relative-path';

describe('joinNavigatorPaths', () => {
  it('keeps directories when joining paths for a harness', () => {
    expect(joinNavigatorPaths('/work', ['a.ts', 'src/b.ts'], undefined, ' ')).toBe('a.ts src/b.ts');
  });

  it('qualifies remote paths with their host', () => {
    expect(joinNavigatorPaths('/remote/ws', ['a.ts', 'src/b.ts'], 'devbox', ' '))
      .toBe('devbox:/remote/ws/a.ts devbox:/remote/ws/src/b.ts');
  });

  it('keeps the host-qualified form when the remote root is slash', () => {
    expect(remoteNavigatorPath('devbox', '/', 'tmp/a.txt')).toBe('devbox:/tmp/a.txt');
  });
});

describe('joinDropFileNames', () => {
  it('keeps only each file name, joined by spaces for the command bar', () => {
    expect(joinDropFileNames('/work', ['a.ts', 'src/b.ts'])).toBe('a.ts b.ts');
  });

  it('keeps the host-qualified absolute form for a remote command-bar drop', () => {
    expect(joinDropFileNames('/remote/ws', ['a.ts', 'src/b.ts'], 'devbox'))
      .toBe('devbox:/remote/ws/a.ts devbox:/remote/ws/src/b.ts');
  });

  it('produces nothing for an empty list', () => {
    expect(joinDropFileNames('/work', [])).toBe('');
  });
});

describe('joinNavigatorPaths with newlines', () => {
  it('leaves a single tree-relative path as it is', () => {
    expect(joinNavigatorPaths('/work', ['src/a.ts'])).toBe('src/a.ts');
  });

  it('separates several paths with newlines in source order', () => {
    expect(joinNavigatorPaths('/work', ['a.ts', 'src/b.ts'])).toBe('a.ts\nsrc/b.ts');
  });

  it('qualifies remote paths with their host, one per line', () => {
    expect(joinNavigatorPaths('/remote/ws', ['a.ts', 'src/b.ts'], 'devbox'))
      .toBe('devbox:/remote/ws/a.ts\ndevbox:/remote/ws/src/b.ts');
  });

  it('produces nothing for an empty list', () => {
    expect(joinNavigatorPaths('/work', [])).toBe('');
  });
});
