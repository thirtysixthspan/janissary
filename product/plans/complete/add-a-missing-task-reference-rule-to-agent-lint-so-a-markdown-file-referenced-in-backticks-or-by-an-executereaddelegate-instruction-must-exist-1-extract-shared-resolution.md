# refactor(agent-lint): extract shared path resolution into agent-lint/src/fs/resolve-path.ts

**Complexity: 3/10** — ~70 added lines moved into 1 new module, 1 existing file edited, 4 requirements, 3 scenarios (p=4.46)

## Goal

Source plan: `./product/plans/complete/add-a-missing-task-reference-rule-to-agent-lint-so-a-markdown-file-referenced-in-backticks-or-by-an-executereaddelegate-instruction-must-exist.md` (Complexity 7/10). This is subplan 1 of 6 and depends on no earlier subplan. Move the destination-resolution helpers out of `broken-relative-link` into a shared module with no behaviour change, so a later rule can resolve referenced paths against bases of its own choosing. This carries source Implementation step 1 and Preserved behavior 1, including its leading-slash and escaping-destination pins below.

## Requirements

1. `resolveDestination`, `relativeSegments`, `toAbsolute`, `absoluteSegments`, `onDiskDestination`, and the `Resolved` interface move from `agent-lint/src/rules/broken-relative-link/rule.ts` into a new `agent-lint/src/fs/resolve-path.ts`, all exported from that module under those same names. Apart from the signature change in requirement 2, the `export` keywords, and the `node:path` import the moved code needs, their logic is copied unchanged: splitting on `/`, skipping empty and `.` segments, popping both segment arrays on `..`, and the segment-by-segment case rewriting all stay as they are.
2. The moved `resolveDestination` takes `(baseDir: string, destination: string)` instead of choosing its base from a leading `/`, and no longer takes a `LintFile`. `broken-relative-link` keeps choosing its own base at its call site exactly as today — `file.configDir` for a destination starting with `/`, otherwise `path.dirname(file.absolutePath)` — so a leading-slash destination still lands on the same segments through the caller's base plus the existing empty-segment skip. No other caller-visible behaviour changes: messages, positions, and which links are reported stay identical.
3. `broken-relative-link/rule.ts` imports the helpers it calls through the relative NodeNext specifier `../../fs/resolve-path.js` (the same form as its existing `../../fs/exact-path.js` import) and leaves no forwarding re-export or copy of them behind, per `ai/guidelines/imports-and-barrel-files.md:3` "Import each symbol from the file that defines it." and "leave no forwarding re-export".
4. No new dependency is added, and `agent-lint/src/fs/exact-path.ts` is not edited.

## Design decisions

- The new module lives beside `exact-path.ts` in `agent-lint/src/fs/` because both rules share lexical resolution plus exact-case existence walking under a root they must not leave; it stays a separate module from `exact-path.ts` so resolution and exact-case walking remain distinct files, not because the 200-line cap forces the split.
- Taking the base directory as an argument is the only signature change. The later `missing-task-reference` rule in `add-a-missing-task-reference-rule-to-agent-lint-so-a-markdown-file-referenced-in-backticks-or-by-an-executereaddelegate-instruction-must-exist-3-missing-task-reference-rule-core.md` needs to try a config-directory base first and then a file-directory base for the same token, which the current file-chosen base cannot express; `broken-relative-link` retains its existing base choice at its call site.
- Both rules then build the case-differing hint the same way, through the moved `onDiskDestination`, rather than duplicating segment rewriting.

## Preserved behavior

1. `broken-relative-link` keeps reporting each missing link exactly once, with its case-differing hint rewritten segment by segment, and never changes a message, a position, or which links it reports. Pinned by `agent-lint/src/rules/broken-relative-link/rule.test.ts:91` "reports both case-differing segments from a subdirectory file" and the rest of that file.
2. A leading-slash destination still resolves from the config directory (`file.configDir`) and any other destination from the containing file's directory (`path.dirname(file.absolutePath)`). Pinned by `agent-lint/src/rules/broken-relative-link/rule.test.ts:143` "resolves a leading-slash destination from the config directory".
3. A destination escaping the config directory is still reported with the plain message and no case hint. Pinned by `agent-lint/src/rules/broken-relative-link/rule.test.ts:151` "reports a destination escaping the config directory with the plain message and no case hint".

## Assumptions

1. `resolveDestination` currently chooses its base from the destination and the file — `agent-lint/src/rules/broken-relative-link/rule.ts:76` "`function resolveDestination(file: LintFile, destination: string): Resolved`" with the choice at `:77` "`const baseDir = destination.startsWith('/') ? file.configDir : path.dirname(file.absolutePath);`", over the `LintFile` fields at `agent-lint/src/rule.ts:3` "`absolutePath: string;`" and `:5` "`configDir: string;`".
2. `relativeSegments` maps resolved segments back to config-relative segments or refuses them — `agent-lint/src/rules/broken-relative-link/rule.ts:101` "`function relativeSegments(configDir: string, segments: string[]): string[] | null`".
3. `onDiskDestination` rewrites a destination in its on-disk case — `agent-lint/src/rules/broken-relative-link/rule.ts:114` "`function onDiskDestination(`".
4. `checkExactPath` returns `missing` for a path outside its first argument, so no change there is needed for the move — `agent-lint/src/fs/exact-path.ts:19` "`const relative = path.relative(configDir, resolvedPath);`" and `:20` "`if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative))`".
5. Non-test agent-lint sources are held to 200 non-blank, non-comment lines — `agent-lint/eslint.config.mjs:9` "`'max-lines': ['error', { max: 200, skipBlankLines: true, skipComments: true }]`".

