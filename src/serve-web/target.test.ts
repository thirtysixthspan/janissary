import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolveTarget } from './target.js';

let base: string;
let site: string;

beforeEach(async () => {
  base = await mkdtemp(path.join(os.tmpdir(), 'serve-web-target-'));
  site = path.join(base, 'site');
  await mkdir(path.join(site, 'sub'), { recursive: true });
  await writeFile(path.join(site, 'sub', 'page.txt'), 'page');
  await writeFile(path.join(base, 'outside.txt'), 'outside');
  await mkdir(path.join(base, 'site-other'));
  await writeFile(path.join(base, 'site-other', 'file.txt'), 'other');
});

afterEach(async () => {
  await rm(base, { recursive: true, force: true });
});

describe('resolveTarget', () => {
  it('refuses a .. word that leaves the served directory', async () => {
    expect(await resolveTarget(site, ['..', 'outside.txt'])).toBeUndefined();
  });

  it('refuses a word holding a separator that leaves the served directory', async () => {
    expect(await resolveTarget(site, ['sub/../../outside.txt'])).toBeUndefined();
  });

  it('refuses a sibling whose name starts with the served directory\'s name', async () => {
    expect(await resolveTarget(site, ['..', 'site-other', 'file.txt'])).toBeUndefined();
  });

  it('resolves the served directory itself and a file inside it', async () => {
    expect(await resolveTarget(site, [])).toEqual({ kind: 'directory', path: site });
    expect(await resolveTarget(site, ['sub', 'page.txt'])).toEqual({ kind: 'file', path: path.join(site, 'sub', 'page.txt') });
  });
});
