# fix(agent-lint): don't look up a module import in a code sample as a script path

**Complexity: 5/10** — ~45 added lines, 9 requirements, ~14 test scenarios (p=5.35)

## Goal

Stop `missing-script-reference` from reporting a correct JavaScript or TypeScript sample. An import resolves from the module that holds it, and the rule can't know where that module is. It looks the path up from the config directory and the Markdown file's directory instead, so `import { openSession } from './session.mjs';` in a fence fails the lint with `Script not found: ./session.mjs`.

## Requirements

1. In code, the path of a static import or re-export is not reported: `import './x.mjs'`, `import { a } from './x.mjs'`, and `export * from './x.mjs'`. Entry text: "A relative module import in a fenced code sample is looked up as a script path from the wrong directory".
2. An import whose names span several lines is treated the same way.
3. In code, the path passed directly to `import(` or `require(` is not reported.
4. The fence's language makes no difference, so a sample in a fence with no language is covered. Caller: "Shell commands in fences must still be checked, including fences with no language".
5. Other quoted paths in code are still reported: a shell argument such as `node "./missing/x.mjs"`, an argument after a word `import` that starts no statement, such as `npm run import "./missing/x.mjs"`, and a string in a sample that isn't an import.
6. An import in code passed to `node -e`, `-p`, `--eval`, or `--print` on the same line is still reported, because Node resolves it from the working directory.
7. An import written in plain text is still reported.
8. Every script path and runner name checked in `ai/**/*.md` and `AGENTS.md` before the change is still checked after it, except the paths of import statements.
9. The spec and the README describe the exception and the limits that remain.

## Design decisions

- The rule recognizes an import by the words directly before the quoted path, not by the fence's language. A fence often has no language, and a JavaScript sample can also hold a path that runs from the working directory.
- A static `import` or `export` must start a line, a code span, or a statement after `;`. That keeps a shell argument after a word such as `import` checked.
- Between `import` or `export` and `from`, only names, `*`, braces, commas, and white space may appear. A shell `export` with a value, or a comment holding "from", doesn't match.
- The completed plan rules out a shell parser and a new dependency, so there is no JavaScript parser either.
- The path of a package import, such as `'pkg/x.mjs'`, is skipped too, because it resolves from `node_modules` and not from either directory the rule tries.

## Preserved behavior

1. A quoted path in a shell command is still reported. It must never go silent because it is quoted. Pinned by "reports a quoted path that is not joined to a shell value on its line" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. A missing path in a fence is still reported. Pinned by "reports missing paths inside a fenced code block" in the same file.
3. A missing name after a quoted runner is still reported. Pinned by "reports a missing name after a quoted runner" in the same file.

## Assumptions

1. Every path the extractor finds in a fence is checked, whatever comes before it: `agent-lint/src/rules/missing-script-reference/rule.ts:73`, `const paths = referencedPaths(text, extensions)`.
2. A quote ends a word, so the character before a quoted path is its opening quote: `agent-lint/src/markdown/referenced-paths.ts:11`, `const RUN_DELIMITERS`.
3. A relative path is tried from the config directory and the Markdown file's directory only: `agent-lint/src/fs/missing-references.ts`, `function tokenBases`.

## Existing functionality

1. The rule already knows which characters are code: `agent-lint/src/rules/missing-script-reference/rule.ts:70`, `masked[offset] === ' '`.
2. The filters on extracted paths: `agent-lint/src/rules/missing-script-reference/rule.ts:74`, `isCheckedAt`. The new test joins them.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Recognize an import.** Add `module-import.ts` beside the rule, with one exported function that takes the text and a path's offset and says whether the path is the quoted target of an import, a re-export, `import(`, or `require(`. In `rule.ts`, drop a path in code when it is.
2. **Update the docs.** In `product/specs/agent-lint.md` and `agent-lint/README.md`, add the exception and its limits.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`, with new lines at the end of `fixtures/main.md`:

- A fence with a language holds a named import, a side-effect import, a re-export, an import over several lines, two imports on one line, `import(`, and `require(`, and reports nothing (1, 2, 3).
- A fence with no language and a code span each hold an import and report nothing (1, 4).
- A fence with no language reports a quoted shell path, a path after `npm run import`, a path after a shell `export` and a comment holding "from", and a string that isn't an import (5).
- `node -e`, `-p`, and `--eval` with an import report the path (6).
- An import in plain text is reported (7).

Requirement 8 is a check of the current files, so the comparison in Verification covers it.

## Out of scope

- Other calls that resolve from the module, such as `vi.mock('./x.mjs')` and `new URL('./x.mjs', import.meta.url)`, and a `from './x.mjs'` fragment with no `import` or `export`. They are still reported, and the README and spec say so.
- An import with a comment or a quoted name between `import` and `from`.
- Code passed to `node -e` that starts on a later line than the flag. Its imports are skipped.
- The other entry in the pull request backlog.

## Verification

### Read-only review

Use the source and tests as evidence. Leave the review checkout untouched and run no commands there. The fixture, rule and tests below are under `agent-lint/src/rules/missing-script-reference/`.

`isCheckedCodePath` in `module-import.ts` distinguishes import syntax from a quoted command argument. In `fixtures/main.md` lines 73 and 89, `rule.test.ts` skips the import and expects `./missing/x.mjs` at column 7. Lines 95–97 show the Node evaluation exception. The configured extension list in `rule.ts` selects paths before this check. The two corpus comparisons require a run.

### Testing in a trusted disposable checkout

Run the following checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there. Discard that checkout after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- List the script paths and runner names checked in `ai/**/*.md` and `AGENTS.md` before and after the change, with the default extensions and with `.js` and `.ts` added. The default lists are the same, and the wider ones differ only by paths of imports.
- Write a `js` fence holding `import { openSession } from './session.mjs';` and a `bash` fence holding `node "./missing/x.mjs"` to `ai/script-check.md` and run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Only `./missing/x.mjs` is reported. Any other finding means the fix is wrong. Delete the file afterwards.
