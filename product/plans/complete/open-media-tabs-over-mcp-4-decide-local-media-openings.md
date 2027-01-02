# Decide local media openings and refusals for MCP open

**Complexity: 5/10** — ~120 added lines, 9 requirements, 22 scenarios (p=5.43)

Source plan: `./product/plans/complete/open-media-tabs-over-mcp.md`. This subplan depends on `open-media-tabs-over-mcp-3-split-mcp-authorization.md`.

## Goal

One module decides, for an already authorized local file, whether it is media the app can show, writes the media refusals, and opens it through the same dispatch a typed `open` uses, reporting the plugin's outcome honestly. Wiring this module into the MCP executor is the next subplan, so nothing observable changes yet.

## Requirements

1. Given a resolved image file, the module opens it in the image tab through `openResolved` without `editorOnly`. Source requirement 1.
2. Given a resolved playable video file, the module opens it in the video tab. Source requirement 2.
3. Given a resolved playable audio file, the module queues it in the single audio tab and makes it the current track, with the same behavior as a typed `open`. Source requirement 3.
4. The type is decided by the extension of the resolved file, ignoring case, so a link is shown by what it points at, and an `.svg` file is playable image media for `open`. Source requirements 8 and 9, decision halves.
5. A container the app cannot play (`.mkv`, `.avi`, `.wmv`, `.flv`, `.mpg`, `.mpeg`, `.wma`) is refused with `open: <name>: no in-app player for <extension> files.` from the extension alone, before the file is opened or even looked for, and no program is started. Here and in requirement 6, `<name>` is the base name of the resolved file and `<extension>` is its lowercased extension, so `CLIP.MKV` is refused as `open: CLIP.MKV: no in-app player for .mkv files.` This refusal takes precedence over requirements 6 and 7: a missing or directory `.mkv` gets this text, not theirs. Source requirement 10.
6. A directory or other non-regular file with a playable media extension is refused with `open: <name>: not a media file.` and opens nothing. Source requirement 11, local half.
7. A missing file with a playable media extension is left to the existing refusal in `openResolved`, which the module calls with `refuseMissing: true`, so its message contains `no such file` and nothing opens. Source requirement 12, local half.
8. When the media plugin is disabled or its opener fails, the module returns the standard plugin failure text, `Tab plugin "<id>" disabled: <error>.`, as an error, and when the opener rejects, it returns the rejection's reason verbatim. Source requirement 24.
9. If the calling harness tab no longer exists after a successful opener outcome, because the opener silently does nothing when the asking tab is gone (Assumption 2), the module answers `File call cancelled.` as an error and claims no tab was opened. A failed or rejected outcome keeps its own text from requirement 8 even when the tab is also gone. Source requirement 7, honest-confirmation half.

## Design decisions

