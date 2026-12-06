# Place MCP editors in the calling harness group without changing the command bar

**Complexity: 5/10** — ~70 added lines across 5 files with 7 requirements and 10 scenarios (p=5.65).

Source plan: `./product/plans/complete/expose-the-existing-open-and-edit-commands-over-mcp.md`. Depends on: `expose-the-existing-open-and-edit-commands-over-mcp-11-register-tools-and-local-execution.md`.

## Goal

Open MCP targets in the local UI only, in the calling harness's group, focused; reuse an existing editor for the same file without discarding a dirty draft, and jump to a requested line without moving a reused editor's caret when no line is given. Move shared file dispatch behind one entry point without changing any command-bar behavior.

## Requirements

1. An MCP open creates an in-app tab in the local UI, in the issuing harness's group, and focuses it. No remote tab or external handoff is created.
2. Calling `open` on an existing text file opens that file in the plain-text editor; calling it on a missing file reports the existing `no such file` reason and opens nothing.
3. Calling `edit` on a missing authorized target opens a clean empty editor whose path is the requested one, with no file on disk until save.
4. Reopening the same file focuses the existing editor instead of creating a second tab, and does not replace its cache bytes, draft or unsaved state.
5. With `line` supplied, a reused editor jumps through the existing line request; with `line` omitted, its caret position is left alone.
6. Every existing sender of `edit` still reaches the same place: a `:line` suffix is forwarded, a missing command-bar file opens a new buffer, and wildcard opens still await sorted matches one at a time.
7. Command-bar opens keep their opener identity: an https target still selects the web opener and is never resolved as a file, PDF reopens keep the same tab identity, and the PDF opener still falls back to the OS default without a named viewer.

## Design decisions

- Use `openEditorTab` at `src/tab/open-editor-tab.ts:14` for every MCP open. It already focuses an existing editor and bumps `lineRequest` only when `line` is present (lines 18–30), so reuse and caret preservation come from one place.
- Pass the calling harness's group to `addEditorTab` through the existing target shape in `src/tab/open-editor-tab.ts:6`, rather than opening with the active tab's placement. New tabs otherwise inherit the active tab's placement, which would put MCP editors in the wrong group.
- Route both the command bar and the MCP executor through a single shared dispatch entry in `src/open/file-manager.ts`, but keep `parseOpen` at `src/commands/open.ts:25` as the only URL classifier and `expandGlob` at `src/open/file-manager.ts:11` as the only pattern expander. The MCP path passes a literal path and never calls either.
- Keep `editResolved` in `src/open/file-manager.ts:78` and the `:line` parse in `src/commands/edit.ts:17` unchanged in behavior; the shared entry only adds a new caller.
- Do not add a new tab type or a new view. The editor view at `src/tab/types.ts:138` already carries `line`, `lineRequest` and `newFile`.

## Preserved behavior

1. Command-bar `open https://example.com` still selects the web opener and never resolves the target as a file. Keep `sets web:true for an https URL target` in `src/commands/open.test.ts` passing.
2. Command-bar wildcard opens still await sorted matches one at a time. Keep `awaits async plugin openers in sorted order across a glob` in `src/open/file-manager.test.ts` passing.
3. Command-bar `edit` still opens a new buffer for a missing file; the MCP file policy must never refuse it. Keep `opens the editor for a new file that does not exist on disk` in `src/open/file-manager.test.ts` passing.
4. Command-bar `edit` still forwards a text editor line suffix. Keep `forwards a target line through to the opened editor view` in `src/open/file-manager.test.ts` passing.
5. Reopening a PDF keeps the same tab identity. Keep `keys a reopen of the same path on that same path` in `src/plugins/pdf/activate.test.ts` passing.
6. The PDF opener still hands off to the OS default with no named viewer. Keep `uses the OS default when no application is configured` in `src/plugins/pdf/activate.test.ts` passing.

## Assumptions

1. `src/tab/open-editor-tab.ts:18` finds an existing editor by `view.path` only when `view.newFile` is false, then focuses it at line 27.
2. `src/tab/open-editor-tab.ts:23` sets `existing.editor.line` and increments `lineRequest` only when `view.line !== undefined`.
3. `src/tab/open-editor-tab.ts:31` calls `addEditorTab(target.tabs, target.activeTab, view)` for a new tab.
4. `src/commands/open.ts:25` `parseOpen` sets `web: true` for a URL scheme or a `page` keyword.
5. `src/open/file-manager.ts:131` reports `open: <file>: no such file` for a missing inline target.

