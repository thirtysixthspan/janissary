import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { checkExactPath } from '../../fs/exact-path.js';
import { resolveDestination, toAbsolute } from '../../fs/resolve-path.js';
import type { LintFile } from '../../rule.js';
import { declarationSentences } from './declarations.js';
import type { LoadedTarget } from './declarations.js';
import type { Candidate } from './target-candidates.js';

export { declaresVariation } from './declarations.js';
export type { LoadedTarget } from './declarations.js';

export interface ResolvedCandidate {
  written: string;
  offset: number;
  absolutePath: string;
}

const JANISSARY_PREFIX = '$janissary/';

interface ResolutionBase {
  baseDir: string;
  tokenForBase: string;
  checkRoot: string;
}

interface CacheEntry {
  text: string | null;
  loaded: LoadedTarget | null;
}

export type TargetCache = Map<string, CacheEntry>;

function tokenBases(file: LintFile, token: string): ResolutionBase[] {
  if (token.startsWith('/')) {
    return [{ baseDir: file.configDir, tokenForBase: token, checkRoot: file.configDir }];
  }
  if (token.startsWith(JANISSARY_PREFIX)) {
    const stripped = token.slice(JANISSARY_PREFIX.length);
    const bases: ResolutionBase[] = [
      { baseDir: file.configDir, tokenForBase: stripped, checkRoot: file.configDir },
    ];
    const environmentRoot = process.env.janissary;
    if (environmentRoot) {
      const resolvedRoot = path.resolve(environmentRoot);
      bases.push({ baseDir: resolvedRoot, tokenForBase: stripped, checkRoot: resolvedRoot });
    }
    return bases;
  }
  return [
    { baseDir: file.configDir, tokenForBase: token, checkRoot: file.configDir },
    {
      baseDir: path.dirname(file.absolutePath),
      tokenForBase: token,
      checkRoot: file.configDir,
    },
  ];
}

function bareBases(file: LintFile, token: string): ResolutionBase[] {
  return [
    {
      baseDir: path.dirname(file.absolutePath),
      tokenForBase: token,
      checkRoot: file.configDir,
    },
    { baseDir: file.configDir, tokenForBase: token, checkRoot: file.configDir },
  ];
}

function firstFoundBase(bases: readonly ResolutionBase[]): string | undefined {
  for (const base of bases) {
    const resolved = resolveDestination(base.baseDir, base.tokenForBase);
    const absolutePath = toAbsolute(resolved.segments);
    if (checkExactPath(base.checkRoot, absolutePath).status === 'found') {
      return absolutePath;
    }
  }
  return undefined;
}

export function resolveTargetCandidates(
  file: LintFile,
  candidates: readonly Candidate[],
): ResolvedCandidate[] {
  const resolvedCandidates: ResolvedCandidate[] = [];
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const bases =
      candidate.kind === 'bare'
        ? bareBases(file, candidate.stripped)
        : tokenBases(file, candidate.stripped);
    const absolutePath = firstFoundBase(bases);
    if (absolutePath === undefined || absolutePath === file.absolutePath || seen.has(absolutePath)) {
      continue;
    }
    seen.add(absolutePath);
    resolvedCandidates.push({
      written: candidate.written,
      offset: candidate.offset,
      absolutePath,
    });
  }
  return resolvedCandidates;
}

export function createTargetCache(files: readonly LintFile[]): TargetCache {
  const cache: TargetCache = new Map();
  for (const file of files) {
    cache.set(file.absolutePath, { text: file.text, loaded: null });
  }
  return cache;
}

function loadFromDisk(absolutePath: string): CacheEntry {
  try {
    if (!statSync(absolutePath).isFile()) {
      return { text: null, loaded: null };
    }
  } catch {
    return { text: null, loaded: null };
  }
  try {
    return { text: readFileSync(absolutePath, 'utf8'), loaded: null };
  } catch {
    return { text: null, loaded: null };
  }
}

export function loadTarget(cache: TargetCache, absolutePath: string): LoadedTarget | undefined {
  let entry = cache.get(absolutePath);
  if (entry === undefined) {
    entry = loadFromDisk(absolutePath);
    cache.set(absolutePath, entry);
  }
  if (entry.text === null) {
    return undefined;
  }
  entry.loaded ??= { text: entry.text, sentences: declarationSentences(entry.text) };
  return entry.loaded;
}
