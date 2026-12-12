import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveProjectRoot } from './project-root.mjs';

// A synthetic tree, judged by an injected existence check shaped like the real one: the
// predicate answers whether a directory carries `scripts/docs-screenshots/fixtures`. `INSTALL`
// stands in for the tree the script was loaded from; `PROJECT` for the checkout in the working
// directory. They must not be conflated — that conflation spawned the installation's app entry
// from a workspace that cannot read it (EPERM) and killed every capture before the first shot.
const INSTALL = '/install/janissary';
const PROJECT = '/work/project';
const fixturesAt = (root) => path.join(root, 'scripts', 'docs-screenshots', 'fixtures');
const existsIn = (...roots) => {
  const known = new Set(roots.map((root) => fixturesAt(root)));
  return (candidate) => known.has(candidate);
};

describe('resolveProjectRoot', () => {
  it('takes the working directory checkout over the tree the script was loaded from', () => {
    const exists = existsIn(PROJECT, INSTALL);
    expect(resolveProjectRoot(PROJECT, INSTALL, exists)).toBe(PROJECT);
  });

  it('finds the checkout above a working directory inside it', () => {
    const exists = existsIn(PROJECT, INSTALL);
    const inside = path.join(PROJECT, 'documentation', 'user-documentation');
    expect(resolveProjectRoot(inside, INSTALL, exists)).toBe(PROJECT);
  });

  it('takes the nearest checkout when checkouts nest', () => {
    const nested = path.join(PROJECT, 'nested');
    const exists = existsIn(PROJECT, nested, INSTALL);
    expect(resolveProjectRoot(path.join(nested, 'src'), INSTALL, exists)).toBe(nested);
  });

  it('falls back to the script tree when no checkout is above the working directory', () => {
    expect(resolveProjectRoot('/elsewhere/project', INSTALL, existsIn())).toBe(INSTALL);
    expect(resolveProjectRoot('/elsewhere/project', INSTALL, existsIn(INSTALL))).toBe(INSTALL);
  });

  it('stops at the filesystem root rather than walking forever', () => {
    expect(resolveProjectRoot('/', INSTALL, existsIn())).toBe(INSTALL);
  });
});
