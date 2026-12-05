# Use a local containment root for editor rename authorization

**Complexity: 4/10** — 12 added production lines across 2 files, 8 requirements and 7 scenarios drive p=4.92.

## Goal

`refusalReason` passes the editor's `authorizedRoot` into the local containment check, but that field is a source-host authorization root forwarded to the remote write-file frame. A producer that attaches it to a remote editor therefore makes every rename either throw while the check is built or get refused as outside the workspace, which also suppresses the remote rename and leaves the cache-retarget path unreachable. Rename containment must use a local root instead, while the source-host root keeps its role and is carried through untouched.

## Requirements

1. A rename of a saved editor carrying a source-host-style `authorizedRoot` that does not exist locally succeeds without throwing: "sets a source-host-style authorization root which does not exist locally and asserts the in-root rename still succeeds".
2. After that rename the editor still carries the same source-host root forward: "still carries the root forward".
3. After that rename `onRenamed` reports the old and new paths: "still reports onRenamed".
4. A rename whose target resolves outside the local containment root is refused with `Outside the workspace.` and changes nothing: "plus a case for a target that escapes the local root".
5. Renames of editors with no local-root or authorization record keep their current behavior: "renames an ordinary editor with no authorization record".
6. Protected path names `.janissary` and `.git` stay refused: "continue to use the existing protected-path check so renames to .janissary and .git stay refused".
7. Separator, dot-dot, and destination-taken refusals still run before the policy check: "The existing authorization and refusal tests in src/tab/rename-editor.test.ts cover the behavior that must keep passing".
8. `authorizedRoot` and `sourceId` reach the remote write-file frame exactly as before: "Keep the source-host authorizedRoot carried through src/editor/save.ts and the remote write-file frame untouched".

## Design decisions

- Add an optional `localRoot` to `EditorView` as the dedicated local containment root, and fall back to the editor's own directory when it is absent. This follows "derive the local containment root from the editor's own path or a dedicated local-root field on EditorView in src/tab/types.ts".
- Feed only that local root to `createRequestedTargetCheck` and to `path.relative` for `checkProtectedPath`. Never read `editor.authorizedRoot` in the local policy path; the bug is exactly that dual use.
- Apply the policy check only when an authorization record is present (`localRoot` or `authorizedRoot`). An editor with neither keeps the current no-check path, so a pending path whose directory does not exist locally still renames instead of throwing during check setup.
- Leave `authorizedRoot` and `sourceId` on the editor and in the remote write path alone, so source-host authorization is unchanged (requirement 8).
- Keep the refusal order — invalid name, destination taken, live transcript, local policy — so existing messages and precedence do not move (requirement 7).
- Represent the escape scenario with a `localRoot` narrower than the editor's directory, since a literal filename cannot contain a separator and so cannot escape the editor's own directory on its own.

## Preserved behavior

1. A saved rename onto an existing sibling refuses with `The destination already exists; choose another name` and leaves both files and the tab untouched; test `refuses to rename a saved file onto an existing sibling and leaves both files untouched` must keep passing.
2. A separator or `.`/`..` title refuses with the path-separator reason before the policy check; test `refuses separator and dot-dot names before the policy check` must keep passing.
3. A live shell transcript refuses with the live-writing reason and stays put; test `refuses to rename a shell transcript that is still being written and leaves it in place` must keep passing.
4. A protected name under the containment root refuses with `Protected file.`; test `refuses a protected name without creating anything` must keep passing.
5. A not-yet-saved editor retargets without a rename callback; test `retargets an unsaved authorized editor without reporting a rename` must keep passing.
6. An editor with no authorization record renames normally; test `renames an ordinary editor with no authorization record` must keep passing.
7. A not-yet-saved new-file editor with a pending path whose directory does not exist locally still renames literally without a policy check; test `renaming a not-yet-saved new-file editor updates its pending basename literally (no extension appended)` in `src/tab/manager.test.ts` must keep passing.

## Assumptions

