# fix(agent-lint): never check the runner's first argument as a script path

**Complexity: 4/10** — ~25 added lines, 6 requirements, ~9 test scenarios (p=5.01)

## Goal

Stop `missing-script-reference` from reporting a script that exists. The runner looks up its first argument inside its own `scripts/` directory, but the rule treats that word as an ordinary path whenever it can't read it as a runner name. So `./scripts/run.mjs "e2e/session.mjs"` fails the lint although `scripts/e2e/session.mjs` exists, and the documentation says these forms are silent.

## Requirements

1. A path-shaped word after the runner in plain text is not reported, as in `Run ./scripts/run.mjs e2e/session.mjs first.` Entry text: "when the name is in plain text". Requirement 12 of `product/plans/complete/missing-script-reference-lint-rule.md` still holds, so a plain-text word that names no script is silent too.
2. A path-shaped name in double or single quotes after the runner is not reported. Entry text: "quoted".
3. A path-shaped name that runs into a placeholder or a variable is not reported, as in `e2e/session.mjs<x>` and `e2e/session.mjs$X`. Entry text: "followed by a placeholder or variable".
4. A path-shaped first argument that starts with `./` is not reported, because the runner resolves it inside its own directory too. Spec text: "It resolves as the runner resolves it, inside the runner's own directory".
5. A missing path anywhere else near a runner is still reported: a later argument, a path after a flag, a path in the next code span, and a path on the next line.
6. The spec and the README say that the runner's first argument is never checked as a script path.

## Design decisions

- The rule drops a path by its position, not by whether a name was read there. The word after the runner is never relative to the config directory or the containing file, so looking it up there is wrong in every form.
- The position is the first character after the spaces or tabs that follow the runner, or the character after that when it is a quote. The path extractor splits at quotes, so that is where its token starts.
- The scanner in `runner-names.ts` finds each runner command once, and both the names and the first-argument positions come from that. The two can't disagree about what a runner command is.
- Quoted names stay unread, so a misspelled quoted name is silent, as the completed plan decided.
- `referencedPaths` doesn't change, because `missing-task-reference` and `instruction-override` share it.

## Preserved behavior

1. A path-shaped name in code is checked as a runner name. An existing `e2e/session.mjs` after the runner must never be reported. Pinned by "checks a runner name shaped like a path only as a runner name" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
2. A name after a runner whose own path isn't literal is silent, even when it is shaped like a path. Pinned by "does not report a name after a runner whose directory the shell fills in" in the same file.
3. Missing paths and runner names on one line are reported in text order. A path in a separate command must never be dropped. Pinned by "reports missing paths and runner names on one line in text order" in the same file.

## Assumptions

1. The runner resolves its first argument inside its own directory: `scripts/run.mjs:25`, `path.resolve(scriptsDir, c)`.
2. The rule drops a path only where a name was read in code: `agent-lint/src/rules/missing-script-reference/rule.ts:57`, `const nameOffsets`.
3. The path extractor splits at both quote characters: `agent-lint/src/markdown/referenced-paths.ts:9`, `RUN_DELIMITERS`.

## Existing functionality

1. The runner scanner: `agent-lint/src/rules/missing-script-reference/runner-names.ts:51`, `runnerNames`. Split its search for runner commands from its reading of names.
2. The path filter: `agent-lint/src/rules/missing-script-reference/rule.ts:54`, `scriptReferences`. Change which offsets it drops.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so each step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Drop the runner's first argument.** In `runner-names.ts`, move the search for runner commands into a private helper that also gives the position of the first argument. Build `runnerNames` on it with unchanged results, and add an exported function that returns the set of first-argument positions, stepping over one opening quote. In `rule.ts`, drop the paths that start at one of those positions in place of the ones that start at a name.
2. **Update the docs.** In `product/specs/agent-lint.md` and `agent-lint/README.md`, say that the runner's first argument is never checked as a script path, whether or not a name is read there.

## Tests

`agent-lint/src/rules/missing-script-reference/rule.test.ts`, with new lines at the end of `fixtures/main.md`:

- An existing and a missing path-shaped word after the runner in plain text report nothing (1).
- A double-quoted and a single-quoted path-shaped name report nothing (2).
- `e2e/session.mjs$X` and `e2e/session.mjs<x>` report nothing (3).
- `./e2e/session.mjs` reports nothing (4).
- A second argument, a path after a flag, a path in the code span after a plain-text runner, and a path on the line after a runner are each reported at their own column (5).

The existing `runner-names.test.ts` stays unedited and pins the scanner's results.

## Out of scope

- Reading a quoted name, or a name after a quoted runner path such as `"$janissary/scripts/run.mjs" check-diff`.
- A name followed by a period, and absolute paths, which have their own entries in the pull request backlog.
- A quote escaped with a backslash, as in a command inside a JSON string.

## Verification

### Read-only review

Use the source and tests as evidence. Leave the review checkout untouched and run no commands there. The fixture, rule and tests below are under `agent-lint/src/rules/missing-script-reference/`.

`scanRunners` in `runner-names.ts` records the first argument past its opening quote. `scriptReferences` in `rule.ts` excludes that offset from ordinary paths. In `fixtures/main.md` lines 42 and 45, `rule.test.ts` expects no finding for the quoted name and reports the later `missing/x.sh` paths at columns 31 and 74.

### Testing in a trusted disposable checkout

Run the following checks only in a separate, trusted disposable checkout with dependencies prepared. Keep all scratch files and temporary edits there. Discard that checkout after testing, including if interrupted.

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
- Write a fenced block holding `./scripts/run.mjs "e2e/session.mjs"` and `./scripts/run.mjs check-diff scripts/gone.sh` to `ai/script-check.md` and run `node agent-lint/dist/cli.js --file ai/script-check.md --rule missing-script-reference`. Only `scripts/gone.sh` is reported. A finding for `e2e/session.mjs` means the fix is wrong. Delete the file afterwards.
