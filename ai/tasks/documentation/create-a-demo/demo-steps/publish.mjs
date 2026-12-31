import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import path from 'node:path';

const REPOSITORY = /^(?!\.+\/)[A-Za-z0-9._-]+\/(?!\.+$)[A-Za-z0-9._-]+$/;
const GITHUB_ORIGIN = /^(?:https:\/\/(?:[^@/\s]+@)?github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([A-Za-z0-9._-]+\/[A-Za-z0-9._-]+?)(?:\.git)?\/?$/i;
const CREDENTIAL_ARGS = ['-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential'];

export function demoRepository(root, env, run) {
  const setting = env.JANISSARY_DEMOS_REPOSITORY;
  if (typeof setting === 'string' && REPOSITORY.test(setting)) return setting;
  const origin = run('git', ['remote', 'get-url', 'origin'], { cwd: root, env });
  const match = origin.status === 0 ? GITHUB_ORIGIN.exec(origin.stdout.trim()) : null;
  if (match === null) {
    throw new Error('No demo repository is set, and this project\'s origin isn\'t on GitHub. Add "demos": { "repository": "owner/name" } to .janissary/config.json and restart Janissary.');
  }
  return `${match[1]}-demos`;
}

function isPublishable(name, file) {
  if (['script.md', 'youtube.md', `${name}.jpg`, `${name}-youtube.jpg`].includes(file)) return true;
  return file.startsWith('data/') && !file.includes('\\') && path.posix.normalize(file) === file && !file.endsWith('/');
}

// Every directory on the way is checked too, so a link can't bring in a file from outside.
function assertRegularFile(directory, file) {
  let current = directory;
  const parts = file.split('/');
  for (const [index, part] of parts.entries()) {
    current = path.join(current, part);
    const stats = lstatSync(current, { throwIfNoEntry: false });
    if (stats === undefined) throw new Error(`${file}: no such file`);
    const expected = index === parts.length - 1 ? stats.isFile() : stats.isDirectory();
    if (!expected) throw new Error(`${file}: not a regular file`);
  }
}

// Commits the approved files from a fresh clone, so the recording task's own demos/ clone never changes here.
export function publishFiles({ root, name, files, env, run }) {
  if (files.length === 0) throw new Error('name at least one file to publish');
  const directory = path.join(root, 'temp', 'create-a-demo', name);
  for (const file of files) {
    if (!isPublishable(name, file)) {
      throw new Error(`${file}: only script.md, youtube.md, ${name}.jpg, ${name}-youtube.jpg and files under data/ can be published`);
    }
    assertRegularFile(directory, file);
  }
  const repository = demoRepository(root, env, run);
  const scratch = mkdtempSync(path.join(directory, '.publish-'));
  const clone = path.join(scratch, 'clone');
  const git = (args, failure, cwd = clone) => {
    const result = run('git', args, { cwd, env });
    if (result.status !== 0) {
      const detail = result.stderr.trim().split('\n').at(-1);
      throw new Error(detail ? `${failure}: ${detail}` : failure);
    }
    return result.stdout;
  };
  try {
    git([...CREDENTIAL_ARGS, 'clone', '--quiet', '--depth', '1', `https://github.com/${repository}.git`, clone], `Can't clone ${repository}`, scratch);
    const isNew = lstatSync(path.join(clone, name, 'script.md'), { throwIfNoEntry: false }) === undefined;
    const targets = files.map((file) => `${name}/${file}`);
    for (const file of files) {
      const target = path.join(clone, name, file);
      mkdirSync(path.dirname(target), { recursive: true });
      copyFileSync(path.join(directory, file), target);
    }
    git(['add', '--', ...targets], 'Can\'t stage the files');
    const staged = git(['diff', '--cached', '--name-only'], 'Can\'t read the staged files').split('\n').filter(Boolean);
    if (staged.length > 0) {
      const subject = isNew ? `feat(${name}): add the demo script` : `chore(${name}): update ${staged.map((file) => path.posix.basename(file)).join(', ')}`;
      git(['commit', '--quiet', '--message', subject], 'Can\'t commit the files');
      git([...CREDENTIAL_ARGS, 'push', '--quiet', 'origin', 'HEAD'], `Can't push to ${repository}`);
    }
    return { repository, files: staged, commit: git(['rev-parse', 'HEAD'], 'Can\'t read the commit').trim() };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
