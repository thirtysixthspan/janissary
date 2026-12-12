import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkExactPath } from './exact-path.js';

describe('checkExactPath', () => {
  let configDir: string;

  const at = (...parts: string[]) => path.join(configDir, ...parts);

  const write = (relative: string) => {
    const file = at(relative);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, 'content');
  };

  beforeEach(() => {
    configDir = mkdtempSync(path.join(tmpdir(), 'agent-lint-exact-path-'));
    write('Docs/ReadMe.md');
    write('Docs/Sub/Guide.md');
    write('Top.md');
  });

  afterEach(() => {
    rmSync(configDir, { recursive: true, force: true });
  });

  it('finds an exact file match', () => {
    expect(checkExactPath(configDir, at('Docs', 'ReadMe.md'))).toEqual({ status: 'found' });
  });

  it('finds an existing directory with and without a trailing slash', () => {
    expect(checkExactPath(configDir, at('Docs'))).toEqual({ status: 'found' });
    expect(checkExactPath(configDir, `${at('Docs')}/`)).toEqual({ status: 'found' });
  });

  it('finds the config directory itself', () => {
    expect(checkExactPath(configDir, configDir)).toEqual({ status: 'found' });
  });

  it('returns the full on-disk path for a case-only mismatch', () => {
    expect(checkExactPath(configDir, at('docs', 'readme.md'))).toEqual({
      status: 'case-mismatch',
      onDiskPath: at('Docs', 'ReadMe.md'),
    });
  });

  it('returns the full on-disk path when a shallow segment differs in case and deeper segments are present', () => {
    expect(checkExactPath(configDir, at('docs', 'Sub', 'guide.md'))).toEqual({
      status: 'case-mismatch',
      onDiskPath: at('Docs', 'Sub', 'Guide.md'),
    });
  });

  it('reports missing when a shallow segment differs in case and a deeper segment is absent', () => {
    expect(checkExactPath(configDir, at('docs', 'Missing.md'))).toEqual({ status: 'missing' });
  });

  it('reports missing for an absent segment', () => {
    expect(checkExactPath(configDir, at('Docs', 'Nope.md'))).toEqual({ status: 'missing' });
    expect(checkExactPath(configDir, at('Nope', 'x.md'))).toEqual({ status: 'missing' });
  });

  it('reports missing instead of throwing when an intermediate segment is a regular file', () => {
    expect(() => checkExactPath(configDir, at('Top.md', 'child.md'))).not.toThrow();
    expect(checkExactPath(configDir, at('Top.md', 'child.md'))).toEqual({ status: 'missing' });
  });

  it('reports missing for the config directory parent itself', () => {
    expect(checkExactPath(configDir, path.dirname(configDir))).toEqual({ status: 'missing' });
  });

  it('reports missing for an existing sibling file reached only by a parent segment', () => {
    const sibling = path.join(path.dirname(configDir), `${path.basename(configDir)}-outside.md`);
    writeFileSync(sibling, 'content');
    try {
      expect(checkExactPath(configDir, path.join(configDir, '..', path.basename(sibling)))).toEqual({
        status: 'missing',
      });
      expect(checkExactPath(configDir, sibling)).toEqual({ status: 'missing' });
    } finally {
      rmSync(sibling, { force: true });
    }
  });
});
