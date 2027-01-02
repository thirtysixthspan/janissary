import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { assert, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPatchView } from '../patch/view.js';
import { resolveMutationTarget } from '../write/target.js';
import { canonicalPath, canonicalPathOrSelf, foldCase } from './canonical.js';
import { readWorkspaceCommand } from './read.js';

let root: string;

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(tmpdir(), 'janus-canonical-')));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('canonical file keys', () => {
  it('canonicalPath preserves the on-disk spelling of a mixed-case file', () => {
    const file = path.join(root, 'MixedCase.txt');
    writeFileSync(file, 'one\n');
    expect(canonicalPath(file)).toBe(realpathSync.native(file));
  });

  it('canonicalPathOrSelf resolves a link to its target and keeps an unresolvable path as given', () => {
    const file = path.join(root, 'photo.png');
    writeFileSync(file, 'one\n');
    const link = path.join(root, 'alias.png');
    symlinkSync(file, link);
    const loop = path.join(root, 'loop.png');
    symlinkSync(loop, loop);
    const missing = path.join(root, 'missing.png');

    expect(canonicalPathOrSelf(link)).toBe(realpathSync.native(file));
    expect(canonicalPathOrSelf(missing)).toBe(missing);
    expect(canonicalPathOrSelf(loop)).toBe(loop);
  });

  it('foldCase gives a Unicode alias the same key as its ASCII spelling', () => {
    expect(foldCase('.JANI\u{17F}\u{17F}ARY')).toBe(foldCase('.janissary'));
    expect(foldCase('MixedCase')).toBe('mixedcase');
  });

  it('reads, writes and patches a mixed-case path under one canonical key', () => {
    const file = path.join(root, 'MixedCase.txt');
    writeFileSync(file, 'one\ntwo\n');
    const onDisk = realpathSync.native(file);

    expect(readWorkspaceCommand(root, 'file read MixedCase.txt')).toBe('1\tone\n2\ttwo');

    const target = resolveMutationTarget(root, 'MixedCase.txt');
    assert(target.ok, JSON.stringify(target));
    expect(target.value.realPath).toBe(onDisk);

    const place = createPatchView(root).resolve('MixedCase.txt');
    assert(place.ok, JSON.stringify(place));
    expect(place.value.location).toBe(onDisk);
    expect(place.value.content.realPath).toBe(onDisk);
  });
});
