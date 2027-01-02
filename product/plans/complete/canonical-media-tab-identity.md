# Open one media file by any spelling in one tab

**Complexity: 5/10** — ~30 added lines, 3 files, 8 requirements (p=5.43)

## Goal

The same local image, video or audio file opened through the MCP `open` tool and through a typed or file-navigator route gets one tab (or one audio playlist entry) even when the routes spell its path differently, such as through a symbolic link or a symlinked directory. Today the MCP route opens the canonical target while the typed and navigator routes keep their resolved spelling, and the media plugins key tabs and playlist entries on that exact string, so the second open creates a duplicate instead of focusing or jumping to the existing one.

## Requirements

1. Opening an image through the MCP route and then through a typed route under a different spelling of the same file focuses the existing image tab instead of opening a second one, and the reverse order does the same. Source: the recorded pull-request backlog entry for PR 2898 and `product/specs/image-tab.md` — "Opening an image that is already open focuses its existing tab instead of opening a second one."
2. Opening a video through both routes under different spellings focuses the existing video tab instead of opening a duplicate, in either order. Source: the same entry and `product/specs/video-tab.md` — "Opening a video that is already showing in a video tab focuses that tab instead of opening a duplicate."
3. Opening an audio file through both routes under different spellings jumps to its existing playlist entry instead of queueing it again, in either order. Source: the same entry and `product/specs/audio-tab.md` — "Opening a file the queue already holds jumps to it rather than queueing it twice."
4. A changed image or video file reopened under a different spelling refreshes its existing tab with the new bytes, and a changed audio track replaces its queued entry at the same position, exactly as a reopen under the original spelling does. Source: the entry's duplicate-tab harm and the changed-file promises in the three tab specs.
5. `edit` on an image already open under a different spelling focuses that tab and flips it to the editor instead of opening a second tab. Source: `product/specs/open.md` — "The tab is keyed on the file path exactly as the viewer is, so `edit` on an image that is already open focuses that tab and flips it."
6. `play` on a video or audio file already open under a different spelling reaches the existing tab or playlist entry. Source: `product/specs/open.md` on `play` — "the same opener runs" as for `open`.
7. The file navigator's plain activation, which reaches the same dispatch as a typed `open`, dedupes the same way. Source: the entry, which names the navigator route alongside the typed route.
8. A media file that cannot be canonicalized (missing, a broken or self-referencing link, or another realpath failure) keeps its current handling: the existing refusal or fallback spelling and messages are unchanged and no tab is created or lost by the canonicalization attempt. Source: the entry's scope is spelling differences for a file that opens; the MCP refusals for missing and self-referencing targets are pinned behaviour in `product/specs/mcp-server.md`.

## Design decisions

- Canonicalize at the one dispatch every media open already shares, `OpenFileManager.openResolved`'s opener dispatch, rather than at each route. The typed command, its glob branch, plugin commands through `openClaimedFiles`, the navigator's materialized open, and the MCP `openMediaFile` all arrive there, so one rule makes them agree — the dispatch's own comment already states that the two callers must not disagree about what a path means. Canonicalizing in `runOpenCommand` and `openMaterialized` as well would duplicate the rule and still miss the glob, `play` and `edit` routes.
- Canonicalize only for the inline presentation of the three media plugins (`image`, `video`, `audio`). The tab identity problem exists only there: the editor intentionally keeps a symlink's spelling so retargeting the link reloads (see Preserved behavior 1), and an external open creates no tab to duplicate. The MCP route already canonicalizes, so its media opens are unchanged and idempotent under the new rule.
- Fall back to the spelling as given when canonicalization fails. A present file canonicalizes; anything else keeps today's path, so missing-file notes, self-referencing-link refusals and plugin unknown-size handling are untouched.
- Give `edit` the same treatment for the image plugin only, in `editResolved`, so the editor presentation joins the viewer's tab identity. PDF and SQL edit presentations are out of scope (see Out of scope).
- Give `play` the same treatment for the `video` and `audio` plugins, whose tabs it can reach. Recordings played through the asciicast plugin keep their spelling.
- Report the canonical location in media tab payloads, matching what the MCP route already reports ("read and reported at the file's real location", `product/specs/mcp-server.md`). A link opened from the typed or navigator route therefore shows the target's name and location, as an MCP open of the same link already does.

## Preserved behavior

1. A text file opened through a symlink keeps the link's spelling and reloads when the link is retargeted; the regression to avoid is an editor tab following the old target instead. Pinned by the editor symlink cases in `product/specs/editor-tab.md` § "A file opened through a symlink" and their tests under `src/editor/`.
2. An external open of a media file hands the file as typed to the configured or default viewer and confirms with that name; the regression to avoid is a confirmation naming a different file than the user typed. Pinned by the external-presentation cases in `src/open/file-manager.test.ts` and the image plugin's external opener tests.
3. A missing media target is still refused before dispatch with the typed spelling in `open: <file>: no such file`, and a self-referencing MCP media link is still refused as not a media file; the regression to avoid is a canonicalization throw replacing those answers. Pinned by `leaves a missing playable file to the no such file refusal and opens nothing` and `refuses a self-referencing image link as not a media file and opens nothing` in `src/mcp/file/media.test.ts`.
4. MCP media opens still report the canonical target path and open a link by the file it points at. Pinned by `judges a link by the media file it points at` in `src/mcp/file/tools.test.ts`.
5. Reopening an unchanged image or video under its original spelling still only focuses its tab, and a changed file still refreshes it once. Pinned by the reopen cases in `src/plugins/image/activate.test.ts`, `src/plugins/video/activate.test.ts` and `src/plugins/files.test.ts`.
6. The navigator's local edit and edit-as-text routes still hand the resolved path to the editor dispatch unchanged. Pinned by `opens a local file for edit in a tab of its own` and `bypasses the normal edit action when the chooser requests a plain-text edit` in `src/file/navigator/manager/files.test.ts`.

