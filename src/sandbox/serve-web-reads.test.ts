import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { serveWebReadParams, serveWebReadRules, serveWebReads } from './serve-web-reads.js';

let root: string;

function writePackage(name: string, manifest: Record<string, unknown> = {}): void {
  const dir = path.join(root, 'node_modules', name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name, ...manifest }));
}

function realDirs(): string[] {
  return serveWebReads(root).dirs.map((dir) => dir.real);
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'serve-web-reads-')));
  writeFileSync(path.join(root, 'package.json'), '{"type":"module"}');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('serveWebReads', () => {
  it('yields nothing for a missing dist/serve-web/, src/serve-web/, or tsx, but always the package.json file', () => {
    const reads = serveWebReads(root);
    expect(reads.dirs).toEqual([]);
    expect(reads.packageJson).toEqual({ literal: path.join(root, 'package.json'), real: path.join(root, 'package.json') });
    expect(serveWebReadParams(reads)).toEqual([
      '-D', `SERVE_WEB_PACKAGE_JSON_L=${path.join(root, 'package.json')}`,
      '-D', `SERVE_WEB_PACKAGE_JSON_R=${path.join(root, 'package.json')}`,
    ]);
  });

  it('carves in dist/serve-web/ and src/serve-web/ when they exist', () => {
    mkdirSync(path.join(root, 'dist', 'serve-web'), { recursive: true });
    mkdirSync(path.join(root, 'src', 'serve-web'), { recursive: true });
    expect(realDirs()).toEqual([path.join(root, 'dist', 'serve-web'), path.join(root, 'src', 'serve-web')]);
  });

  it('walks the tsx closure, taking esbuild and only the installed platform package', () => {
    writePackage('tsx', { dependencies: { esbuild: '*' }, optionalDependencies: { 'serve-web-fixture-optional': '*' } });
    writePackage('esbuild', { optionalDependencies: { '@esbuild/darwin-arm64': '*', '@esbuild/serve-web-fixture-platform': '*' } });
    writePackage('@esbuild/darwin-arm64');
    writePackage('unrelated');
    const dirs = realDirs();
    expect(dirs).toEqual(expect.arrayContaining([
      path.join(root, 'node_modules', 'tsx'),
      path.join(root, 'node_modules', 'esbuild'),
      path.join(root, 'node_modules', '@esbuild', 'darwin-arm64'),
    ]));
    expect(dirs).toHaveLength(3);
    expect(dirs).not.toContain(path.join(root, 'node_modules', 'unrelated'));
  });

  it('adds no tsx reads when its closure is broken', () => {
    writePackage('tsx', { dependencies: { 'serve-web-fixture-missing': '*' } });
    expect(realDirs()).toEqual([]);
  });

  it('names each directory by index and the package.json file as a literal in the rule', () => {
    const rules = serveWebReadRules(2);
    expect(rules).toContain('(literal (param "SERVE_WEB_PACKAGE_JSON_L"))');
    expect(rules).toContain('(subpath (param "SERVE_WEB_READ_1_R"))');
    expect(rules).not.toContain('SERVE_WEB_READ_2');
  });
});
