# fix(agent-lint): read a runner name only where the runner is the command being run

**Complexity: 5/10** — ~60 added lines, 8 requirements, ~14 test scenarios (p=5.52)

## Goal

Stop `missing-script-reference` from reporting a file that exists. The rule takes the word after every `scripts/run.mjs` as a runner name, even where the runner is only an operand of another command. So `git add scripts/run.mjs scripts/script-listing.mjs` fails the lint with `Script not found: scripts/script-listing.mjs`, and the author has to reorder a correct command to pass.

## Requirements

1. In code, the word after a runner that is an operand of another command is not read as a runner name. `git add scripts/run.mjs agent-lint/src` and `wc -l scripts/run.mjs README.md` report nothing. Entry text: "A command that takes the script runner's file as an operand has its next word read as a runner name".
2. In code, a script path after such an operand is checked as an ordinary path. `git add scripts/run.mjs scripts/script-listing.mjs` reports nothing because the file exists, and `git add scripts/run.mjs missing/x.sh` reports `missing/x.sh`. Entry text: "an existing file is reported as a missing script".
3. A runner is still run, and its name still checked, at the start of a line or code span, after `node` and its flags, after an environment assignment, after a shell operator such as `&&`, `|`, `;`, or `$(`, and after a shell word that leads into a command, such as `then`, `exec`, or `xargs`. Caller: "Real forms include a runner at the start of a code span or line, after `node`, after `&&`, and after an environment assignment".
4. A quoted part or a `$(…)` substitution before the runner counts as one word, so an operator inside quotes doesn't start a command. A quote that is still open does start one, as in `bash -c "node scripts/run.mjs check-dif"`.
5. A line continued with a trailing `\` is read together with the line it continues, so `git add \` followed by a line holding the runner is still an operand.
6. In a comment, or in fenced text that starts with a capital letter, a runner directly after the word "run" is still run, as in `# Then run ./scripts/run.mjs check-dif`.
7. Every runner name read in `ai/**/*.md` and `AGENTS.md` before the change is still read after it.
8. The spec and the README say when a runner counts as run, and name the limits that remain: a sentence in code that starts with the runner, and plain text.

## Design decisions

- The test is that every word before the runner, back to the start of its command, can lead into a command. A list of commands that take files, such as `git` and `cp`, would never be complete, and each gap would be a false error. A gap in the list of leading words is only an unchecked name.
- The completed plan rules out a shell parser and a new dependency. The test splits one line at operators and spaces and does no more.
- Plain text stays as it is. A sentence such as "then ./scripts/run.mjs e2e/gone.mjs" can't be told from a command by the words before the runner, so the word after a runner there is still never checked.
- `scripts/run.mjs is the runner` in a fence has the same shape as a real runner command, so it is still reported. The README says to write such a sentence outside code.

## Preserved behavior

1. A name in a chained command is still reported. A name after `&&` must never go silent. Pinned by "reports missing paths and runner names on one line in text order" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. A name in a fenced comment is still reported. Pinned by "leaves a sentence-ending period out of a runner name" in the same file.
3. A path-shaped word after the runner in plain text is never reported. Pinned by "does not check a path-shaped word after the runner in plain text" in the same file.
4. A runner in quotes of its own still has its name read. Pinned by "reads a name after a runner path in double or single quotes" in `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`.

## Assumptions

1. Nothing looks at the word before the runner: `agent-lint/src/rules/missing-script-reference/runner-names.ts:38`, `function runnerCommands`.
2. The rule drops the path in the name's position everywhere: `agent-lint/src/rules/missing-script-reference/rule.ts:73`, `!argumentOffsets.has(offset)`.
3. The rule already knows which characters are code: `agent-lint/src/rules/missing-script-reference/rule.ts:70`, `masked[offset] === ' '`.

## Existing functionality

1. The runner scanner: `agent-lint/src/rules/missing-script-reference/runner-names.ts:38`, `runnerCommands`. Extend it to say whether each runner is run.
2. The scan of the text before a path on its line: `agent-lint/src/rules/missing-script-reference/joined-prefix.ts:32`, `joinedPrefix`. It answers a different question, what is joined to one word, so it stays as it is.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Decide whether the runner is run.** Add `command-position.ts` beside the rule, with one exported function that takes the text and the offset where the runner's word starts, its own opening quote included, and says whether a command starts there. In `runner-names.ts`, record the answer on each runner command and have `runnerNames` skip the operands. Have `runnerArgumentOffsets` take a test for whether an offset is code, and leave out the argument of an operand in code. In `rule.ts`, pass that test.
2. **Update the docs.** In `product/specs/agent-lint.md` and `agent-lint/README.md`, say when a runner counts as run and which limits remain.

## Tests

`agent-lint/src/rules/missing-script-reference/runner-names.test.ts`:

- `git add`, `wc -l`, `git diff --`, a quoted runner, and a runner after another runner's name yield nothing (1).
- `node`, `node` with a flag, an assignment, a quoted assignment holding a space, an assignment from a substitution, each operator, and a leading shell word yield the name (3, 4).
- An operator inside quotes yields nothing, and an open quote yields the name (4).
- A continued line yields nothing after `git add \` and the name after `node \` (5).
- A comment and a capitalized sentence ending in "run" yield the name, and a comment holding `git add` or a `grep run` command yields nothing (6).

`agent-lint/src/rules/missing-script-reference/rule.test.ts`, with new lines at the end of `fixtures/main.md`:

- An existing script, a directory, and a file with no script extension after an operand report nothing (1, 2).
- A missing path after an operand is reported once, as a path (2).
- A missing name after `node`, an assignment, and `&&` is reported (3).

Requirement 7 is a check of the current files, so the comparison in Verification covers it.

## Out of scope

- Runner commands in plain text.
- A code span that wraps onto a second line. Only a trailing `\` joins lines.
- The other entries in the pull request backlog.

## Verification

### Read-only review

Use the source and tests as evidence. Leave the review checkout untouched and run no commands there. The fixture, rule and tests below are under `agent-lint/src/rules/missing-script-reference/`.

`isCommandStart` in `command-position.ts` distinguishes operands from commands. `runner-names.test.ts` covers `git add`, `wc -l` and `node`. In `fixtures/main.md` lines 68–70, `rule.test.ts` expects silence for existing operands, reports missing paths beside an operand and reports `check-dif` when the runner is invoked. The full name comparison requires a run.

### Testing in a trusted disposable checkout

Run the following checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there. Discard that checkout after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- List the runner names read in `ai/**/*.md` and `AGENTS.md` before and after the change. The two lists are the same.
- Write a fenced block holding `git add scripts/run.mjs scripts/script-listing.mjs`, `wc -l scripts/run.mjs README.md`, and `node scripts/run.mjs check-dif` to `ai/script-check.md` and run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Only `check-dif` is reported. Any other finding means the fix is wrong. Delete the file afterwards.
