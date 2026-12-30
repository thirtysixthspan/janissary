# fix(agent-lint): settle the minor findings in missing-script-reference

**Complexity: 6/10** — ~60 added lines across 9 files, 12 requirements, ~18 test scenarios (p=6.41)

## Goal

Settle the twelve minor findings recorded against the `missing-script-reference` change. Four are gaps in what the rule checks, four are copies of one fact kept in two places, one is a gap in the scanner tests, and three are claims in the pull request description. Together they let a misspelled script pass, report a real file as missing, or let the rule drift from the runner without a signal.

## Requirements

1. A name after a quoted runner path is checked, as in `"$janissary/scripts/run.mjs" check-dif`. Entry text: "in `"$janissary/scripts/run.mjs" check-dif` it meets the closing quote, returns null, and the misspelled name is never checked".
2. The first argument after a quoted runner path is never checked as a script path, as in `"$janissary/scripts/run.mjs" e2e/session.mjs`. Spec text: "The word in the name's position is never checked as a script path".
3. A closing quote that doesn't pair with a quote directly before the runner path doesn't make a runner command, as in `bash -c "node scripts/run.mjs" name`.
4. A path whose extension is followed by a period and a letter or digit is not reported, as in `config/setup.sh.template`. Entry text: "an existing `config/setup.sh.template` is reported as `Script not found: config/setup.sh`".
5. A path followed by a sentence-ending period is still checked, including one whose sentence closes with emphasis, as in `_Run x/y.sh._`.
6. The `.md` results of `referencedPaths` don't change for any text. Quoted from the caller: "the .md results of `referencedPaths` must stay identical for its two .md callers".
7. An `extensions` entry that names no usable extension is a config error, including `"."` and `".mjs "`. Entry text: "with `["."]`, prose such as `and/or.` becomes a path token" and "with `[".mjs "]` no path can ever match".
8. An extension of several parts, such as `.d.ts`, is accepted.
9. The spec and the README say that the rule doesn't follow a directory change, so after `cd packages/tool` a path is still looked up from the config directory and the file's directory. Entry text: "neither the README's "It does not report" list nor the spec's "Missing script references" section names this limit".
10. A test fails when the runner's lookup order and the rule's differ. Entry text: "no test compares the two orders".
11. The scanner tests cover the edges of the name grammar. Entry text: "No case reads `my_script` or `2fa` whole, none checks that `./name`, `_name`, or `/name` yields nothing".
12. The pull request description names the test that proves each example and step, shows the contents of `ai/example.md`, says which files the change touches, and names every form `missing-package-script` covers.

## Design decisions

- The scanner accepts a closing quote right after the runner only when the same quote sits right before the path. That is the one form where the quotes hold the runner and nothing else.
- The second suffix is handled in the rule, by dropping a path followed by a period and a letter or digit. An underscore doesn't count, because it can close Markdown emphasis. `referencedPaths` keeps its results for every caller, so requirement 6 holds for any text and not only for the files in the tree.
- A path such as `a/x.sh.mjs` is skipped too. No script here has two script extensions, and skipping one is cheaper than a second way to end a token.
- The directory change is a stated limit, not a fix. Following `cd` means tracking subshells, `&&` chains, and separate lines. An author can write the path from the repository root.
- An extension is a period followed by letters, digits, `_`, or `-`, once or more. The config error names examples, because "strings starting with "."" is true of the values it now refuses.
- The runner's lookup order moves into a function in `scripts/script-listing.mjs`, which the runner already loads, and the rule's order into a function in its scanner. The lint package compiles only its own `src/`, so it can't import the runner's. The test goes under `scripts/`, because CI runs the root tests and not the lint package's own.
- The scanner returns the runner's directory in place of the runner's path. The rule then has no need to know the runner's file name, and the checks for an absolute or shell-filled runner read the same from the directory.
- The two meanings of `isSpaceOrTab` become two names in one module. The version that also accepts a carriage return is renamed, and its behavior doesn't change.

## Preserved behavior

1. An unquoted runner's name is checked. A missing one must never become silent. Pinned by "reports a missing runner name in inline code and in a fence at the name" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. A name after a runner whose directory the shell fills in is silent. It must never be looked up in a guessed directory. Pinned by "does not report a name after a runner whose directory the shell fills in" in the same file.
3. A `.md` path ends at the first `.md` not followed by a path character. Its token must never change. Pinned by "ends the token before a line suffix, a fragment, and sentence punctuation" in `agent-lint/src/markdown/referenced-paths.test.ts`.
4. An npm script name is read after spaces and tabs only. The shared helper must never cross a line break. Pinned by the cases in `agent-lint/src/rules/missing-package-script/invocations.test.ts`.
5. The runner lists its scripts when it's given no name. Moving the import must never break that. Pinned by "lists only runnable scripts, each once" in `scripts/script-listing.test.mjs`.

## Assumptions