1. `src/tab/types.ts:175` `authorizedRoot?: string` is the source-host root; `src/editor/save.ts:170` reads `const { authorizedRoot, sourceId } = remote` and sends it on the write-file frame, so it must not be interpreted as a local path.
2. `src/tab/rename-editor.ts:65` `const newPath = path.join(path.dirname(editor.path), trimmed)` places every rename target in the editor's own directory.
3. `src/file-read/policy.ts:97` `const realRoot = canonicalPath(root)` runs at check construction, so a root absent from the local filesystem throws before any rename is attempted.
4. `src/file-read/policy.ts:111` `checkProtectedPath(relative)` expects a path relative to the containment root, which is why the relative computation stays in `refusalReason`.

## Existing functionality

1. `createRequestedTargetCheck` and `checkProtectedPath` in `src/file-read/policy.ts:96` and `:111` already implement containment and protected-name refusal; reuse them with the local root.
2. `renameEditorTab` in `src/tab/rename-editor.ts:52` is the single editor-file rename decision point for both the tab strip and metadata row; changing its root selection covers both callers.
3. `EditorView` in `src/tab/types.ts:138` is the editor payload where the optional local root belongs, alongside the existing source-host fields.
4. `setup` and `authorizedSetup` in `src/tab/rename-editor.test.ts:16` and `:44` already build editors with and without authorization records; extend them for the new cases.

## Implementation steps

1. Add `localRoot?: string` to `EditorView` in `src/tab/types.ts` next to the source-host fields, with a comment stating it is the local containment root and is distinct from the source-host `authorizedRoot`. Checkpoint: `npm --silent run check:diff -- --quiet`.
2. In `src/tab/rename-editor.ts`, rename `refusalReason`'s last parameter to `localRoot`, keep it optional, and keep its `createRequestedTargetCheck(localRoot)` and `checkProtectedPath(path.relative(localRoot, destination))` calls inside the existing guard. In `renameEditorTab`, compute the root as `editor.localRoot ?? (editor.authorizedRoot === undefined ? undefined : path.dirname(editor.path))` and pass that instead of `editor.authorizedRoot`; editors with neither field still skip the check. Do not otherwise change the refusal order or the rename/callback code. Checkpoint: `npm --silent run check:diff -- --quiet`.
3. Extend `src/tab/rename-editor.test.ts`: add the non-local source-host root success case (rename succeeds, source-host root carried forward, `onRenamed` called with both paths), add the escape case using `localRoot`, and repoint the old "outside the authorized root" refusal at `localRoot` so the containment refusal keeps a pinned test. Checkpoint: `npm --silent run check:diff -- --quiet`.
4. Update `product/specs/editor-tab.md` under the rename paragraph to say the containment check uses a local root and a source-host authorization root carried by a remote editor does not block or throw on rename. Checkpoint: `npm --silent run check:diff -- --quiet`.

## Tests

- `src/tab/rename-editor.test.ts` — non-local source-host root: in-root rename succeeds, editor keeps `authorizedRoot`, `onRenamed` called with the old and new paths (requirements 1–3).
- `src/tab/rename-editor.test.ts` — `localRoot` narrower than the editor directory: the target resolves outside and the rename is refused with `Outside the workspace.` while the file, tab, and callback stay untouched (requirement 4).
- `src/tab/rename-editor.test.ts` — existing protected-name, separator/dot-dot, ordinary-editor, and unsaved-editor cases keep passing unchanged (requirements 5–7 and preserved behavior 4–6).
- `src/editor/save.test.ts` and the remote frame tests are not changed; the remote write path is out of scope (requirement 8).

## Out of scope

- No production code assigns `localRoot` or `authorizedRoot`; this change only makes the rename decision safe before a producer is added.
- No edits to `src/editor/save.ts`, the remote file cache, the write-file frame, or their tests.
- No edits to `documentation/user-documentation/` or `documentation/developer-documentation/`.
- No command, flag, or key binding changes, so no `help/` update.

## Verification

- Run `npm --silent run check:diff -- --quiet` after every implementation step, then once more after tests and the spec update; all lint, typecheck, and related tests must be green.
- Run `npx vitest run src/tab/rename-editor.test.ts` and observe the named cases pass; temporarily restoring `editor.authorizedRoot` as the check root makes the new non-local-root case fail with a thrown `ENOENT` or an `Outside the workspace.` refusal, which confirms the regression is pinned by a test.
