# Serve files from a confined directory root

**Complexity: 6/10** — ~188 added lines, 6 existing files and 22 test scenarios (p=6.39)

## Goal

Provide one host-neutral HTTP request handler for both loopback listeners.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: None.

## Requirements

1. Serve stylesheets, images, fonts and modules with their content types from the directory grant. The source specifies “relative references such as `style.css` or `img/chart.png`” (2).
2. Answer `404 Not Found` for traversal or a physical escape. The source says “nothing outside it is reachable” (3).
3. For a directory request, serve a safe regular `index.html` or answer `404 Not Found` without a listing. The settled answer is “index.html if present, else 404” (4).
4. Answer `404 Not Found` for a decoded segment beginning with a dot. The settled answer is “Deny every dotfile and dot-directory” (5).
5. Answer a valid single byte range with `206 Partial Content` and an unsatisfiable range with `416 Range Not Satisfiable`. The source calls for “Remote byte ranges” through the same handler (6).
6. Answer `403 Forbidden` for a non-loopback Host or Origin. The source adopts “loopback bind with Host and Origin checks” (8).
7. Answer `400 Bad Request` for an invalid percent escape, isolate unexpected I/O failure to its request, and send `no-store`, `nosniff`, and `no-referrer` on file responses (source implementation step 1).

Source requirements: 2, 3, 4, 5, 6, 8. The source plan is authoritative for quoted acceptance wording and preserved behavior.

## Design decisions

- Call `originAllowed` before parsing or touching the filesystem. Accept an origin-form URL, strip the query before decoding, and split on literal `/` before decoding each segment once. An invalid escape or decoded NUL is a 400. Refuse decoded dot-prefixed segments and ambiguous encoded separators or backslashes with 404 before joining the path.
- Bind each handler to its listener's canonical directory and the directory identity captured at acquisition. Recheck both before opening bytes so replacing the grant path cannot retarget a running server. The root request resolves through `containedPathOrRoot`. Resolve the target and any directory's `index.html` separately and verify physical containment for each, including symlinks. A missing target, dangling link, denied path, or nonregular file yields 404.
- Deliver bytes and sniff image type through a single validated open file handle. Use non-following, nonblocking file open, confirm that the handle refers to the physically contained regular file, and recheck the root and candidate identity before any response bytes. Refuse a changed candidate and release the handle. Pair the handle with full, ranged, aborted and failed response lifetimes. A pathname check followed by a fresh read on the original path would allow a link replacement to escape the grant.
- Keep the handler on the existing `serveOpenFile` range contract and compute its MIME through `servedContentType` and the shared extension table. File responses carry `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`. The separate origin supplies the frame boundary. The app's CSP would block the scripts and framing the source requests.

## Preserved behavior

1. Source preserved behavior 5. **Loopback Host and Origin guard.** `originAllowed` must still refuse a non-loopback `Host` and a non-loopback `Origin`, and serve listeners must call it unchanged rather than a widened copy. Regression to prevent: a serve-specific relaxation leaking into the app's own guard. Test: `src/security.test.ts` "returns false for a non-loopback host".
2. The app's file route remains token-gated and looks up only registered IDs. Guard against the directory handler granting any new files through the app origin. Test: `src/index.test.ts` “refuses an /open/ request with no token, and 404s an unregistered id with one”.
3. Remote filesystem operations still refuse a missing child under a symlink that leaves its workspace. Guard against weakening the helper's nearest-existing-parent behavior during extraction. Test: `src/remote/serve-file-navigator.test.ts` “refuses a missing child below a symlink that resolves outside the workspace”.
4. The app's opened files keep their catalog-derived content types. Guard against losing plugin types or changing core precedence when moving the lookup. Test: `src/index.test.ts` “serves plugin files with declaration-derived video MIME types”.

## Assumptions

1. `src/security.ts:16` `originAllowed` checks the app's loopback Host and Origin policy.
2. `src/remote/filesystem/path-containment.ts:5` `physicallyContainedPath` may validate the nearest existing ancestor, so it cannot establish HTTP target existence or file kind on its own.
3. `src/open/route.ts:35` `serveOpenFile` currently accesses files by pathname. An additive open-handle path is needed for the directory handler's owned file acquisition.

## Existing functionality

1. `src/open/route.ts:35` `serveOpenFile` handles full, satisfiable and unsatisfiable range responses.
2. `src/serve-static.ts:18` `MIME` supplies the extension table with core precedence over catalog claims.
3. `src/path-containment.ts:39` `containedPathOrRoot` admits the grant root.
4. `src/open/content-type.ts:22` `servedContentType` corrects PNG signatures for image MIME values.

## Implementation steps

1. Move `physicallyContainedPath` into `src/path-containment.ts`, update its only importer `src/remote/filesystem/refusal.ts`, and remove its old module in this checkpoint. Keep the strict root default and nearest-existing-parent behavior for this caller. Add an exact resolver in the shared module that admits the root for HTTP and returns the existing physically contained final path. Move the MIME table with its imports to `src/open/extension-types.ts` behind one extension lookup. Update both lookups in `src/serve-static.ts`, retaining the current lowercasing at the registered-file call site and unchanged extension spelling at the web-bundle call site. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.
2. Add descriptor-aware options to `src/open/route.ts` and `src/open/content-type.ts`, keeping the existing path form and editor policy for app requests. Add `src/directory-server/request-path.ts` for URL and grant validation and `src/directory-server/request.ts` for `createDirectoryRequestHandler`. The factory accepts a validated canonical directory grant and returns a Node HTTP handler. The eventual listener supplies the grant and owns activity observation and socket teardown. The handler keeps one file handle per request, passes it into content sniffing and file response logic, and turns unexpected errors into 500 before headers or closes the response after headers. Name and colocate the handler tests in `src/directory-server/request.test.ts`. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

3. Add the HTTP request behavior section of `product/specs/serve.md` so the response, confinement, and range rules have a functional spec. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## Tests

- `src/directory-server/request.test.ts` mounts the handler over loopback using an ephemeral test listener and a temporary fixture. Cover stylesheet, nested image, module and font responses with exact MIME. Cover root and nested indexes, a missing index with no listing, and refusal when an index symlink targets a file outside the grant (requirements 1–3).
- Cover traversal in raw and decoded paths, dotfile and dot-directory paths, invalid escapes, encoded separators, a direct escaping symlink, and a symlink changed between resolution and open. A contained symlink to a regular file remains usable. Check that a replaced grant root yields 404 and sends no file bytes (requirements 2–4 and 7).
- Cover a single range with correct headers and exact bytes, an unsatisfiable range, foreign Host and Origin, the file headers, abort cleanup, and 500 isolation followed by a healthy request (requirements 5–7).
- Keep `src/index.test.ts`, `src/security.test.ts`, and `src/remote/serve-file-navigator.test.ts` green. Their existing cases pin the compatibility behavior named above.

## Out of scope

The dedicated production listener, port lease, server registry, tab lifecycle and page routing land in later subplans. This checkpoint adds no directory listing, application HTTP route, or MIME dependency.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. In the temporary loopback fixture, request `/` and a range in a fixture asset and confirm 200 and 206 with the expected bytes. Request an escaping `index.html` and a foreign Origin and confirm 404 and 403. Read `src/serve-static.ts` to confirm both existing MIME call sites delegate to the shared table and the token check and app headers still apply. Mounting the new handler on the application's own listener would fail verification.
