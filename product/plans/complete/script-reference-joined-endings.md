# fix(agent-lint): settle the last minor findings in missing-script-reference

**Complexity: 6/10** — ~40 added lines across 4 files, 15 requirements, ~20 test scenarios (p=6.19)

## Goal

Settle the nine minor findings still recorded against the `missing-script-reference` change. Three are gaps in what the rule reads: a path or name whose ending isn't literal is reported under a shorter name, a longer listed extension is never checked beside its shorter one, and a double quote inside single quotes hides a missing path. Four are gaps in the tests, and two are gaps in the pull request description. Together they let a correct instruction fail the lint, or a stale one pass.

## Requirements

1. A path followed directly by a value the shell supplies is not reported, as in `scripts/deploy.sh$SUFFIX`, `scripts/deploy.sh.$ENV`, and `scripts/deploy.sh"$suffix"`. Entry text: "each form gives `Script not found: scripts/deploy.sh` when no such file exists".
2. A path followed directly by a `<name>` placeholder is not reported, as in `scripts/deploy.sh.<env>`.
3. A path in code followed directly by a glob character or a `{` is not reported, as in `scripts/deploy.sh*`.
4. A path followed by a mark that isn't part of its name is still reported: Markdown emphasis or a question mark in plain text, a `>` or `<` redirect in a command, and an HTML line break or closing tag.
5. A runner name followed directly by a quoted variable or placeholder is not reported, as in `./scripts/run.mjs check-"$kind"`. Entry text: "a quote follows, so the rule reports `Script not found: check-`".
6. A listed extension is checked when a shorter listed one begins the same ending, whatever their order in the list. Entry text: "with `[".sh", ".sh.template"]`, in either order, it is silent".
7. A missing quoted path that is its own word is reported when an earlier single-quoted part of the line holds a double quote, as in `grep '"' "$f" "missing/x.sh"`. Quoted from `script-reference-shell-joined-paths.md`: "still reported, even when an earlier word on the line holds a variable".
8. An apostrophe in plain text never hides a path that is reported today.
9. The `.md` results of `referencedPaths` don't change for any text. Quoted from the caller: "the .md results of `referencedPaths` must stay identical for its two .md callers".
10. Tests cover a space inside a quoted directory and a quote left open in an earlier code span. Entry text: "no double-quoted part of `main.md` holds a space of its own and every code span closes the quotes it opens".
11. No test claims to cover a shell join while its paths pass only because they start with `/`.
12. Tests cover an extension with a digit, a capital, `_`, and `-`.
13. Tests cover a second suffix that starts with a digit, as in `config/setup.sh.1`.
14. The spec and the README describe requirements 1 to 6.
15. The pull request description names the directory-change limit, the quoted-name limit, the module imports, and the runner given to another command, and its Proof lines cover the exit codes.

## Design decisions

- The rule looks at what directly follows a path, in the same way it already looks at what is joined before it. A new small module owns that question for paths and names. `referencedPaths` still ends a token where it did, so its other callers see nothing new.
- Between the path and the marker there may be one quote and any letters, digits, `_`, `-`, or `.`. That covers `"$suffix"`, `"-$env"`, `.$ENV`, and `"scripts/deploy.sh"$suffix` with one pattern.
- `$` and a closed `<name>` count everywhere. `*`, `?`, and `{` count only in code, because in plain text `*` closes emphasis and `?` ends a question.
- `>` and an unclosed `<` don't count, because directly after a path they are redirects. `}` doesn't count, because it closes a group such as `{a/x.sh,b/y.sh}`. A `*` that closes a `/* */` comment doesn't count either.
- A path ends at the earliest listed extension, and then runs on through any listed extension that begins inside that ending or right after it. With one extension there is nothing to run on to, which is why requirement 9 holds for any text. A name such as `a/x.sh.mjs` is now checked whole under the default list, where it used to be skipped as a second suffix.
- The word scanner steps over a complete single-quoted part. A `'` opens one only when a later `'` on the line closes it and a character that isn't a letter, digit, or `_` follows. An apostrophe rarely meets that, and an unclosed `'` keeps its present meaning. The scanner never treats the quote directly before the path as a closing one.
- The two tests whose paths start with `/` go away, because "does not report a relative path joined to a shell value" and "does not report a name after a relative runner path joined to a shell value" cover the join. Their two fixture lines hold cases for requirements 1 and 5 instead, so no later line moves.
- The completed plan rules out a shell parser and a new dependency, and this adds neither.

## Preserved behavior

1. A `.md` path ends at the first `.md` not followed by a path character. Its token must never change. Pinned by "yields at most one token per run through the first qualifying .md" in `agent-lint/src/markdown/referenced-paths.test.ts`.
2. A path that ends a sentence is reported. The look at what follows must never silence it. Pinned by "reports a path that ends a sentence, with or without closing emphasis" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
3. A name inside a quoted command is read. The closing quote must never be taken for a join. Pinned by "reads a name when the runner is run after an open quote" in `agent-lint/src/rules/missing-script-reference/runner-names.test.ts`.
4. A single-quoted option value joined with `=` is silent. The single-quote change must never start a new word there. Pinned by "does not report a quoted option value joined with an equals sign" in `rule.test.ts`.

## Assumptions

1. A token ends at the earliest end over all listed extensions: `agent-lint/src/markdown/referenced-paths.ts:55`, `function tokenEnd`.
2. The rule sees only the token and the text before it: `agent-lint/src/rules/missing-script-reference/rule.ts:49`, `function isCheckedAt`.
3. A name is refused only when the next character is `$` or a placeholder character: `agent-lint/src/rules/missing-script-reference/runner-names.ts:66`, `next === '$' || hasPlaceholder(next)`.
4. The word scanner flips on every `"`: `agent-lint/src/rules/missing-script-reference/joined-prefix.ts:19`, `current.quoted = !current.quoted`.

