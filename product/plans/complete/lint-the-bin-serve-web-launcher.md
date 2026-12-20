# Lint the extension-free bin/serve-web launcher

**Complexity: 2/10** — 7 requirements, 4 test scenarios, one glob added to 1 config file (p=4.09)

## Goal

ESLint picks files by glob, and the config matches `src/**/*.ts`, `**/*.mjs`, and `**/*.cjs`. The launcher `bin/serve-web` has no extension, so `npx eslint bin/serve-web` answers "File ignored because no matching configuration was supplied". That makes it the only JavaScript the package ships that lint never checks, unlike its sibling `bin/janus.mjs`. Every web server tab runs it, so a later edit to its signal forwarding or fallback choice could add an undefined name that lint would have caught. This change lints it with the same options as `bin/janus.mjs`.

## Requirements

1. `npx eslint bin/serve-web` lints the file instead of reporting it ignored ("add `'bin/serve-web'` to the `files` of the block that lints `**/*.mjs` and `**/*.cjs`").
2. A whole-tree lint (`eslint .`, which `npm run lint` and CI run) includes `bin/serve-web`.
3. The launcher gets Node globals, so `process` is not reported as undefined ("Node globals matching what `bin/janus.mjs` gets").
4. An undefined name in the launcher is reported by `no-undef`.
5. A deliberately unused variable added to the launcher is reported ("A deliberately unused variable, added temporarily, should be flagged").
6. The unchanged launcher lints clean, so its behavior does not change ("Fix any real findings in `bin/serve-web` without changing behavior").
7. A new test fails if the launcher drops out of lint's coverage again.

## Design decisions

- Add `'bin/serve-web'` to the `files` list of the existing `**/*.mjs`/`**/*.cjs` block rather than a new block, so the launcher gets exactly the Node globals `bin/janus.mjs` gets, as the entry proposes.
- Add no `languageOptions.sourceType`. Flat config already parses the file as `module`: `npx eslint --print-config` shows `sourceType: module` and the same 146 globals for both `bin/serve-web` and `bin/janus.mjs` once the glob matches (Assumption 3).
- Name the path exactly rather than a `bin/*` glob, so a future non-JavaScript file in `bin/` is not parsed as JavaScript.
- Put the regression test in a new `src/eslint-bin-launcher.test.ts`, using the `ESLint.lintText` technique of `src/eslint-serve-web-boundary.test.ts`. That file's header limits it to the `src/serve-web/` import boundary. Lint synthetic source at the real launcher path, so the test checks the config's coverage of that path and does not depend on the launcher's contents.

## Preserved behavior

1. The launcher keeps passing its arguments, usage line, and exit status through to the server. A lint fix that changed its code could break this. Pinned by `src/serve-web/bin.test.ts` `passes the usage line and status 2 through`.
2. The serve-web import boundary keeps rejecting imports outside `src/serve-web/`. A config edit that reordered blocks could change which options win. Pinned by `src/eslint-serve-web-boundary.test.ts` `rejects %s`.

## Assumptions

1. `eslint.config.mjs:210` reads `files: ['**/*.mjs', '**/*.cjs'],` and its block sets `globals: { ...globals.node }`.
2. `bin/serve-web:1` is `#!/usr/bin/env node` followed by ES module `import` statements, the same shape as `bin/janus.mjs`.
3. With the glob added, `npx eslint --print-config` resolves `sourceType: 'module'`, the `typescript-eslint/parser`, and 146 globals for both `bin/serve-web` and `bin/janus.mjs`.
4. `scripts/lint-files.mjs:47` keeps extension-less paths ("plus extension-less paths (likely directories) which ESLint resolves itself"), so the diff-scoped lint passes `bin/serve-web` to ESLint when it changes.

## Existing functionality

1. `src/eslint-serve-web-boundary.test.ts:10` builds an `ESLint` instance over `eslint.config.mjs` and lints synthetic source at a real path with `lintText`. The new test reuses this technique.

## Implementation steps

1. In `eslint.config.mjs`, add `'bin/serve-web'` to the `files` of the `**/*.mjs`/`**/*.cjs` block. Confirm `npx eslint bin/serve-web` reports nothing and exits 0, and `npx eslint bin --format json` lists `bin/serve-web`. Append `const probeUnused = 1;` and `undefinedProbe();` to the launcher temporarily and confirm `@typescript-eslint/no-unused-vars` and `no-undef` errors, then restore it. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add `src/eslint-bin-launcher.test.ts` with the cases under Tests. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add one sentence to `product/specs/testing.md` saying that the root lint covers the extension-free `serve-web` launcher in `bin/` with the same options as the package's other `bin/` scripts. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

New file `src/eslint-bin-launcher.test.ts`:

- `bin/serve-web` is not ignored by the config (Requirements 1, 2).
- An undefined name linted at `bin/serve-web` is reported by `no-undef` (Requirement 4).
- An unused variable linted at `bin/serve-web` is reported by `@typescript-eslint/no-unused-vars` (Requirement 5).
- `process.exit(0)` linted at `bin/serve-web` produces no messages, so Node globals apply (Requirement 3).

Requirement 6 is checked by the diff-scoped lint over the unchanged launcher and by `src/serve-web/bin.test.ts`. Requirement 7 is met by the file as a whole.

## Out of scope

- Checking the launcher's shebang and executable bit, a separate backlog entry.
- Printing a reason when the launcher cannot start its server, a separate backlog entry.
- Linting other extension-free files; `bin/serve-web` is the only one the package ships.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then run `npx eslint bin/serve-web`. It must exit 0 with no "File ignored" warning. Append `undefinedProbe();` to the launcher and rerun. It must report `no-undef` and exit 1. A clean run means the glob does not match. Restore the file and confirm `git diff bin/serve-web` is empty.
