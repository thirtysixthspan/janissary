# Refuse serving the project root or its `.janissary` state directory from a shell with no workspace

**Complexity: 3/10** — ~15 added lines in 1 file, 5 requirements, 5 test scenarios (p=4.42)

## Goal

From the `janus` launch shell or a `shell --no-workspace` tab the serve area is the whole project root, so a bare `serve web` (whose cwd is the root) or `serve web .janissary` serves the state directory — shell and harness transcripts and recordings, other agents' workspace clones, and local state — on every network interface. Refuse the root itself and anything inside its `.janissary` directory with the existing path refusal, and say plainly in the spec and help that any other served directory's files, `.git` and `.env` included, are readable like any other.

## Requirements

1. From a shell with no workspace, `serve web` whose path resolves to the project root itself is refused with `Cannot serve <path>: not a directory inside <root>.` and opens no tab ("refuse … when a shell with no workspace serves the project root").
2. From a shell with no workspace, a path resolving to `<root>/.janissary` or any directory under it is refused with the same line and opens no tab ("or a directory under that state directory").
3. The local check compares real paths, so a symbolic link elsewhere under the root that leads to the root or into `.janissary` is refused too ("comparing real paths as the local check already does").
4. A shell with a workspace clone keeps its area unchanged: its clone may be served, including its own root, even though the clone lies under `.janissary/workspace/`.
5. `product/specs/serve-web.md` § Where a server may serve from and `help/serve.md` Notes state that a shell with no workspace may serve any directory below the project root except the root itself and the state directory, and that a served directory's `.git` or `.env` files are readable like any other file.

## Design decisions

- The new rule lives in `resolveServedDirectory` in `src/plugins/serve/check-path.ts`, which already returns `undefined` for every path that may not be served; `serveCommand` in `src/plugins/serve/command.ts` turns that into the one path refusal, so no new message shape is added (Proposal).
- `ServeArea` gains a flag saying the area is the project root, set by `serveArea` on its no-workspace branch, so the exclusion is decided where the area is (Assumption 1).
- The excluded directories are the area directory itself and `<area>/.janissary`; the written check runs for every origin, and locally the real-path check repeats it on `realpathSync` results, as `realInside` already does for containment (Assumption 2).

## Preserved behavior

1. A no-workspace origin may still serve a subdirectory of the root such as `docs`, launching unconfined with display `$root/docs`; pinned by `serve web launches` › `starts unconfined inside the project root for an origin with no workspace clone` in `src/plugins/serve/activate.test.ts`.
2. A workspace origin's bare `serve web` still serves the clone root at `$workspace/alpha`; pinned by `serves the origin's cwd for a bare serve web, and passes --port through as the known port`.
3. A path outside the root is still refused with the root named; pinned by `refuses a path outside the project root for an origin with no workspace clone`.

## Assumptions

1. `src/plugins/serve/check-path.ts:16` — `return { dir: origin.root, display: origin.root, prefix: '$root' };` is the only branch that makes the root the area.
2. `src/paths.ts:58` — `const state = path.join(root, '.janissary');` names the state directory as `.janissary` directly under the project root.

## Existing functionality

1. `src/plugins/serve/check-path.ts:20` — `realInside` resolves real paths with `realpathSync` and compares with `isInsideRoot`; the exclusion reuses the same pattern.
2. `src/plugins/files.ts:18` — `isInsideRoot(root, candidate)` accepts the root itself or anything beneath it, which is exactly the `.janissary` subtree test.
3. `src/plugins/serve/command.ts:61` — `Cannot serve ${parsed.path}: not a directory inside ${area.display}.` is the refusal reused.

## Implementation steps

1. In `src/plugins/serve/check-path.ts`, add a `root` flag to `ServeArea` set only on the no-workspace branch of `serveArea`, and a private helper that says whether a directory is the area itself or inside its `.janissary`. `resolveServedDirectory` refuses a written path that the helper excludes, and locally also a real path that it excludes against the area's real path. `displayDirectory` loses its `$root/` branch for the area root, which can no longer be served. `serve web` from the launch shell then answers `Cannot serve .: not a directory inside /repo.` Build: `$janissary/scripts/run.mjs check-diff`.
2. Add the tests below. Build: `$janissary/scripts/run.mjs check-diff`.
3. Update the spec and help paragraphs named in Requirement 5.

## Tests

In `src/plugins/serve/activate.test.ts`, `serve web refusals`:

- `web` from a no-workspace origin at the root is refused naming the root (Requirement 1).
- `web .janissary` and `web .janissary/workspace/alpha` from a no-workspace origin at the root are refused (Requirement 2).
- `web root-link` where `root-link` under `docs` links to the root, and `web state-link` linking into `.janissary`, are refused (Requirement 3).

In `serve web launches`, a bare `serve web` from the clone, which lies under `.janissary/workspace/`, still launches with display `$workspace/alpha` (Requirement 4).

## Out of scope

- Excluding `.git`, `.env`, or other root contents; the spec states the exposure instead.
- Changing the area for shells with a workspace clone.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Manually, in the `janus` launch shell at the project root, run `serve web` and `serve web .janissary`: each answers `Cannot serve …: not a directory inside <root>.` and opens no tab, while `serve web docs` opens a server tab. A tab opening for either of the first two shows the fix is missing.
