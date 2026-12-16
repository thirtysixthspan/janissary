# Open a local HTML file in a page tab with `open page <path>`

**Complexity: 6/10** — ~120 added lines across 5 files, 10 requirements, 15 test scenarios (p=6.15)

## Goal

The backlog asks to "support `open page path/to/file.html` to open the file in a janissary web page tab." Today the `page` keyword always treats its target as a web address, so `open page report.html` loads `https://report.html/`. A local HTML file, such as a generated report or exported document, can only be read as source text in the editor. This change lets the `page` keyword name an existing local file and shows the rendered file in a page tab, without exposing the session token or the app's origin to the file's content.

## Requirements

1. `open page <path>` where `<path>` names an existing regular file opens a page tab showing that file rendered as an HTML document ("open the file in a janissary web page tab").
2. A relative path resolves against the tab's working directory, and `~/` and `$root/` expand, the same as every other `open` path.
3. The page tab for a local file is titled with the file's name and shows the file's absolute path in its metadata header.
4. Opening the same local file again focuses the existing page tab instead of opening a second one.
5. `open page <absolute path>` naming no existing file reports `open: <path>: no such file` and opens no tab.
6. `open external page <path>` naming an existing file hands the file to the OS default viewer with the confirmation `Opening <name> in your default browser…`, or `No browser available. The file is at <path>` when the OS cannot open it.
7. The rendered file runs no scripts and is isolated from the app: it is shown in a sandboxed frame whose document never carries the session token.
8. Reload in the metadata header fetches the file from disk again and shows its current content.
9. A page target that does not name an existing file and is not an absolute path keeps today's behavior: `open page slashdot.org` still opens `https://slashdot.org/`.
10. If the file cannot be loaded by the client, the page view shows `Failed to load <name>` instead of a blank frame.

## Design decisions

- The host decides whether a `page` target is a file, because resolving paths against the tab's working directory is the dispatcher's job and the plugin has no access to it. A new `resolvePageTarget` in `src/open/page-target.ts` returns the absolute path for an existing regular file, an error for an absolute path that names no file, and the verbatim target otherwise. URL-shaped targets (`carriesUrlScheme`) skip the file check entirely, so `open https://…` can never become a file.
- The page plugin treats an absolute target as a local file. A web address never begins with `/`, and the host only forwards an absolute target after confirming the file exists (see Assumption 3).
- The local page payload reuses `PagePayload` with one new optional field, `path`. Its `url` holds the served-file reference from `resources.registerFile`, its `domain` holds the file name (the tab title), and the tab is keyed by `path`. The payload schema version stays at 1: page tabs are never persisted (spec `embedded-web-page.md`, "it is not saved and is not restored"), so server and client always agree.
- The client fetches the file's text through `capabilities.resourceUrl(page.url)` and renders it in `<iframe sandbox srcdoc>`. A `srcdoc` document has no URL carrying the token, and an empty `sandbox` gives it an opaque origin with scripts, forms, and popups disabled. It also inherits the app's CSP, which blocks inline scripts and off-origin loads. Serving the file into the frame through `/open/<id>` was rejected: the route sends `frame-ancestors 'none'`, and a framed document would carry the session token in its own URL where page scripts could read and send it.
- No HTTP route, header, or served-file rule changes, so the local-first boundary (Architecture principles §9) is untouched.
- An in-page link click that takes the frame to a web address follows the existing sync path, turning the tab into an ordinary web page tab. The client does not record a local page's reported address as the frame's own, so that transition loads the new address into a fresh frame.

## Preserved behavior

1. A bare address after `page` still routes to the web claimant verbatim; pinned by `src/open/file-manager.test.ts` "routes %s to the web claimant" (`open page example.com` → `example.com`). Regression: a non-file bare address resolved as a path.
2. A pinned command still refuses a `page` target before the web branch; pinned by `src/open/file-manager.test.ts` "refuses %s rather than routing it to the web claimant" (`video page notes.txt`). Regression: `video page notes.html` opening a page tab.
3. Web page tabs still load their address as the iframe `src`; pinned by `web/src/plugins/page/PageTab.test.tsx` "renders an iframe with the page URL as src". Regression: web pages rendered through `srcdoc`.
4. Unviewable schemes are still rejected; pinned by `src/plugins/page/activate.test.ts` "notes %s as invalid instead of opening a tab" (`file:///etc/passwd`). Regression: `open page file:///…` opening a local file.

## Assumptions

1. The web branch receives the expanded target and the tab's working directory: `src/open/file-command.ts:53` `const cwd = managers.tab.workingDirOf(label);` and `:54` `expandUserPath(parsed.target, …)`.
2. A plugin opener's tab factory receives resources that register served files: `src/plugins/files.ts:43` `url: resources.registerFile(file)`.
3. The page plugin is reached only through the web claim: `src/plugins/page/manifest.ts:7` "it is reached only through the web-target claim, which is the `open` command's web branch".
4. Page tabs are not persisted: `product/specs/embedded-web-page.md` "it is not saved and is not restored".
5. The app CSP blocks inline scripts and off-origin images for documents that inherit it: `src/serve-static.ts:15` `script-src 'self'; … img-src 'self'`.

