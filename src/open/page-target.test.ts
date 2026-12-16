import { describe, it, expect, beforeEach } from 'vitest';
import path from 'node:path';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolvePageTarget } from './page-target.js';

describe('resolvePageTarget', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), 'janus-page-target-'));
  });

  it('resolves a relative path naming an existing file against the working directory', () => {
    mkdirSync(path.join(dir, 'reports'));
    writeFileSync(path.join(dir, 'reports', 'coverage.html'), '<h1>Coverage</h1>');

    expect(resolvePageTarget('reports/coverage.html', dir)).toEqual({
      target: path.join(dir, 'reports', 'coverage.html'),
    });
  });

  it('keeps an absolute path naming an existing file', () => {
    const file = path.join(dir, 'page.html');
    writeFileSync(file, '<p>hi</p>');

    expect(resolvePageTarget(file, '/elsewhere')).toEqual({ target: file });
  });

  it('refuses an absolute path that names no file', () => {
    const file = path.join(dir, 'missing.html');

    expect(resolvePageTarget(file, dir)).toEqual({ error: `open: ${file}: no such file` });
  });

  it('passes a bare address with no matching file through verbatim', () => {
    expect(resolvePageTarget('slashdot.org', dir)).toEqual({ target: 'slashdot.org' });
  });

  it('passes a directory sharing the target name through as an address', () => {
    mkdirSync(path.join(dir, 'example.com'));

    expect(resolvePageTarget('example.com', dir)).toEqual({ target: 'example.com' });
  });

  it('never resolves a URL-shaped target as a file', () => {
    mkdirSync(path.join(dir, 'https:', 'example.com'), { recursive: true });
    writeFileSync(path.join(dir, 'https:', 'example.com', 'index.html'), '');

    expect(resolvePageTarget('https://example.com/index.html', dir)).toEqual({
      target: 'https://example.com/index.html',
    });
  });
});
