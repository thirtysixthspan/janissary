# Reload a changed image or video when its tab is reopened

**Complexity: 5/10** — ~55 added lines, 4 files, 6 requirements (p=5.43)

Source plan: `./product/plans/complete/open-media-tabs-over-mcp.md`. This subplan depends on no earlier subplan.

## Goal

When an image or video file is opened again after it changed on disk, the tab that already exists for it shows the new bytes through a fresh payload, and when it did not change, reopening only focuses the tab. This server-side reload rule is what every later route that opens media depends on.

## Requirements

1. If an image or video file changed since its tab last loaded it, opening it again shows the new bytes, for every route that opens it, typed `open` included. Source requirement 20, image and video half.
2. Opening an unchanged image or video again reloads nothing and makes no tab update, so view state and playback position stay as they were. Source requirement 22, image and video half.
3. Opening an image or video that is already open focuses its tab instead of adding a second one. Source requirement 19.
4. An unreadable image or video file has no stamp and never triggers a refresh.
5. The image `edit` presentation and the `save-edit` intent record the current stamp, so the user's own save does not count as a change when the file is opened again.
6. A changed file is served under a new reference, through a fresh registration, so the browser fetches the new bytes instead of reusing the old registration.

## Design decisions

- Detect change with a stamp of the file's size and its modification time rounded to whole milliseconds, recorded by each plugin's `activate` in a map it owns. An unreadable file records no stamp.
- Use one helper in `src/plugins/files.ts` that opens or focuses a file tab and refreshes it when the file changed. It takes the file, the capabilities, the plugin's stamp map, and a function that builds the payload from the resources it is given; the helper supplies the title (the file's basename, as both current callers do) when it creates the tab. It computes the file's current stamp, then calls `openOrFocusTab` once with a factory that builds the payload through that function and records the current stamp if there is one — the host runs that factory only when it creates the tab (Assumption 2), so recording there marks creation exactly. When the factory did not run (the tab already existed) and a current stamp exists that differs from the recorded one, or none is recorded, it records the new stamp and calls `updateTab` once with a freshly built payload. Otherwise it does nothing beyond the focus the opener already performed, and the payload builder is never called on an unchanged reopen, so the file is not registered again.
- Use the helper for the image viewer's inline presentation and for the video opener's inline presentation, behind the video opener's existing `servesContentType` guard so external-only containers still go to the configured player and record no stamp. The image `edit` presentation does not use the helper: it keeps its existing unconditional mode-carrying `updateTab`, so `edit` on an already-open viewer still flips it whether or not the file changed, and only adds stamp recording. Add `updateTab` to the capabilities declared in `src/plugins/video/manifest.ts`, which declares no `updateTab` today while the image and audio manifests do; without the declaration the capability call throws (Assumption 6).
- Register the file again only when it changed. `FileRegistry` never reuses an id, so a fresh registration is enough to make the browser fetch again, with no registry change.
- The image `edit` presentation records the current stamp when it opens the tab, and the `save-edit` intent records it only after `saveImageEdit` has written the file successfully, so a save from inside the viewer is not mistaken for an external change on the next open and a failed save records nothing.
- The server keeps deciding which file a tab shows and when it reloads. Client playback for a new reference is `open-media-tabs-over-mcp-2-restart-changed-playback.md`, not this subplan.

## Preserved behavior

1. A typed `open` on a container the app cannot play still goes to the configured player and never opens a tab from this change. It must never be refused by any MCP-only rule. Pinned by `routes external-only containers without opening a tab` in `src/plugins/video/activate.test.ts`.
2. Opening an image in the viewer for the first time makes no tab update and never switches the tab to edit mode. Pinned by `leaves the viewer presentation free of a mode and of any tab update` in `src/plugins/image/activate.test.ts`.

## Assumptions

1. A plugin tab joins the group of the tab that asked for it, at `src/tab/openers.ts:194`, `requestedTabGroup(target.tabs, preset?.group, source)`.
2. Opening a plugin tab that exists only focuses it and never calls the factory, at `src/tab/openers.ts:182`, `if (existing)`.
3. The image view keeps its edits when the server replaces the payload for the same file, at `web/src/plugins/image/ImageTab.tsx:33`, `[image.mode, image.path]`.
4. The video manifest declares no `updateTab` capability today, in `src/plugins/video/manifest.ts:32`, `capabilities:`.
5. Shared plugin code must live in `src/plugins/files.ts`, because that is the one host file module the plugin import boundary admits, at `src/plugins/files.ts:103`, `because this is the one host file module the`.
6. Calling a capability the manifest did not declare throws instead of acting, at `src/plugins/context.ts:53`, `used capability "${capability}" without declaring it`.

