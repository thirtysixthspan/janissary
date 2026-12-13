import { execFileSync } from 'node:child_process';
import { closeSync, copyFileSync, existsSync, lstatSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ref = 'refs/heads/master';
const backlog = 'product/backlog/research.md';
const gitEnv = { ...process.env, GIT_NO_REPLACE_OBJECTS: '1', GIT_OPTIONAL_LOCKS: '0' };

function git(args, env = gitEnv, input) {
  return execFileSync('git', args, { env, input, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}

function requireCondition(condition, reason) {
  if (!condition) throw new Error(reason);
}

function appendFailure(error, label, failure) {
  const note = `${label}: ${failure.stderr?.trim() || failure.message}`;
  error.message = `${error.message}\n${note}`;
  if (error.stderr) error.stderr = `${error.stderr.trim()}\n${note}`;
}

function assertHead(expected) {
  requireCondition(git(['symbolic-ref', '-q', 'HEAD']).trim() === ref, 'Expected the master branch.');
  requireCondition(git(['rev-parse', 'HEAD']).trim() === expected, 'The local master head changed.');
}

function requireIdleRepository() {
  const markers = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-apply', 'rebase-merge', 'sequencer'];
  const locations = git(['rev-parse', '--path-format=absolute', ...markers.flatMap(marker => ['--git-path', marker])])
    .trimEnd().split('\n');
  requireCondition(locations.every(location => !existsSync(location)), 'A Git operation is already in progress.');
}

function treeEntries(tree, paths) {
  return git(['--literal-pathspecs', 'ls-tree', '-z', '--full-tree', tree, '--', ...paths]);
}

function verifyFiles(tree, base, approvals) {
  for (const [file, rawOid] of approvals) {
    requireCondition(lstatSync(file).isFile(), `Expected a regular file at ${file}.`);
    const bytes = readFileSync(file);
    requireCondition(git(['hash-object', '--no-filters', '--stdin'], gitEnv, bytes).trim() === rawOid,
      `The approved contents changed at ${file}.`);
    const blob = git(['hash-object', `--path=${file}`, '--stdin'], gitEnv, bytes).trim();
    const original = treeEntries(base, [file]);
    const mode = original ? original.slice(0, 6) : '100644';
    requireCondition(['100644', '100755'].includes(mode), `Expected a regular file in the base at ${file}.`);
    requireCondition(treeEntries(tree, [file]) === `${mode} blob ${blob}\t${file}\0`,
      `The staged contents or mode do not match the approval at ${file}.`);
  }
}

function changedPaths(args, env, approvals) {
  const files = git(args, env).split('\0').filter(Boolean);
  requireCondition(files.length > 0, 'There are no approved changes to commit.');
  requireCondition(files.every(file => approvals.has(file)), 'The staged changes include an unapproved path.');
}

function statusEntries(env) {
  return git(['status', '--porcelain=v1', '-z', '--untracked-files=all', '--no-renames', '--ignore-submodules=none'], env)
    .split('\0').filter(Boolean);
}

function singleParent(commit, base) {
  const [header] = git(['cat-file', 'commit', commit]).split('\n\n', 1);
  const parents = header.split('\n').filter(line => line.startsWith('parent '));
  requireCondition(parents.length === 1 && parents[0] === `parent ${base}`,
    'The outgoing commit must have the verified base as its only parent.');
}

function commitTree(commit) {
  return git(['show', '--no-patch', '--no-show-signature', '--format=%T', commit]).trim();
}

function commitResearch(base, approvals, subject, body) {
  assertHead(base);
  const index = git(['rev-parse', '--path-format=absolute', '--git-path', 'index']).trimEnd();
  const lock = `${index}.lock`;
  const fd = openSync(lock, 'wx');
  let scratch;
  let installed = false;
  try {
    requireIdleRepository();
    scratch = mkdtempSync(path.join(path.dirname(index), 'research-index-'));
    const stagingIndex = path.join(scratch, 'index');
    copyFileSync(index, stagingIndex);
    const env = { ...gitEnv, GIT_INDEX_FILE: stagingIndex };
    requireCondition(git(['write-tree'], env).trim() === commitTree(base), 'The index already contains staged changes.');
    const files = [...approvals.keys()];
    requireCondition(statusEntries(env).every(entry => approvals.has(entry.slice(3))),
      'The working tree contains changes outside the approved research paths.');
    git(['--literal-pathspecs', 'add', '--', ...files], env);
    changedPaths(['diff', '--cached', '--name-only', '--no-renames', '--ignore-submodules=none', '-z', base, '--'], env, approvals);
    const tree = git(['write-tree'], env).trim();
    verifyFiles(tree, base, approvals);
    requireCondition(statusEntries(env).every(entry => entry[1] === ' ' && approvals.has(entry.slice(3))),
      'The working tree changed during guarded staging.');
    assertHead(base);

    const message = body ? ['-m', subject, '-m', body] : ['-m', subject];
    process.stdout.write(git(['commit', ...message], env));
    const commit = git(['rev-parse', 'HEAD']).trim();
    try {
      assertHead(commit);
      singleParent(commit, base);
      requireCondition(commitTree(commit) === tree && git(['write-tree'], env).trim() === tree,
        'The commit or staging index differs from the verified tree.');
      writeFileSync(fd, readFileSync(stagingIndex));
      renameSync(lock, index);
      installed = true;
    } catch (error) {
      if (!installed) {
        try {
          if (git(['rev-parse', 'HEAD']).trim() === commit) {
            git(['update-ref', ref, base, commit]);
          }
        } catch (rollbackError) {
          appendFailure(error, 'Rollback failed', rollbackError);
        }
      }
      throw error;
    }
    console.log(`Verified research commit: ${commit}`);
  } finally {
    closeSync(fd);
    if (!installed) rmSync(lock);
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  }
}

function remoteHead() {
  return git(['ls-remote', '--exit-code', 'origin', ref]).split('\t', 1)[0];
}

function commitDiff(base, commit, format) {
  return ['diff-tree', '--no-commit-id', '-r', '--no-renames', '--no-abbrev', '--ignore-submodules=none', format, '-z', base, commit];
}

function verifyOutgoing(base, commit, patch, approvals) {
  assertHead(commit);
  requireIdleRepository();
  singleParent(commit, base);
  requireCondition(statusEntries(gitEnv).length === 0, 'The checkout changed before research publication.');
  requireCondition(git(commitDiff(base, commit, '--raw')) === patch, 'The outgoing changes differ from the verified research commit.');
  verifyFiles(commit, base, approvals);
}

function pushResearch(base, original, approvals) {
  changedPaths(commitDiff(base, original, '--name-only'), gitEnv, approvals);
  const patch = git(commitDiff(base, original, '--raw'));
  let parent = base;
  let commit = original;
  for (let attempt = 1; attempt <= 3; attempt++) {
    verifyOutgoing(parent, commit, patch, approvals);
    if (remoteHead() !== parent) {
      git(['fetch', '--no-tags', 'origin', ref]);
      const upstream = git(['rev-parse', 'FETCH_HEAD']).trim();
      git(['merge-base', '--is-ancestor', parent, upstream]);
      const files = [...approvals.keys()];
      requireCondition(treeEntries(parent, files) === treeEntries(upstream, files),
        'The remote changed an approved research path.');
      verifyOutgoing(parent, commit, patch, approvals);
      try {
        process.stdout.write(git(['rebase', '--no-autostash', '--onto', upstream, parent, 'master']));
      } catch (error) {
        try {
          git(['rebase', '--abort']);
        } catch (abortError) {
          appendFailure(error, 'Rebase abort failed', abortError);
        }
        throw error;
      }
      parent = upstream;
      commit = git(['rev-parse', 'HEAD']).trim();
      verifyOutgoing(parent, commit, patch, approvals);
    }

    try {
      // The verified commit is a direct child of parent. The lease restricts the push to that fast-forward.
      git(['push', '--no-follow-tags', '--recurse-submodules=no', `--force-with-lease=${ref}:${parent}`, 'origin', `${commit}:${ref}`]);
      const outcome = commit === original ? 'pushed' : 'rebased onto origin then pushed';
      console.log(`Branch: master\nCommit: ${commit}\nPush: ${outcome}`);
      return;
    } catch (error) {
      if (attempt === 3 || remoteHead() === parent) throw error;
    }
  }
}

function main([action, base, report, reportOid, backlogOid, value, body, ...extra]) {
  requireCondition(git(['rev-parse', '--show-prefix']).trim() === '', 'Run guarded publication from the project root.');
  const oidLength = git(['rev-parse', '--show-object-format']).trim() === 'sha256' ? 64 : 40;
  const isOid = oid => oid?.length === oidLength && /^[0-9a-f]+$/.test(oid);
  const isReport = report?.endsWith('.md') && path.posix.dirname(report) === 'product/research';
  requireCondition(isOid(base) && isReport && isOid(reportOid) && (backlogOid === '-' || isOid(backlogOid)) && extra.length === 0,
    'Expected the full base SHA, report path, report blob ID, and backlog blob ID or -.');
  const approvals = new Map([[report, reportOid]]);
  if (backlogOid !== '-') approvals.set(backlog, backlogOid);

  if (action === '--research') {
    requireCondition(value, 'Expected a commit subject.');
    commitResearch(base, approvals, value, body);
  } else if (action === '--push-research') {
    requireCondition(isOid(value) && body === undefined, 'Expected the full verified research commit SHA.');
    pushResearch(base, value, approvals);
  } else {
    throw new Error('Expected --research or --push-research.');
  }
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(`Research publication stopped. ${error.stderr?.trim() || error.message}`);
  process.exitCode = 1;
}
