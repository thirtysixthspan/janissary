# Share one media definition between classification and declaration lookup

**Complexity: 2/10** — 1 added production line in 1 file, 3 requirements, 5 new agreement scenarios and 12 named preserved tests (p=4.07)

## Goal

Remove the duplicated opener-and-media-list check in `src/mcp/file/media.ts` so that which opener names are media is defined in exactly one place, and a file classified as media can never silently fall through `openMediaFile` because a second copy of the check disagreed. This is the first recorded entry in `product/backlog/pull-request.md` on pull request 2898, quoted in Requirements.

## Requirements

1. The media classification in `isMediaFile` and the media declaration lookup in `mediaDeclaration` share one definition of which opener names are media: the opener lookup from the file extension, the `MEDIA_PLUGIN_IDS` membership test, and the catalog lookup happen in exactly one place in `src/mcp/file/media.ts`, from the recorded entry: "The media classification and the media declaration lookup each repeat the opener-and-id-list check instead of sharing one definition of which opener names are media."
2. A file that `isMediaFile` classifies as media is acted on as media by `openMediaFile`: a playable image, video or audio file opens in its plugin tab, and an external-only container is refused with its exact `no in-app player` text, never returned as the silent `undefined` fallthrough that a divergent second check would produce.
3. The exported surface is unchanged: `MEDIA_PLUGIN_IDS`, `isMediaFile(file)` and `openMediaFile(managers, label, file)` keep their names, signatures and reachable outcomes, and the executor is not wired to the module by this fix.

## Design decisions

- Define `isMediaFile(file)` as `mediaDeclaration(file) !== undefined`, leaving the existing opener lookup, `MEDIA_PLUGIN_IDS` membership test and `tabPluginCatalog` lookup inside `mediaDeclaration` as the single definition, because that lookup is already the declaration half of the classification and the deciding subplan already treats an empty catalog lookup as not media (Assumptions 3 and 4).
- Keep the single definition inside `src/mcp/file/media.ts` with no new module, because the file is well under the 200-line limit and the classification and declaration are one small cohesive module.
- Leave `openMediaFile`'s downstream order untouched: it still refuses a declaration that does not serve the file's content type before any stat, stats only playable files, and maps plugin outcomes exactly as today.
- Add the agreement cases to `src/mcp/file/media.test.ts` with literal file names, plugin ids and refusal texts worked out from the recorded entry and the existing classification matrix, never derived from `MEDIA_PLUGIN_IDS` or from either function under test.
- Change no spec or help file: read `product/specs/open.md#image-plugin-opener`, `product/specs/open.md#video-plugin-opener` and `product/specs/open.md#audio-plugin-opener` directly (anchor-only spec references, with no paraphrase carried into memory), and confirm the fix changes no reachable user-visible behavior those sections describe and routes no executor call through the module yet.
- After publication, reconcile the existing feature-map location fact for this module in place at the published commit under the trusted handoff: preserve its title and its `Producer: build-a-feature` and `Plan: product/plans/ready/open-media-tabs-over-mcp.md` lines, update only its `SHA:` line and fact wording to the shared definition, and count creates separately from that update.

## Preserved behavior

1. Classification answers stay the same for every extension in the matrix, including `.svg`, external-only `.mkv` and `.wma`, and the false rows for text and archive extensions; the regression that must never occur is a playable or external-only media extension answering false, or a text extension answering true, pinned by `answers %s as media=%s` and `decides by the extension ignoring case` in `src/mcp/file/media.test.ts`.
2. Playable openings stay the same: a resolved image opens the image tab, a playable video opens the video tab, and a playable audio file is queued as the current track in the single audio tab, each in the calling harness tab's group with focus; the regression that must never occur is a playable media file answering the silent `undefined` with no tab or opening in an editor tab, pinned by `opens a resolved image in the image tab in the harness group with focus`, `opens a resolved video in the video tab in the harness group with focus` and `queues a resolved audio file as the current track in the single audio tab` in `src/mcp/file/media.test.ts`.
3. External-only refusals stay the same: `.mkv`, `.avi`, `.wmv`, `.flv`, `.mpg`, `.mpeg` and `.wma` are refused from the extension alone with the exact `no in-app player` text and no opener call, including a missing `.mkv` and an uppercase `CLIP.MKV`; the regression that must never occur is an external-only container being opened, started in another program, or answered as missing instead of refused, pinned by `refuses a %s container from its extension alone and never calls the opener`, `refuses CLIP.MKV with the lowercased extension in the exact text` and `still refuses a missing .mkv from its extension alone, not as missing` in `src/mcp/file/media.test.ts`.
4. Non-regular and missing playable handling stays the same: a directory named like an image is refused as not a media file and a missing playable file falls through to the `no such file` refusal with nothing opened; the regression that must never occur is either case opening a tab or losing its refusal wording, pinned by `refuses a directory named like an image as not a media file` and `leaves a missing playable file to the no such file refusal and opens nothing` in `src/mcp/file/media.test.ts`.
5. Plugin outcome mapping stays the same: a failed outcome returns the standard plugin failure text, a rejected outcome returns its reason verbatim, a throw returns its error text, and a successful outcome with the calling tab gone answers `File call cancelled.` while a failed outcome with the tab gone keeps the failure text; the regression that must never occur is success being claimed with no calling tab or a failure being rewritten as cancellation, pinned by `returns the standard plugin failure text for a failed outcome` and `answers File call cancelled when the calling tab is gone after a successful outcome` in `src/mcp/file/media.test.ts`.

