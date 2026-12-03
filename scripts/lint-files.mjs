#!/usr/bin/env node
// Lint a focused set of files instead of the whole tree (`eslint .`).
//
//   node scripts/lint-files.mjs                  # all uncommitted files (staged + unstaged + untracked)
//   node scripts/lint-files.mjs src/foo.ts ...   # only the files you name
//   node scripts/lint-files.mjs --fix            # autofix the uncommitted set
//   node scripts/lint-files.mjs --fix src/foo.ts # flags and files can be combined
//   node scripts/lint-files.mjs --base origin/master  # also the files committed since that ref
//   node scripts/lint-files.mjs --quiet src/foo.ts    # captured output for an enclosing runner
//   node scripts/lint-files.mjs --eslint-quiet        # ESLint's own warning suppression
//
// `--quiet` selects captured output for this wrapper; `--eslint-quiet` reaches ESLint as its
// native `--quiet`. Other dash arguments are forwarded to ESLint; everything else is a path.
// With no paths given, the uncommitted set is derived from git. Only files ESLint
// can lint (.ts/.tsx/.js/.jsx/.mjs/.cjs) are passed on; anything else (.md, .json, dirs)
// is left to ESLint's own handling.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { parseBaseRef } from './base-ref.mjs';
import { changedFiles } from './changed-files.mjs';

const LINTABLE = /\.(?:ts|tsx|js|jsx|mjs|cjs)$/;

const { base, rest: arguments_, error: baseError } = parseBaseRef(process.argv.slice(2));
if (baseError) {
  console.error(`lint-files: ${baseError}`);
  process.exit(1);
}
const quiet = arguments_.includes('--quiet');
const eslintQuiet = arguments_.includes('--eslint-quiet');
const flags = arguments_.filter((a) => a.startsWith('-') && a !== '--quiet' && a !== '--eslint-quiet');
if (eslintQuiet) flags.push('--quiet');
let paths = arguments_.filter((a) => !a.startsWith('-'));

if (paths.length === 0) {
  try {
    paths = changedFiles(base);
  } catch (error) {
    console.error(`lint-files: cannot diff against ${base}: ${error.message}`);
    process.exit(1);
  }
}

// Keep paths ESLint can act on: lintable extensions, plus extension-less paths (likely
// directories) which ESLint resolves itself.
const targets = paths.filter((p) => {
  const base = p.split('/').pop() ?? p;
  return base.includes('.') ? LINTABLE.test(p) : true;
});

if (targets.length === 0) {
  console.error('lint-files: no lintable files to check.');
  process.exit(0);
}

if (!quiet) console.error(`lint-files: linting ${targets.length} file(s)`);

// Invoke the project's own ESLint via its bin shim, resolved from the working directory. This
// script is reached through `$janissary/scripts/run.mjs`, so its own directory is the Janissary
// installation; linting with the installation's ESLint would apply the wrong plugins and config to
// the project, and inside a sandboxed workspace the installation's `node_modules` is not readable.
const eslintBin = path.join(process.cwd(), 'node_modules', '.bin', 'eslint');
if (!existsSync(eslintBin)) {
  console.error(`lint-files: no ESLint at ${eslintBin}; run npm install in this project first.`);
  process.exit(1);
}
const eslintArgs = [...flags, '--cache', '--concurrency=auto', ...targets];
if (quiet) {
  const child = spawn(eslintBin, eslintArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
  let startError = false;
  child.stdout.on('data', (chunk) => { process.stdout.write(chunk); });
  child.stderr.on('data', (chunk) => { process.stderr.write(chunk); });
  child.on('error', () => { startError = true; process.exitCode = 1; });
  child.on('close', (code) => { process.exitCode = !startError && typeof code === 'number' && code >= 0 ? code : 1; });
} else {
  try {
    execFileSync(eslintBin, eslintArgs, { stdio: 'inherit' });
  } catch (error) {
    process.exit(typeof error.status === 'number' ? error.status : 1);
  }
}
