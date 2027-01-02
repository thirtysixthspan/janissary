# Wire the MCP open tool to local media

**Complexity: 4/10** — ~20 added lines, 3 files, 6 requirements (p=5.15)

Source plan: `./product/plans/complete/open-media-tabs-over-mcp.md`. This subplan depends on `open-media-tabs-over-mcp-1-reload-image-video-tabs.md`, `open-media-tabs-over-mcp-2-restart-changed-playback.md`, `open-media-tabs-over-mcp-3-split-mcp-authorization.md` and `open-media-tabs-over-mcp-4-decide-local-media-openings.md`.

## Goal

A local harness can call the MCP `open` tool on an image, video or audio file in its own root and see it in the right tab in its group, with the same confirmation an editor open gets, and the tool description and instructions tell the agent that media opens and makes sound.

## Requirements

1. A harness in a local workspace, or a local harness without a workspace clone, can open a media file from its own root. Source requirement 4.
2. A media tab opened this way joins the calling harness's group and takes focus, where the MCP editor tabs already go. Source requirement 6.
3. A successful call answers `Opened <name> in Janissary.`, and only after the tab exists. Source requirement 7.
4. `open` on an `.svg` file opens the image tab through the wiring in this subplan, while `edit` on the same file still reaches its text and `edit` on any other media file is still refused as not a text file. Source requirement 9.
5. The `open` tool description and the MCP instructions say that images, video and audio open in their own tabs, and that video and audio start playing. Source requirement 25.
6. Reopening an already open or changed local media file through MCP focuses the same tab and shows new bytes when the file changed, through the reload and playback rules of `open-media-tabs-over-mcp-1-reload-image-video-tabs.md` and `open-media-tabs-over-mcp-2-restart-changed-playback.md`. Source requirements 19, 20, 21 and 22, local halves, shared with those subplans.

## Design decisions

- Extend the existing `open` tool and answer with text only. Its name, `path` argument, identity check and result wording stay as they are, and media bytes never enter the agent's context.
- In `src/mcp/file/executor.ts`, only the local fall-through after the remote dispatch (Assumption 5) gains the media route. A local call there authorizes the path first with `authorizeFileTarget` from `open-media-tabs-over-mcp-3-split-mcp-authorization.md`, which returns `{ ok: true, path }` or `{ ok: false, reason }` with no `newFile` flag; an `{ ok: false, reason }` refusal is returned unchanged and the media module is never consulted. When the tool is `open`, `isMediaFile(canonicalPath)` on that authorized canonical path — never the requested path, so a link is judged by what it points at — is the routing decision, true exactly when its extension is claimed by an image, video or audio plugin, external-only containers included, by the decision in `open-media-tabs-over-mcp-4-decide-local-media-openings.md`. On that route the executor awaits `openMediaFile(managers, identity.sourceId, canonicalPath)`, with `identity.sourceId` as the calling label, and maps its resolved outcome terminally: `undefined`, meaning the file opened and the calling tab was verified, earns the confirmation of requirement 3, and any resolved refusal or error text is returned as that error, with no fall-through to the editor path. Passing the calling label matters because grouping and focus come from the plugin opener keyed by that origin (Assumptions 3 and 4), not from the executor's editor group parameter. `edit` never takes this route, and a local call on a non-media extension keeps the existing `resolveFileTarget` and `editorOnly` editor path unchanged.
- A harness opens files from its own workspace only. Naming a file in another harness's workspace stays out of scope, so the containment rule `open` enforces today is not widened.
- The remote branch of the executor is not changed here. It gains its media route in `open-media-tabs-over-mcp-9-open-remote-media-over-mcp.md` and reuses the same `openMediaFile`.
- Update the tool description in `src/mcp/file/tools.ts` and the `open` sentence in `src/mcp/instructions.ts` so both say images, video and audio open in their own tabs and video and audio start playing. Keep the literal-path and wildcard wording both places already carry, keep the `notes.md` example, and leave the `edit` description and sentence untouched. Update the `The open and edit tools` and `File target resolution` sections of `product/specs/mcp-server.md` to match.

## Preserved behavior

1. `open` on a text file still opens the plain-text editor in the harness's group and never lands in another tab type. Pinned by `opens a local editor in the calling harness group for a background harness` in `src/mcp/file/tools.test.ts`.
2. A file with a non-media extension that is not text is still refused and never opens a tab. Pinned by `refuses $label as a non-text file` in `src/mcp/file/tools.test.ts`.
3. A file tool still requires the harness's own bearer. A call without that identity must never open a file, media included. Pinned by `refuses a file tool called without a verified scoped identity` in `src/mcp/executor.test.ts`.

## Assumptions

1. Both MCP paths force the text editor today, at `src/mcp/file/executor.ts:85` and `src/mcp/file/executor.ts:123`, `editorOnly: true`.
2. The MCP open context ignores plugin openers today, at `src/mcp/file/executor.ts:44`, `runPluginOpener: () => Promise.resolve()`.
3. A plugin tab joins the group of the tab that asked for it, at `src/tab/openers.ts:194`, `requestedTabGroup(target.tabs, preset?.group, source)`.
4. Opening a plugin tab that already exists only focuses it, at `src/tab/openers.ts:182`, `if (existing) {`, followed by `target.setActiveTab(target.tabs.indexOf(existing))` at `src/tab/openers.ts:183`.
5. A remote harness with no workspace clone returns through the remote branch before the local fall-through, at `src/mcp/file/executor.ts:105`, `if (tab?.remote && !tab.workspaceDir && managers.remote.entryOf(tab.label)) {`, so the local media route belongs below that dispatch and never sees it.