## Existing functionality

1. `carriesUrlScheme` in `src/commands/open.ts:14` decides whether a target is written as a URL; export it for reuse by `resolvePageTarget`.
2. `openFileExternally` in `src/plugins/files.ts:51` hands a file to the OS with the standard confirmation; reuse it for the external presentation with the viewer name `browser`.
3. `capabilities.resourceUrl` in the client plugin API, used by `web/src/plugins/markdown/MarkdownTab.tsx:17`, builds a tokened URL for a served reference; reuse it for the fetch.
4. `usePageFrame` in `web/src/plugins/page/usePageFrame.ts:13` supplies the reload generation; reuse its `key` to refetch a local file on reload.

## Implementation steps

1. Export `carriesUrlScheme` from `src/commands/open.ts`. Add `src/open/page-target.ts` with `resolvePageTarget(target, cwd)` as described in Design decisions, and call it in the web branch of `runOpenCommand` (`src/open/file-command.ts`) after the pinned-opener and no-claimant checks; on an error, note it and return. Build: `$janissary/scripts/run.mjs check-diff`.
2. In `src/plugins/page/shared.ts`, add optional `path` to `PagePayload` and accept it in `isPagePayload`. In `src/plugins/page/activate.ts`, route an absolute target to a local-file branch: inline opens or focuses a tab keyed by the path with title = file name and payload `{ url: reference, domain: name, path }`; external calls `openFileExternally(file, capabilities, 'browser')`. Key `navigate` and `sync` updates on `page.path ?? page.url`. Build: `$janissary/scripts/run.mjs check-diff`.
3. In the client, add `web/src/plugins/page/useLocalPageHtml.ts` that fetches the resource text, refetches when the reload generation changes, and reports loading, loaded, or failed. In `PageTab.tsx`, when `page.path` is set, show the path in the header and as the edit draft, render `<iframe sandbox="" srcDoc>` from the fetched text (or a `Failed to load <name>` message), and skip `followFrame` in the sync callback. Build: `$janissary/scripts/run.mjs check-diff`.

Example transcript:

```
> open page reports/coverage.html      → page tab "coverage.html", header shows /…/reports/coverage.html
> open page /tmp/missing.html          → open: /tmp/missing.html: no such file
> open external page reports/coverage.html → Opening coverage.html in your default browser…
```

## UI design

1. Page tab metadata header: for a local file, the address slot shows the file's absolute path in the same `.page-url` span; double-click edits it like an address.
2. Page tab body: the sandboxed frame fills the same `.page-frame` space. While the file loads the frame is empty; on failure a `.page-frame`-sized message reads `Failed to load <name>`.
3. Tab strip: the tab's name shows the file name, matching how a web page shows its root domain.

## Tests

- `src/open/page-target.test.ts` (new): existing relative file → absolute path (Req 1, 2); missing absolute path → `no such file` error (Req 5); bare address with no matching file → verbatim (Req 9); URL-shaped target matching nothing → verbatim; a directory with the target's name → verbatim.
- `src/open/file-manager.test.ts`: `open page <relative existing file>` routes the absolute path to the web claimant (Req 1, 2); `open page /missing.html` notes `no such file` without calling the claimant (Req 5).
- `src/plugins/page/activate.test.ts`: an absolute target opens a tab keyed by the path with title and payload `{ url, domain, path }` (Req 1, 3, 4); external hands the file to the OS with the file confirmation and the failure message (Req 6); `sync` on a local page snapshots under the path key and does not move it for an `about:srcdoc` address.
- `web/src/plugins/page/PageTab.test.tsx`: a local payload fetches the resource and renders it as `srcdoc` in a frame with an empty `sandbox` and no `src` (Req 1, 7); the header shows the path (Req 3); reload refetches (Req 8); a failed fetch shows `Failed to load <name>` (Req 10).

## Out of scope

- Running scripts in the local file, and loading its relative assets (stylesheets, images, scripts beside the file). Both need a new serving route with its own threat model.
- Typing a local path into the page header's address editor; it is still treated as a web address.
- Restricting the target to `.html`/`.htm` extensions.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Then, in a scratch instance, create `page.html` containing `<h1 style="color:red">Hello</h1><script>document.body.append('ran')</script>` and run `open page page.html`: a page tab titled `page.html` shows a red "Hello" and no "ran"; the header shows the file's absolute path. Run `open page /nope.html` and see `open: /nope.html: no such file`. Run `open page example.com` and see the web page tab open as before.