## Existing functionality

1. The filters on extracted paths: `agent-lint/src/rules/missing-script-reference/rule.ts:74`, `isCheckedAt`. The new test joins them.
2. The rule already knows which characters are code: `agent-lint/src/rules/missing-script-reference/rule.ts:71`, `masked[offset] === ' '`.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Look past the end of a path.** Add `joined-suffix.ts` beside the rule, with one exported function that takes the text, the end offset, and whether the reference is in code, and says whether the reference runs into something that isn't literal. Use it in `rule.ts` for paths and in `nameAt` in `runner-names.ts` for names.
2. **Check the longer extension.** In `referenced-paths.ts`, have `tokenEnd` run on through listed extensions that begin at or before the current end.
3. **Step over single quotes.** In `joined-prefix.ts`, skip a complete single-quoted part outside double quotes.
4. **Update the docs.** In `product/specs/agent-lint.md` and `agent-lint/README.md`, cover requirement 14.
5. **Correct the description** after the push, for requirement 15.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`, with new lines at the end of `fixtures/main.md` and new text on the two lines the removed tests used:

- Paths that run into a variable, bare, after a period, and in or after quotes, report nothing (1).
- Paths that run into a `<name>` placeholder report nothing in code and in plain text, and paths in code that run into `{`, `*`, or `?` report nothing (2, 3).
- A path before emphasis, a question mark, a redirect each way, and `<br>` is reported (4).
- A runner name that runs into a quoted variable reports nothing (5).
- With `.sh` and `.sh.template` listed, a missing `config/setup.sh.template` is reported whole (6).
- A quoted path after `'"'` and after `-d'"'` is reported, and so is one after two apostrophes in plain text (7, 8).
- A quoted directory holding a space joined to a path reports nothing, and a path in a span after one with an open quote is reported (10).
- `.ps1`, `.R`, `.my_ext`, and `.x-y` are accepted (12).
- `config/setup.sh.1` reports nothing (13).

`agent-lint/src/rules/missing-script-reference/runner-names.test.ts`: a name that runs into a quoted variable or placeholder yields nothing (5).

`agent-lint/src/markdown/referenced-paths.test.ts`: with several extensions, the token takes the longer of two that begin together, in either order, and runs on through one that follows another (6).

Requirement 9 is a property of a single extension and is also checked over the linted files, as Verification says.

## Out of scope

- A literal quoted ending, as in `check-"diff"`, and an escaped quote, as in `\"`.
- A path split by a comma inside braces, as in `x/{a,b/c.sh}`.
- Following a directory change, and reading a quoted name. Both stay stated limits.

## Verification

### Read-only review

Use the source and tests as evidence. Leave the review checkout untouched and run no commands there. The fixture, rule and tests below are under `agent-lint/src/rules/missing-script-reference/`.

`tokenEnd` in `agent-lint/src/markdown/referenced-paths.ts` extends overlapping or adjacent matches. Its tests in `referenced-paths.test.ts` cover both cases and fence masking. `rule.ts` applies `runsIntoValue` from `joined-suffix.ts` after extraction. In `fixtures/main.md`, `rule.test.ts` expects silence for the joined values on lines 34, 36 and 100, but reports the separate quoted path on line 105. The full before-and-after comparison requires a run.

### Testing in a trusted disposable checkout

Run the following checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there. Discard that checkout after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Compare `referencedPaths` tokens and offsets before and after over `ai/**/*.md` and `AGENTS.md`, raw and fence-masked. Any difference means the fix is wrong. Compare the script paths and runner names the rule checks in the same files, and account for each one that is no longer checked.
- Write `scripts/deploy.sh.<env>`, `scripts/deploy.sh"$suffix"`, `./scripts/run.mjs check-"$kind"`, and `grep '"' "$f" "missing/x.sh"` in code spans to `ai/script-check.md` and run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Only `missing/x.sh` is reported. Delete the file afterwards.
