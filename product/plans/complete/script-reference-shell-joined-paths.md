# fix(agent-lint): skip a script path joined to a value the shell supplies

**Complexity: 5/10** — ~65 added lines, 7 requirements, ~12 test scenarios (p=5.40)

## Goal

Stop `missing-script-reference` from reporting a path the author never wrote. `bash "$dir"/x.sh` and `$(pwd)/x.sh` are each one shell word, but the path extractor splits them at the quote or parenthesis, so the rule sees the literal path `/x.sh` and fails the lint. The pull request description also says that option values are all skipped, which is true only of the `=` form, so the description is corrected to say what the rule does.

## Requirements

1. A script path joined to a double-quoted variable, as in `"$dir"/missing/x.sh`, is not reported. Entry text: "`bash "$dir"/x.sh` is split at the closing quote and leaves the token `/x.sh`".
2. A script path joined to a command substitution is not reported, whether the substitution is bare, inside double quotes, or holds quotes of its own, as in `"$(dirname "$0")"/missing/x.sh`. Entry text: "`$(pwd)/x.sh` leaves the same token".
3. A quoted value joined to its option with `=`, as in `--log="missing/x.sh"`, is not reported. Entry text: "An option value is skipped only when joined with `=`".
4. A runner name after a runner path joined to a shell value, as in `"$dir"/scripts/run.mjs check-dif`, is not reported. Spec text: "neither does a name after a runner whose own path holds a placeholder or a shell value".
5. A missing quoted path that is its own word is still reported, even when an earlier word on the line holds a variable, as in `bash "$dir" "missing/x.sh"`.
6. A missing quoted path inside a command substitution is still reported, as in `$(node "missing/x.mjs")`.
7. A missing path after an option and a space is still reported, as in `bash -x missing/x.sh`. The description, the spec, and the README say so.

## Design decisions

- A path after an option and a space stays checked. The text `--log logs/x.sh` has the same shape as `bash -x scripts/x.sh`, and only the command's own option list tells an option's value from a script that follows a flag. Skipping both would hide real missing scripts, so the description changes instead of the rule. An author who means an output path writes it with a placeholder or the `=` form.
- The rule asks what comes before the path in the same shell word. Only a path directly after `"`, `'`, or `)` can be joined to something the extractor split off, so every other path keeps its present result.
- A path or runner is dropped when the text before it in that word holds `$` or `=`. `:` and `~` stay out of this check, because a quoted JSON value such as `{"command":"scripts/x.mjs"}` is a literal reference that must stay checked.
- A small scanner finds the start of the word on the path's own line. It treats the tokenizer's delimiters as word breaks outside double quotes, keeps a separate word for each `$(` so a quoted path inside a substitution is judged by itself, and starts again at a backtick so that one code span can't affect the next. It has no shell parser and no new dependency, like the runner-name scanner.
- `referencedPaths` doesn't change, because `missing-task-reference` and `instruction-override` share it.

## Preserved behavior

1. A path the shell fills in without quotes is not reported. `$root/missing/x.mjs` must never produce a finding. Pinned by "does not report a path the shell fills in" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. Missing paths and runner names on one line are reported in text order. The new filter must never drop or reorder the plain ones. Pinned by "reports missing paths and runner names on one line in text order" in the same file.
3. The path extractor keeps splitting at quotes and parentheses for its other callers. Pinned by "bounds a run at each delimiter" in `agent-lint/src/markdown/referenced-paths.test.ts`.

## Assumptions

1. The extractor ends a run at quotes and parentheses: `agent-lint/src/markdown/referenced-paths.ts:9`, `RUN_DELIMITERS`.
2. The literal check sees only the token: `agent-lint/src/rules/missing-script-reference/rule.ts:36`, `function isLiteral(token: string)`.
3. The runner's path is cut at the same delimiters: `agent-lint/src/rules/missing-script-reference/runner-names.ts:16`, `function runStart`.

## Existing functionality

1. The delimiter test shared by the extractor and the runner scanner: `agent-lint/src/markdown/referenced-paths.ts:22`, `isDelimiter`. Reuse it for word breaks.
2. The filter that drops paths and runners that aren't literal: `agent-lint/src/rules/missing-script-reference/rule.ts:52`, `scriptReferences`. Extend it.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Find the text joined to a path.** Create `agent-lint/src/rules/missing-script-reference/joined-prefix.ts`. It exposes one function that takes the text and an offset and returns the part of the same shell word before that offset, or an empty string when the character before the offset isn't a quote or a closing parenthesis.
2. **Drop joined references.** Have `runnerNames` also return the offset where the runner's path starts. In `rule.ts`, drop a path or a runner name when the text joined to the path or the runner holds `$` or `=`.
3. **Update the docs.** In `product/specs/agent-lint.md` and `agent-lint/README.md`, describe the joined forms and say that a path after an option and a space is checked. After the push, correct the sentence in the pull request description that lists what is skipped.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`, with new lines at the end of `fixtures/main.md`:

- A quoted variable, an opening quote after a variable, a bare substitution, a quoted substitution, and a substitution that holds quotes report nothing (1, 2).
- `--log="missing/x.sh"` and `--log='missing/x.sh'` report nothing (3).
- A runner after a quoted variable reports nothing (4).
- A quoted path after a separate quoted variable, a quoted path inside a substitution, and a quoted JSON value are each reported at their own column (5, 6).
- `bash -x missing/x.sh` and `--log missing/x.sh` are each reported (7).

`agent-lint/src/rules/missing-script-reference/runner-names.test.ts`: the existing expectations gain the runner's offset.

## Out of scope

- A path joined to a backtick substitution. In Markdown a backtick next to a path is nearly always a code span.
- Absolute paths, quoted runner names, and names followed by a period, which have their own entries in the pull request backlog.
- Telling an option's value from a script by knowing each command's options.

## Verification

### Read-only review

Use the source and tests as evidence. Leave the review checkout untouched and run no commands there. The fixture, rule and tests below are under `agent-lint/src/rules/missing-script-reference/`.

`createJoinedPrefix` in `joined-prefix.ts` finds where the shell word before a path starts, across quoted words and substitutions, and `createShellValueCheck` beside it finds a `$` or `=` in that word. `createJoinCheck` in `rule.ts` skips a path joined to a shell value. In `fixtures/main.md` lines 37, 40 and 57, `rule.test.ts` reports a separate quoted path and a path after `-x`, but skips paths joined to a variable or substitution.

### Testing in a trusted disposable checkout

Run the following checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there. Discard that checkout after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Write a fenced block holding `bash "$dir"/x.sh`, `bash $(pwd)/x.sh`, and `bash -x scripts/gone.sh` to `ai/script-check.md` and run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Only `scripts/gone.sh` is reported. A finding for `/x.sh` means the fix is wrong. Delete the file afterwards.
