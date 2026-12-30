# fix(agent-lint): read a runner's first argument across a continued line

**Complexity: 5/10** — ~22 added lines, 2 files, 7 requirements, ~20 test scenarios (p=5.34)

## Goal

Make `missing-script-reference` follow a line continuation between `scripts/run.mjs` and its first argument. In code, `./scripts/run.mjs \` followed by an indented `check-dif` reports nothing, although no such script exists. With `e2e/session.mjs` on the second line the rule reports a missing script, although the runner finds it in its own directory. So a valid command fails the lint and a misspelled one passes.

## Requirements

1. In code, a missing name on the line after a continued runner is reported at its own line and column. Entry text: "the missing name produces no finding".
2. In code, the first argument on the line after a continued runner is never checked as a script path, whether it names an existing script, is quoted, or runs into a variable. Spec text: "The word in the name's position after a runner that is run [...] is never checked as a script path".
3. The name is found across LF and CRLF continuations, and across any number of continued lines in a row. Spec text: "A line ending in `\` continues onto the next".
4. A backslash that doesn't directly precede the line break, or that is itself escaped, doesn't continue the line, so no name is read after it.
5. A path after the name, on a further continued line, is still checked. Spec text: "A path later in the same command is still checked."
6. In prose, a `\` at the end of a line is a Markdown line break, so a path on the next line is still checked. Spec text: "In prose, that `\` is a Markdown line break".
7. The work grows at most linearly with the number of continued lines. Caller's instruction: "Keep the scans linear".

## Design decisions

- The skip lives in `shell-parts.ts`, beside the continuation pattern the shared scanner uses, so what counts as a continuation stays defined once.
- Whether to follow a continuation depends on whether the runner itself is in code. The character after the runner can't answer that, because a space in prose looks the same as masked code.
- A continuation separates the runner from its argument even with no space around it. The shared scanner and the command reader already treat every continuation as a word break.

## Preserved behavior

1. A plain line break after the runner ends the command. The word on the next line must never be read as a name. Pinned by "yields nothing for a name on the next line" in `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`.
2. A continuation before the runner keeps the earlier words in its command. A runner that is an operand must never have a name read. Pinned by "keeps an operand across consecutive LF and CRLF continuations until the next command" in the same file.
3. The word after a runner in plain text on the same line is not checked. It must never be reported. Pinned by "does not check a path-shaped word after the runner in plain text" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.

## Assumptions

1. The first argument is found by skipping spaces and tabs only: `agent-lint/src/rules/missing-script-reference/runner-names.ts:47`, `skipSpacesAndTabs(text, end)`.
2. The path check and the name check share the offset found there: `agent-lint/src/rules/missing-script-reference/rule.ts:102`, `argumentOffsets.has(offset)`.
3. A continuation ends a word in the shared scanner: `agent-lint/src/rules/missing-script-reference/shell-parts.ts:113`, `part = { ...part, wordStart: index }`.

## Existing functionality

1. The continuation reader: `agent-lint/src/rules/missing-script-reference/shell-parts.ts:48`, `continuationEnd`. Call it from the new skip.
2. The blank skip: `agent-lint/src/markdown/spaces.ts:9`, `skipSpacesAndTabs`. Leave it unchanged, because the package-script rule shares it and matches on one line only.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Follow the continuation.** In `shell-parts.ts`, export a function that skips the spaces and tabs at an offset and, in code, each continuation among them. In `runner-names.ts`, pass the code check to `runnerPositions` and use the new skip to find the first argument. The tests land in the same step.
2. **Update the docs.** Describe the behavior in `product/specs/agent-lint.md` and `agent-lint/README.md`.

## Tests

`agent-lint/src/rules/missing-script-reference/runner-names.test.ts`:

- A name is read after an LF and a CRLF continuation, with no indent, with no space before the backslash, after a line that holds only a continuation, after a quoted runner, and in an open quote (3).
- Nothing is read after an escaped backslash, a backslash and a space, a blank line, a comment, or an operand runner (4).
- A name is read after 100,000 continued lines (3, 7).

`agent-lint/src/rules/missing-script-reference/rule.test.ts`:

- A missing name and a missing path-shaped name are each reported once on the second line (1).
- An existing name, an existing path-shaped name, a quoted path with and without a space, and a path that runs into a variable report nothing (2).
- A missing path is reported after a continued runner and its name, after a continued operand runner, and after a Markdown line break in prose (5, 6).

## Out of scope

- A runner in a blockquoted fence, whose lines start with `>`.
- A name that is itself split by a continuation.
- A name with an escaped space, which the name reader cuts at the backslash on one line too.
- The other entries in the pull request backlog.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Write two fenced commands to `ai/script-check.md`, `./scripts/run.mjs \` followed by an indented `check-dif`, and the same runner followed by an indented `check-diff.mjs`. Run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Only `check-dif` is reported, on its own line. Silence, or a finding for the second command, means the fix is wrong. Delete the file afterwards.
