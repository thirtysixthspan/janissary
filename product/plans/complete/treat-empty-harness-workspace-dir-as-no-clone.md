# Treat an empty harness workspaceDir as no clone in the MCP file root

**Complexity: 3/10** — 2 production lines in 1 file, 5 requirements and 6 test scenarios (p=4.10)

## Goal

`harnessFileRoot` currently uses a nullish fallback, so a harness that reports an empty-string `workspaceDir` gets the empty string as its file root instead of the project directory. Every other launcher treats a falsy `workspaceDir` as "no clone". Make this MCP helper follow the same convention so file-target containment is anchored at the project directory, not at an unintended directory, when a harness reports an empty workspace value.

## Requirements

1. A harness with a non-empty `workspaceDir` still uses that directory as its file root. — "uses the workspace root of a workspace-backed harness".
2. A harness with no `workspaceDir` still uses the project directory as its file root. — "falls back to the project root when the harness has no clone".
3. A harness whose `workspaceDir` is an empty string uses the project directory as its file root, the same as a harness with no clone. — "treat an empty harness workspaceDir as no clone in the MCP file root".
4. With a root obtained from that empty value, `resolveFileTarget` still anchors containment at the project directory: a target inside it resolves and a target outside it is refused. — "confirm containment still anchors at the project root".
5. The user-visible rule is recorded in the MCP file-target resolution spec. — "Every fix must be reflected in the functional specs under `./product/specs/`".

## Design decisions

- Change only the fallback expression in `harnessFileRoot` to use JavaScript truthiness (`launch.workspaceDir || projectDir`), the convention already used by the ACP launch path, instead of adding a new helper or a new type.
- Leave `HarnessLaunch` and the function signature unchanged; an empty string is already a representable value of `workspaceDir?: string`.
- Do not trim or otherwise normalize whitespace-only values. No launch in this change's scope produces a whitespace-only `workspaceDir`, and trimming would alter a valid non-empty path that legitimately contains leading or trailing spaces, contradicting "every valid non-empty workspace path is unchanged".
- Add the empty-value cases next to the existing `harnessFileRoot` tests and drive `resolveFileTarget` through the same helper so the containment assertion uses the real root derivation.
- Update the single "File target resolution" paragraph of `product/specs/mcp-server.md`; no other spec or help page describes this helper.

## Preserved behavior

1. A workspace-backed harness keeps its workspace root; `uses the workspace root of a workspace-backed harness` in `src/mcp/file-target.test.ts` pins this.
2. A harness with no clone keeps the project-root fallback; `falls back to the project root when the harness has no clone` pins this.
3. `resolveFileTarget` keeps refusing a path outside its root; the outside-workspace case in `src/mcp/file-tools.test.ts` pins this.
4. An in-root symlink keeps resolving to its canonical target; `resolves an in-root symlink to its canonical target and reads that path` pins this.

## Assumptions

1. `src/mcp/file-target.ts:12`: `export type HarnessLaunch = { workspaceDir?: string };` — an empty string is an input the helper can receive.
2. `src/acp/credentials.ts:6`: `if (workspaceDir) return { env: {}, dispose: () => {} };` — the established truthiness check that distinguishes a clone from no clone.
3. `src/acp/index.ts:41`: `!options.workspaceDir && agentCredentialEnv(tokens)` and `src/acp/index.ts:49`: `options.workspaceDir ? tokens : undefined` — a falsy workspace value means no clone.
4. `src/mcp/file-target.ts:48-59`: `resolveFileTarget(root, requested)` applies `createRequestedTargetCheck(root)`, `canonicalPath(root)` and `checkRealTarget` from the root it is given, so containment follows whichever root `harnessFileRoot` returns.

## Existing functionality

1. `src/mcp/file-target.ts:16-18`: `harnessFileRoot` is the single fallback decision point for the MCP file root.
2. `src/mcp/file-target.test.ts:33-41`: the `harnessFileRoot` suite already covers the workspace-backed and no-clone cases.
3. `src/mcp/file-target.test.ts:62-83`: the `resolveFileTarget` suites show how to build temp roots and assert resolved paths with `existsSync` and the `reads` spy.
4. `src/mcp/file-tools.test.ts:106-116`: the outside-workspace assertion pattern (`OUTSIDE`) already pins containment refusals.
5. `product/specs/mcp-server.md:55`: the "File target resolution" paragraph is where the root rule belongs.

## Implementation steps

1. In `src/mcp/file-target.ts`, replace `return launch.workspaceDir ?? projectDir;` in `harnessFileRoot` with a truthiness fallback to `projectDir`. Keep the function body to a single return and leave every other export untouched. Build command: `$janissary/scripts/run.mjs check-diff` (locally `npm --silent run check:diff -- --quiet`). Expected: existing `harnessFileRoot` tests stay green.
2. In `src/mcp/file-target.test.ts`, add one `it` to the `harnessFileRoot` suite beside the two existing cases: pass `{ workspaceDir: '' }` with a project root and expect the project root. Build command: `$janissary/scripts/run.mjs check-diff`. Expected: the new case fails against the old nullish code and passes after step 1.
3. In the same test file, add one `it` that derives the root with `harnessFileRoot({ workspaceDir: '' }, root)` for a fresh `tempRoot()`, writes a file inside that root, and asserts `resolveFileTarget` returns that absolute path for a relative request while an absolute request to a sibling path outside the root is refused with the outside-workspace reason. Build command: `$janissary/scripts/run.mjs check-diff`. Expected: containment is anchored at the project root, not at the process working directory.
4. Add one sentence to the "File target resolution" paragraph in `product/specs/mcp-server.md` stating that a harness reporting an empty workspace value is treated as having no clone and its file tools resolve against the project directory. Build command: `$janissary/scripts/run.mjs check-diff`. Expected: the spec reads as user-visible behavior with no implementation detail.

## Tests

- `src/mcp/file-target.test.ts` → `harnessFileRoot / falls back to the project root for an empty workspaceDir`: empty-string input yields the project root (Requirement 3).
- `src/mcp/file-target.test.ts` → `resolveFileTarget / anchors containment at the project root when the harness workspaceDir is empty`: in-root target resolves, outside target refused (Requirement 4).
- Preserved cases run unchanged: the two `harnessFileRoot` cases, `src/mcp/file-tools.test.ts` outside-workspace case, and the in-root symlink case (Preserved behavior 1-4).

## Out of scope

- No whitespace trimming, new modules, types, functions, commands, or flags.
- No changes to `resolveFileTarget`, `classifyTextFile`, or the open/edit tool schemas.
- No help-page edits, no PR description change, and no edits to `documentation/user-documentation/` or `documentation/developer-documentation/`.
- The second backlog entry (registered editor reference test) is untouched.

## Verification

- Run `$janissary/scripts/run.mjs check-diff` (locally `npm --silent run check:diff -- --quiet`) after each step; expect one green status line for lint, typecheck, and server tests.
- Manual check: run `npx vitest run src/mcp/file-target.test.ts` and confirm all cases pass. Temporarily restore the `??` fallback in `src/mcp/file-target.ts`, rerun that file, confirm the empty-workspace case fails, then restore the fix; this proves the test pins the changed behavior.
