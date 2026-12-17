# Route served files through their loopback page URLs

**Complexity: 6/10** — ~80 added lines, 7 requirements and 20 test scenarios (p=5.85)

## Goal

Open served files as ordinary HTTP pages while retaining the current unserved page behavior.

Canonical source: `product/plans/complete/serve-command.md`.

Dependencies: `serve-command-3-index-directory-servers.md`, `serve-command-4-own-directory-server-lifecycle.md`, `serve-command-6-expose-directory-server-capabilities.md`, `serve-command-8-publish-local-serve-command.md`.

## Requirements

1. Open local covered file URLs inline or externally, choosing deepest coverage (19–20).
2. Keep existing unserved local page behavior (21).
3. Open generated URLs through the existing inline and OS paths (22).
4. Name the page by served file or directory without changing URL identity (23).
5. Allow inline/adjacent scripts, fonts and modules in the ordinary HTTP frame (9).
6. Keep the page open after stop and let later requests fail (24).

Source requirements: 9, 19, 20, 21, 22, 23, 24. The source plan is authoritative for quoted acceptance wording and preserved behavior.

## Design decisions

- Only after `resolvePageTarget` returns an existing absolute local file, resolve its physical path and call the manager's `servedLocalUrl` query over `DirectoryServerRegistry.findCovering` in the local scope. A race that makes realpath fail continues through the existing local presentation. Any remote-origin path continues through its current route until checkpoint 17. Substitute the URL before handing the target to the page plugin for inline and external presentation. Keep bare addresses, absolute missing-file errors, and ordinary open dispatch on the existing paths.
- Grant `servedFileName` to the page activation. Apply the lookup in the resolver shared by opener, navigate and sync. Preserve the normalized URL as the tab identity and keep the full URL in its editable header. Apply the title to inline open and both address-change routes, and to the success confirmation of the existing external path. Preserve the same-address identity for explicit URL and file-path invocations. After stop leave the mounted document in place and let subsequent requests fail normally.

## Preserved behavior

1. Source preserved behavior 1. **Local page outside served directories.** `open page <path>` on a file in no served directory must still render the file in the script-free sandboxed `srcdoc` frame fed from its registered reference. Regression to prevent: a file outside every served directory loading from a server URL, or its frame gaining `allow-scripts`. Test: `web/src/plugins/page/PageTab.test.tsx` "renders the fetched file in a sandboxed frame with no address of its own".
2. Source preserved behavior 2. **Bare address stays a web page.** `open page slashdot.org`, with no file of that name, must still open `https://slashdot.org`. Regression to prevent: the served-directory lookup turning a bare address into a path or an error. Tests: `src/open/page-target.test.ts` "passes a bare address with no matching file through verbatim"; `src/plugins/page/activate.test.ts` "supplies a default https scheme for a bare address".
3. Source preserved behavior 3. **Missing absolute path error.** `open page /no/such.html` must still reply `open: /no/such.html: no such file`. Regression to prevent: the served-directory lookup answering a missing file with a server URL that then 404s. Test: `src/open/page-target.test.ts` "refuses an absolute path that names no file".
4. Source preserved behavior 4. **Page tab de-duplication.** Opening an address a page tab already shows must still focus that tab, including a served URL opened twice. Regression to prevent: a served page opening a duplicate tab. Test: `src/plugins/page/activate.test.ts` "opens a tab keyed by the normalized address and titled with its root domain".

## Assumptions

1. `src/open/file-command.ts:71` `resolvePageTarget` runs before web opener dispatch.

## Existing functionality

1. `src/plugins/page/activate.ts:22` `rootDomain` supplies the default display name.
2. `src/plugins/page/manifest.ts:18` `capabilities` declares the page activation's grants.
3. `web/src/plugins/page/PageTab.tsx:116` `LocalPageFrame` handles payloads with local paths and the sibling HTTP iframe handles URL payloads.

## Implementation steps

1. In `src/open/file-command.ts`, preserve the pinned-opener refusal, claimant lookup and `resolvePageTarget` result contract. Query `managers.directoryServers` only for the existing regular file from a local tab. Route its encoded served URL through the same `context.runPluginOpener` dispatch. Add `servedLocalUrl` to `src/directory-server/manager.ts` as the host-only covering-file URL reader over its registry. Add `servedFileName` to `src/plugins/page/manifest.ts` and pass capabilities to `resolve` at its opener and `navigate` call sites in `src/plugins/page/activate.ts`. The current `PageTab` URL-frame branch needs no payload or client registry change. Update `product/specs/open.md` and `product/specs/embedded-web-page.md` together. Run `$janissary/scripts/run.mjs check-diff` for this checkpoint.

## UI design

1. Open a fixture at `site/index.html` in a page tab. Its strip name is `index.html`, the editable header shows the loopback URL, and script, font and module assets load. The external form confirms `Opening index.html in your browser…`. After stop the tab stays and a reload fails.

## Tests

`src/open/file-command.test.ts` drives the host web branch for deepest coverage, physical escape from a grant, direct URL, pinned refusal, no servers, explicit external and unserved fallback. Keep the named `src/open/page-target.test.ts` and `web/src/plugins/page/PageTab.test.tsx` cases passing. Update the capability fixture in `src/plugins/page/activate.test.ts` and add served root and file names, escaping, external success and failure, normalized URL deduplication, navigation and sync. Update relevant `src/open/file-manager.test.ts` host fixtures with the empty directory-manager seam. In the scratch browser verify scripts, fonts and modules from the HTTP frame and a failed reload after stop.

## Out of scope

Remote file-path routing lands in checkpoint 17. Local file registration, client payload shape, and the existing isolated-frame policy retain their current contracts.

## Verification

Run `$janissary/scripts/run.mjs check-diff`. Use the source fixture in a scratch instance. Open it inline and externally, try the generated URL and a second open, stop the server, and reload. Verify a neighboring unserved file still gets the isolated frame.