## Existing functionality

1. Destination resolution and case-hint rewriting, to move into `agent-lint/src/fs/resolve-path.ts` and reuse — the `Resolved` interface at `agent-lint/src/rules/broken-relative-link/rule.ts:67` "`interface Resolved {`", `absoluteSegments` at `:72` "`function absoluteSegments(absolutePath: string): string[]`", `resolveDestination` at `:76` "`function resolveDestination(file: LintFile, destination: string): Resolved`", `toAbsolute` at `:97` "`function toAbsolute(segments: string[]): string`", `relativeSegments` at `:101` "`function relativeSegments(configDir: string, segments: string[]): string[] | null`", and `onDiskDestination` at `:114` "`function onDiskDestination(`". Outside the block being moved, their only call sites are inside the same file's `checkDestination` — `resolveDestination` at `:150`, `relativeSegments` at `:151`, `toAbsolute` at `:156`, and `onDiskDestination` at `:164` (`absoluteSegments` itself is called only from inside the moved block) — so `broken-relative-link/rule.ts` is the only production file whose imports change.
2. Exact-case existence walk, unchanged and called by both rules — `agent-lint/src/fs/exact-path.ts:18` "`export function checkExactPath(configDir: string, resolvedPath: string): ExactPathResult`".
3. Fixture-driven rule tests through `runCli` proving no behaviour change — `agent-lint/src/rules/broken-relative-link/rule.test.ts:23` "`function runFixture(config = 'agent-lint.config.json')`".

## Implementation steps

Install agent-lint's own dependencies first: audit with `$janissary/scripts/run.mjs check-malicious-package --audit ./agent-lint/package-lock.json`, then run `npm ci --prefix agent-lint --ignore-scripts`. Root `check-diff` does not cover `agent-lint/`, which root ESLint ignores and root vitest does not include, so every step below also runs the agent-lint scripts. Build for every step: `$janissary/scripts/run.mjs check-diff` plus `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green.

1. Land both file changes together in this one step — the only production files touched are the new `agent-lint/src/fs/resolve-path.ts` and `agent-lint/src/rules/broken-relative-link/rule.ts`; do not leave a copy or re-export in `rule.ts`. Create `resolve-path.ts` holding the moved helpers, exported, with `resolveDestination` taking `(baseDir: string, destination: string)`, and update `broken-relative-link/rule.ts` to import them via `../../fs/resolve-path.js` and pass its own base (`file.configDir` for a destination starting with `/`, else `path.dirname(file.absolutePath)`). No behaviour change. Build: `$janissary/scripts/run.mjs check-diff` plus the agent-lint scripts above; the unchanged `broken-relative-link` tests prove it.

## Tests

No new test file, because the existing `broken-relative-link` tests already exercise every moved function end to end through the rule (and typecheck covers the moved `Resolved` interface). Baseline first: `agent-lint/src/rules/broken-relative-link/rule.test.ts` and `agent-lint/src/fs/exact-path.test.ts` pass before the move. After it, `rule.test.ts` must pass unchanged, with no expectation edited — including "reports both case-differing segments from a subdirectory file" (requirement 2, Preserved behavior 1), "resolves a leading-slash destination from the config directory" (requirement 2, Preserved behavior 2), and "reports a destination escaping the config directory with the plain message and no case hint" (requirement 2, Preserved behavior 3) — and `exact-path.test.ts` must also pass unchanged (requirement 4), proving `checkExactPath` was not edited in behaviour.

## Out of scope

- Any new rule, extractor, masking change, configuration change, or severity change; those belong to later subplans.
- Renaming `checkExactPath` or its first parameter; it already takes the root it walks from.
- Adding the helpers to `agent-lint/src/markdown/link-destinations.ts`, which is already at 198 non-blank, non-comment lines against the 200-line cap in Assumption 5 and carries only the `[` position in `LinkDestination`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`, then `npm --prefix agent-lint run build`, `npm --prefix agent-lint run typecheck`, `npm --prefix agent-lint run lint`, and `npm --prefix agent-lint test`, all green. Manual check: read the diff and confirm it touches only `agent-lint/src/fs/resolve-path.ts` (new) and `agent-lint/src/rules/broken-relative-link/rule.ts`, that no test, fixture, or `agent-lint/src/fs/exact-path.ts` line changed, and that the moved block in `resolve-path.ts` matches the deleted block in `rule.ts` apart from the `export` keywords, the `node:path` import, and `resolveDestination`'s `(baseDir, destination)` signature with its old base-choice line removed — which, together with the unchanged tests passing, shows messages, positions, and reported links are untouched by the move.
