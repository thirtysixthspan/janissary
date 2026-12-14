import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LintFile } from '../../rule.js';
import type { ConstructionMatch } from './constructions.js';
import type { Candidate } from './target-candidates.js';
import { createTargetCache, declaresVariation, loadTarget, resolveTargetCandidates } from './targets.js';
import type { LoadedTarget } from './targets.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'agent-lint-instruction-override-'));
  tempDirs.push(dir);
  return dir;
}

function writeText(dir: string, relative: string, text: string): string {
  const absolute = path.join(dir, relative);
  mkdirSync(path.dirname(absolute), { recursive: true });
  writeFileSync(absolute, text);
  return absolute;
}

function lintFile(configDir: string, relative: string, text = 'caller text'): LintFile {
  return { path: relative, absolutePath: path.join(configDir, relative), text, configDir };
}

function candidate(kind: Candidate['kind'], written: string, offset = 0, stripped?: string): Candidate {
  return { kind, written, stripped: stripped ?? written, offset };
}

function loadedFromText(text: string): LoadedTarget {
  const dir = makeTempDir();
  const absolute = writeText(dir, 'target.md', text);
  const loaded = loadTarget(createTargetCache([]), absolute);
  if (loaded === undefined) {
    throw new Error('expected target to load');
  }
  return loaded;
}

function possessive(objectPhrase: string, endOffset: number): ConstructionMatch {
  return { offset: 0, endOffset, kind: 'possessive', objectPhrase };
}

function blanket(endOffset: number): ConstructionMatch {
  return { offset: 0, endOffset, kind: 'blanket' };
}

