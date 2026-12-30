# fix(agent-lint): read a script path that holds a space as one path

**Complexity: 6/10** — ~150 added lines, 3 files, 9 requirements, ~18 test scenarios (p=6.02)

## Goal

Stop `missing-script-reference` from cutting a quoted or escaped script path at a space. For `node "docs/my tools/build.mjs"` the rule looks up `tools/build.mjs`. It reports a script that exists under a name the author never wrote, and it passes a missing script when the tail matches an unrelated file. For `bash "$dir/my files/x.sh"` it reports a path that only the shell can fill in.

## Requirements

1. A quoted path that holds a space and names an existing script reports nothing, as in `node "docs/my tools/build.mjs"`. Entry text: "reports a script that exists".
2. When that script is missing, the finding names the whole path and points at its first character. Entry text: "the message names a path the author never wrote".
3. A missing script passed to an interpreter is reported even when the text after the space matches an unrelated file. Entry text: "when the tail matches an unrelated file, a missing script passes".
4. A path whose quotes hold a shell value before the space reports nothing, as in `bash "$dir/my files/x.sh"`, and so does one that starts with a substitution. Spec text: a path is skipped "when it holds `$`" or is joined to a part that does.
5. A path with an escaped space is read whole, as in `bash my\ dir/x.sh`. Entry text: "An escaped space, as in `bash my\ dir/x.sh`, is cut the same way."
6. A quoted option value that holds a space reports nothing, as in `--log="my logs/x.sh"`. Spec text: the same holds for a quoted part "when the text before it in that word holds `$` or `=`".
7. A quoted command is still read word by word, as in `bash -c "node missing/x.mjs"`, which reports `missing/x.mjs`.
8. A quoted path with a space is left alone where a path without one is: directly after a runner, in a module import, and when it is absolute.
9. The work grows at most linearly with the length of the line for many quoted paths that hold spaces. Caller's instruction: "Keep the scans linear".

## Design decisions

- `referencedPaths` keeps splitting at spaces, because the Markdown rules share it. The script rule widens a token to its shell word afterward, and only when a space comes directly before the token.
- The shared scanner decides which quoted part holds the token and where the shell word starts, so the quote and escape rules stay in one place.
- An unquoted space that didn't end a word was escaped, so the word is one path.
- A quoted part is a candidate only when it ends directly after the token, holds no command operator, and holds no earlier script path. Otherwise it is a command or a sentence, and its words are checked as before.
- The words before the quote settle what they can. After an interpreter such as `node` or `bash`, with only flags between, the quoted part is one path. After `-c` or `eval` it is a command.
- Elsewhere the text can be read both ways, as in `cp "my dir/x.sh" .` and `ssh host "node dir/x.sh"`. The rule then reports only when neither reading names a script. It names the whole path when the text before the first space holds a `/`, and the last word otherwise.
- `isCheckedCodePath` looks for an import before it looks for a Node evaluation. The answers are the same, and a quoted path that is no import no longer costs a scan of its line.

## Preserved behavior

1. A path after a quoted directory that holds a space stays joined to the shell value before it. It must never be reported. Pinned by "does not report a path joined to a quoted directory that holds a space" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. A quoted path of its own is checked at its first character. It must never be skipped. Pinned by "reports a quoted path that is not joined to a shell value on its line" in the same file.
3. An import evaluated by Node is checked, and any other import in code isn't. Reordering the check must never swap them. Pinned by "reports the path of an import passed to node on the command line" and "does not report the path of a module import in a fence" in the same file.
4. A runner after another command is an operand. Reusing the command reader must never change that. Pinned by "yields nothing when the runner is an operand after %s" in `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`.

## Assumptions

1. The scanner restarts a word only at an unescaped delimiter: `agent-lint/src/rules/missing-script-reference/shell-parts.ts:85`, `if (!isScriptDelimiter(char))`.
2. Text in an open `"` can be read again from the quote as text of its own: `agent-lint/src/rules/missing-script-reference/command-position.ts:109`, `partInQuote`.
3. A reference passes when any one of its candidates exists: `agent-lint/src/fs/missing-references.ts:141`, `for (const token of reference.candidates)`.

## Existing functionality

1. The kept readers and command words: `agent-lint/src/rules/missing-script-reference/command-position.ts:90`, `kept`, and `:60`, `createCommandReader`. Share both.
2. The import and option checks: `agent-lint/src/rules/missing-script-reference/module-import.ts:45`, `isCheckedCodePath`. Call it at the start of the widened path.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Share the command words.** In `command-position.ts`, let the command reader return the words it has read, including whether the next word is a script or a command string, and export the reader and `kept`.
2. **Check imports first.** In `module-import.ts`, have `isCheckedCodePath` return early for a path that isn't an import.
3. **Widen the token.** Add `spaced-path.ts` beside them, with a reader that takes a token and returns the whole path, its start and how sure the reading is, or nothing when the words stand alone. In `rule.ts`, use it to build each path reference. The tests land in the same step.
4. **Update the docs.** Describe the behavior and its limits in `product/specs/agent-lint.md` and `agent-lint/README.md`.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`, with scripts under `docs/my tools/` and `my docs/` in the fixtures:

- An existing script reports nothing in double quotes, in single quotes, with an escaped space, inside a quoted command, as an operand of another command, and in prose (1, 5).
- A missing script is reported whole at its own column for the same forms, and after an interpreter when the tail exists (2, 3, 5).
- A variable, a substitution that holds a space, a joined variable, an option value, an absolute path, a runner argument and an import each report nothing (4, 6, 8).
- A command after `-c`, a command in a plain quoted string, a command after an operator and a quoted text that goes on after the path each report the word itself (7).
- 30,000 quoted paths with spaces on one line report only the missing one at the end (9).

## Out of scope

- A path whose last piece after the space has no `/`, as in `"docs/my build.mjs"`. It is skipped like any bare file name.
- The runner itself in a quoted path with a space, whose first argument is still checked as a path.
- A runner name with an escaped space, which the name reader still cuts at the backslash.
- A path cut at `&`, a bracket or a parenthesis inside quotes, and the other entries in the pull request backlog.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Write a fenced block holding `bash "$dir/my files/x.sh"`, `bash my\ dir/gone.sh` and `bash -c "node missing/x.mjs"` to `ai/script-check.md` and run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Only `my dir/gone.sh` and `missing/x.mjs` are reported. A finding for `files/x.sh` or `dir/gone.sh` means the fix is wrong. Delete the file afterwards.
