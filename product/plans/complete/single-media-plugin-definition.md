# Define media plugins once below every route

**Complexity: 4/10** — ~22 added lines, 6 files, 5 requirements (p=5.21)

## Goal

Which plugins count as media is currently restated in three forms: `MEDIA_PLUGIN_IDS` in `src/mcp/file/media.ts` for the MCP route, `MEDIA_OPENERS` in `src/open/file-manager.ts` for the opener dispatch, and a hardcoded `video`/`audio` check in `src/play/run.ts`, while `openNavigatorFile` in `src/file/navigator/manager/files.ts` imports `isMediaFile` upward from the MCP layer. Adding or renaming a media plugin would require updating every restatement, and a missed one would silently lose canonical-tab dedupe or navigator cache reuse on that route only. This fix places the one media definition in the opener registry, below the dispatch, MCP, play and navigator routes, and has every route consume it, so the lists cannot disagree.

## Requirements

1. One definition of the media plugin ids, the media declaration lookup for a file, and whether a file is media lives in `src/openers/index.ts`, and no route restates the plugin names; the navigator route no longer imports from `src/mcp/file/media.ts`. Source: the recorded pull-request backlog entry for PR 2898.
2. Classification is unchanged for the current plugins: `image`, `video` and `audio` files (including external-only containers such as `.mkv` and `.wma`) are media, and files owned by the editor, `asciicast`, `pdf`, `markdown` or no opener are not, regardless of extension case. Source: the entry's restatements all name the same three plugins, pinned by `isMediaFile` in `src/mcp/file/media.test.ts`.
3. The opener dispatch canonicalizes a file exactly as today: inline and own-file-edit presentations for a media opener get the canonical spelling, and the editor, external and pinned-opener routes keep the spelling as given. Source: `product/specs/image-tab.md`, `product/specs/video-tab.md` and `product/specs/audio-tab.md` on opening an already-open file by another spelling.
4. `play` canonicalizes exactly the playable media plugins it can reach (`video` and `audio`) as today; a recording played through `asciicast` keeps its spelling, and an image is still refused as not playable before dispatch. Source: `canonicalMediaFile`'s counterpart in `src/play/run.ts` and `product/specs/open.md` on `play`.
5. The MCP media behaviour is unchanged: the declaration, the unplayable refusal through `servesContentType`, the missing and self-referencing fallthroughs, and the navigator's media-`open` cache-reuse gate all answer as today. Source: `product/specs/mcp-server.md` on the open tool and `product/specs/file-navigator-tab.md` on remote trees.

## Design decisions

- Put the definition in the opener registry `src/openers/index.ts`, which every consumer already imports or can import without a cycle, rather than beside `servesContentType` in `src/plugins/files.ts`: that module is the one host file module plugins may import, and pulling the opener registry and catalog into it would drag host opener machinery into every plugin. The registry already resolves an extension to its opener and holds the catalog, so the declaration lookup belongs there.
- Export three things from the registry: a predicate on a plugin id (`isMediaPluginId`), the media declaration lookup for a file (the current private `mediaDeclaration` from `src/mcp/file/media.ts`, moved unchanged in behaviour), and `isMediaFile` as exactly that lookup answering. Keep the id list itself private to the registry module; no caller needs the list, only the answers.
- Move symbols with no forwarding re-export, per the imports guideline: `src/mcp/file/media.ts` drops its own `MEDIA_PLUGIN_IDS`, `isMediaFile` and `mediaDeclaration` and imports the registry answers for its refusals and opening; `src/mcp/file/executor.ts` imports `isMediaFile` from the registry; the media test imports `isMediaFile` from the registry. The dispatch and `play` consume the predicate on the opener or plugin id they already resolved, so they never restate names.
- Preserve each route's current reach of the definition: the dispatch asks about the opener name it selected, `play` asks about the playable plugin it resolved (so `asciicast` stays uncanonicalized and `image` never reaches the check), the MCP route asks about the authorized target, and the navigator asks about the row path for an `open` command only.

## Preserved behavior

1. A media file opened through a link focuses its existing tab or playlist entry instead of duplicating, on the dispatch, MCP, play and navigator routes. Pinned by `opens a video spelled through a link at its canonical target` in `src/open/file-manager.test.ts`, `hands a video and a track spelled through links at their canonical targets` in `src/play/run.test.ts`, and the cross-route cases in `src/mcp/file/tools.test.ts`.
2. A recording played through `asciicast` keeps its resolved spelling. Pinned by `routes a recording into the plugin that owns its type, through the guarded opener path` in `src/play/run.test.ts`.
3. An external-only media container is classified media and refused as having no in-app player, and a missing or self-referencing media target keeps its current refusal. Pinned by `refuses %s, which it classifies as media, with its exact text` and `refuses a self-referencing image link as not a media file and opens nothing` in `src/mcp/file/media.test.ts`.
4. Reopening an unchanged remote media file from the navigator reuses its cached copy, and a non-media file still transfers. Pinned by `reuses an unchanged cached remote media copy instead of transferring and rewriting it` and `still transfers an unchanged remote non-media file opened through the navigator` in `src/file/navigator/manager/files.test.ts`.
5. The editor keeps a symlink's spelling and an external open hands the file as typed to the viewer. Pinned by the editor symlink cases and external-presentation cases in `src/open/file-manager.test.ts`.

