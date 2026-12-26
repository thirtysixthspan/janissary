import { appendFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { hasErrorCode } from '../error-text.js';

// `.janissary/*` rather than `.janissary/`: git never descends into an ignored directory, so an
// exception for a file inside one would have no effect.
const STATE_RULES = [
  '# Janissary: tokens, logs, workspaces, and other per-run state',
  '.janissary/*',
  '!.janissary/launcher.json',
];

const WHOLE_STATE_DIRECTORY = new Set([
  '.janissary', '.janissary/', '.janissary/*',
  '/.janissary', '/.janissary/', '/.janissary/*',
]);

function readIfPresent(filePath: string): string {
  try {
    return readFileSync(filePath, 'utf8');
  } catch (error) {
    if (!hasErrorCode(error, 'ENOENT')) throw error;
    return '';
  }
}

function separatorAfter(content: string): string {
  if (content === '') return '';
  return content.endsWith('\n') ? '\n' : '\n\n';
}

// Keep `.janissary/` state out of the project's commits, creating `.gitignore` or adding to the end of
// an existing one. A file that already ignores the whole directory is the user's choice and stays as is.
export function installGitignore(projectDir: string): void {
  const filePath = path.join(projectDir, '.gitignore');
  const existing = readIfPresent(filePath);
  if (existing.split('\n').some((line) => WHOLE_STATE_DIRECTORY.has(line.trimEnd()))) return;
  appendFileSync(filePath, `${separatorAfter(existing)}${STATE_RULES.join('\n')}\n`);
}
