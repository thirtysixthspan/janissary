# Resolve and validate MCP file targets on the harness host

**Complexity: 5/10** — ~90 added lines across 6 files with 6 requirements and 10 scenarios (p=5.68).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-1-editor-ceiling-and-text-policy.md`, `expose-the-existing-open-and-edit-commands-over-mcp-9-file-tool-schemas-and-validators.md`.

## Goal

Turn a validated literal `path` into an authorized absolute target on the calling harness's host. Relative paths resolve from the harness's workspace root, or from its project root when it has no workspace clone; an absolute path is accepted only when it stays inside that authorized root. Every containment, secret, protected-path and text rule is applied before a file reference is registered or a tab is created.

## Requirements

1. A relative `path` resolves from the harness's workspace root, or from its project root when the harness has no workspace clone.
2. An absolute `path` on the harness's host is accepted only when its resolved target stays within the authorized root; an escaping absolute target is refused with the existing workspace reason.
3. Two harnesses with same-named files in different workspaces each open their own file; no call can reach another workspace's file.
4. Only text is accepted: a regular file holding valid UTF-8 without NUL bytes, including an empty file and an extensionless one. A directory, invalid UTF-8, a NUL byte, a secret path, an escaping path or a protected path is refused before registration or tab creation.
5. The source-side 16 MiB ceiling from `expose-the-existing-open-and-edit-commands-over-mcp-1-editor-ceiling-and-text-policy.md` is applied from a `stat` size before the body is read or transferred.
6. A missing target is not a failure for `edit`: it yields an authorized new-file target. As in `web/src/editor/useEditorFile.ts:90`, its registered reference answers 404 by design until the first save creates the file; opening does not create a file or a folder.

## Design decisions

- Put the resolver in a new pure module under `src/mcp/` that takes the authorized root and the requested path and returns either a resolved path or a short reason. Keep all filesystem and state effects in the executor subplan (`architecture-principles.md` §4).
- Use `createRequestedTargetCheck` from `src/file-read/policy.ts:96` for containment and secret rules and `checkProtectedPath` at line 111 for mutation-side protected segments. Apply them to the path as requested before any `stat`.
- `checkLexicalPath` at `src/file-read/policy.ts:62` refuses every absolute requested path, so an in-root absolute path is accepted by converting it with `path.relative(root, requested)` first and then running the same checks, as `resolveMutationTarget` callers already do (`src/file-write/target.ts:130`). Do not weaken `checkLexicalPath`.
- Reuse `decodeText` exported by `expose-the-existing-open-and-edit-commands-over-mcp-1-editor-ceiling-and-text-policy.md` and the parameterized bounded-read helper from that subplan for the text and size decision; `readBoundedRegularFile` still serves the typed workspace tools.
- Derive the harness root from the launch record's workspace root and fall back to the project root when no workspace clone exists; do not infer it from the current tab's `cwd`, which may belong to a different harness.

## Preserved behavior

1. None found. The resolver is used only by the new tools; every existing command-bar path stays on `resolveTabPath` in `src/commands/edit.ts:4`.

## Assumptions

1. `src/file-read/policy.ts:96` exports `createRequestedTargetCheck(root)` returning a function that reports `Outside the workspace` or `Secret file`.
2. `src/file-read/policy.ts:62` begins `if (path.isAbsolute(requested)) return 'Outside the workspace';`.
3. `src/file-read/policy.ts:111` exports `checkProtectedPath(relative)`.
4. `src/file-write/target.ts:130` defines `resolveMutationTarget(root, requested)` over a project-relative requested path.
5. `src/tab/types.ts:417` defines `Tab.workspaceDir?: string`, the workspace-root source; a harness without a clone leaves it undefined (`src/tab/types.ts:420`).

## Existing functionality

1. `src/file-read/policy.ts:96` `createRequestedTargetCheck` — containment and secret policy on a requested path.
2. `src/file-read/policy.ts:111` `checkProtectedPath` — protected-segment policy.
3. `src/file-read/read.ts:30` `decodeText` — the fatal UTF-8 and NUL rule exported by the editor subplan.
4. `src/file-write/bounded-read.ts` — the parameterized editor bounded-read helper from the editor subplan.
5. `src/tab/resolve-path.ts` `resolveTabPath` — the command-bar resolver that the MCP path deliberately does not reuse.

## Implementation steps

1. Add the pure resolver module that accepts an authorized root and a requested path, normalizes an in-root absolute path to a relative one, and returns a resolved absolute path or a reason. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Add the root selection from the harness launch record with the project-root fallback, and a colocated test for a workspace-backed harness and a clone-less harness. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Add the text, size and existence classification to the resolver using the shared decoder and bounded-read helper, making a missing target an authorized new-file result rather than an error; leave the ordinary `openInEditor` registration path intact so the reference 404s until save. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Add tests in a colocated file-tool test for root-relative and in-root absolute paths, escaping absolute targets, same-named files in different workspaces, no cross-workspace reach, extensionless and empty text files, invalid UTF-8, NUL, directory, secret and protected paths. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. None. The resolver returns data only; any tab it leads to uses the existing editor surface.

## Tests

- A colocated `src/mcp/file-tools.test.ts` — root-relative and in-root absolute paths, escaping absolute, two workspaces with the same file name, cross-workspace refusal, extensionless, empty, invalid UTF-8, NUL, directory, secret and protected cases. Covers requirements 1–4.
- `src/open/route.test.ts` — a resolved reference that no longer meets the policy is refused at serve time; covers requirement 4.
- A colocated resolver test — a 16 MiB file classifies as openable and 16 MiB plus one byte is refused before a body read. Covers requirement 5.
- `src/tab/resolve-path.test.ts` — keep the command-bar resolution tests passing unchanged. Covers requirement 6.

## Out of scope

- Registering or executing the tools; the next subplan owns that.
- Remote harness identity and relay frames; later subplans own them.
- Weakening `checkLexicalPath` or `FILE_POLICY_MAX_BYTES`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Read the resolver beside `src/file-read/policy.ts:96` and `src/file-write/target.ts:130` and confirm absolute targets are converted before checking, no cross-workspace path can be produced, and no file body is read during a size refusal. Confirm the command-bar `edit missing.txt` path is untouched.