## Assumptions

1. The opener registry resolves an extension to the first claiming opener, at `src/openers/index.ts:28`, in `openerForExtension(extension: string)`.
2. The catalog declaration for a media opener is found by plugin id, at `src/mcp/file/media.ts:23`, "`tabPluginCatalog.find((declaration) => declaration.id === opener.name)`".
3. The dispatch special-cases only the `editor` opener name beside its media check, at `src/open/file-manager.ts:134`, "`if (opener.name !== 'editor')`".
4. `play` reaches only playable plugins, at `src/play/run.ts:36`, "`playablePluginForExtension(path.extname(file))`", so `image` is refused before the media check and `asciicast` is the non-media playable plugin.

## Existing functionality

1. `openerForExtension` and `tabPluginCatalog` in `src/openers/index.ts:28` already resolve a file's extension to its opener and hold every declaration; the media declaration lookup reuses both there instead of in the MCP layer.
2. `servesContentType` in `src/plugins/files.ts:152` already answers whether a declaration serves a file's type; the MCP unplayable refusal keeps using it unchanged.
3. `playablePluginForExtension` in `src/openers/index.ts:44` already answers the playable plugin for an extension from the same registry; `play` keeps using it and adds only the shared media predicate beside it.
4. `canonicalPathOrSelf` in `src/file/read/canonical.ts` already canonicalizes with fallback to the given spelling; the dispatch and `play` keep using it, changing only the condition that asks for it.

## Implementation steps

1. In `src/openers/index.ts`, define the media plugin ids once and export `isMediaPluginId`, `mediaDeclaration` (moved from `src/mcp/file/media.ts` with the same opener, id-list and catalog steps) and `isMediaFile` (the declaration lookup answering). Run `$janissary/scripts/run.mjs check-diff`.
2. In `src/mcp/file/media.ts`, remove `MEDIA_PLUGIN_IDS`, `isMediaFile` and the local `mediaDeclaration`, and import `isMediaFile` and `mediaDeclaration` from the registry for `unresolvableMediaRefusal`, `unplayableMediaRefusal` and `openMediaFile`; in `src/mcp/file/executor.ts`, import `isMediaFile` from the registry instead of from `./media.js`. Run `$janissary/scripts/run.mjs check-diff`.
3. In `src/open/file-manager.ts`, delete `MEDIA_OPENERS` and have `canonicalMediaFile` ask `isMediaPluginId(openerName)`; in `src/play/run.ts`, replace the hardcoded `video`/`audio` disjunction with `isMediaPluginId(plugin)`; in `src/file/navigator/manager/files.ts`, import `isMediaFile` from the registry instead of from the MCP layer. Run `$janissary/scripts/run.mjs check-diff`.
4. Update the `isMediaFile` import in `src/mcp/file/media.test.ts` to the registry, and add the agreement cases under Tests pinning the predicate, the file classification, and their agreement for media and non-media plugins. Run `$janissary/scripts/run.mjs check-diff`.
5. No spec or help wording changes: the specs already promise one tab per file by any spelling and the navigator reuse, and no command, flag or key binding changes. Run `$janissary/scripts/run.mjs check-diff`.

## Tests

- `src/openers/index.test.ts` — `isMediaPluginId` answers true for `image`, `video` and `audio` and false for `editor`, `asciicast`, `pdf`, `markdown`, an unknown id and the empty string; `isMediaFile` answers true for a hand-listed image, video and audio file (including uppercase extensions) and false for text, markdown, recording, PDF and unclaimed files, so the predicate and the file classification agree on hand-listed cases and a divergence in either direction fails. These fail against the current split definitions only in that the symbols do not exist in the registry yet; a mutant that removes a plugin from the one list fails the media cases, and a mutant that adds `asciicast` fails the recording case.
- `src/mcp/file/media.test.ts` — classification agreement, unplayable refusals, missing and self-referencing refusals stay green with the import moved to the registry.
- `src/open/file-manager.test.ts`, `src/play/run.test.ts`, `src/file/navigator/manager/files.test.ts` and `src/mcp/file/tools.test.ts` — the preserved-behaviour suites named above stay green unchanged: canonical link opens, recording spelling, external and editor spellings, navigator reuse and non-media transfer, and the cross-route single-tab cases.

## Out of scope

- Adding, removing or renaming a media plugin, and any change to which plugins are media.
- Deciding a file's opener by a link target's extension, remote link resolution, and the other entries recorded in the pull request backlog.
- Exposing the media definition to tab plugins through `src/plugins/files.ts` or the plugin API.

## Verification

Run `$janissary/scripts/run.mjs check-diff` after every step above; all affected suites must pass, including the import-cycle check the diff selection runs for the touched modules. Manual check: in a scratch project, open `clip.mp4` through a link with `open`, then `play` the same file through the link and open it through the MCP `open` tool — exactly one video tab exists; then `play` a `.cast` recording through a link and confirm its tab still shows the recording path as played, not a canonicalized one.
