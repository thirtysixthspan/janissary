<!-- This file is for maintaining work items tied to a pull request and lives on a pull request's own branch while that pull request is open. It should be empty on master, holding no more than this comment and the heading. -->

# pull-request

* Bind each directory file handle to the granted directory throughout resolution.

Existing Issue: `openDirectoryRequestFile` checks pathname containment and compares file identities in separate filesystem operations, while `O_NOFOLLOW` applies only to the final component. Severity: 9/10

Existing Risk: 8/10 - A concurrent change to ancestor directories can invalidate the containment decision while the handler acquires or verifies its file handle, risking disclosure of files outside the grant.

Proposal Risk: 3/10 - A platform that cannot guarantee confined resolution may decline a directory grant or a symlink it could previously serve.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2651 "bind directory file opens to the granted root". In `src/directory-server/request-path.ts`, make containment a property of the open operation by resolving under a stable directory handle with platform facilities that enforce confinement during traversal. Fail closed where that guarantee is unavailable. Apply the same rule to index resolution, and keep sniffing and streaming on the verified regular-file handle. In `src/directory-server/request.test.ts`, verify the refusal and handle cleanup contracts through deterministic filesystem fakes, and preserve contained symlink and nested index behavior where the platform can enforce it.


* Require request authorization before a directory handler reads its grant.

Existing Issue: `createDirectoryRequestHandler` checks loopback Host and Origin alone and has no authorization input for the listener that will expose it. Severity: 8/10

Existing Risk: 8/10 - A listener using the handler directly can serve granted content to unrelated callers that pass the loopback header check.

Proposal Risk: 3/10 - The authorized viewer could lose access to nested assets if its authorization is scoped too narrowly.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2651 "require authorization at the directory request boundary". Make `src/directory-server/request.ts` require an authorization check before opening a file, alongside the existing Host and Origin checks. Define the listener contract so the authorized viewer can fetch nested assets without exposing authorization material in served URLs or referrers. In `src/directory-server/request.test.ts`, verify an unauthorized request with otherwise valid headers opens no file and an authorized request still serves an index and its assets. Keep the foreign-header checks and describe the ingress contract in `product/specs/serve.md`.


* Canonicalize directory URLs before serving their index pages.

Existing Issue: `parseDirectoryRequestPath` drops the trailing-slash distinction and the handler serves the same index at a nested directory URL with or without a slash. Severity: 6/10

Existing Risk: 6/10 - A browser opening a nested directory without a trailing slash resolves relative links, scripts, and styles against the parent directory.

Proposal Risk: 2/10 - Callers reaching a slashless directory must follow one redirect before reading the index.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2651 "canonicalize nested directory index URLs". Carry the directory-index result from `src/directory-server/request-path.ts` to `src/directory-server/request.ts` and redirect slashless directory URLs to a canonical same-origin path built from validated segments. Preserve the query and keep missing indexes at 404. Add assertions in `src/directory-server/request.test.ts` for the redirect, the asset reached relative to its destination, and the existing slash-terminated index response. Document the redirect in `product/specs/serve.md`.


* Return an error status when the first file read fails.

Existing Issue: `streamOpenFile` calls `writeHead` before any bytes are read, so the first stream read failure bypasses the directory handler's 500 response. Severity: 5/10

Existing Risk: 5/10 - A read failure on an otherwise valid file appears to the caller as a dropped connection even when no response bytes have been sent.

Proposal Risk: 2/10 - Waiting for the first chunk adds bounded work before the response starts and must preserve cleanup on disconnect.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2651 "return 500 on initial directory file read failure". In `src/open/route.ts`, keep the descriptor-backed response uncommitted until the first read succeeds and let `src/directory-server/request.ts` handle an initial read error. Keep abort handling and tear down the response on errors after streaming starts. Extend `src/directory-server/request.test.ts` with controlled read failures at both points and confirm a subsequent request succeeds. Preserve the existing `/open` path behavior in `src/open/route.test.ts`.


* Detect short reads when a file shrinks during streaming.

Existing Issue: `streamOpenFile` snapshots the file size but never checks that the opened file yields the expected byte count, and full responses carry no content length. Severity: 6/10

Existing Risk: 6/10 - If a build or editor truncates a file during delivery, a full request can finish with an apparently successful partial body and a range request can end short of its declared length.

Proposal Risk: 2/10 - An in-progress rewrite can cause a request to fail visibly and require a retry after the writer finishes.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2651 "detect short reads from directory file handles". In the descriptor-backed branch of `src/open/route.ts`, derive the expected byte count from the file size or selected range, supply the matching content length, and treat early EOF as a failed response. Keep `HEAD` and empty bodies stream-free. Extend `src/directory-server/request.test.ts` with deterministic short-read fixtures for full and partial responses and keep the exact-byte and abort coverage passing.


* Send browser-compatible MIME types for WebAssembly modules and WOFF fonts.

Existing Issue: The directory handler uses the app's opener and bundle MIME table, which omits `.wasm` and `.woff` and serves both as `application/octet-stream`. Severity: 5/10

Existing Risk: 5/10 - Pages that load WebAssembly through the browser's streaming API fail because the response lacks `application/wasm`.

Proposal Risk: 2/10 - The shared lookup will recognize additional extensions, so callers relying on the generic fallback for those files will see a more specific type.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2651 "serve WebAssembly and WOFF with browser MIME types". Add the registered media types to `src/open/extension-types.ts` without changing existing core and plugin precedence. Assert those headers in `src/directory-server/request.test.ts` alongside the existing stylesheet, module, image, and WOFF2 cases.


* Limit directory file requests to GET and HEAD.

Existing Issue: `createDirectoryRequestHandler` serves files for any HTTP method and `serveOpenFile` applies Range before checking for HEAD. Severity: 4/10

Existing Risk: 4/10 - Unsupported methods appear to succeed and a metadata-only HEAD request can return a partial or unsatisfiable status based on its Range header.

Proposal Risk: 1/10 - A client that sent a different method to retrieve a file needs to switch to GET or HEAD.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2651 "enforce directory file HTTP methods". In `src/directory-server/request.ts`, reject other methods with 405 and advertise GET and HEAD in `Allow`. In the descriptor-backed path of `src/open/route.ts`, ignore Range for HEAD. In `src/directory-server/request.test.ts`, verify unsupported methods open no file, HEAD returns metadata and no body, and GET still honors a byte range. Describe the method rules in `product/specs/serve.md`.


* Ignore malformed closed ranges before testing satisfiability.

Existing Issue: The new directory route inherits a parser that classifies a closed byte range whose last position precedes its first as unsatisfiable, while `product/specs/serve.md` says malformed ranges are ignored. Severity: 4/10

Existing Risk: 4/10 - A caller with a reversed range receives 416 instead of the full response it expects for malformed syntax.

Proposal Risk: 1/10 - A valid range beyond the end of a file could be misclassified if syntax and file bounds are checked together.

Proposal: Execute ./ai/tasks/feature/work-pull-request-issue.md 2651 "ignore reversed byte ranges for directory responses". In `src/open/route.ts`, distinguish reversed explicit endpoints from valid ranges outside the current file before applying bounds. Keep the registered-file route behavior covered by its tests. In `src/directory-server/request.test.ts`, assert that a reversed range returns the full file and that a valid out-of-bounds range still returns 416 with the file size.