describe('resolveTargetCandidates', () => {
  beforeEach(() => {
    vi.stubEnv('janissary', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('resolves a bare same-directory filename before the configuration directory', () => {
    const configDir = makeTempDir();
    writeText(configDir, 'shared.md', 'root');
    writeText(configDir, 'sub/shared.md', 'nested');
    const file = lintFile(configDir, 'sub/caller.md');
    expect(resolveTargetCandidates(file, [candidate('bare', 'shared.md')])).toEqual([
      { written: 'shared.md', offset: 0, absolutePath: path.join(configDir, 'sub/shared.md') },
    ]);
  });

  it('resolves a bare root AGENTS.md from the configuration directory', () => {
    const configDir = makeTempDir();
    writeText(configDir, 'AGENTS.md', 'root');
    const file = lintFile(configDir, 'sub/caller.md');
    expect(resolveTargetCandidates(file, [candidate('bare', 'AGENTS.md')])).toEqual([
      { written: 'AGENTS.md', offset: 0, absolutePath: path.join(configDir, 'AGENTS.md') },
    ]);
  });

  it('resolves a leading-slash token from the configuration directory only', () => {
    const configDir = makeTempDir();
    writeText(configDir, 'shared.md', 'root');
    writeText(configDir, 'sub/shared.md', 'nested');
    const file = lintFile(configDir, 'sub/caller.md');
    expect(resolveTargetCandidates(file, [candidate('path', '/shared.md')])[0]?.absolutePath).toBe(
      path.join(configDir, 'shared.md'),
    );
    const onlyNested = makeTempDir();
    writeText(onlyNested, 'sub/shared.md', 'nested');
    const nestedFile = lintFile(onlyNested, 'sub/caller.md');
    expect(resolveTargetCandidates(nestedFile, [candidate('path', '/shared.md')])).toEqual([]);
  });

  it('resolves a path token against the configuration directory before the containing directory', () => {
    const configDir = makeTempDir();
    writeText(configDir, 'shared.md', 'root');
    writeText(configDir, 'sub/shared.md', 'nested');
    const file = lintFile(configDir, 'sub/caller.md');
    expect(resolveTargetCandidates(file, [candidate('link', 'shared.md')])[0]?.absolutePath).toBe(
      path.join(configDir, 'shared.md'),
    );
  });

  it('resolves a $janissary/ token under the environment root and not when it is empty', () => {
    const configDir = makeTempDir();
    const environmentRoot = makeTempDir();
    const expected = writeText(environmentRoot, 'shared-target.md', 'env');
    const file = lintFile(configDir, 'caller.md');
    const token = candidate('path', '$janissary/shared-target.md');
    expect(resolveTargetCandidates(file, [token])).toEqual([]);
    vi.stubEnv('janissary', environmentRoot);
    expect(resolveTargetCandidates(file, [token])).toEqual([
      { written: '$janissary/shared-target.md', offset: 0, absolutePath: expected },
    ]);
  });

  it('does not resolve a file differing only in case', () => {
    const configDir = makeTempDir();
    writeText(configDir, 'Shared.md', 'target');
    const file = lintFile(configDir, 'caller.md');
    expect(resolveTargetCandidates(file, [candidate('path', 'shared.md')])).toEqual([]);
  });

  it('dedupes duplicate spellings to the first written form', () => {
    const configDir = makeTempDir();
    writeText(configDir, 'sub/shared.md', 'nested');
    const file = lintFile(configDir, 'sub/caller.md');
    const resolved = resolveTargetCandidates(file, [
      candidate('path', 'sub/shared.md', 10),
      candidate('bare', 'shared.md', 20),
    ]);
    expect(resolved).toEqual([
      { written: 'sub/shared.md', offset: 10, absolutePath: path.join(configDir, 'sub/shared.md') },
    ]);
  });

  it('excludes a candidate resolving to the caller itself and skips unresolved targets', () => {
    const configDir = makeTempDir();
    const file = lintFile(configDir, 'caller.md');
    writeText(configDir, 'caller.md', 'caller text');
    expect(resolveTargetCandidates(file, [candidate('bare', 'caller.md')])).toEqual([]);
    expect(resolveTargetCandidates(file, [candidate('path', 'missing/target.md')])).toEqual([]);
    expect(resolveTargetCandidates(file, [candidate('bare', 'scratch.md')])).toEqual([]);
  });
});

describe('target loading', () => {
  beforeEach(() => {
    vi.stubEnv('janissary', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('prefers seeded text over different text now on disk', () => {
    const configDir = makeTempDir();
    const absolute = writeText(configDir, 'target.md', 'on disk');
    const seeded = lintFile(configDir, 'target.md', 'seeded text');
    const cache = createTargetCache([seeded]);
    expect(loadTarget(cache, absolute)?.text).toBe('seeded text');
  });

  it('reads a target outside the selected files from disk once per cache', () => {
    const configDir = makeTempDir();
    const absolute = writeText(configDir, 'target.md', 'first text');
    const cache = createTargetCache([]);
    expect(loadTarget(cache, absolute)?.text).toBe('first text');
    writeText(configDir, 'target.md', 'second text');
    expect(loadTarget(cache, absolute)?.text).toBe('first text');
  });

  it('loads nothing for a directory named *.md', () => {
    const configDir = makeTempDir();
    mkdirSync(path.join(configDir, 'dir.md'));
    const file = lintFile(configDir, 'caller.md');
    const resolved = resolveTargetCandidates(file, [candidate('path', 'dir.md')]);
    expect(resolved).toHaveLength(1);
    expect(loadTarget(createTargetCache([]), resolved[0]?.absolutePath ?? '')).toBeUndefined();
  });

  it('memoizes a failed load within the run even if the file appears later', () => {
    const configDir = makeTempDir();
    const file = lintFile(configDir, 'caller.md');
    writeText(configDir, 'target.md', 'before removal');
    const resolved = resolveTargetCandidates(file, [candidate('path', 'target.md')]);
    const absolute = resolved[0]?.absolutePath ?? '';
    rmSync(absolute);
    const cache = createTargetCache([]);
    expect(loadTarget(cache, absolute)).toBeUndefined();
    writeText(configDir, 'target.md', 'recreated');
    expect(loadTarget(cache, absolute)).toBeUndefined();
  });
});

describe('declaresVariation', () => {
  afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('exempts the candidate-selection shape through the hyphen share', () => {
    const match = possessive('its own candidate-selection step', 31);
    const loaded = loadedFromText("When handed over by a caller, you may skip this step's selection.\n");
    expect(declaresVariation(match, 'skipping its own candidate-selection step', loaded)).toBe(true);
  });

  it('exempts a Step 0 skip only by a declaration naming step 0', () => {
    const match = possessive('its Step 0', 19);
    const slice = 'skipping its Step 0';
    const wrongStep = loadedFromText('When called by another task, you may skip its Step 6 only.\n');
    const rightStep = loadedFromText('When called by another task, you may skip its Step 0 only.\n');
    expect(declaresVariation(match, slice, wrongStep)).toBe(false);
    expect(declaresVariation(match, slice, rightStep)).toBe(true);
  });

  it('takes tokens from following words for a possessive its step match', () => {
    const match = possessive('its step', 13);
    const slice = 'skip its step selection';
    const shares = loadedFromText('When handed over, skip the selection part.\n');
    const stepOnly = loadedFromText('When handed over, skip this step.\n');
    expect(declaresVariation(match, slice, shares)).toBe(true);
    expect(declaresVariation(match, slice, stepOnly)).toBe(false);
  });

  it('takes blanket and subject tokens from the following four words', () => {
    const slice = 'ignore the rules selection process extra words here';
    const match = blanket('ignore the rules'.length);
    const shares = loadedFromText('When handed over, you may skip the selection.\n');
    const beyond = loadedFromText('When handed over, you may skip the here part.\n');
    expect(declaresVariation(match, slice, shares)).toBe(true);
    expect(declaresVariation(match, slice, beyond)).toBe(false);
    const subject: ConstructionMatch = { offset: 0, endOffset: 'This overrides'.length, kind: 'subject' };
    const convention = loadedFromText('When handed over, skip the convention.\n');
    expect(declaresVariation(subject, 'This overrides the convention', convention)).toBe(true);
  });

  it('exempts by any declaration when no object token remains', () => {
    const loaded = loadedFromText('When handed over, skip step 9.\n');
    expect(declaresVariation(blanket('ignore the rules'.length), 'ignore the rules', loaded)).toBe(true);
  });

  it('matches single words as whole tokens and phrases as substrings', () => {
    const match = possessive('its selection', 21);
    const slice = 'skip its selection here';
    const insideLonger = loadedFromText('When handed over, a thingonly happens for selection.\n');
    const phraseSubstring = loadedFromText('When shanded over by a caller, skip the selection.\n');
    expect(declaresVariation(match, slice, insideLonger)).toBe(false);
    expect(declaresVariation(match, slice, phraseSubstring)).toBe(true);
  });

  it('does not exempt for a declaration inside a code span', () => {
    const match = possessive('its selection', 21);
    const loaded = loadedFromText('Use `when handed over, skip selection` as an example. Nothing else.\n');
    expect(declaresVariation(match, 'skip its selection here', loaded)).toBe(false);
  });

  it('exempts nothing when the target has no declaration sentence', () => {
    const match = possessive('its Step 0', 19);
    const loaded = loadedFromText('This target simply does its own work from start to finish.\n');
    expect(declaresVariation(match, 'skipping its Step 0', loaded)).toBe(false);
  });
});
