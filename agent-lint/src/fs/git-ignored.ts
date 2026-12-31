import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync } from 'node:fs';
import path from 'node:path';

const FIELDS_PER_VERDICT = 4;

interface GitAnswer {
  verdicts: { pattern: string; checked: string }[];
  stopped: boolean;
}

function askGit(configDir: string, paths: string[]): GitAnswer {
  const result = spawnSync('git', ['check-ignore', '--verbose', '--non-matching', '-z', '--stdin'], {
    cwd: configDir,
    encoding: 'utf8',
    input: `${paths.join('\0')}\0`,
    maxBuffer: Infinity,
  });
  if (result.error) {
    return { verdicts: [], stopped: false };
  }
  const fields = result.stdout.split('\0');
  const verdicts = [];
  for (let at = 0; at + FIELDS_PER_VERDICT < fields.length; at += FIELDS_PER_VERDICT) {
    verdicts.push({ pattern: fields[at + 2], checked: fields[at + 3] });
  }
  return { verdicts, stopped: result.status !== 0 && result.status !== 1 };
}

function isInWorktree(configDir: string): boolean {
  const result = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd: configDir, encoding: 'utf8' });
  return result.status === 0 && result.stdout.trim() === 'true';
}

function isSymbolicLink(directory: string): boolean {
  return lstatSync(directory, { throwIfNoEntry: false })?.isSymbolicLink() === true;
}

function isRepository(directory: string): boolean {
  return existsSync(path.join(directory, '.git'));
}

// The symbolic link or submodule that makes git refuse a path beneath it.
function refusedDirectory(configDir: string, refused: string): string {
  const segments = path.posix.dirname(refused).split('/');
  const parents = segments.map((_, index) => segments.slice(0, index + 1).join('/'));
  const absolute = (parent: string): string => path.join(configDir, parent);
  const cause =
    parents.find((parent) => isSymbolicLink(absolute(parent))) ??
    parents.find((parent) => isRepository(absolute(parent))) ??
    segments.join('/');
  return `${cause}/`;
}

/**
 * The paths, relative to `configDir`, that git ignores. Git stops at a path beneath a symbolic
 * link or in a submodule, so that path and the others beneath the same directory count as not
 * ignored and git is asked again for the rest.
 */
export function gitIgnoredPaths(configDir: string, candidates: string[]): Set<string> {
  const ignored = new Set<string>();
  let remaining = [...new Set(candidates)];
  let knownWorktree = false;
  while (remaining.length > 0) {
    const { verdicts, stopped } = askGit(configDir, remaining);
    for (const { pattern, checked } of verdicts) {
      if (pattern !== '' && !pattern.startsWith('!')) {
        ignored.add(checked);
      }
    }
    const refused = remaining[verdicts.length];
    knownWorktree ||= stopped && isInWorktree(configDir);
    if (!stopped || !knownWorktree || refused === undefined) {
      break;
    }
    const directory = refusedDirectory(configDir, refused);
    remaining = remaining.slice(verdicts.length + 1).filter((candidate) => !candidate.startsWith(directory));
  }
  return ignored;
}
