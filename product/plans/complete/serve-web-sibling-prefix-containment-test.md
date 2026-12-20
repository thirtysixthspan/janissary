# Make the serve-web sibling-prefix test tell `root + sep` from a bare prefix check

**Complexity: 1/10** — no production lines or files, 3 requirements, 1 test scenario (p=2.81)

## Goal

The containment fix plan (`product/plans/complete/serve-web-resolve-target-containment-check.md`) required `resolveTarget`'s check to have the `root === resolved || resolved.startsWith(root + sep)` shape and pinned it with a sibling case, but that case passes `['..', 'site-other', 'file.txt']`, whose first word already lands on the parent directory, so a bare `startsWith(root)` refuses it too. This change rewrites the case so its word list joins straight to the sibling, making a regression to a bare prefix check fail a test.

## Requirements

1. The `resolveTarget` case `refuses a sibling whose name starts with the served directory's name` fails when `insideRoot` is a bare `candidate.startsWith(root)` (backlog entry: "so a regression from the `root + sep` check to a bare prefix check fails a test").
2. The same case passes against the current `insideRoot`, expecting `undefined` (backlog Proposal: "Keep the expectation `toBeUndefined()`").
3. The case reaches the sibling in one word holding separators, `'../site-other/file.txt'`, which `path.join` turns into `<base>/site-other/file.txt` (backlog Proposal: "call `resolveTarget(site, ['../site-other/file.txt'])`, one word holding separators").

## Design decisions

- Only the test's argument changes; no production code changes, as the backlog Proposal says ("No production code changes").
- A single word holding `..` and separators is the only input that reaches the sibling without an intermediate candidate on the parent, because `resolveTarget` checks after each word's join (Assumption 1), so a multi-word list is refused at its `..` word under either check shape.

## Preserved behavior

1. A `..` word that leaves the served directory is refused; the regression would be resolving `outside.txt`. Pinned by `refuses a .. word that leaves the served directory` in `src/serve-web/target.test.ts`.
2. A word holding separators that escapes is refused; the regression would be resolving `outside.txt`. Pinned by `refuses a word holding a separator that leaves the served directory` in `src/serve-web/target.test.ts`.
3. The served directory and files inside it still resolve; the regression would be the check refusing an inside path. Pinned by `resolves the served directory itself and a file inside it` in `src/serve-web/target.test.ts`.
4. A request with `..` stays inside the served directory end to end; the regression would be serving the parent's file. Pinned by `keeps a path with .. inside the served directory` in `src/serve-web/handler.test.ts`.

## Assumptions

1. `resolveTarget` checks each word's join before `lstat`: `src/serve-web/target.ts:34` `current = path.join(current, word);` followed by `src/serve-web/target.ts:35` `if (!insideRoot(root, current)) return undefined;`.
2. The containment helper is `src/serve-web/target.ts:24` `function insideRoot(root: string, candidate: string): boolean {`.
3. The fixture creates the sibling beside `site`: `src/serve-web/target.test.ts:17` `await writeFile(path.join(base, 'site-other', 'file.txt'), 'other');`.

## Existing functionality

1. The sibling case in `src/serve-web/target.test.ts:33` `it('refuses a sibling whose name starts with the served directory\'s name'` is the case to change, and its fixture is reused unchanged.

## Implementation steps

1. In `src/serve-web/target.test.ts`, change the sibling case to call `resolveTarget(site, ['../site-other/file.txt'])`, keeping its name and `toBeUndefined()` expectation. Build command: `$janissary/scripts/run.mjs check-diff`.

## Tests

In `src/serve-web/target.test.ts`, the changed case `refuses a sibling whose name starts with the served directory's name` covers Requirements 1, 2, and 3. The other `target.test.ts` cases, `src/serve-web/handler.test.ts`, and `src/serve-web/translate-path.test.ts` keep passing unchanged. No spec changes, since served behavior does not change.

## Out of scope

- An end-to-end request reaching this guard alone; `translatePath` drops `..` words first, so only the unit layer can exercise it.
- The other entries in the pull request backlog.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then temporarily change `insideRoot` in `src/serve-web/target.ts` to `return candidate.startsWith(root);` and run `npx vitest run src/serve-web/target.test.ts`: the sibling case must fail and the other three must pass. Restore `insideRoot` and confirm `git diff src/serve-web/target.ts` is empty.