## Assumptions

1. `openResolved` is the one dispatch for an already-resolved literal path, at `src/open/file-manager.ts:83` — "`openResolved(`".
2. The MCP local route passes `authorizeFileTarget`'s canonical path to `openMediaFile`, at `src/mcp/file/executor.ts:145` — "`isMediaFile(authorized.path)`".
3. The image and video plugins key tabs on the file string they are handed, at `src/plugins/image/activate.ts:41` — "`openOrRefreshFileTab(file,`", and the audio plugin matches queued tracks by exact path, at `src/plugins/audio/playlist.ts:18` — "`entry.path === track.path`".
4. A `play` target that exists is dispatched by `runOpener` with the resolved spelling, at `src/play/run.ts:37` — "`managers.plugins.runOpener(plugin, 'inline', file,`".

## Existing functionality

1. `canonicalPath` in `src/file/read/canonical.ts:5` — "`realpathSync.native`" — is the host's one canonicalization, already used by the MCP target authorization; reuse it behind a fallible wrapper beside it.
2. `dispatchOpener` in `src/open/file-manager.ts:105` already selects the opener by extension and special-cases the editor name; the media names (`image`, `video`, `audio`) belong beside that check.
3. `MEDIA_PLUGIN_IDS` in `src/mcp/file/media.ts:14` already names the three media plugins for the MCP route; the dispatch rule uses the same three names. Importing that module from the dispatch would cycle through the open-file manager it serves, so the dispatch keeps its own name check as it already does for `editor`.
4. The navigator's local open reaches the dispatch through `managers.openFile.run` in `openMaterialized` at `src/file/navigator/manager/files.ts:149`, and its edit route reaches `editResolved`; neither needs a change of its own once the dispatch canonicalizes.

## Implementation steps

1. Add a fallible canonicalization helper beside `canonicalPath` in `src/file/read/canonical.ts` that answers the canonical path or, on any failure, the path as given. Run `$janissary/scripts/run.mjs check-diff`.
2. In `dispatchOpener` in `src/open/file-manager.ts`, canonicalize the file for the inline presentation when the selected opener is `image`, `video` or `audio`, before handing it to the opener; leave the external presentation, the pinned-opener refusal and the editor fall-through on the given spelling. In `editResolved`, canonicalize the same way when the editing opener is `image`. Run `$janissary/scripts/run.mjs check-diff`.
3. In `runPlay` in `src/play/run.ts`, canonicalize the resolved file when the playable plugin is `video` or `audio` before calling `runOpener`. Run `$janissary/scripts/run.mjs check-diff`.
4. Update the affected test expectations to the canonical (real) path where a behaviour above intentionally changes the reported location, and add the cross-route tests named under Tests. Run `$janissary/scripts/run.mjs check-diff`.
5. Extend the specs listed under Tests with one sentence each on a differently-spelled open focusing the existing tab or entry. No help page changes: no command, flag or key binding changes.

## Tests

- `src/mcp/file/tools.test.ts` — cross-route dedupe through the real executor and dispatch: MCP-open then typed-open of one image through a symlink focuses one image tab (and the reverse order); the same pair for a video; MCP-open then typed-open of one audio file through a symlink leaves one playlist entry and makes it current (and the reverse order). These fail before the fix (two tabs or two entries) and pass after.
- `src/open/file-manager.test.ts` — a typed `open` of a media file through a symlinked directory or link file opens its tab at the canonical target path, and a second typed open under the real spelling focuses the same tab; existing typed media expectations move to the canonical path.
- `src/play/run.test.ts` — `play` of a video and of an audio file through a link dispatches the canonical target to the plugin; existing video and audio expectations move to the canonical path.
- `src/mcp/file/media.test.ts` — the tab-path expectation moves to the canonical path for files opened through the dispatch; the missing-file and self-referencing-link refusals stay pinned unchanged.
- Preserved-behaviour suites named above keep passing unchanged: editor symlink handling, external confirmations, MCP link judging and refusals, plugin reopen refresh, and the navigator edit routes.

## Out of scope

- PDF, markdown and other plugin tabs keyed by path, and editor tabs: the entry names local media files and the MCP media route, and the editor's symlink spelling is deliberate (Preserved behavior 1).
- Deciding a typed open's opener by a link target's extension (for example `open shortcut.txt` where the link points at a PNG): typed dispatch by the written extension is the behaviour `product/specs/open.md` states, and the MCP route's target-based judging is its own pinned rule.
- Remote media files: a remote link cannot be resolved on this machine, and the remote route already converges on the shared local cache path through the same dispatch.
- The other entries recorded in the pull request backlog.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after every step above; all affected suites must pass. Manual check: in a scratch project with `photo.png` and a `alias.png` link to it, type `open alias.png`, then have a harness call the MCP `open` tool on `photo.png` — exactly one image tab exists and is focused, its location reads the real `photo.png` path, and neither order of the two opens adds a second tab. Repeat with a `clip.mp4` link for one video tab and a `song.mp3` link for one playlist entry; the visible failure is a second tab or a second playlist row for the same file.
