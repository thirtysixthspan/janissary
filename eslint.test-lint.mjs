// Lint rules for test files: the Vitest plugin's recommended preset, a few of its opt-in rules, and
// the repository's own determinism rules (no real sleeps, no unseeded randomness, no real network).
//
// Every rule is an `error`, because only errors can be held in `eslint-suppressions.json`, the
// baseline of the violations that predate this layer. `src/eslint-test-lint.test.ts` covers the
// rules and options set here and the removal of fixes, but only some of the preset's rules.
import vitest from '@vitest/eslint-plugin';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const REEXPORT_MESSAGE = 'Import the symbol from its defining module instead of re-exporting it (ai/guidelines/imports-and-barrel-files.md).';
const SLEEP_MESSAGE = 'Avoid real sleeps in tests: use fake timers (vi.useFakeTimers with vi.advanceTimersByTimeAsync), vi.waitFor, or await the event itself.';
const RANDOM_MESSAGE = 'Use fixed or seeded values in tests; Math.random makes a failure unrepeatable.';
const NETWORK_MESSAGE = 'Tests must not reach a non-loopback host; serve the response from a local server on 127.0.0.1 or stub fetch.';
const SNAPSHOT_MESSAGE = 'Snapshot assertions are not used in this repository; assert the specific values instead.';

export const reexportSelectors = [
  { selector: 'ExportNamedDeclaration[source]', message: REEXPORT_MESSAGE },
  { selector: 'ExportAllDeclaration', message: REEXPORT_MESSAGE },
];

// An absolute URL whose literal text names a host that is not loopback. A host that is itself
// interpolated leaves nothing after the scheme to judge, so it does not match.
const REMOTE_URL = String.raw`/^https?:\/\/(?!(?:127\.0\.0\.1|localhost|\[::1\])(?:[:\/?#]|$))[^\/]/`;
const REQUEST_CALL = 'CallExpression:matches([callee.name="fetch"], [callee.object.name=/^https?$/][callee.property.name=/^(?:request|get)$/])';

const determinismSelectors = [
  {
    selector: 'NewExpression[callee.name="Promise"]:has(CallExpression[callee.name="setTimeout"][arguments.length>1]:not([arguments.1.value=0]))',
    message: SLEEP_MESSAGE,
  },
  {
    selector: 'ImportDeclaration:matches([source.value="timers/promises"], [source.value="node:timers/promises"])',
    message: SLEEP_MESSAGE,
  },
  { selector: `${REQUEST_CALL}[arguments.0.value=${REMOTE_URL}]`, message: NETWORK_MESSAGE },
  { selector: `${REQUEST_CALL}[arguments.0.quasis.0.value.raw=${REMOTE_URL}]`, message: NETWORK_MESSAGE },
];

const SNAPSHOT_MATCHERS = [
  'toMatchSnapshot',
  'toMatchInlineSnapshot',
  'toMatchFileSnapshot',
  'toThrowErrorMatchingSnapshot',
  'toThrowErrorMatchingInlineSnapshot',
];

// The rule compares the whole chain after `expect`, so each form that can precede a snapshot matcher
// needs entries of its own. Vitest throws on the forms left out: `.not` before a snapshot matcher,
// and `expect.poll` with `resolves` or `rejects`.
const restrictedMatchers = Object.fromEntries(
  ['', 'resolves.', 'rejects.', 'soft.', 'soft.resolves.', 'soft.rejects.', 'poll.'].flatMap((prefix) =>
    SNAPSHOT_MATCHERS.map((matcher) => [`${prefix}${matcher}`, SNAPSHOT_MESSAGE])),
);

const AT_LEAST_THREE_WORDS = String.raw`^\s*\S+(?:\s+\S+){2,}`;
const LEADING_SHOULD = String.raw`^\s*[Ss]hould\b`;

// ESLint applies fixes before the baseline, so `--fix` would also rewrite the recorded violations,
// and several of the plugin's fixes change what a test checks: `toHaveBeenCalled()` becomes a claim
// that there were no arguments. The rules therefore report without offering a fix.
const withoutFix = (rule, isReported = () => true) => ({
  ...rule,
  create: (context) => rule.create(Object.create(context, {
    report: { value: ({ fix: _fix, ...problem }) => { if (isReported(problem)) context.report(problem); } },
  })),
});

// `prefer-called-with` has no option to allow a bare `toHaveBeenCalledOnce()`, which this
// repository accepts. The rule names this matcher as the replacement for that form only.
const isNotCalledOnce = (problem) => problem.data.matcherName !== 'toHaveBeenCalledExactlyOnceWith';

// ESLint's cache key names a plugin only by its `meta`, so the version carries a hash of this file.
// Without it, `--cache` would replay reports made before an edit to the functions above.
const sourceHash = createHash('sha256').update(readFileSync(import.meta.filename)).digest('hex').slice(0, 12);

const vitestWithoutFixes = {
  ...vitest,
  meta: { ...vitest.meta, version: `${vitest.meta.version}+${sourceHash}` },
  rules: {
    ...Object.fromEntries(Object.entries(vitest.rules).map(([name, rule]) => [name, withoutFix(rule)])),
    'prefer-called-with': withoutFix(vitest.rules['prefer-called-with'], isNotCalledOnce),
  },
};

const ASSERTIONS = ['expect', 'expect*', 'assert', 'assert.*'];

// Local helpers that assert on a test's behalf, listed by the file that defines them. They are not
// allowed everywhere, because the same name can mean something else in another file: `refused` in
// `src/editor-suggest/handler.test.ts` only builds a value.
const assertionHelpers = {
  'src/file-grep/filter-worker.test.ts': ['runHostile'],
  'src/harness/transcript/opencode.test.ts': ['verifyLateDatabaseAndChild'],
  'src/memory/validate.test.ts': ['refused'],
};

export const testLint = [
  {
    files: ['**/*.test.{ts,tsx,mjs}'],
    plugins: { vitest: vitestWithoutFixes },
    rules: {
      ...vitest.configs.recommended.rules,
      'vitest/no-disabled-tests': 'error',
      'vitest/expect-expect': ['error', { assertFunctionNames: ASSERTIONS }],
      'vitest/prefer-called-with': 'error',
      'vitest/no-restricted-matchers': ['error', restrictedMatchers],
      'vitest/valid-title': ['error', {
        mustMatch: { it: AT_LEAST_THREE_WORDS, test: AT_LEAST_THREE_WORDS },
        mustNotMatch: { it: LEADING_SHOULD, test: LEADING_SHOULD },
      }],
      'vitest/no-conditional-in-test': 'error',
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: RANDOM_MESSAGE }],
      'no-restricted-syntax': ['error', ...determinismSelectors],
    },
  },
  // A later block replaces an earlier block's options for the same rule, so the server tests list
  // the re-export ban again beside the determinism selectors.
  {
    files: ['src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error', ...reexportSelectors, ...determinismSelectors],
    },
  },
  ...Object.entries(assertionHelpers).map(([file, helpers]) => ({
    files: [file],
    rules: { 'vitest/expect-expect': ['error', { assertFunctionNames: [...ASSERTIONS, ...helpers] }] },
  })),
];