## Assumptions

1. The media list is the single exported constant at `src/mcp/file/media.ts:14`, `export const MEDIA_PLUGIN_IDS: readonly string[] = ['image', 'video', 'audio'];`.
2. Both checks exist today at `src/mcp/file/media.ts:16`, `export function isMediaFile(file: string): boolean {`, and `src/mcp/file/media.ts:21`, `function mediaDeclaration(file: string): TabPluginDeclaration | undefined {`, each calling `openerForExtension(path.extname(file))` and testing membership in that constant.
3. A plugin opener is built from a catalog declaration, at `src/openers/index.ts:16`, `export const pluginOpeners: Opener[] = createPluginOpeners(tabPluginCatalog, coreOpeners);`, and at `src/plugins/opener-adapter.ts:23`, `name: declaration.id,`, so an opener named `image`, `video` or `audio` always has the matching declaration in `tabPluginCatalog` at `src/plugins/catalog.ts:26`.
4. The deciding subplan's classification order already settles the empty-lookup edge as not media, at `product/plans/complete/open-media-tabs-over-mcp-4-decide-local-media-openings.md:26`, `if the lookup ever came up empty the file is treated as not media`.
5. The module is not wired into the executor at this head: `src/mcp/file/executor.ts` contains no `openMediaFile` call, so changing only the module's internal sharing changes no executor route in this fix.

## Existing functionality

1. Opener lookup by extension, at `src/openers/index.ts:28`, `export function openerForExtension`, lowercasing the extension itself, reused unchanged by the single remaining definition.
2. The catalog the opener registry is built from, at `src/plugins/catalog.ts:26`, `export const tabPluginCatalog`, whose declaration for the opener id the single remaining definition looks up.
3. Whether a plugin serves a file in the app, at `src/mcp/file/media.ts:33`, `if (!servesContentType(declaration, file)) {`, downstream of the declaration and untouched by this fix.

## Implementation steps

1. In `src/mcp/file/media.ts`, redefine `isMediaFile(file)` to answer from `mediaDeclaration(file)`, deleting its own `openerForExtension(path.extname(file))` lookup and `MEDIA_PLUGIN_IDS.includes(opener.name)` test so those steps and the catalog lookup remain only inside `mediaDeclaration`; keep every export, signature and every later line of `openMediaFile` unchanged, and remove no import that the remaining definition still uses. Build and check with `$janissary/scripts/run.mjs check-diff`, and with `npm --silent run check:diff -- --quiet` per the work task, fixing any failure before the next step.
2. Re-read `src/mcp/file/media.ts` and confirm by literal search that `openerForExtension` and `MEDIA_PLUGIN_IDS.includes` each occur only in the single remaining definition, that `isMediaFile` contains neither, and that no comment was added. Build and check with `$janissary/scripts/run.mjs check-diff`, and with `npm --silent run check:diff -- --quiet` per the work task, fixing any failure before the next step.

## Tests

- One new agreement suite in `src/mcp/file/media.test.ts` ties classification to opening for each media plugin: for a literal playable image, playable video and playable audio file it expects `isMediaFile(file)` to be `true`, `openMediaFile` to resolve `undefined`, and the matching plugin tab to open (requirement 2); for a literal external-only video container and external-only audio container it expects `isMediaFile(file)` to be `true`, the exact `no in-app player` refusal text, and no plugin tab (requirement 2). A version whose declaration lookup alone dropped one plugin id would classify that file as media yet fall through silently, failing its case while the literal expectations stay independent of the code.
- The preserved-behavior entries above name the existing tests in the same file that must keep passing unchanged, covering the full classification matrix, case-insensitivity, each playable opening, every external-only refusal, the directory and missing cases, and the plugin outcome mapping (requirements 2 and 3).

## Out of scope

- Wiring the MCP executor through `isMediaFile` or `openMediaFile`, remote media opening, and any tool-description or instruction wording; those are later subplans on this pull request.
- The other recorded entries in `product/backlog/pull-request.md`, including the non-media fallthrough case for `openMediaFile` and the remaining stat-error branches, which stay in the backlog untouched.
- Any spec, help or documentation text change, and any change to `servesContentType`, the opener registry, or the plugin catalog.

## Verification

Run `$janissary/scripts/run.mjs check-diff` and `npm --silent run check:diff -- --quiet`, then read `src/mcp/file/media.ts` and confirm the opener lookup, the media-list membership test and the catalog lookup occur in exactly one place and that `isMediaFile` is defined from that place. Then run the agreement cases in `src/mcp/file/media.test.ts` through the diff check: for each classified media file the visible failure would be a silent `undefined` with no tab for a playable file, or an opener call instead of the exact refusal for an external-only container. Confirm also that `product/specs/open.md` and `help/` needed no edit because no reachable behavior changed.
