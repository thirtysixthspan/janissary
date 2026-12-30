# refactor(agent-lint): choose how a referenced path ends with a named option

**Complexity: 2/10** — ~22 added lines, 2 files, 3 requirements (p=4.25)

## Goal

Make the shared path extractor say how a path token ends. Today `referencedPaths` picks one of two algorithms by checking whether its extension list is the same array object as its private default. Two calls that look equivalent, one leaving the list out and one passing `['.md']`, return different tokens for `a/b.md.md`. A later change that spells out or copies the default would change what a Markdown rule reads, with nothing in the call to explain it.

## Requirements

1. Passing an explicit `.md` list gives the same tokens as leaving the list out. Entry text: "`referencedPaths('a/b.md.md')` returns `a/b.md`, while `referencedPaths('a/b.md.md', ['.md'])` returns `a/b.md.md`".
2. Adding a second extension to a call doesn't change how its tokens end: each still ends at the first match. Entry text: "adds a second extension for one of the Markdown rules switches algorithm".
3. A caller asks by name for a token that runs on through adjoining extensions, and gets it whatever the list holds. Entry text: "Nothing in the signature, a type or a comment says that leaving the argument out also changes the matching rule".

## Design decisions

- `referencedPaths` takes an optional options object with `extensions`, `delimiter` and `ending`. Each has its own default, so setting one never changes another.
- `ending` is `'first'` or `'adjoining'`. A named value reads better at the call than a fourth positional boolean. The default is `'first'`, which is what both Markdown callers get today.
- The meaning of the two values is written once, in a comment on the option's type.
- The missing-script rule passes `'adjoining'`. The two Markdown callers stay as they are.

## Preserved behavior

1. A Markdown path ends at its first qualifying `.md`. `a/b.md.md` must never be read as one longer path by the Markdown rules. Pinned by "yields at most one token per run through the first qualifying .md" in `agent-lint/src/markdown/referenced-paths.test.ts`.
2. A script path with several checked endings is read in full. `a/x.sh.mjs` must never be cut to `a/x.sh`. Pinned by "reports the full missing reference for two default endings" in `agent-lint/src/rules/missing-script-reference/rule.test.ts`.
3. An ampersand stays inside a Markdown path. The script delimiter must never apply to the Markdown callers. Pinned by "keeps an ampersand inside a default Markdown path" in `agent-lint/src/markdown/referenced-paths.test.ts`.

## Assumptions

1. The algorithm is chosen by reference: `agent-lint/src/markdown/referenced-paths.ts:45`, `extensions === DEFAULT_EXTENSIONS`.
2. Only the missing-script rule passes a list: `agent-lint/src/rules/missing-script-reference/rule.ts:123`, `referencedPaths(text, extensions, isScriptDelimiter)`.
3. The other two callers pass only the text: `agent-lint/src/rules/missing-task-reference/rule.ts:10`, `referencedPaths(maskFences(file.text))`, and `agent-lint/src/rules/instruction-override/target-candidates.ts:82`, `referencedPaths(fenceMaskedSlice)`.

## Existing functionality

1. The scan that finds a token's end: `agent-lint/src/markdown/referenced-paths.ts:42`, `function tokenEnd`. Keep its single forward pass and replace only the condition that stops it.

## Implementation steps

Every step uses `$janissary/scripts/run.mjs check-diff` as its build command. The root checks exclude agent-lint, so the step also runs the package's own `test`, `typecheck` and `lint` scripts.

1. **Name the option.** In `referenced-paths.ts`, add the options type, give each option its default in `referencedPaths`, and pass the options through `tokenFromRun` to `tokenEnd`, which stops at the first match unless the ending is `'adjoining'`. Pass the options from the missing-script rule. In the extractor's tests, move the existing calls with several extensions to the options form with their expected tokens unchanged, and add the cases below.

## Tests

`agent-lint/src/markdown/referenced-paths.test.ts`:

- An explicit `.md` list reads `a/b.md.md` as `a/b.md`, as the default call does (1).
- With `.md` and `.sh` listed in either order and no ending named, `a/b.md.sh` ends at `a/b.md` (2).
- With the `'adjoining'` ending, a `.md` list reads `a/b.md.md` in full (3).

## Out of scope

- Any change to the paths a rule reports. `product/specs/agent-lint.md` already describes both endings, under Missing task references and Missing script references, so it needs no edit.
- The other entries in the pull request backlog.

## Verification

- Run `$janissary/scripts/run.mjs check-diff`, then the agent-lint package's `test`, `typecheck` and `lint` scripts.
- Compare the tokens and offsets the extractor returns before and after the change for every tracked Markdown file outside `product/plans/` and `product/backlog/`, with a throwaway script in `temp/`. Any difference means a rule reads different paths.
- Run `npm run lint:agents` from the repository root. It prints no findings and exits 0.
