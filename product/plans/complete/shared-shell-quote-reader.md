# Read shell quotes and substitutions with one scanner

**Complexity: 6/10** — ~130 added lines, 7 requirements, 14 scenarios (p=5.74)

## Goal

Make `missing-script-reference` follow one set of quoting rules. Two hand-written scanners track quotes and `$(…)` substitutions today, and they disagree about escapes, apostrophes and continued lines. So the rule can read a runner name and skip a path on the same command line, and each quoting fix has to be made twice.

## Requirements

1. The runner check and the path check take their quote and substitution state from one scanner. Entry text: "two separate hand-written scanners for shell quotes and `$(…)` substitutions, and they follow different quoting rules".
2. A character after a backslash neither opens nor closes a quote, except that a backslash cannot escape the `'` that closes a single-quoted part. In code, `echo \" $dir "missing/x.sh"` reports `missing/x.sh`. Entry text: "the prefix reader takes the escaped quote as an opening one".
3. An escaped operator, as in `find . -exec cat \; scripts/run.mjs name`, does not start a command, so no name is read.
4. An apostrophe opens a single-quoted part under the same test for both checks. Entry text: "`singleQuotedEnd` needs a closing `'` before the next backtick or newline with a non-word character after it, and the `QUOTED_PART` pattern in `command-position.ts` uses a third test".
5. In code, a quote that is open at a trailing `\` stays open on the next line for both checks. Entry text: "`logicalLineStart` joins lines continued with a trailing backslash, while `advance` starts a new word at every newline".
6. A single-quoted part left open on its line, as in a `bash -c '` command that spans lines, still starts a command.
7. The scan stays linear in the length of the text for each ordered stream of references. Caller: "keep them linear".

## Design decisions

- Put the grammar in one new module that reads forward and keeps a stack of open parts. Each part records where it starts, where its current command and word start, and what opened it. The path check needs the word start and the command check needs the command start.
- Use the prefix scanner's apostrophe test as the shared one, because the existing tests for contractions and possessives pin it. Add the case in requirement 6, which only the command check handled.
- The text inside single quotes is read as shell text of its own, as the prefix scanner does now, because it is often a command passed to `bash -c`. The next `'` closes it whatever is open inside.
- Keep the command check's readers between calls, so several runners in one command or one open quote are read once. Reading the command again for each runner would take longer than the old scan did.
- Text inside double quotes follows the shell: an apostrophe there is literal. When a runner sits in an open double-quoted part, the command check reads that part again as a command line, so quotes inside `bash -c "…"` still hold operators together.
- A backtick always resets the scan, even after a backslash, because a backslash does not escape a backtick in a Markdown code span.
- In prose, a trailing `\` is a Markdown line break, so the scan still resets there.
- A continued line starts a new word unless a double quote is open. That is what both scanners do now for a quoted path at the start of the continued line.

## Preserved behavior

1. An apostrophe in a contraction must not hide a separate path. Pinned by "reports a separate quoted path after a contraction and a quoted possessive in prose" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. A double quote held in single quotes must not hide a later path. Pinned by "reports a quoted path after a double quote held in single quotes" in the same file.
3. A path inside a single-quoted part must see only its own word, and the outer word must return after the part closes. Pinned by "restores the outer word only after the single-quoted part closes" in the same file.
4. An operator inside quotes must not start a command. Pinned by "yields nothing when the runner is an operand after a quoted argument holding an operator" in `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`.
5. A `)` in quotes must not end a substitution. Pinned by "reads a name when the runner is run after an assignment with a quoted closing parenthesis" in the same file.
6. An operand must stay an operand across continued lines. Pinned by "keeps an operand across consecutive LF and CRLF continuations until the next command" in the same file.
7. Long lines of quoted values must not slow the lint. Pinned by "skips 30,000 independent quoted values in one code span on one line" in `rule.test.ts`.

## Assumptions

1. Path offsets arrive in text order: `agent-lint/src/markdown/referenced-paths.ts:131`, `paths.push(token)`.
2. Runner offsets arrive in text order: `agent-lint/src/rules/missing-script-reference/runner-names.ts:26`, `function* runnerPositions`.
3. A script token starts after a delimiter, so an offset never falls inside a skipped escape pair in a way that changes its state: `agent-lint/src/markdown/referenced-paths.ts:28`, `isScriptDelimiter`.

## Existing functionality

1. The forward cursor and word starts: `agent-lint/src/rules/missing-script-reference/joined-prefix.ts:41`, `createJoinedPrefix`. Its state moves to the shared module.
2. The substitution stack: `agent-lint/src/rules/missing-script-reference/command-position.ts:49`, `function* substitutions`. The shared module replaces it.
3. The words that lead into a command: `agent-lint/src/rules/missing-script-reference/command-position.ts:24`, `leadsIntoCommand`. Keep them unchanged.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Add the shared scanner and move the path check onto it.** Add `shell-parts.ts` beside the rule, with a forward scanner that answers the innermost open part at an offset. Reduce `joined-prefix.ts` to the word prefix it derives from that part. After this step `echo \" $dir "missing/x.sh"` reports the path.
2. **Move the command check onto it.** In `command-position.ts`, replace `logicalLineStart`, `substitutions`, `collapseSubstitutions` and the quote patterns with the shared scanner. Export a factory that takes the text, as `createJoinedPrefix` does, and have `scanRunners` in `runner-names.ts` create one check for its ordered runners.
3. **Update the spec.** In `product/specs/agent-lint.md`, state the quoting rules once under Missing script references and say that they apply to paths and runner names alike.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`:

- One table gives the same quoted lead to a path and to a runner name and expects both to be reported: an escaped double quote, a backslash before a closing `'`, an apostrophe in double quotes, a quoted `)` inside a substitution, and a quote that spans an LF or CRLF continuation (1, 2, 4, 5).
- A second table gives a lead that joins a value to the path and makes the runner an operand, and expects neither to be reported (1, 2, 4, 5).
- In prose, a quote left open before a trailing `\` does not reach the next line (5).
- A long line of escaped quotes and a long line of unclosed substitutions finish with the one expected finding (7).

`agent-lint/src/rules/missing-script-reference/runner-names.test.ts`:

- An escaped operator yields nothing (3).
- A runner in a single-quoted part left open on its line yields its name (6).
- A quoted operator inside an open double-quoted command yields nothing (4).
- 8,000 runner commands on one line yield every name, alone and inside one open quote, and 8,000 runners in one command yield only the first (7).

## Out of scope

- Shell comments, here-documents, `$'…'` strings and backtick substitutions as grammar of their own.
- The words that lead into a command, module import detection and suffix matching.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- List the script paths and runner names the rule reads in the repository's Markdown files before and after the change. Any difference must follow from a requirement above.
- Write a fenced block holding `echo \" $dir "missing/x.sh"` to a scratch Markdown file and lint it with `node agent-lint/dist/cli.js --file <file> --rule missing-script-reference`. It reports `missing/x.sh`. Silence means the escaped quote still opens a quote.
