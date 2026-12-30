# fix(agent-lint): settle the remaining missing-script-reference findings

**Complexity: 7/10** — ~330 added lines, 9 files, 16 requirements, ~45 test scenarios (p=7.31)

## Goal

Settle the twenty-one minor findings left in the pull request backlog. Some make the rule report a path or a name the author never wrote. Others hide a missing script, leave a scan with quadratic cost, or leave a promise in the spec untested. The rule runs at `error`, so a false finding blocks a correct instruction file.

## Requirements

1. A path before an input redirect is reported when an output redirect follows, as in `bash missing/x.sh<in.txt >out.log`, and a `>` in a later code span doesn't hide it. Entry text: "a later `>` hides a script before an input redirect".
2. A single `&` inside a quoted word, after a backslash, or in a web address is part of the word. Entry text: "an ampersand inside a word splits a reference".
3. An import-shaped option value after a Node evaluation is silent in either quote style. Entry text: "a single-quoted option after a Node evaluation is reported".
4. A path in code joined to a closed bracket expression before it is silent, as in `scripts/[ab]tool/gone.sh`. Entry text: "a bracket glob inside a path is split".
5. The check for text joined to a path costs no more than the length of the line, however many paths one quoted word holds. Entry text: "the joined-prefix check rescans one long quoted word".
6. A runner name is read to the end of its shell word, so `check-diff:fast` is reported whole. Entry text: "a runner name is cut at an unsupported character".
7. A runner name with an escaped space is read whole and without its backslash.
8. A path git refuses to check, beneath a symbolic link or in a submodule, leaves the gitignore filter on for every other path. Entry text: "one path beneath a symbolic link turns off the gitignore filter".
9. A fenced block in a blockquote is read like any other fence, for runner commands and for imports. Entry text: "a blockquoted fence hides runner commands and imports".
10. One expression decides which characters join a path to a shell value, for code, prose and runners. Entry text: "the joined-value characters are defined twice".
11. The scanner tests call the function the rule uses. Entry text: "a runner scanner wrapper serves only tests".
12. Many imports on one line cost no more than the length of the line. Entry text: "many quoted paths on one line take quadratic time".
13. The script runner's not-found result has a test: exit 1, empty standard output, and `run: script not found: publish` on standard error.
14. Tests cover each boundary the entry names: a closed single-quoted command, "run" earlier in a sentence, a word that ends in a hash, each placeholder character after a name, a quoted option value in prose, a bracket that holds a space, and a path-shaped name with no script behind it.
15. A NUL in one reference doesn't break the ignore check for another in `missing-task-reference`, and the pull request description says so.
16. The description cites tests by name, and `script-reference-shell-joined-paths.md` names functions that exist.

## Design decisions

- A `<…>` after a path is a placeholder unless it reads as a redirect: a space after the `<`, a space or a file descriptor before the `>`, or a backtick inside. `x.sh<in.txt>out.log` with no space has the shape of a placeholder and stays skipped.
- `&&` always separates commands. A single `&` is part of the word in a web address, after a backslash in code, and in quotes. Quoted text given to `-c` or `eval` is a command, so `&` separates there. So does quoted text that holds a space and stands alone, because it can be a command or a sentence.
- One set of literal ampersands is found per text and used by the path scan and the runner scan, so they agree on where a word starts.
- The joined check asks for the last `$` or `=` before a path and compares its offset with the start of the word. No text is copied. `module-import.ts` then decides only imports.
- An import belongs to a Node evaluation when nothing with `$` or `=` is joined before it, or when its whole outer word is the argument directly after the flag.
- A backslash escapes only a character that isn't a letter or digit, so `name\n` in a quoted string still ends at the backslash. A name ends where a shell word ends, at `$`, a placeholder, or a bracket, and at punctuation outside ASCII such as a dash or a curly quote. The marks `.`, `,`, `:` and `!` at the end belong to the sentence.
- Git is asked for a verdict on every path it reads. When it stops, the count of verdicts names the path it refused. Paths beneath the same link or submodule are left out and the rest are asked again.
- Quote markers are blanked before scanning, so every offset stays the same. `maskCode` and `maskFences` don't change, because other rules share them.

## Preserved behavior

1. `missing-task-reference` finds the same references. Pinned by "reports a missing bare prose path" in `agent-lint/src/rules/missing-task-reference/rule.test.ts`.
2. Adjacent commands still split at `&` and `&&`. Pinned by "reports only the missing runner name after adjacent & and && operators" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
3. An assignment inside evaluated code is still checked. Pinned by "reports a missing require assigned inside a double-quoted Node evaluation" in the same file.
4. A path that runs into a placeholder stays silent. Pinned by "does not report a path that runs into a placeholder, in code or in plain text" in the same file.
5. A period at the end of a sentence stays out of a runner name. Pinned by "leaves a sentence-ending period out of a runner name" in the same file.
6. Many runners on one line are read in linear time. Pinned by "reads every name from 8,000 separate commands on one line" in `runner-names.test.ts`.

## Assumptions

1. Git answers for each path in order before it stops at one it refuses: `agent-lint/src/fs/missing-references.ts`, `gitIgnoredPaths`.
2. The rule reports offsets into the file's own text: `agent-lint/src/fs/missing-references.ts`, `positionAt(check.file.text, entry.offset)`.

## Existing functionality

1. The shell scanner and the command reader: `shell-parts.ts`, `createShellScanner`, and `command-position.ts`, `createCommandReader`. Reuse them to tell a quoted command from a quoted word.
2. The fence rules: `agent-lint/src/markdown/mask-code.ts`, `nextFence`. Export it for blockquoted fences.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs that package's `test`, `typecheck` and `lint` scripts.

1. **Keep the ignore filter on.** In `missing-references.ts`, move the git query into `git-ignored.ts` and ask again after a refused path.
2. **Judge joined text once.** Have `createJoinedPrefix` return the start of the word and whether it holds a shell value. Have `module-import.ts` find evaluation flags in one pass and decide only imports.
3. **Read whole words.** Add `ampersands.ts`, pass the offset to the `delimiter` option of `referencedPaths`, and widen the name in `runner-names.ts`. Remove `runnerNames`.
4. **Read redirects and brackets.** Change the patterns in `joined-suffix.ts` and add the check for a bracket expression before a path.
5. **Read blockquotes.** Add `agent-lint/src/markdown/unquote-blocks.ts` and scan its text in `rule.ts`.
6. **Update the spec, the README, the older plan, and the description.**

## Tests

- `rule.test.ts` in `missing-script-reference`: requirements 1–9, 12 and 14.
- `runner-names.test.ts`: requirements 6, 7, 11 and 14.
- `joined-prefix.test.ts`: requirements 5 and 10.
- `rule.test.ts` in `missing-task-reference`: requirements 8 and 15.
- `scripts/script-listing.test.mjs`: requirement 13.

## Out of scope

- Telling `x.sh<in.txt>out.log` from a placeholder when it holds no space.
- Splitting one line into commands when looking for a Node evaluation.
- Paths ignored through the target of a symbolic link.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents`. It prints no findings and exits 0.
- Lint a file that holds `./scripts/run.mjs check-diff:fast` in a code span. The message is `Script not found: check-diff:fast`. A message that names only `check-diff`, or no finding, means the name is still cut.