- Add `src/mcp/file/media.ts` exporting three things: `MEDIA_PLUGIN_IDS`, the media plugin list `image`, `video` and `audio` in one constant; `isMediaFile(file)`, true exactly when the resolved file's extension is claimed by one of those plugins, playable or not, so an external-only container still routes here and gets requirement 5's refusal instead of falling through to the editor path in `open-media-tabs-over-mcp-5-wire-local-media-opening.md`; and `openMediaFile(managers, label, file)`, whose precondition is `isMediaFile(file)` and which resolves to the refusal or error text to return, or `undefined` when the file opened and the calling tab was verified below, so the wiring subplan composes the confirmation itself. The module only ever receives the canonical resolved file from `authorizeFileTarget` in `open-media-tabs-over-mcp-3-split-mcp-authorization.md`, so a link is decided by its target's extension without the module ever seeing the link's own name (requirement 4).
- Classification runs in this order, comparing extensions ignoring case on the resolved path. Look up the opener with `openerForExtension` (which lowercases the extension itself); if its name is not in `MEDIA_PLUGIN_IDS` the file is not media. Find that plugin's declaration by id in `tabPluginCatalog`, the catalog the opener registry is built from, and ask `servesContentType(declaration, file)` whether the plugin can show the file in the app; a claimed media id always has a declaration there, and if the lookup ever came up empty the file is treated as not media. Pass the resolved file path, never the bare extension: `servesContentType` takes the extension from the path internally, so handing it `.png` alone would read no extension at all. A claimed extension the declaration serves with no content type (Assumptions 4 and 5) is refused under requirement 5 from the extension alone, before any stat, existence check or opener runs. Only then stat the resolved file: an `ENOENT` or `ENOTDIR` error, the same missing test `missingPath` makes in `src/mcp/file/target.ts:61`, falls through to `openResolved` under requirement 7; any other stat failure, or a target that is not a regular file, is refused under requirement 6.
- The module writes the refusals of requirements 5 and 6 itself, leaves a missing file to `openResolved`, and opens an already resolved file through `OpenFileManager.openResolved` with `refuseMissing: true` and without `editorOnly` (Assumption 3), so the MCP path and the typed `open` share one dispatch and one plugin handler, including focus and the reload rules from `open-media-tabs-over-mcp-1-reload-image-video-tabs.md` and `open-media-tabs-over-mcp-2-restart-changed-playback.md`. It needs no group argument: a plugin tab joins the group of the tab named as the opener's origin (Assumption 6), so the calling tab's label alone carries placement and focus.
- Its open context mirrors the executor's `fileContext` in `src/mcp/file/executor.ts:31` — `note` captures the refusal text locally, `openEditorTab` and `registerFile` delegate to `managers.tab`, and `openExternally` always answers false so no route here can launch an outside program; this refusal is MCP-only, because the module is only reached from MCP wiring in `open-media-tabs-over-mcp-5-wire-local-media-opening.md`, never from typed `open` dispatch — except that its `runPluginOpener` awaits `runOpenerResult` from `open-media-tabs-over-mcp-3-split-mcp-authorization.md`, forwarding the plugin id, presentation and file the opener registry supplied (always `inline` on this route, never `edit` or `external`), with the origin `{ label, command: "open <file>" }`, and records the outcome for the mapping below. That replaces the current no-op opener in the MCP file context (Assumption 1). The context's `openEditorTab` is unreachable on this route, because dispatch hands a media plugin's file to its inline opener and never to the editor branch, so it takes no authorization or group fields.
- After the dispatch settles, outcomes map in this order: a captured note (the missing-file refusal from `openResolved`) is returned as-is; a `failed` outcome becomes `pluginFailureMessage` for that plugin id and error (requirement 8); a `rejected` outcome becomes its reason verbatim; a throw escaping `runOpenerResult` becomes that error's text rather than propagating into the executor. After a successful outcome the module checks `managers.tab.byLabel(label)` and, when the calling tab is gone, answers `File call cancelled.` (Assumption 7) instead of `undefined`, because a plugin opener silently does nothing when the calling tab is gone (Assumption 2), so success alone does not prove a tab exists. The cancelled text is the existing `FILE_CANCELLED` imported from `./executor.js`, read only at call time; do not duplicate the literal in this module.
- No size limit is applied here. A local tab reads its file from disk in byte ranges, as it does for a typed `open`.
- This subplan adds the module and its tests only, editing no existing file. It does not route any executor call through it, change a tool description, or change the identity check.

## Preserved behavior

None found

## Assumptions

1. The MCP open context ignores plugin openers today, at `src/mcp/file/executor.ts:44`, `runPluginOpener: () => Promise.resolve()`.
2. A plugin opener silently does nothing when the asking tab is gone, in `openOrFocusTab` at `src/plugins/context.ts:147`, `managers.tab.tabs.every((tab) => tab.label !== origin.label)`.
3. Both MCP paths force the text editor today, at `src/mcp/file/executor.ts:85` and `src/mcp/file/executor.ts:123`, `editorOnly: true`, which the shared opening function deliberately does not use.
4. `servesContentType` answers false exactly when the declaration's content type for the file's extension is `undefined`, at `src/plugins/files.ts:80`, `declaration.fileExtensions[path.extname(file).toLowerCase()] !== undefined`.
5. The external-only extensions are claimed with no content type, at `src/plugins/video/manifest.ts:19`, `'.mkv': undefined,` and `src/plugins/audio/manifest.ts:25`, `'.wma': undefined,`, while `.svg` carries a type at `src/plugins/image/manifest.ts:20`, `'.svg': 'image/svg+xml',`.
6. A plugin tab joins the group of the tab that asked for it, at `src/tab/openers.ts:194`, `requestedTabGroup(target.tabs, preset?.group, source)`, with the source being the opener origin's tab.
7. The cancelled-call text already exists for the file tools, at `src/mcp/file/executor.ts:16`, `export const FILE_CANCELLED = 'File call cancelled.'`.

## Existing functionality

1. One dispatch for a resolved path, `openResolved` at `src/open/file-manager.ts:83`, reaching `this.dispatchOpener(label, file, context, options)` at `src/open/file-manager.ts:96`; its missing-file refusal at `src/open/file-manager.ts:92`, `` `open: ${file}: no such file` ``, is requirement 7's text.
2. Opener lookup by extension, at `src/openers/index.ts:28`, `export function openerForExtension`, lowercasing the extension at `src/openers/index.ts:29`, `extension.toLowerCase()`.
3. Whether a plugin shows an extension in the app, at `src/plugins/files.ts:79`, `export function servesContentType(declaration: TabPluginDeclaration, file: string)` — declaration first, resolved file path second.
4. The plugin declarations the opener registry is built from, at `src/plugins/catalog.ts:26`, `export const tabPluginCatalog`, looked up by the opener's id the way the by-id map at `src/plugins/opener-adapter.ts:56` does.
5. `runOpenerResult` from `open-media-tabs-over-mcp-3-split-mcp-authorization.md`, mirroring `runCommandResult` at `src/plugins/host/index.ts:83`, returning the `PluginCallOutcome` shapes at `src/plugins/invoke.ts:17`, `{ status: 'ok' }`, `{ status: 'rejected'; reason: string }` and `{ status: 'failed'; error: unknown }`.
6. The standard plugin failure wording, at `src/plugins/failure.ts:20`, `export function pluginFailureMessage`.
7. The cancelled-call text, at `src/mcp/file/executor.ts:16`, `export const FILE_CANCELLED = 'File call cancelled.'`.
8. Whether the calling tab still exists, at `src/tab/manager.ts:119`, `byLabel(label: string): Tab | undefined`.
9. Byte-range serving of an opened file, at `src/open/route.ts:35`, `export async function serveOpenFile`.

