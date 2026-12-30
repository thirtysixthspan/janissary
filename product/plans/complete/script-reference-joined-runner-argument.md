# fix(agent-lint): skip the first argument of a runner joined to a shell value

**Complexity: 5/10** — ~40 added lines, 2 files, 9 requirements, ~15 test scenarios (p=5.52)

## Goal

Stop `missing-script-reference` from reporting a script that exists when only the runner's directory is quoted or comes from a substitution. In `"$janissary"/scripts/run.mjs e2e/session.mjs`, the rule takes the text before the closing quote for an earlier word of the command. It then treats the runner as a file given to that command and checks `e2e/session.mjs` as an ordinary path. An author has to rewrite a correct command to pass the lint.

## Requirements

1. A path-shaped name after a runner joined to a quoted variable is not reported, as in `"$janissary"/scripts/run.mjs e2e/session.mjs`. Entry text: "In code, `"$janissary"/scripts/run.mjs e2e/session.mjs` breaks this".
2. The same holds when the quoted part ends in the slash, as in `"$dir/"scripts/run.mjs e2e/session.mjs`. Entry text: "take the same route".
3. The same holds when the directory comes from a substitution, bare or in quotes, as in `$(pwd)/scripts/run.mjs e2e/session.mjs`. Entry text: "take the same route".
4. The same holds when one pair of double quotes holds the substitution and the runner, as in `"$(pwd)/scripts/run.mjs" e2e/session.mjs`. Entry text: "a runner whose directory is joined from a quoted variable or a substitution".
5. The same holds inside a quoted command, as in `bash -c '"$dir"/scripts/run.mjs e2e/session.mjs'`. Spec text: "A command starts at the start of a line or code span, [...] or an opening quote".
6. No name is read after a runner joined to a quoted literal, as in `"my dir/"scripts/run.mjs check-dif`, because the text after the quote isn't the runner's whole directory.
7. A runner joined to a shell value is still an operand after another command, so the path after it is reported, as in `git add "$dir"/scripts/run.mjs missing/x.sh`. The same holds for a path after a quoted command that ends in the runner, as in `bash -c "node $(pwd)/scripts/run.mjs" missing/x.sh`.
8. A later missing path in the same command is still reported, as in `"$dir"/scripts/run.mjs e2e/session.mjs missing/x.sh`.
9. The work to judge many joined runners on one line grows at most linearly with the length of the line. Spec text: "The work to tell whether each runner on a line is being run grows in the same way".

## Design decisions

- The command check judges the whole shell word that holds the runner. The shared scanner already records where each word starts, so the check reads the words before that offset, and the quoted prefix is no longer counted as a word of its own.
- The check returns the word's start instead of a yes or no. A start before the runner's own path or its opening quote means the runner is joined to something, so its first argument is skipped and no name is read.
- A closing `"` after a runner that follows a `)` ends the runner's word only when the text from the opening quote to the runner is one word. This keeps `bash -c "node $(pwd)/scripts/run.mjs" <path>` out, as requirement 7 asks.
- The scanner in `shell-parts.ts` doesn't change, so the quote, escape and substitution rules stay in one place.

## Preserved behavior

1. A runner given to another command is an operand. A file after it must never lose its check. Pinned by "reports a missing script path after a runner that is an operand" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. A name after a runner in quotes of its own is read. It must never be mistaken for a joined runner. Pinned by "reports a missing name after a quoted runner" in the same file.
3. A quoted command that ends in the runner doesn't lend its runner to the next word. Pinned by "yields nothing when the closing quote does not pair with one directly before the runner" in `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`.
4. Thousands of runners on one line are read without rescanning the line. Pinned by "reads every name from 8,000 %s on one line" in the same file.

## Assumptions

1. The scanner keeps the start of the outer word while a quote or substitution in it is open: `agent-lint/src/rules/missing-script-reference/shell-parts.ts:27`, `wordStart: opener === '(' ? start : outer.wordStart`.
2. The runner's path is cut at the quote or parenthesis: `agent-lint/src/rules/missing-script-reference/runner-names.ts:29`, `isScriptDelimiter(text[at])`.
3. A path is left out of the ordinary check only at a recorded argument offset: `agent-lint/src/rules/missing-script-reference/rule.ts:86`, `!argumentOffsets.has(offset)`.

## Existing functionality

1. The command check with one kept reader per start offset: `agent-lint/src/rules/missing-script-reference/command-position.ts:100`, `createCommandStartCheck`. Change what it judges and returns.
2. The runner scan that records names and first arguments: `agent-lint/src/rules/missing-script-reference/runner-names.ts:49`, `scanRunners`. Use the returned word start there.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Judge the whole word.** In `command-position.ts`, have the check find the innermost shell part at the runner, read the words before the start of the runner's word, and return that start when the word is the command being run. Let the caller say that the word ends at a closing `"`, and then judge the word that holds the quoted part. In `runner-names.ts`, accept the closing `"` after a runner that follows a `)`, record the first argument of every runner that is run, and read a name only when nothing is joined to the runner. The tests land in the same step.
2. **Update the docs.** In `product/specs/agent-lint.md` and `agent-lint/README.md`, describe the quoted substitution form and say that a runner joined to a quoted part or a substitution has no name read and its first argument skipped.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`:

- Quoted variable, quoted variable with the slash, bare substitution, quoted substitution, substitution and runner in one pair of quotes, a substitution holding quotes, a runner in quotes of its own after a quoted variable, a leading `node`, and a quoted command each report nothing for a path-shaped name that no script has (1 to 5).
- `"my dir/"scripts/run.mjs check-dif` reports nothing (6).
- `git add "$dir"/scripts/run.mjs missing/x.sh`, `cp $(pwd)/scripts/run.mjs missing/x.sh` and `bash -c "node $(pwd)/scripts/run.mjs" missing/x.sh` each report the path at its own column (7).
- A second argument after a joined runner is reported at its own column (8).

`agent-lint/src/rules/missing-script-reference/runner-names.test.ts`:

- 8,000 joined runners on one line, as separate commands, give exactly their 8,000 first-argument offsets and no names (9).

## Out of scope

- A quoted path that holds a space, a runner command continued after the runner, and the other entries in the pull request backlog.
- A runner joined to a backtick substitution. In Markdown a backtick next to a path is nearly always a code span.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Write a fenced block holding `"$janissary"/scripts/run.mjs e2e/session.mjs`, `"$(pwd)/scripts/run.mjs" e2e/session.mjs` and `git add "$dir"/scripts/run.mjs scripts/gone.sh` to `ai/script-check.md` and run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Only `scripts/gone.sh` is reported. A finding for `e2e/session.mjs` means the fix is wrong. Delete the file afterwards.
