import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConfigError } from './config.js';
import { expandFiles } from './files.js';

const configDir = path.resolve(import.meta.dirname, '..', 'test-fixtures', 'engine');
const at = (...parts: string[]) => path.join(configDir, ...parts);
const names = (files: string[]) => files.map((file) => path.relative(configDir, file));

const expectConfigError = (run: () => unknown, message: string) => {
  let error: unknown;
  try {
    run();
  } catch (caught) {
    error = caught;
  }
  expect(error).toBeInstanceOf(ConfigError);
  expect(error instanceof Error ? error.message : '').toBe(message);
};

describe('expandFiles', () => {
  it('resolves files globs against the config directory to absolute paths', () => {
    const files = expandFiles(configDir, ['*.md'], []);
    expect(files).toEqual([at('a.md'), at('b.md'), at('Z.md')]);
    expect(files.every((file) => path.isAbsolute(file))).toBe(true);
  });

  it('resolves a nested glob against the config directory', () => {
    expect(expandFiles(configDir, ['sub/*.md'], [])).toEqual([at('sub', 'c.md')]);
  });

  it('removes matches of ignores patterns', () => {
    expect(names(expandFiles(configDir, ['*.md'], ['b.md']))).toEqual(['a.md', 'Z.md']);
  });

  it('treats an ignores pattern matching nothing as no error and no change', () => {
    expect(names(expandFiles(configDir, ['*.md'], ['missing-*.md']))).toEqual(['a.md', 'b.md', 'Z.md']);
  });

  it('removes nothing for a directory-only ignores pattern', () => {
    expect(names(expandFiles(configDir, ['*.md'], ['sub']))).toEqual(['a.md', 'b.md', 'Z.md']);
  });

  it('keeps a file matched by overlapping patterns once', () => {
    const files = expandFiles(configDir, ['*.md', 'a.md', '*.md'], []);
    expect(names(files)).toEqual(['a.md', 'b.md', 'Z.md']);
    expect(new Set(files).size).toBe(files.length);
  });

  it('sorts by localeCompare and drops matched directories', () => {
    expect(names(expandFiles(configDir, ['*'], []))).toEqual(['a.md', 'b.md', 'Z.md']);
  });

  it('reports a files pattern matching nothing as a config error naming it', () => {
    expectConfigError(
      () => expandFiles(configDir, ['missing-*.md'], []),
      'files pattern "missing-*.md" matches no file',
    );
  });

  it('reports a files pattern matching only a directory as a config error naming it', () => {
    expectConfigError(() => expandFiles(configDir, ['sub'], []), 'files pattern "sub" matches no file');
  });

  it('returns an empty list when ignores remove every match of the sole files pattern', () => {
    expect(expandFiles(configDir, ['a.md'], ['a.md'])).toEqual([]);
  });

  it('treats a pattern globSync refuses as matching nothing', () => {
    const pattern = '*'.repeat(100_000);
    expectConfigError(() => expandFiles(configDir, [pattern], []), `files pattern "${pattern}" matches no file`);
    expect(names(expandFiles(configDir, ['*.md'], [pattern]))).toEqual(['a.md', 'b.md', 'Z.md']);
  });

  it('reports the first zero-match files pattern in order', () => {
    expectConfigError(
      () => expandFiles(configDir, ['*.md', 'missing-*.md'], []),
      'files pattern "missing-*.md" matches no file',
    );
  });
});
