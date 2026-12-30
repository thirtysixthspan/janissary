import { describe, expect, it } from 'vitest';
import type { DiffFile } from '@shared/plugins/diff/shared';
import { isFullFileContext, nextFileView, startsCollapsed } from './file-view';

const file: DiffFile = {
  path: 'a.txt', additions: 1, deletions: 1,
  hunks: [{ oldStart: 1, newStart: 1, lines: [
    { kind: 'context', number: 1, jump: 1, text: 'kept' },
    { kind: 'added', number: 2, jump: 2, text: 'new' },
  ] }],
};

describe('initial file view', () => {
  it('closes a rewrite with no surviving lines', () => {
    const rewrite = { ...file, hunks: [{ ...file.hunks[0], lines: file.hunks[0].lines.slice(1) }] };
    expect(startsCollapsed(rewrite)).toBe(true);
  });

  it('counts additions and deletions together at the size limit', () => {
    expect(startsCollapsed({ ...file, additions: 200, deletions: 200 })).toBe(false);
    expect(startsCollapsed({ ...file, additions: 200, deletions: 201 })).toBe(true);
  });

  it('recognizes only the full context marker', () => {
    expect(isFullFileContext(undefined)).toBe(false);
    expect(isFullFileContext(999_999)).toBe(false);
    expect(isFullFileContext(1_000_000)).toBe(true);
  });
});

describe('next file view', () => {
  it('opens a closed file with its existing context', () => {
    expect(nextFileView(file, true)).toBe('open');
    expect(nextFileView({ ...file, contextLines: 1_000_000 }, true)).toBe('open');
  });

  it('requests full context from compact and compact context from full', () => {
    expect(nextFileView(file, false)).toBe('expand');
    expect(nextFileView({ ...file, contextLines: 1_000_000 }, false)).toBe('compact');
  });

  it.each<[string, Partial<DiffFile>]>([
    ['added', { added: true }],
    ['deleted', { deleted: true }],
    ['binary', { binary: true, hunks: [] }],
    ['mode-only', { hunks: [] }],
  ])('closes a %s file locally', (_kind, overrides) => {
    expect(nextFileView({ ...file, ...overrides }, false)).toBe('close');
  });

  it('waits for context even when the file is closed', () => {
    const pending = { ...file, expandingContext: true };
    expect(nextFileView(pending, false)).toBe('wait');
    expect(nextFileView(pending, true)).toBe('wait');
  });
});
