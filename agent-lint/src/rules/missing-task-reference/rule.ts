import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { checkExactPath } from '../../fs/exact-path.js';
import {
  onDiskDestination,
  relativeSegments,
  resolveDestination,
  toAbsolute,
} from '../../fs/resolve-path.js';
import type { Resolved } from '../../fs/resolve-path.js';
import { maskFences } from '../../markdown/mask-code.js';
import { positionAt } from '../../markdown/position.js';
import { referencedPaths } from '../../markdown/referenced-paths.js';
import type { LintFile, Rule } from '../../rule.js';

const JANISSARY_PREFIX = '$janissary/';

interface TokenBase {
  baseDir: string;
  tokenForBase: string;
  checkRoot: string;
  suppliesHint: boolean;
}

interface CaseMismatch {
  base: TokenBase;
  resolved: Resolved;
  relative: string[];
  onDiskPath: string;
}

interface PendingReport {
  line: number;
  column: number;
  message: string;
  candidates: string[];
}

function tokenBases(file: LintFile, token: string): TokenBase[] {
  if (token.startsWith('/')) {
    return [
      { baseDir: file.configDir, tokenForBase: token, checkRoot: file.configDir, suppliesHint: true },
    ];
  }
  if (token.startsWith(JANISSARY_PREFIX)) {
    const stripped = token.slice(JANISSARY_PREFIX.length);
    const bases: TokenBase[] = [
      { baseDir: file.configDir, tokenForBase: stripped, checkRoot: file.configDir, suppliesHint: true },
    ];
    const environmentRoot = process.env.janissary;
    if (environmentRoot) {
      const resolvedRoot = path.resolve(environmentRoot);
      bases.push({
        baseDir: resolvedRoot,
        tokenForBase: stripped,
        checkRoot: resolvedRoot,
        suppliesHint: false,
      });
    }
    return bases;
  }
  return [
    { baseDir: file.configDir, tokenForBase: token, checkRoot: file.configDir, suppliesHint: true },
    {
      baseDir: path.dirname(file.absolutePath),
      tokenForBase: token,
      checkRoot: file.configDir,
      suppliesHint: true,
    },
  ];
}

function caseHint(token: string, mismatch: CaseMismatch): string {
  const onDisk = onDiskDestination(
    mismatch.base.tokenForBase,
    mismatch.resolved,
    mismatch.relative,
    mismatch.onDiskPath,
  );
  return token.startsWith(JANISSARY_PREFIX) ? `${JANISSARY_PREFIX}${onDisk}` : onDisk;
}

function gitIgnoredPaths(configDir: string, candidates: string[]): Set<string> {
  const unique = [...new Set(candidates)];
  const result = spawnSync('git', ['check-ignore', '-z', '--stdin'], {
    cwd: configDir,
    encoding: 'utf8',
    input: `${unique.join('\0')}\0`,
  });
  if (result.error || result.status !== 0) {
    return new Set();
  }
  return new Set(result.stdout.split('\0').filter((candidate) => candidate.length > 0));
}

interface TrialOutcome {
  found: boolean;
  mismatch: CaseMismatch | null;
  candidate: string | null;
}

function trialBase(file: LintFile, base: TokenBase): TrialOutcome {
  const resolved = resolveDestination(base.baseDir, base.tokenForBase);
  const relative = relativeSegments(file.configDir, resolved.segments);
  const candidate =
    relative !== null && relative.length > 0 ? relative.join('/') : null;
  const result = checkExactPath(base.checkRoot, toAbsolute(resolved.segments));
  if (result.status === 'found') {
    return { found: true, mismatch: null, candidate };
  }
  if (result.status === 'case-mismatch' && base.suppliesHint && relative !== null) {
    return {
      found: false,
      mismatch: { base, resolved, relative, onDiskPath: result.onDiskPath },
      candidate,
    };
  }
  return { found: false, mismatch: null, candidate };
}

function pendingReport(
  file: LintFile,
  text: string,
  token: string,
  offset: number,
): PendingReport | null {
  let firstMismatch: CaseMismatch | null = null;
  const candidates: string[] = [];
  for (const base of tokenBases(file, token)) {
    const trial = trialBase(file, base);
    if (trial.candidate !== null) {
      candidates.push(trial.candidate);
    }
    if (trial.found) {
      return null;
    }
    if (firstMismatch === null && trial.mismatch !== null) {
      firstMismatch = trial.mismatch;
    }
  }
  const { line, column } = positionAt(text, offset);
  const plain = `Referenced file not found: ${token}`;
  const message =
    firstMismatch === null ? plain : `${plain} (case differs from ${caseHint(token, firstMismatch)})`;
  return { line, column, message, candidates };
}

export const missingTaskReference: Rule = {
  id: 'missing-task-reference',
  explanation: 'A file referenced in backticks or by an execute or read instruction must exist.',
  check: (file, report) => {
    const text = maskFences(file.text);
    const pending: PendingReport[] = [];
    for (const { token, offset } of referencedPaths(text)) {
      const entry = pendingReport(file, text, token, offset);
      if (entry !== null) {
        pending.push(entry);
      }
    }
    const allCandidates = pending.flatMap((entry) => entry.candidates);
    const ignored =
      allCandidates.length > 0 ? gitIgnoredPaths(file.configDir, allCandidates) : new Set<string>();
    for (const entry of pending) {
      if (!entry.candidates.some((candidate) => ignored.has(candidate))) {
        report(entry.line, entry.column, entry.message);
      }
    }
  },
};
