import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import path from 'node:path';
import { positionAt } from '../markdown/position.js';
import type { LintFile, Report } from '../rule.js';
import { checkExactPath } from './exact-path.js';
import {
  onDiskDestination,
  relativeSegments,
  resolveDestination,
  toAbsolute,
} from './resolve-path.js';
import type { Resolved } from './resolve-path.js';

export const JANISSARY_PREFIX = '$janissary/';

export interface FileReference {
  written: string;
  offset: number;
  candidates: string[];
}

export interface MissingReferenceCheck {
  file: LintFile;
  references: FileReference[];
  messagePrefix: string;
  requireRegularFile: boolean;
  report: Report;
}

interface TokenBase {
  baseDir: string;
  tokenForBase: string;
  checkRoot: string;
  suppliesHint: boolean;
}

interface CaseMismatch {
  token: string;
  base: TokenBase;
  resolved: Resolved;
  relative: string[];
  onDiskPath: string;
}

interface PendingReport {
  offset: number;
  message: string;
  relativePaths: string[];
}

interface TrialOutcome {
  found: boolean;
  mismatch: CaseMismatch | null;
  relativePath: string | null;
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

function caseHint(mismatch: CaseMismatch): string {
  const onDisk = onDiskDestination(
    mismatch.base.tokenForBase,
    mismatch.resolved,
    mismatch.relative,
    mismatch.onDiskPath,
  );
  return mismatch.token.startsWith(JANISSARY_PREFIX) ? `${JANISSARY_PREFIX}${onDisk}` : onDisk;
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

function isRegularFile(absolutePath: string): boolean {
  try {
    return statSync(absolutePath).isFile();
  } catch {
    return false;
  }
}

function trialBase(check: MissingReferenceCheck, token: string, base: TokenBase): TrialOutcome {
  const resolved = resolveDestination(base.baseDir, base.tokenForBase);
  const relative = relativeSegments(check.file.configDir, resolved.segments);
  const relativePath = relative !== null && relative.length > 0 ? relative.join('/') : null;
  const absolutePath = toAbsolute(resolved.segments);
  const result = checkExactPath(base.checkRoot, absolutePath);
  const outcome: TrialOutcome = { found: false, mismatch: null, relativePath };
  if (result.status === 'missing') {
    return outcome;
  }
  const onDiskPath = result.status === 'found' ? absolutePath : result.onDiskPath;
  if (check.requireRegularFile && !isRegularFile(onDiskPath)) {
    return outcome;
  }
  if (result.status === 'found') {
    return { ...outcome, found: true };
  }
  if (base.suppliesHint && relative !== null) {
    return { ...outcome, mismatch: { token, base, resolved, relative, onDiskPath } };
  }
  return outcome;
}

function pendingReport(check: MissingReferenceCheck, reference: FileReference): PendingReport | null {
  let firstMismatch: CaseMismatch | null = null;
  const relativePaths: string[] = [];
  for (const token of reference.candidates) {
    for (const base of tokenBases(check.file, token)) {
      const trial = trialBase(check, token, base);
      if (trial.found) {
        return null;
      }
      if (trial.relativePath !== null) {
        relativePaths.push(trial.relativePath);
      }
      firstMismatch ??= trial.mismatch;
    }
  }
  const plain = `${check.messagePrefix}${reference.written}`;
  const message =
    firstMismatch === null ? plain : `${plain} (case differs from ${caseHint(firstMismatch)})`;
  return { offset: reference.offset, message, relativePaths };
}

export function reportMissingReferences(check: MissingReferenceCheck): void {
  const pending = check.references
    .map((reference) => pendingReport(check, reference))
    .filter((entry) => entry !== null);
  const relativePaths = pending.flatMap((entry) => entry.relativePaths);
  const ignored =
    relativePaths.length > 0
      ? gitIgnoredPaths(check.file.configDir, relativePaths)
      : new Set<string>();
  for (const entry of pending) {
    if (!entry.relativePaths.some((relativePath) => ignored.has(relativePath))) {
      const { line, column } = positionAt(check.file.text, entry.offset);
      check.report(line, column, entry.message);
    }
  }
}