## Existing functionality

1. `src/tab/open-editor-tab.ts:14` `openEditorTab` — focus, dedupe and line-request behavior.
2. `src/tab/creators.ts` `addEditorTab` — the existing placement rule.
3. `src/open/file-manager.ts:78` `editResolved` — the shared command-bar edit route.
4. `src/commands/open.ts:25` `parseOpen` — the single URL classifier.
5. `src/file-navigator/file-operation-result.ts` `INVALID_NAME_REASON` — existing refusal literals.
6. `src/tab/types.ts:138` `EditorView` — the existing editor payload.

## Implementation steps

1. Add the shared open entry in `src/open/file-manager.ts` and have both the command path and the MCP executor from `expose-the-existing-open-and-edit-commands-over-mcp-11-register-tools-and-local-execution.md` call it, leaving `parseOpen` and `expandGlob` call sites untouched. Build and verify with `$janissary/scripts/run.mjs check-diff`.
2. Pass the calling harness's group and the requested `line` through `openEditorTab` in `src/tab/open-editor-tab.ts`, keeping its existing dedupe branch and `lineRequest` bump. Also extend `src/tab/opening-state.ts`, which owns the `TabManager.openEditorTab` method every caller uses: it must accept the group and place it on the target shape, otherwise the MCP file context has no route to `addEditorTab`'s group override. Build and verify with `$janissary/scripts/run.mjs check-diff`.
3. Add the missing-open refusal and the clean empty editor for a missing edit target using `EditorView.newFile`, keeping the existing `registerFile` call so its reference answers 404 until the first save creates the file, as `web/src/editor/useEditorFile.ts:90` describes. Build and verify with `$janissary/scripts/run.mjs check-diff`.
4. Add the command-bar regression tests from Preserved behavior 1–6 and MCP cases in `src/mcp/file-tools.test.ts` and `src/tab/manager.test.ts` for group placement, dedupe and line handling. Also update the fixtures in `src/mcp/executor.test.ts` and `src/mcp/manager-http.test.ts`: they construct a bare `Managers`, so they must supply the shared `openFile` entry the executor now calls, and the executor test that expects `open` to accept a missing nested target must be changed to the new no-such-file refusal from Requirement 2. Build and verify with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. A new MCP tab lands in the calling harness's group and is focused; a repeated open selects the existing editor. With `line` omitted a reused editor keeps its caret; with `line` supplied `useEditorLineJump` moves it through the existing line request.
2. The editor uses the layout and states of `web/src/editor/EditorTab.tsx` with no new component. A missing edit target starts clean with the existing name-field focus flow.

## Tests

- `src/mcp/file-tools.test.ts` and `src/tab/manager.test.ts` — group placement for a background group, dedupe of an existing file, line applied without discarding a dirty draft, missing-open refusal and clean empty editor. Covers requirements 1–5.
- `src/commands/open.test.ts` and `src/open/file-manager.test.ts` — keep `sets web:true for an https URL target`, `awaits async plugin openers in sorted order across a glob`, `opens the editor for a new file that does not exist on disk` and `forwards a target line through to the opened editor view` passing. Covers requirements 6–7.
- `src/plugins/pdf/activate.test.ts` — keep `keys a reopen of the same path on that same path` and `uses the OS default when no application is configured` passing. Covers requirement 7.
- `web/src/editor/EditorTab.test.tsx` — line jump on a reused editor and no caret move without a line. Covers requirement 5.

## Out of scope

- Remote relay, remote cache identity and reopening from a different harness.
- A new editor component or a new tab type.
- Changing the command-bar URL or wildcard rules.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In a scratch project with two harness groups, call `open notes.txt` from the background harness and confirm its editor appears in that group and is focused. Call `open notes.txt` again with `line: 3` and confirm the same tab moves to line 3; call it without `line` and confirm the caret stays. Run the four command-bar smoke commands from Preserved behavior 1–4 and confirm each result is unchanged.
