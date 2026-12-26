import { errorText } from '../error-text.js';
import { runGit } from '../git/run.js';
import { changedPaths } from '../git/status.js';
import { canAsk, confirm, type Terminal } from './confirm.js';
import { initFilePaths } from './init.js';

const COMMIT_MESSAGE = 'chore: add Janissary project files';

async function uncommittedInitFiles(projectDir: string): Promise<string[]> {
  const changed = await changedPaths(projectDir);
  return initFilePaths().filter((file) => changed.has(file));
}

// The tracked init files that hold the user's own uncommitted edits. Read before init writes
// anything, because afterwards those edits cannot be told apart from init's.
export async function editedInitFiles(projectDir: string): Promise<Set<string>> {
  const uncommitted = await uncommittedInitFiles(projectDir);
  if (uncommitted.length === 0) return new Set();
  const { stdout } = await runGit(['ls-files', '-z', '--', ...uncommitted], projectDir);
  return new Set(stdout.split('\0').filter(Boolean));
}

// Naming the paths on `git commit` as well keeps anything else the user has staged out of the commit.
async function commitFiles(projectDir: string, files: string[]): Promise<void> {
  try {
    await runGit(['add', '--', ...files], projectDir);
    await runGit(['commit', '-m', COMMIT_MESSAGE, '--', ...files], projectDir);
  } catch (error) {
    try {
      await runGit(['reset', '--quiet', '--', ...files], projectDir);
    } catch { /* the commit's own error is the one to report */ }
    throw error;
  }
}

export async function offerInitCommit(
  projectDir: string, edited: ReadonlySet<string>, terminal: Terminal,
): Promise<void> {
  if (!canAsk(terminal)) return;
  const uncommitted = await uncommittedInitFiles(projectDir);
  const files = uncommitted.filter((file) => !edited.has(file));
  if (files.length === 0) return;

  terminal.output.write(`\nNot committed yet:\n${files.map((file) => `  ${file}\n`).join('')}`);
  if (!await confirm('Commit these files to git?', terminal)) {
    terminal.output.write('Left the init files uncommitted.\n');
    return;
  }
  try {
    await commitFiles(projectDir, files);
    terminal.output.write('Committed the init files.\n');
  } catch (error) {
    terminal.output.write(`Could not commit the init files: ${errorText(error).trimEnd()}\n`);
  }
}
