// Pick the diff-scoped checks for a set of changed files. Pure: it only builds the command list
// check-diff runs. With a base ref, lint and the test checks are scoped to the branch's changes
// since that ref as well as uncommitted work.

import { hasHelpMarkdownChanges } from './help-doc-changes.mjs';
import { scriptPath } from './script-path.mjs';

// Named from this file's own directory, not the working directory — see `script-path.mjs`.
const LINT_FILES = scriptPath('lint-files.mjs');

const LINTABLE = /\.(?:ts|tsx|js|jsx|mjs|cjs)$/;

function makeCheck(name, executable, args, display) {
  return { name, executable, args, display: display ?? [executable, ...args].join(' ') };
}

function lintCheck(base, quiet) {
  const args = base === undefined ? [] : ['--base', base];
  if (quiet) args.push('--quiet');
  const display = base === undefined
    ? '$janissary/scripts/run.mjs lint-files'
    : `$janissary/scripts/run.mjs lint-files --base ${base}`;
  return makeCheck('lint', 'node', [LINT_FILES, ...args], display);
}

// The `test:diff:*` scripts end in a bare `--changed`, so a base ref goes to the plain project
// scripts instead; appending it to `test:diff:*` would hand vitest the flag twice. In quiet mode
// the minimal reporter is appended after those arguments, while `display` stays the user command.
function testCheck(name, diffScript, projectScript, base, quiet) {
  const args = base === undefined
    ? ['run', diffScript]
    : ['run', projectScript, '--', '--changed', base];
  const display = base === undefined
    ? `npm run ${diffScript}`
    : `npm run ${projectScript} -- --changed ${base}`;
  if (quiet) {
    if (base === undefined) args.push('--');
    args.push('--reporter=minimal');
  }
  return makeCheck(name, 'npm', args, display);
}

export function selectChecks(files, base, quiet = false) {
  const hasLintable = files.some((f) => {
    const name = f.split('/').pop() ?? f;
    return !name.includes('.') || LINTABLE.test(f);
  });
  const touchesSrc = files.some((f) => f.startsWith('src/'));
  const touchesWeb = files.some((f) => f.startsWith('web/'));
  // The server project also carries the tests for scripts/, for the scripts in task modules and for
  // the documentation site's code (see vitest.config.ts), which have no TypeScript project of their
  // own to typecheck.
  const touchesScripts = files.some((f) => f.startsWith('scripts/')
    || f.startsWith('documentation/.vitepress/')
    || (f.startsWith('ai/') && f.endsWith('.mjs')));

  // `display` is the command a user would type to rerun a check by hand.
  const checks = [];
  if (hasLintable) checks.push(lintCheck(base, quiet));
  if (touchesSrc || touchesWeb) checks.push(makeCheck('tsc', 'npm', ['run', 'typecheck:diff']));
  if (touchesSrc || touchesScripts) checks.push(testCheck('test:server', 'test:diff:server', 'test:server', base, quiet));
  if (touchesWeb) checks.push(testCheck('test:web', 'test:diff:web', 'test:client', base, quiet));
  if (hasHelpMarkdownChanges(files)) {
    const args = ['run', 'test:server', '--', 'src/commands.test.ts'];
    if (quiet) args.push('--reporter=minimal');
    checks.push(makeCheck('test:help', 'npm', args, 'npm run test:server -- src/commands.test.ts'));
  }
  return checks;
}