## Existing functionality

1. One dispatch for a resolved path, at `src/open/file-manager.ts:96`, `this.dispatchOpener(label, file, context, options)`.
2. Whether a plugin shows an extension in the app, at `src/plugins/files.ts:79`, `export function servesContentType`.
3. Opener lookup by extension, at `src/openers/index.ts:28`, `export function openerForExtension`.
4. Byte-range serving of an opened file, at `src/open/route.ts:35`, `export async function serveOpenFile`.
5. The `updateTab` capability the image and audio plugins already declare, at `src/plugins/image/manifest.ts:30`, `'updateTab'`.
6. Monotonic file ids that are never reused, so a fresh registration always yields a new reference, at `src/tab/file-registry.ts:3`, `IDs are never reused even after the underlying tab closes`.

## Implementation steps

1. Add the open-or-refresh helper and stamp recording to `src/plugins/files.ts`, use it from the image viewer in `src/plugins/image/activate.ts` and the video opener in `src/plugins/video/activate.ts`, add `updateTab` to `src/plugins/video/manifest.ts`, and record the stamp in the image `edit` presentation and `save-edit` intent. Update `product/specs/image-tab.md` and `product/specs/video-tab.md` with the reload-on-reopen rule — in `video-tab.md` including its sentence that reopening a video focuses its tab without registering a second reference — the already-open image and video sentences in `product/specs/open.md`, and the sentence about an image that is already open in `help/image.md`. Build and check with `$janissary/scripts/run.mjs check-diff`.

## UI design

1. Image and video tabs keep their layout, controls, key bindings and accessible names, and no key binding is added.
2. Reload on reopen keeps the tab in place and focuses it. An image swaps to the new picture and keeps any edits in progress, and its zoom returns to 100% when the tab becomes active, as it does on every tab switch today.
3. A video whose file changed loads the new file under its new reference. Playback restart for that new reference is decided in `open-media-tabs-over-mcp-2-restart-changed-playback.md`.
4. An image or video that did not change is only focused, so view state stays as it was. A file the browser cannot decode shows what it shows today.

## Tests

Extend each file's fake capabilities to model the host the helper relies on: `openOrFocusTab` runs its factory only the first time a key is seen and only focuses it after that, `updateTab` calls are recorded, and `registerFile` mints a new reference on every call, so a changed reopen can be asserted by a different reference. Changed-file fixtures differ in size or carry an explicitly set modification time; no scenario relies on two rewrites landing in different wall-clock milliseconds.

- `src/plugins/files.test.ts`: the open-or-refresh helper records a stamp on create, refreshes once when the file changes, does nothing when it is unchanged, and ignores an unreadable file (requirements 1, 2 and 4).
- `src/plugins/image/activate.test.ts`: reopening a changed image updates the tab with a new reference, reopening an unchanged one makes no update, a reopen after `edit` on a changed file makes no viewer update, and a reopen after `save-edit` makes no update, with one `activate()` result serving the opener and the intent within each such test so the stamp map is shared (requirements 1, 2, 3 and 5).
- `src/plugins/video/activate.test.ts`: reopening a changed video updates the tab with a new reference, and reopening an unchanged one makes no update (requirements 1, 2 and 3).

## Out of scope

- Reloading an audio track, and restarting video or audio playback for a new reference. Those are `open-media-tabs-over-mcp-2-restart-changed-playback.md`.
- Reloading a tab by itself when its file changes on disk. Only opening the file again reloads it.
- Opening any media file over MCP. Those routes reuse this reload rule and land in `open-media-tabs-over-mcp-5-wire-local-media-opening.md` and `open-media-tabs-over-mcp-9-open-remote-media-over-mcp.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then check against a scratch instance of the app: open an image and a video with a typed `open` so each is in its own tab, overwrite each file with a different one and open each again, and confirm the same tabs show the new picture and load the new video with no second tab created. Then open the unchanged image again and confirm no tab update reloads it. The old picture, a second tab, or a reload of the unchanged image is a failure.