## Implementation steps

1. Add `src/mcp/file/media.ts` and `src/mcp/file/media.test.ts`, editing no existing file. In the module, export `MEDIA_PLUGIN_IDS`, `isMediaFile(file)` and `openMediaFile(managers, label, file)` with the contracts and the classification, stat and outcome-mapping order stated in Design decisions: unplayable refusal from the extension alone before any stat, missing playable files falling through to `openResolved`, non-regular playable targets refused as not media, dispatch through `openResolved` with `refuseMissing: true` and no `editorOnly`, the context's `runPluginOpener` awaiting `runOpenerResult` under the calling tab's origin, and the calling-tab existence check after a successful outcome. Do not route the executor through it yet, and do not change a tool description. Build and check with `$janissary/scripts/run.mjs check-diff`, leaving the tree green.

## UI design

1. No new surface yet. The module's openings use the existing image, video and audio tabs with their current layout, controls and key bindings, and a refusal changes no tab or focus.

## Tests

- `src/mcp/file/media.test.ts`, built on the `executorFixture` harness-tab setup in `src/mcp/file/tools.test.ts:161` plus a real `TabPluginHost(managers)` as in `src/open/file-manager.test.ts:469`, so group, focus and plugin activation are the real behaviors: each media type opens its tab in the harness's group with focus, the audio file queued as the current track (requirements 1, 2 and 3); an uppercase extension, and a link whose canonical target is an image passed to the module as that target (requirement 4); `.svg` opens the image tab (requirement 4); every container the app cannot play, `.mkv`, `.avi`, `.wmv`, `.flv`, `.mpg`, `.mpeg` and `.wma`, is refused with its exact text and `runOpenerResult` is never called (requirement 5), including a missing `.mkv`, which still gets the extension-alone refusal; a directory named like an image (requirement 6); a missing playable file refused by `openResolved` with a message containing `no such file` (requirement 7); `isMediaFile` is true for a playable and an external-only extension and false for a text extension (requirements 4 and 5 routing).
- The same test file, with `runOpenerResult` stubbed on the host to return its outcome shapes directly: a failed outcome returns the exact `pluginFailureMessage` text (requirement 8); a rejected outcome returns its reason verbatim (requirement 8); a calling tab removed while a successful opener outcome is in flight returns `File call cancelled.` and no tab is claimed (requirement 9); a failed outcome while the calling tab is also gone returns the failure text, not the cancelled text (requirements 8 and 9).
- Regression scenario, not a preserved-behavior entry of this subplan: `routes external-only containers without opening a tab` in `src/plugins/video/activate.test.ts` continues to pin the typed `open` route to the configured player for an unplayable container. Preserved ownership of that behavior is `open-media-tabs-over-mcp-1-reload-image-video-tabs.md`; this subplan edits no existing file and routes no executor call through the module, so the test must simply keep passing.

## Out of scope

- Routing the MCP `open` tool through this module, and telling the agent in the tool description or instructions that media opens. That is `open-media-tabs-over-mcp-5-wire-local-media-opening.md`.
- Authorizing a path. That split is `open-media-tabs-over-mcp-3-split-mcp-authorization.md`, and this module takes an already resolved file.
- Remote media, deciding a remote type from the requested path, and copying remote bytes. Those are `open-media-tabs-over-mcp-8-copy-remote-media-to-cache.md` and `open-media-tabs-over-mcp-9-open-remote-media-over-mcp.md`.

## Verification

Run `$janissary/scripts/run.mjs check-diff`.

Then read `src/mcp/file/media.ts` against the requirements and confirm that the unplayable refusal is decided from the extension alone before any stat or opener runs, a non-regular playable target is refused as not media, a missing playable file falls through to `openResolved` and is not refused by this module at all, `isMediaFile` is true for an external-only container, and no success is reported when the calling tab is gone. Confirm also that `src/mcp/file/executor.ts` does not import the new module yet and no existing file changed. An opener launched for an unplayable container, a missing `.mkv` answered as missing, or success claimed with no tab, is a failure.
