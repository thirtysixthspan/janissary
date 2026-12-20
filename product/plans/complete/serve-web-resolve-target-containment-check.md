# Check that every serve-web target stays inside the served directory

**Complexity: 2/10** — ~8 added lines in 1 file, 5 requirements, 5 test scenarios (p=4.29)

## Goal

The completed serve-web plan requires the request handler's containment check to use the `root === resolved || resolved.startsWith(root + sep)` shape, but the handler has none: a request stays inside the served directory only because `translatePath` drops `..` words and `resolveTarget` joins one word at a time. This change adds that check to `resolveTarget`, so a later change to how words are split or filtered cannot let a network client read a file outside the served directory.

## Requirements

1. `resolveTarget` answers `undefined` for a word list whose joined path leaves the served directory, such as `['..', 'outside.txt']` (backlog entry: "Deliver the plan's containment check in the request handler, so the served directory no longer depends only on path translation to keep requests inside it").
2. `resolveTarget` answers `undefined` for a word containing `/` that escapes the served directory, such as `['sub/../../outside.txt']` (backlog Proposal: "with a word containing `/`, and expects `undefined`").
3. The check is made for every candidate path, each word's join included, before `lstat` reads it (backlog Proposal: "after building `current` for each word, return `undefined` unless" the check holds).
4. The check has the `root === resolved || resolved.startsWith(root + sep)` shape, never a bare `startsWith(root)`, so a sibling such as `site-other` beside `site` is outside (completed plan's design decision: "The containment check uses the `root === resolved || resolved.startsWith(root + sep)` shape").
5. A word list naming the served directory itself, or a file or directory inside it, resolves as before.

## Design decisions

- The check is a three-line helper local to `src/serve-web/target.ts`, not an import of `containedAbsolute` from `src/path-containment.ts`. An import from outside `src/serve-web/` compiles to `dist/path-containment.js` and runs from `src/path-containment.ts` in an unbuilt checkout, and the sandbox's serve-web carve-ins cover only `dist/serve-web/`, `src/serve-web/`, the `tsx` closure, and `package.json` (see Assumptions 1 and 2), so a server started from a workspaced shell would fail to load it. The helper carries a comment saying so, as the backlog Proposal asks.
- The helper takes the root as the handler passes it, already resolved by `path.resolve` in `run` (Assumption 3), and treats a root that already ends in the separator, which only the filesystem root does, as its own prefix, so serving `/` does not refuse every path.
- The check is lexical, on the joined path, matching the plan's shape. Symbolic links stay refused by the existing per-component `lstat` in `entryKind`.

## Preserved behavior

1. A request with `..` stays inside the served directory and answers `404` for a file in its parent; the regression would be serving the parent's file. Pinned by `keeps a path with .. inside the served directory` in `src/serve-web/handler.test.ts`.
2. A symbolic link at any component is refused and its target never read; the regression would be following a link once the containment check passes. Pinned by `refuses a symbolic link at any component, inside or outside, and never reads its target` in `src/serve-web/handler.test.ts`.
3. Files and the index file inside the served directory are still served; the regression would be the check refusing an inside path. Pinned by `serves index.html before index.htm` in `src/serve-web/handler.test.ts`.
4. Path translation still drops `.` and `..` words; the regression would be relying on the new check instead. Pinned by `drops the query and fragment, decodes, and skips . and .. segments` in `src/serve-web/translate-path.test.ts`.

## Assumptions

1. The sandbox carves in only the serve-web directories: `src/sandbox/serve-web-reads.ts:30` `const dirs = [path.join(installRoot, 'dist', 'serve-web'), path.join(installRoot, 'src', 'serve-web')]`.
2. `tsc` compiles `src/` into `dist/` with matching layout: `tsconfig.json:10` `"rootDir": "src"`.
3. The handler's root is resolved: `src/serve-web/run.ts:51` `createServer(requestHandler(path.resolve(directory), io.write))`.
4. `resolveTarget` joins one word at a time: `src/serve-web/target.ts:25` `current = path.join(current, word);`.

## Existing functionality

1. `containedAbsolute` in `src/path-containment.ts:16` `export function containedAbsolute(root: string, absolute: string): boolean {` is the shared rule; it is the model for the helper but cannot be imported here (Design decisions).
2. `resolveTarget` in `src/serve-web/target.ts:21` `export async function resolveTarget(root: string, words: string[])` is where the check lands.

## Implementation steps

1. In `src/serve-web/target.ts`, add a private `insideRoot(root, candidate)` helper with the plan's shape and the comment explaining why it is local, and in `resolveTarget` return `undefined` after each join unless it holds. Build command: `$janissary/scripts/run.mjs check-diff`.
2. Add `src/serve-web/target.test.ts` with the cases under Tests. Build command: `$janissary/scripts/run.mjs check-diff`.
3. Add one sentence to `product/specs/serve-web.md` under **What the server serves** saying no request reaches outside the served directory.

## Tests

In a new `src/serve-web/target.test.ts`, calling `resolveTarget` directly over a temporary `base/site` directory with `outside.txt` in `base` and `site-other/file.txt` beside `site`:

1. `['..', 'outside.txt']` answers `undefined` (Requirement 1).
2. `['sub/../../outside.txt']` answers `undefined` (Requirements 2 and 3).
3. `['..', 'site-other', 'file.txt']` answers `undefined`, a sibling sharing the root's name as a prefix (Requirement 4).
4. `[]` answers the root as a directory, and `['sub', 'page.txt']` answers that file (Requirement 5).

The existing `handler.test.ts` and `translate-path.test.ts` cases keep passing unchanged.

## Out of scope

- Refusing a word that contains a separator but stays inside the served directory; `translatePath` never produces one, and the backlog asks only for containment.
- The handler's end-to-end traversal test, which is its own backlog entry.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then temporarily remove `..` from the filter in `translatePath` and run `npx vitest run src/serve-web/handler.test.ts src/serve-web/target.test.ts`: the `..` handler case must still answer `404` and the new cases must pass, which shows the check, not the filtering, refuses the escape. Restore the filter afterwards.