## Existing functionality

1. `isMediaFile` and `openMediaFile(managers, label, file)` from `open-media-tabs-over-mcp-4-decide-local-media-openings.md`, which this wiring calls for the routing decision and the opening respectively.
2. `authorizeFileTarget` from `open-media-tabs-over-mcp-3-split-mcp-authorization.md`, used before the media decision so a link is judged by its resolved target.
3. The calling harness's own root, its workspace clone or the project directory when it has none, at `src/mcp/file/target.ts:20`, `return launch.workspaceDir || projectDir;`, called from `src/mcp/file/executor.ts:111`.
4. The identity gate the media route stays below, at `src/mcp/file/executor.ts:101`, `if (identity === undefined) return { text: FILE_UNAUTHORIZED, isError: true };`.
5. The confirmation wording the media success reuses with the authorized path's basename, at `src/mcp/file/executor.ts:128`, `` `Opened ${path.basename(target.path)} in Janissary.` ``.

## Implementation steps

1. In the local fall-through of `src/mcp/file/executor.ts`, below the remote dispatch, authorize the requested path first with `authorizeFileTarget` and return any `{ ok: false, reason }` refusal unchanged. For an `open` call, let `isMediaFile(canonicalPath)` on the canonical path from its `{ ok: true, path }` result be the routing decision; on a true result await `openMediaFile(managers, identity.sourceId, canonicalPath)` from `open-media-tabs-over-mcp-4-decide-local-media-openings.md`, then answer with its outcome terminally — `undefined` earns the exact confirmation of requirement 3, any resolved refusal or error text is returned as that error, and neither outcome falls through to the editor path. Keep every other local call, `edit` included, on its current `resolveFileTarget` and `editorOnly` path, and change nothing in the remote branch. Update the `open` tool description in `src/mcp/file/tools.ts`, the `open` sentence in `src/mcp/instructions.ts`, and the `The open and edit tools` and `File target resolution` sections of `product/specs/mcp-server.md`. Build and check with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Image, video and audio tabs keep their layout, controls, key bindings and accessible names. The new tab is placed in the calling harness's group and takes focus, exactly as an editor opened by the same tool does. No key binding is added.
2. Video and audio start playing when the agent opens them, as they do for a typed `open`, through the playback behavior in `open-media-tabs-over-mcp-2-restart-changed-playback.md`.
3. A refused call leaves the tabs and focus as they were.

## Tests

- `src/mcp/file/tools.test.ts`: first extend `executorFixture` with a real plugin host on the fixture managers, the way `makeVideoManagers` installs one at `src/open/file-manager.test.ts:469`, `managers.plugins = new TabPluginHost(managers);` — the fixture has no `managers.plugins` today, so no media opener can run through it. Then: a local `open` on each media type reaches its tab in the calling harness's group with the exact confirmation and focus, the audio file queued as the current track in the single audio tab (requirements 1, 2 and 3); the same `open` from a harness tab built without a workspace directory resolves against the launch directory (requirement 1); `open` on an `.svg` opens the image tab and `edit` on it opens the editor (requirement 4); `edit` on a `.png` file is still refused as not a text file (requirement 4); `open` on an `.mkv` file returns the media module's no-in-app-player refusal with no tab opened and no fallback to the editor (the terminal media route in Design decisions); a second open of a changed image shows the new bytes under a new reference in the same tab, and of an unchanged image keeps the same reference in the same tab (requirement 6; the per-type reload rules themselves are pinned by `open-media-tabs-over-mcp-1-reload-image-video-tabs.md` and `open-media-tabs-over-mcp-2-restart-changed-playback.md`).
- `src/mcp/handler-schema.test.ts`: the new `open` sentence replaces the pinned literal in `pins the open and edit file-tool guidance before the web sentence`, with the `edit` sentence and the before-the-web-sentence ordering unchanged (requirement 5). In `src/mcp/file/tools.test.ts`, the `open` tool contract asserts `OPEN_DESCRIPTION` names images, video and audio in their own tabs and video and audio starting to play (requirement 5).

## Out of scope

- Deciding whether a file is playable media and writing its refusals. That is `open-media-tabs-over-mcp-4-decide-local-media-openings.md`.
- Opening a media file from a remote workspace. That is `open-media-tabs-over-mcp-9-open-remote-media-over-mcp.md`.
- Editing media with the `edit` tool, PDF and other non-media tab types over MCP, naming a file in another harness's workspace, and tool options for paused, timed or unfocused opening.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then check against a scratch instance of the app: in a local harness, ask it to call `open` on a PNG, an MP4 and an MP3 in its workspace, and confirm each opens in its own kind of tab beside the harness and that the video and audio start playing. Ask it to overwrite the PNG and call `open` again, and confirm the same tab shows the new picture. Ask it to call `open` on an `.svg` file and confirm the image tab, then `edit` on the same file and confirm the text editor. Call `open` on an `.mkv` file and confirm `open: <name>: no in-app player for .mkv files.`, no new tab, and no outside player starting. A text editor full of errors for the PNG, MP4 or MP3, or an answer of `Not a text file` for any of them or for the `.mkv`, is a failure.