1. The scanner finds a runner and its first argument in one place: `agent-lint/src/rules/missing-script-reference/runner-names.ts:35`, `function runnerCommands`.
2. A quote bounds a run, so the character before a quoted runner path is its opening quote: `agent-lint/src/markdown/referenced-paths.ts:9`, `RUN_DELIMITERS`.
3. A runner joined to a shell value is refused by offset, not by its text: `agent-lint/src/rules/missing-script-reference/rule.ts:41`, `function isCheckedAt`.
4. The runner already loads a sibling module: `scripts/run.mjs:17`, `await import('./script-listing.mjs')`.
5. CI's `agent-lint` job runs only the linter: `.github/workflows/ci.yml:72`, `npm run lint:agents`.

## Existing functionality

1. The runner scanner: `agent-lint/src/rules/missing-script-reference/runner-names.ts:35`, `runnerCommands`. Extend it.
2. The space and tab skipper: `agent-lint/src/rules/missing-package-script/invocations.ts:60`, `skipSpacesAndTabs`. Move it to a shared module.
3. The regular-file check: `agent-lint/src/files.ts:5`, `isRegularFile`. Move it to `agent-lint/src/fs/`.
4. The listing module and its test: `scripts/script-listing.mjs:3`, `runnableScriptNames`. Add the lookup order beside it.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Share the helpers.** Add `agent-lint/src/fs/regular-file.ts` with `isRegularFile`, and import it in `files.ts` and `fs/missing-references.ts`. Add `agent-lint/src/markdown/spaces.ts` with `isSpaceOrTab`, `skipSpacesAndTabs`, and `isSpaceTabOrReturn`. Import the first two in `invocations.ts` and `runner-names.ts`, and the third in `referenced-paths.ts` and `link-destinations.ts`. Delete the private copies.
2. **Tie the lookup order.** Export `runnerCandidates` from `scripts/script-listing.mjs` and use it in `scripts/run.mjs`. Export a function of the same name from `runner-names.ts` and use it in the rule.
3. **Return the runner's directory.** In `runner-names.ts`, replace the runner's path with its directory, and drop `RUNNER_FILE` from `rule.ts`.
4. **Read a quoted runner.** Have `runnerCommands` step over a closing quote that pairs with one directly before the path.
5. **Skip a second suffix and refuse unusable extensions.** Both are in `rule.ts`.
6. **Update the docs.** In `product/specs/agent-lint.md` and `agent-lint/README.md`, cover requirements 1, 3, 4, 7 and 9.
7. **Correct the description** after the push, for requirement 12.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`, with new lines at the end of `fixtures/main.md`:

- `check-dif` after a double-quoted and a single-quoted runner is reported, and after a quoted runner whose directory the shell fills in is not (1).
- `e2e/session.mjs` after a quoted runner reports nothing, in code and in plain text (2).
- `config/setup.sh.template` and `lib/index.mjs.map` report nothing, and a missing path that ends a sentence, with and without closing emphasis, is reported (4, 5).
- A path after `cd` is reported as looked up from the config directory (9).
- `"."`, `".mjs "`, and `".sh."` in `extensions` are config errors, and `.d.ts` is accepted (7, 8).

`agent-lint/src/rules/missing-script-reference/runner-names.test.ts`:

- A quoted runner yields its name, and an unpaired closing quote yields nothing (1, 3).
- `my_script` and `2fa` are read whole, and `./name`, `_name`, and `/name` yield nothing (11).

`scripts/script-listing.test.mjs`:

- The runner's order and the rule's order both equal `.mjs`, `.sh`, then the exact name (10).

The extractor and `missing-task-reference` tests stay unedited, which covers requirement 6 together with a comparison of tokens and offsets over the linted files.

## Out of scope

- Following a directory change.
- A quoted name, as in `scripts/run.mjs "name"`, which stays unread.
- Adding the lint package's own tests to CI.

## Verification

### Read-only review

Use the source and tests as evidence. Leave the review checkout untouched and run no commands there. The fixture, rule and tests below are under `agent-lint/src/rules/missing-script-reference/`.

The `referencedPaths` tests in `agent-lint/src/markdown/referenced-paths.test.ts` cover token offsets and fence masking. In `fixtures/main.md` lines 62, 64 and 65, `rule.test.ts` expects the missing name `check-dif`, accepts `e2e/session.mjs` beside the runner and skips `config/setup.sh.template`. `rule.ts` applies the second-suffix check to paths and resolves runner names separately. The corpus comparison requires a run.

### Testing in a trusted disposable checkout

Run the following checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there. Discard that checkout after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Compare `referencedPaths` tokens and offsets before and after over `ai/**/*.md` and `AGENTS.md`, raw and fence-masked. Any difference means the fix is wrong.
- Write `"$janissary/scripts/run.mjs" check-dif`, `"$janissary/scripts/run.mjs" e2e/session.mjs`, and `config/setup.sh.template` in code spans to `ai/script-check.md` and run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Only `check-dif` is reported. Delete the file afterwards.
